import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from "node:fs";
import {once} from "node:events";
import {tmpdir} from "node:os";
import {basename, join, resolve} from "node:path";
import {pathToFileURL} from "node:url";

// Add6/7 browser smoke and two display-paced G-lane measurements. Run only
// through heavy.sh, on a final build, with no other headless Chrome job active.
const args = process.argv.slice(2);
const fourByFifteen = args.includes("--four-by-fifteen");
const uiOnly = args.includes("--ui-only");
const html = resolve(args.find(argument => !argument.startsWith("--")) ?? "Right-of-Way.html");
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
assert.ok(statSync(html).isFile(), `Missing built page: ${html}`);
const buildSha = createHash("sha256").update(readFileSync(html)).digest("hex");
const runId = `${buildSha.slice(0, 12)}-${Date.now()}`;
const evidenceDir = resolve("evidence", `crew-browser-${runId}`);
mkdirSync(evidenceDir, {recursive: true});
const errorsByPage = {}, externalRequests = [];
const pause = ms => new Promise(resolvePause => setTimeout(resolvePause, ms));
let activePage = "startup", browserState;
function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), "row-v4-crew-browser-"));
  const proc = spawn(chrome, [
    "--headless=new", "--enable-automation", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-default-apps", "--log-level=3", "--user-data-dir=" + profile,
    "--remote-debugging-pipe", "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows", "--disable-component-update", "--window-size=1280,800", "about:blank",
  ], {stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"]});
  const state = {profile, proc, seq: 0, buffer: "", pending: new Map(), exited: null, startedAt: Date.now()};
  state.exited = new Promise(resolveExit => proc.once("exit", (code, signal) => resolveExit({code, signal})));
  proc.stderr.on("data", chunk => {
    const line = String(chunk);
    if (!line.includes("DEPRECATED_ENDPOINT")) console.error(line.slice(0, 500));
  });
  proc.stdio[4].setEncoding("utf8");
  proc.stdio[4].on("data", chunk => {
    state.buffer += chunk.toString();
    for (let i; (i = state.buffer.indexOf("\0")) >= 0;) {
      const message = JSON.parse(state.buffer.slice(0, i));
      state.buffer = state.buffer.slice(i + 1);
      if (message.id) { state.pending.get(message.id)?.(message); state.pending.delete(message.id); }
      if (message.method === "Network.requestWillBeSent" && /^https?:/i.test(message.params.request.url))
        externalRequests.push({page: activePage, url: message.params.request.url});
      if (message.method === "Runtime.exceptionThrown" ||
          (message.method === "Runtime.consoleAPICalled" && message.params.type === "error")) {
        const detail = message.params.exceptionDetails?.exception?.description ??
          message.params.args?.map(argument => argument.value).join(" ") ?? JSON.stringify(message.params);
        (errorsByPage[activePage] ??= []).push(String(detail));
        console.error("Browser error:", String(detail).slice(0, 1200));
      }
    }
  });
  proc.once("exit", (code, signal) => {
    for (const callback of [...state.pending.values()]) callback({error: {message: "Chrome exited", code, signal}});
    state.pending.clear();
  });
  return state;
}
browserState = launchChrome();

const send = (method, params = {}, sessionId) => new Promise((resolveResult, reject) => {
  const state = browserState;
  if (!state || state.proc.exitCode !== null || state.proc.signalCode !== null) return reject(Error("Chrome has exited"));
  const id = ++state.seq;
  const timeout = setTimeout(() => { state.pending.delete(id); reject(Error(method + " timed out")); }, method === "Runtime.evaluate" ? 480_000 : 30_000);
  state.pending.set(id, message => {
    clearTimeout(timeout);
    message.error ? reject(Error(JSON.stringify(message.error))) : resolveResult(message.result);
  });
  state.proc.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + "\0");
});

async function closeChrome() {
  const state = browserState;
  if (!state) return;
  await send("Browser.close").catch(() => {});
  await Promise.race([state.exited, pause(5_000)]);
  if (state.proc.exitCode === null && state.proc.signalCode === null) state.proc.kill("SIGTERM");
  await Promise.race([state.exited, pause(1_000)]);
  rmSync(state.profile, {recursive: true, force: true});
  if (browserState === state) browserState = undefined;
}

async function restartChrome() {
  await closeChrome();
  browserState = launchChrome();
  const product = (await send("Browser.getVersion")).product;
  summary.browserSessions.push(product);
  return product;
}
const scriptOnLoad = `(() => {
  window.__crewPaintEntries = [];
  try { new PerformanceObserver(list => window.__crewPaintEntries.push(...list.getEntries().map(e => ({name:e.name,startTime:e.startTime,duration:e.duration}))))
    .observe({type:"paint",buffered:true}); } catch {}
  let rowValue;
  Object.defineProperty(window,"row",{configurable:true,enumerable:true,get(){return rowValue},set(value){
    rowValue=value; if(value?.ready && window.__crewReadyMs===undefined) window.__crewReadyMs=performance.now();
  }});
})();`;

async function openPage(label, query) {
  activePage = label;
  errorsByPage[label] = [];
  const {targetId} = await send("Target.createTarget", {url: "about:blank"});
  const {sessionId} = await send("Target.attachToTarget", {targetId, flatten: true});
  const call = (method, params = {}) => send(method, params, sessionId);
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Network.enable");
  await call("Emulation.setDeviceMetricsOverride", {width: 1280, height: 800, deviceScaleFactor: 1, mobile: false});
  await call("Page.addScriptToEvaluateOnNewDocument", {source: scriptOnLoad});
  await call("Page.bringToFront");
  const url = new URL(pathToFileURL(html).href);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  await call("Page.navigate", {url: url.href});
  const evaluate = async expression => {
    const result = await call("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? "page evaluation failed");
    return result.result.value;
  };
  const waitFor = async (expression, description, timeoutMs = 60_000) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (await evaluate(expression)) return;
      await pause(150);
    }
    throw Error(`${label}: timed out waiting for ${description}`);
  };
  await waitFor("Boolean(window.row?.ready)", "window.row.ready");
  await waitFor("document.readyState === 'complete'", "document load");
  const readyTiming = await evaluate("({ms:window.__crewReadyMs??performance.now(),source:window.__crewReadyMs===undefined?'observed-after-ready':'row-assignment'})");
  return {targetId, call, evaluate, waitFor, readyTiming, async close() { await send("Target.closeTarget", {targetId}).catch(() => {}); }};
}

function percentile(sorted, p) { return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)]; }
function recordSession(label, limitMs = 28_000) {
  const elapsedMs = Date.now() - browserState.startedAt;
  summary.sessionDurations.push({label, elapsedMs, limitMs});
  if (limitMs !== null) assert.ok(elapsedMs < limitMs, `${label}: Chrome session lasted ${elapsedMs} ms (limit ${limitMs} ms)`);
  return elapsedMs;
}
function frameSummary(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted.length % 2 ? sorted[(sorted.length - 1) >> 1] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  return {count: sorted.length, medianFrameMs: median, p95FrameMs: percentile(sorted, 0.95), p99FrameMs: percentile(sorted, 0.99),
    worstFrameMs: sorted.at(-1), over50ms: samples.filter(ms => ms > 50).length};
}
async function screenshot(page, name) {
  const png = await page.call("Page.captureScreenshot", {format: "png"});
  const path = join(evidenceDir, `${name}.png`);
  writeFileSync(path, Buffer.from(png.data, "base64"));
  return path;
}
async function click(page, selector) {
  return page.evaluate(`(() => { const e=document.querySelector(${JSON.stringify(selector)}); if(!e) throw Error("Missing ${selector}"); e.click(); return true; })()`);
}
async function pressKey(page, code, key) {
  await page.call("Input.dispatchKeyEvent", {type: "keyDown", code, key});
  await page.call("Input.dispatchKeyEvent", {type: "keyUp", code, key});
}
async function holdKey(page, code, key, durationMs) {
  await page.call("Input.dispatchKeyEvent", {type: "keyDown", code, key});
  try { await pause(durationMs); }
  finally { await page.call("Input.dispatchKeyEvent", {type: "keyUp", code, key}); }
}
async function waitVisible(page, selector, description = selector) {
  await page.waitFor(`(() => { const e=document.querySelector(${JSON.stringify(selector)}); return !!e && (e.open===true || (e.getClientRects().length>0 && getComputedStyle(e).visibility!=="hidden")); })()`, description);
}
async function pageMetrics(page) {
  const result = await page.evaluate(`(() => {
    const stats=window.row?.stats?.() ?? {};
    const paints=performance.getEntriesByType("paint").map(e=>({name:e.name,startTime:e.startTime,duration:e.duration}));
    const observed=window.__crewPaintEntries ?? [];
    return {stats,paints:paints.length?paints:observed,
      firstLitMs:stats.firstLitMs??null,performanceNowMs:performance.now(),devicePixelRatio};
  })()`);
  const values = Object.fromEntries(result.paints.map(entry => [entry.name, entry.startTime]));
  assert.ok(Number.isFinite(values["first-paint"]), "Chrome did not report first-paint");
  assert.ok(Number.isFinite(values["first-contentful-paint"]), "Chrome did not report first-contentful-paint");
  assert.ok(Number.isFinite(result.firstLitMs), "row.stats().firstLitMs is missing");
  assert.ok(Number.isFinite(page.readyTiming.ms), "row.ready timing was not captured");
  return {...result, readyObservedMs: page.readyTiming.ms, readyTimingSource: page.readyTiming.source,
    firstPaintMs: values["first-paint"], firstContentfulPaintMs: values["first-contentful-paint"]};
}

const summary = {
  ok: false,
  build: {file: basename(html), sha256: buildSha, bytes: statSync(html).size},
  viewport: {width: 1280, height: 800, dpr: 1},
  samplingMode: uiOnly ? "UI smoke only; frame benchmarks deferred" : fourByFifteen ? "4 × 15 s in four fresh Chrome sessions per view; independent windows, not uninterrupted" : "one uninterrupted 60 s rAF window in a fresh Chrome session per view",
  evidenceDir,
  browser: null,
  browserSessions: [],
  night: null,
  lobbyPaint: null,
  locker: null,
  garageWalk: null,
  benchmarks: {},
  sessionDurations: [],
  externalRequests,
  errors: errorsByPage,
};

async function nightSmoke() {
  const page = await openPage("night-lobby", {map: "works", tier: "standard"});
  try {
    summary.lobbyPaint = await pageMetrics(page);
    await screenshot(page, "works-lobby");
    await click(page, "#nightOpen");
    await waitVisible(page, "#nightPanel", "night readiness panel");
    const tower = async index => {
      const output = await page.evaluate(`(() => {const e=document.querySelector("#nightTower");e.selectedIndex=${index};e.dispatchEvent(new Event("change",{bubbles:true}));return document.querySelector("#nightLux").textContent})()`);
      return output;
    };
    const bell = async index => {
      const output = await page.evaluate(`(() => {const e=document.querySelector("#nightBell");e.selectedIndex=${index};e.dispatchEvent(new Event("change",{bubbles:true}));return {reading:document.querySelector("#nightDb").textContent,caption:document.querySelector("#nightCaption").textContent}})()`);
      return output;
    };
    await screenshot(page, "night-review-initial");
    const towerReadings = [];
    for (const [index, expected] of ["Review", "Review", "Target met", "Review"].entries()) {
      const reading = await tower(index);
      assert.ok(reading.includes(expected), `Tower index ${index}: expected ${expected}, got ${reading}`);
      towerReadings.push(reading);
      if (index === 2) await screenshot(page, "night-tower-target-met");
    }
    await tower(2);
    const bellReadings = [];
    for (const [index, expected] of ["Review", "Target met", "Review"].entries()) {
      const reading = await bell(index);
      assert.ok(reading.reading.includes(expected), `Bell index ${index}: expected ${expected}, got ${reading.reading}`);
      bellReadings.push(reading);
      if (index === 1) await screenshot(page, "night-bell-target-met");
    }
    const masked = bellReadings[2];
    assert.match(masked.caption, /west/i);
    assert.match(masked.caption, /masked/i);
    assert.match(masked.caption, /wait or reroute/i);
    await screenshot(page, "night-masked-caption");
    const nightButton = await page.evaluate("document.querySelector('#nightOpen').textContent");
    await click(page, "#nightClose");
    await page.waitFor("!document.querySelector('#nightPanel')?.open", "night panel close");
    summary.night = {towerReadings, bellReadings, maskedCaption: masked.caption, signal: nightButton};
    assert.deepEqual(errorsByPage["night-lobby"], [], "night browser errors");
  } finally {
    await page.close();
    try { recordSession("night lobby"); } finally { await closeChrome(); }
  }
}

async function lockerSmoke() {
  await restartChrome();
  const page = await openPage("locker-lobby", {map: "works", tier: "standard"});
  try {
    await click(page, "#crewEdit");
    await waitVisible(page, "#lockerRoom", "locker room");
    const layout = await page.evaluate(`(() => {
      const rect = element => {
        const {left, right, top, bottom, width, height} = element.getBoundingClientRect();
        return {left, right, top, bottom, width, height};
      };
      const dialog = document.querySelector("#lockerRoom");
      const editor = document.querySelector("#lockerRoom .locker-editor");
      const preview = document.querySelector("#lockerPreview");
      if (!dialog || !editor || !preview) throw Error("Locker layout is missing its dialog, editor, or preview");
      return {viewport: {width: innerWidth, height: innerHeight}, dialog: rect(dialog), editor: rect(editor), preview: rect(preview)};
    })()`);
    assert.equal(layout.viewport.width, 1280, "locker layout assertion requires the 1280 px desktop viewport");
    assert.ok(layout.editor.width > 0 && layout.editor.height > 0, `locker editor has no visible bounds: ${JSON.stringify(layout.editor)}`);
    assert.ok(layout.preview.width > 0 && layout.preview.height > 0, `locker preview has no visible bounds: ${JSON.stringify(layout.preview)}`);
    const overlapsPreview = layout.editor.left < layout.preview.right && layout.editor.right > layout.preview.left &&
      layout.editor.top < layout.preview.bottom && layout.editor.bottom > layout.preview.top;
    assert.ok(!overlapsPreview, `locker editor overlaps the preview canvas at 1280 px: ${JSON.stringify({editor: layout.editor, preview: layout.preview})}`);
    const locker = await page.evaluate(`(() => {
      const mobility=document.querySelector("#lockerMobility");
      const option=[...mobility.options].find(o=>/wheelchair/i.test(o.textContent));
      if(!option)throw Error("Locker has no wheelchair mobility option");
      mobility.value=option.value;mobility.dispatchEvent(new Event("change",{bubbles:true}));
      return {fields:["lockerPreview","lockerMobility","lockerBuild","lockerFit","lockerSave","lockerCancel"].every(id=>!!document.getElementById(id)),
        mobility:option.textContent,fit:document.querySelector("#lockerFit").textContent.trim()};
    })()`);
    assert.ok(locker.fields, "locker editor is missing a required control");
    assert.match(locker.fit, /Chair fit:\s*build up to\s+[\d.]+/i);
    await screenshot(page, "locker-chair-fit");
    await click(page, "#lockerCancel");
    await page.waitFor("!document.querySelector('#lockerRoom')?.open", "locker close");
    summary.locker = {...locker, layout};
    assert.deepEqual(errorsByPage["locker-lobby"], [], "locker browser errors");
  } finally {
    await page.close();
    try { recordSession("locker lobby"); } finally { await closeChrome(); }
  }
}

async function garageWalkSmoke() {
  await restartChrome();
  const page = await openPage("walk-lobby", {map: "works", tier: "standard"});
  try {
    await click(page, "#crewTour");
    await waitVisible(page, "#garageWalk", "garage walk");
    const accessCard = await page.evaluate(`(() => document.querySelector("#garageAccessCard")?.innerText ?? "")()`);
    assert.match(accessCard, /crew room/i);
    assert.match(accessCard, /accessibility/i);
    await screenshot(page, "garage-walk-access-card");

    assert.ok(await page.evaluate("!!document.querySelector('#garageWalk canvas')"), "garage walk canvas is missing");
    await click(page, "#shedReset");
    await holdKey(page, "ArrowUp", "ArrowUp", 1_700);
    await page.waitFor("!document.querySelector('#shedLocker').disabled", "walker reaching the locker trigger", 12_000);
    await pressKey(page, "KeyE", "e");
    await waitVisible(page, "#lockerRoom", "locker opened from the garage walk with E");
    const wheelchair = await page.evaluate(`(() => {
      const select=document.querySelector("#lockerMobility");
      const option=[...select.options].find(o=>/wheelchair/i.test(o.textContent));
      if(!option)throw Error("Locker has no wheelchair mobility option");
      select.value=option.value;select.dispatchEvent(new Event("change",{bubbles:true}));
      return option.textContent;
    })()`);
    assert.match(wheelchair, /wheelchair/i);
    await click(page, "#lockerSave");
    await page.waitFor("!document.querySelector('#lockerRoom')?.open", "saving the wheelchair avatar");
    const chairBody = await page.evaluate("document.querySelector('#shedBody').textContent.trim()");
    assert.match(chairBody, /^Chair\b/, `Garage walk did not adopt the saved chair: ${chairBody}`);
    await screenshot(page, "garage-walk-chair-in-room");

    await click(page, "#shedReset");
    await holdKey(page, "ArrowUp", "ArrowUp", 1_700);
    await page.waitFor("!document.querySelector('#shedLocker').disabled", "chair entering the crew room", 12_000);
    const chairEntry = await page.evaluate(`(() => ({body:document.querySelector('#shedBody').textContent.trim(),call:document.querySelector('#shedCall').textContent.trim()}))()`);
    assert.match(chairEntry.body, /^Chair\b/);
    assert.match(chairEntry.call, /E opens the locker/i);
    await screenshot(page, "garage-walk-chair-entry");
    await click(page, "#garageWalkClose");
    await page.waitFor("!document.querySelector('#garageWalk')?.open", "garage walk close");
    summary.garageWalk = {accessCard, wheelchair, chairBody, chairEntry};
    assert.deepEqual(errorsByPage["walk-lobby"], [], "garage walk browser errors");
  } finally {
    await page.close();
    try { recordSession("garage walk lobby"); } finally { await closeChrome(); }
  }
}

async function benchmark(label, query) {
  const targetMs = fourByFifteen ? 15_000 : 60_000;
  const windowCount = fourByFifteen ? 4 : 1;
  const windows = [], allSamples = [];
  for (let index = 0; index < windowCount; index++) {
    const product = await restartChrome();
    const windowLabel = `${label}-window-${index + 1}`;
    const page = await openPage(windowLabel, query);
    try {
      const initial = await page.evaluate("row.stats()");
      assert.equal(initial.crews, 8, `${windowLabel} must render eight crews`);
      assert.equal(initial.skinnedCrews, 8, `${windowLabel} must render eight skinned crews`);
      const paint = await pageMetrics(page);
      if (index === 0) await screenshot(page, `${label}-eight-skinned`);
      const frameRun = await page.evaluate(`(async()=>{
        const samples=[];let previous=0;const tickStart=row.stats().tick;const start=performance.now();
        await new Promise(resolve=>{function frame(now){if(previous)samples.push(now-previous);previous=now;
          if(now-start>=${targetMs})resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)});
        const final=row.stats();return {durationMs:performance.now()-start,samples,tickStart,tickEnd:final.tick,
          firstLitMs:final.firstLitMs,skinnedCrews:final.skinnedCrews};
      })()`);
      const stats = frameSummary(frameRun.samples);
      assert.ok(frameRun.durationMs >= targetMs - 1_000, `${windowLabel}: only sampled ${frameRun.durationMs} ms`);
      assert.ok(stats.count > 100, `${windowLabel}: insufficient rAF samples (${stats.count})`);
      assert.equal(frameRun.skinnedCrews, 8, `${windowLabel}: skinned crew count changed`);
      assert.ok(frameRun.tickEnd > frameRun.tickStart, `${windowLabel}: seeded match did not advance during sample`);
      assert.deepEqual(errorsByPage[windowLabel], [], `${windowLabel} browser errors`);
      allSamples.push(...frameRun.samples);
      windows.push({index: index + 1, chrome: product, elapsedMs: frameRun.durationMs, sessionElapsedMs: Date.now() - browserState.startedAt,
        paint, firstLitMs: frameRun.firstLitMs, skinnedCrews: frameRun.skinnedCrews, tickStart: frameRun.tickStart,
        tickEnd: frameRun.tickEnd, ...stats});
    } finally {
      await page.close();
      try { recordSession(windowLabel, fourByFifteen ? 28_000 : null); } finally { await closeChrome(); }
    }
  }
  summary.benchmarks[label] = {query, samplingMode: fourByFifteen ? "4 independent 15 s Chrome sessions; aggregate is not uninterrupted" : "1 uninterrupted 60 s Chrome session",
    targetTotalMs: 60_000, overall: frameSummary(allSamples), windows};
}

try {
  const version = await send("Browser.getVersion");
  summary.browser = version.product;
  summary.browserSessions.push(version.product);
  await nightSmoke();
  await lockerSmoke();
  await garageWalkSmoke();
  if (!uiOnly) {
    await benchmark("single-standard", {mode: "watch", map: "works", tier: "standard"});
    await benchmark("split-constrained", {mode: "split", map: "works", tier: "constrained"});
  }
  assert.deepEqual(externalRequests, [], "unexpected network requests");
  summary.ok = true;
} catch (error) {
  summary.failure = String(error?.stack ?? error);
} finally {
  summary.externalRequests = externalRequests;
  summary.errors = errorsByPage;
  writeFileSync(join(evidenceDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  await closeChrome();
  console.log(JSON.stringify(summary, null, 2));
}
if (!summary.ok) process.exitCode = 1;
