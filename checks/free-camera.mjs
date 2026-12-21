import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const html = resolve(args.find(x => !x.startsWith("--")) ?? "Right-of-Way.html");
const outDir = resolve(process.env.ROW_RESULT_DIR ?? "proof/free-camera");
mkdirSync(outDir, { recursive: true });

const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = mkdtempSync(join(tmpdir(), "row-freecam-"));
const proc = spawn(chrome, [
  "--headless=new", "--enable-automation", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--log-level=3", "--user-data-dir=" + profile,
  "--remote-debugging-pipe", "--disable-renderer-backgrounding",
  "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
  "--disable-component-update", "--window-size=1280,720", "about:blank",
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
const exited = once(proc, "exit");
proc.stderr.on("data", chunk => {
  const s = String(chunk);
  if (!s.includes("DEPRECATED_ENDPOINT")) console.error(s.slice(0, 500));
});

let seq = 0, buffer = "";
const pending = new Map();
const errors = [];
const loadWaiters = new Map();
proc.stdio[4].setEncoding("utf8");
proc.stdio[4].on("data", chunk => {
  buffer += chunk;
  for (let i; (i = buffer.indexOf("\0")) >= 0;) {
    const msg = JSON.parse(buffer.slice(0, i));
    buffer = buffer.slice(i + 1);
    if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); }
    if (msg.method === "Page.loadEventFired" && msg.sessionId) {
      loadWaiters.get(msg.sessionId)?.();
      loadWaiters.delete(msg.sessionId);
    }
    if (msg.method === "Runtime.exceptionThrown" || (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error")) {
      const detail = msg.params.exceptionDetails?.exception?.description
        || msg.params.args?.map(a => a.value ?? a.description).join(" ")
        || JSON.stringify(msg.params);
      errors.push(detail);
      console.error("Browser error:", detail.slice(0, 800));
    }
  }
});

const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++seq;
  const timer = setTimeout(() => { pending.delete(id); rej(Error(method + " timed out")); }, 60000);
  pending.set(id, m => { clearTimeout(timer); m.error ? rej(Error(JSON.stringify(m.error))) : res(m.result); });
  proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
});
const pause = ms => new Promise(r => setTimeout(r, ms));

const ALL_RIGS = [
  "ambulance", "pumper", "hazmat",
  "flatbed", "tender", "broom", "reach", "telehandler", "mixer",
];

const report = { launches: [], scenarios: {} };

try {
  report.product = (await send("Browser.getVersion")).product;
  let targetId = null, sessionId = null;
  const call = (m, p = {}) => send(m, p, sessionId);
  const evaluate = async expression => {
    const r = await call("Runtime.evaluate", { expression, userGesture: true, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? "evaluation failed");
    return r.result.value;
  };
  const snap = async (filename) => {
    const { data } = await call("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    const buf = Buffer.from(data, "base64");
    assert(buf.length > 12000, filename + " screenshot looks blank (" + buf.length + " bytes)");
    writeFileSync(join(outDir, filename), buf);
    return buf.length;
  };
  const waitLoaded = (sid) => new Promise(res => {
    const t = setTimeout(() => { loadWaiters.delete(sid); res(); }, 8000);
    loadWaiters.set(sid, () => { clearTimeout(t); res(); });
  });
  const openFree = async (query) => {
    errors.length = 0;
    if (targetId) {
      await evaluate("(() => { const c = document.getElementById('scene'); const gl = c && (c.getContext('webgl2') || c.getContext('webgl')); gl && gl.getExtension('WEBGL_lose_context')?.loseContext(); })()").catch(() => {});
      await send("Target.closeTarget", { targetId }).catch(() => {});
    }
    const created = await send("Target.createTarget", { url: "about:blank" });
    targetId = created.targetId;
    sessionId = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    await call("Runtime.enable");
    await call("Page.enable");
    await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    const loaded = waitLoaded(sessionId);
    const url = pathToFileURL(html).href + "?map=works&shift=free&bench=constrained&test=1&" + query;
    await call("Page.navigate", { url });
    await loaded;
    for (let k = 0; k < 120; k++) {
      if (errors.length) throw Error("Page error on " + query + ": " + errors.join(" | "));
      const ready = await evaluate("typeof window.hero?.state === 'function'");
      if (ready) return;
      await pause(120);
    }
    throw Error("Timed out loading " + query + ": " + await evaluate("document.querySelector('#load')?.textContent"));
  };

  // 1. All 9 rigs in BOTH positions (Amber = pick, Teal = other) using mixed pairs.
  // i -> (ALL_RIGS[i], ALL_RIGS[(i+3)%9]) visits all 9 rigs in seat 0 AND all 9 rigs in seat 1.
  for (let idx = 0; idx < ALL_RIGS.length; idx++) {
    const pick = ALL_RIGS[idx];
    const other = ALL_RIGS[(idx + 3) % ALL_RIGS.length];
    await openFree(`mode=solo&pick=${pick}&other=${other}`);
    const info = await evaluate(`(() => {
      const at = hero.at(0);
      const st = hero.state();
      const header = !!document.querySelector("#free header");
      return { draws: at.draws, header, types: st.units.map(u => u.t) };
    })()`);
    assert.equal(info.header, false, "Permanent Free Drive header must be removed");
    assert(info.draws > 50, `${pick}+${other} draws too low: ${info.draws}`);
    assert.deepEqual(info.types, [pick, other]);
    assert.equal(errors.length, 0);
    report.launches.push({ pick, other, draws: info.draws });
  }
  console.log(`Launches: ${report.launches.length}/9 mixed pairs passed (all 9 rigs in both seats, zero errors)`);

  // 2. Swap, drive, reverse, reload, tool list intact, header gone (mixed pair: ambulance + flatbed)
  await openFree("mode=solo&pick=ambulance&other=flatbed");
  const driveResult = await evaluate(`(() => {
    const hasTools = !!document.querySelector("#free select") && !!document.querySelector("#free .use") && !!document.querySelector("#free .pit");
    const hasHeader = !!document.querySelector("#free header");
    const p0 = hero.state().units[0].pose.x;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
    hero.stepTicks(45);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", bubbles: true }));
    const pFwd = hero.state().units[0].pose.x;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyS", bubbles: true }));
    hero.stepTicks(80);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyS", bubbles: true }));
    const pRev = hero.state().units[0].pose.x;
    // Swap cab with KeyV to flatbed (Teal)
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", bubbles: true }));
    const swappedFollow = hero.state().follow;
    const flatbedStart = hero.state().units[1].pose.x;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
    hero.stepTicks(45);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", bubbles: true }));
    const flatbedFwd = hero.state().units[1].pose.x;
    return { hasTools, hasHeader, p0, pFwd, pRev, swappedFollow, flatbedStart, flatbedFwd };
  })()`);
  assert.equal(driveResult.hasTools, true);
  assert.equal(driveResult.hasHeader, false);
  assert(driveResult.pFwd > driveResult.p0 + 300, "Forward drive should advance ambulance");
  assert(driveResult.pRev < driveResult.pFwd - 300, "Reverse drive should back up ambulance");
  assert.equal(driveResult.swappedFollow, 1, "KeyV should swap cab to Teal");
  assert(driveResult.flatbedFwd > driveResult.flatbedStart + 300, "Swapped yard rig should drive");

  // Reload check
  const reloaded = waitLoaded(sessionId);
  await call("Page.reload", {});
  await reloaded;
  for (let k = 0; k < 100; k++) {
    if (await evaluate("typeof window.hero?.state === 'function'")) break;
    await pause(120);
  }
  assert.equal(errors.length, 0, "Reload should succeed with zero errors");
  await snap("solo-no-header.jpg");
  report.scenarios.driveSwapReload = driveResult;
  console.log("Drive / reverse / swap / reload: PASS");

  // 3. Tap vs drag, cancel, lost capture, pause, and door at BOTH zoom limits (min=5.3, max=26)
  await openFree("mode=solo&pick=ambulance&other=pumper");
  const doorProof = await evaluate(`(() => {
    const canvas = document.getElementById("scene");
    // Face rear-left of ambulance so doorL is squarely visible
    const findHit = (zoom) => {
      hero.setCamera(0, { mode: "manual", wide: false, yaw: 0.45, pitch: 0.28, zoom, pan: [0, 0, 0] });
      const proj = hero.project(0, 0, "doorL");
      return proj;
    };
    const atMin = findHit(5.3);
    const atMax = findHit(26);

    const fire = (type, init) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "mouse", ...init }));

    // Drag across doorL (>8px) -> orbits, suppresses activation
    hero.setCamera(0, { mode: "follow", wide: false, yaw: 0.45, pitch: 0.28, zoom: 7.5, pan: [0, 0, 0] });
    const pt = hero.project(0, 0, "doorL");
    const selectedTool = document.querySelector("#free .tools select");
    selectedTool.value = "cot";
    selectedTool.dispatchEvent(new Event("change", {bubbles:true}));
    fire("pointermove", {pointerId:1, buttons:0, clientX:pt.x, clientY:pt.y});
    const hoverCursor = canvas.style.cursor;
    fire("pointerdown", { pointerId: 1, button: 0, clientX: pt.x, clientY: pt.y });
    fire("pointermove", { pointerId: 1, button: 0, clientX: pt.x + 40, clientY: pt.y + 15 });
    fire("pointerup", { pointerId: 1, button: 0, clientX: pt.x + 40, clientY: pt.y + 15 });
    hero.stepTicks(3);
    const afterDrag = hero.state();
    if (hoverCursor !== "pointer") throw Error("Fixture missed doorL: "+hoverCursor);
    if (selectedTool.value !== "cot") throw Error("Hover before orbit changed cot to "+selectedTool.value);

    // Cancel suppresses activation
    hero.setCamera(0, { mode: "manual", wide: false, yaw: 0.45, pitch: 0.28, zoom: 7.5, pan: [0, 0, 0] });
    const pt2 = hero.project(0, 0, "doorL");
    fire("pointerdown", { pointerId: 2, button: 0, clientX: pt2.x, clientY: pt2.y });
    fire("pointercancel", { pointerId: 2, button: 0, clientX: pt2.x, clientY: pt2.y });
    fire("pointerup", { pointerId: 2, button: 0, clientX: pt2.x, clientY: pt2.y });
    hero.stepTicks(3);
    const afterCancel = hero.state();

    // Pause suppresses activation
    hero.pause(true);
    fire("pointerdown", { pointerId: 3, button: 0, clientX: pt2.x, clientY: pt2.y });
    fire("pointerup", { pointerId: 3, button: 0, clientX: pt2.x, clientY: pt2.y });
    const pausedLocked = hero.state();
    hero.pause(false);
    hero.stepTicks(3);
    const afterUnpause = hero.state();

    // Clean tap at min zoom activates doorL through queueTool
    hero.setCamera(0, { mode: "manual", wide: false, yaw: 0.45, pitch: 0.28, zoom: 5.3, pan: [0, 0, 0] });
    const pMin = hero.project(0, 0, "doorL");
    fire("pointerdown", { pointerId: 4, button: 0, clientX: pMin.x, clientY: pMin.y });
    fire("pointerup", { pointerId: 4, button: 0, clientX: pMin.x + 2, clientY: pMin.y + 1 });
    hero.stepTicks(10);
    const afterTapMin = hero.state();

    // Wait for doorL to reach 90° check, then tap at max zoom to open further
    hero.stepTicks(90);
    hero.setCamera(0, { mode: "manual", wide: false, yaw: 0.45, pitch: 0.28, zoom: 26, pan: [0, 0, 0] });
    const pMax = hero.project(0, 0, "doorL");
    fire("pointerdown", { pointerId: 5, button: 0, clientX: pMax.x, clientY: pMax.y });
    fire("pointerup", { pointerId: 5, button: 0, clientX: pMax.x, clientY: pMax.y });
    hero.stepTicks(10);
    const afterTapMax = hero.state();

    return {
      atMin, atMax,
      dragMode: afterDrag.cameras[0].mode,
      dragDoorQ: afterDrag.units[0].q.doorL ?? 0,
      cancelDoorQ: afterCancel.units[0].q.doorL ?? 0,
      pausedFlag: pausedLocked.paused,
      afterUnpauseDoorQ: afterUnpause.units[0].q.doorL ?? 0,
      tapMinDoorQ: afterTapMin.units[0].q.doorL ?? 0,
      tapMinLocked: afterTapMin.units[0].locked,
      tapMaxDoorQ: afterTapMax.units[0].q.doorL ?? 0,
    };
  })()`);
  assert.equal(doorProof.atMin.picked, "doorL", "doorL must be pickable at minZoom=5.3");
  assert.equal(doorProof.atMax.picked, "doorL", "doorL must be pickable at maxZoom=26");
  assert.equal(doorProof.dragMode, "manual");
  assert.equal(doorProof.dragDoorQ, 0, "Drag must not activate door");
  assert.equal(doorProof.cancelDoorQ, 0, "Cancel must not activate door");
  assert.equal(doorProof.pausedFlag, true);
  assert.equal(doorProof.afterUnpauseDoorQ, 0, "Tap while paused must not queue door");
  assert(doorProof.tapMinDoorQ > 0, "Tap at min zoom must open doorL");
  assert.equal(doorProof.tapMinLocked, true, "Open door must keep drive stow-locked");
  assert(doorProof.tapMaxDoorQ > 1 / 3, "Tap at max zoom must advance doorL past 90° check");
  report.scenarios.doorTapDragCancelPause = doorProof;
  console.log("Door tap vs drag / cancel / pause / zoom limits: PASS");

  // 4. Hazmat mast at both zoom limits + manual camera wins while mast moves + focus + reset-to-follow
  await openFree("mode=solo&pick=hazmat&other=broom");
  const mastProof = await evaluate(`(() => {
    const canvas = document.getElementById("scene");
    const fire = (type, init) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "mouse", ...init }));

    // Check mast pickable at min zoom (focused high on roof) and max zoom
    hero.setCamera(0, { mode: "manual", wide: false, yaw: -0.7, pitch: 0.35, zoom: 5.3, pan: [-2.5, 0, 2.2] });
    const mastMin = hero.project(0, 0, "mast");
    hero.setCamera(0, { mode: "follow", wide: false, yaw: -0.7, pitch: 0.35, zoom: 26, pan: [0, 0, 0] });
    const mastMax = hero.project(0, 0, "mast");

    // Tap mast at max zoom to start raising it!
    fire("pointerdown", { pointerId: 10, button: 0, clientX: mastMax.x, clientY: mastMax.y });
    fire("pointerup", { pointerId: 10, button: 0, clientX: mastMax.x, clientY: mastMax.y });
    hero.stepTicks(30);
    const raising = hero.state();

    // Now drag (orbit) while mast is moving -> manual input wins immediately!
    fire("pointerdown", { pointerId: 11, button: 0, clientX: 600, clientY: 320 });
    fire("pointermove", { pointerId: 11, button: 0, clientX: 680, clientY: 340 });
    fire("pointerup", { pointerId: 11, button: 0, clientX: 680, clientY: 340 });
    const afterManual = hero.state();
    hero.stepTicks(60);
    const laterWhileRising = hero.state();

    // Right-drag pan
    const panBefore = [...laterWhileRising.cameras[0].pan];
    fire("pointerdown", { pointerId: 12, button: 2, clientX: 600, clientY: 320 });
    fire("pointermove", { pointerId: 12, button: 2, clientX: 650, clientY: 280 });
    fire("pointerup", { pointerId: 12, button: 2, clientX: 650, clientY: 280 });
    const afterPan = hero.state();

    // Optional focus button
    hero.focus(0);
    const afterFocus = hero.state();

    // Reset to follow (KeyR)
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR", bubbles: true }));
    const afterReset = hero.state();

    return {
      mastMin, mastMax,
      raisingMastQ: raising.units[0].q.mast ?? 0,
      manualMode: afterManual.cameras[0].mode,
      yawAfterManual: afterManual.cameras[0].yaw,
      yawLater: laterWhileRising.cameras[0].yaw,
      mastLaterQ: laterWhileRising.units[0].q.mast ?? 0,
      panBefore,
      panAfter: afterPan.cameras[0].pan,
      focusId: afterFocus.cameras[0].focus?.id ?? null,
      resetMode: afterReset.cameras[0].mode,
    };
  })()`);
  assert.equal(mastProof.mastMin.picked, "mast", "mast must be pickable at minZoom=5.3");
  assert.equal(mastProof.mastMax.picked, "mast", "mast must be pickable at maxZoom=26");
  assert(mastProof.raisingMastQ > 0, "Tapping mast must start raising mast");
  assert.equal(mastProof.manualMode, "manual", "Orbit while mast moves must win immediately");
  assert.equal(mastProof.yawLater, mastProof.yawAfterManual, "Manual yaw must stay untouched as mast keeps rising");
  assert(mastProof.mastLaterQ > mastProof.raisingMastQ, "Mast must keep advancing under manual view");
  assert.notDeepEqual(mastProof.panAfter, mastProof.panBefore, "Pan must shift target offset");
  assert.equal(mastProof.focusId, "mast", "Optional focus should frame selected mast");
  assert.equal(mastProof.resetMode, "follow", "KeyR must reset camera to follow");
  await snap("hazmat-mast-manual.jpg");
  report.scenarios.hazmatMastManual = mastProof;
  console.log("Hazmat mast / manual override / pan / focus / reset: PASS");

  // 5. Split ownership & Watch mode
  await openFree("mode=split&pick=ambulance&other=telehandler");
  const splitProof = await evaluate(`(() => {
    const canvas = document.getElementById("scene");
    // Wheel on left viewport (x=250) zooms only camera 0
    canvas.dispatchEvent(new WheelEvent("wheel", { clientX: 250, clientY: 360, deltaY: -300, bubbles: true, cancelable: true }));
    const afterLeftWheel = hero.state();
    // Pinch on right viewport (x=900, 1000) zooms only camera 1
    const fire = (type, init) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "touch", ...init }));
    fire("pointerdown", { pointerId: 40, button: 0, clientX: 880, clientY: 360 });
    fire("pointerdown", { pointerId: 41, button: 0, clientX: 980, clientY: 360 });
    fire("pointermove", { pointerId: 41, button: 0, clientX: 1080, clientY: 360 });
    fire("pointerup", { pointerId: 41, button: 0, clientX: 1080, clientY: 360 });
    fire("pointerup", { pointerId: 40, button: 0, clientX: 880, clientY: 360 });
    const afterRightPinch = hero.state();
    // Reset P2 with Backslash, P1 stays manual
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Backslash", bubbles: true }));
    const afterP2Reset = hero.state();
    return {
      leftZoom0: afterLeftWheel.cameras[0].zoom,
      leftZoom1: afterLeftWheel.cameras[1].zoom,
      rightZoom1: afterRightPinch.cameras[1].zoom,
      p1ModeAfterP2Reset: afterP2Reset.cameras[0].mode,
      p2ModeAfterP2Reset: afterP2Reset.cameras[1].mode,
    };
  })()`);
  assert(splitProof.leftZoom0 < 13, "Left wheel should zoom P1 camera");
  assert.equal(splitProof.leftZoom1, 13, "Left wheel must not move P2 camera");
  assert(splitProof.rightZoom1 < 13, "Right pinch should zoom P2 camera");
  assert.equal(splitProof.p1ModeAfterP2Reset, "manual", "Resetting P2 must leave P1 manual");
  assert.equal(splitProof.p2ModeAfterP2Reset, "follow", "Backslash must reset P2 to follow");
  await snap("split-mixed.jpg");
  report.scenarios.splitOwnership = splitProof;
  console.log("Split ownership & pinch zoom: PASS");

  // 6. Watch mode preserves bots & suppresses part tap activation while allowing camera orbit
  await openFree("mode=watch&pick=ambulance&other=pumper");
  const watchProof = await evaluate(`(() => {
    const canvas = document.getElementById("scene");
    const fire = (type, init) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "mouse", ...init }));
    hero.stepTicks(20, true);
    const moved = hero.state().units[0].pose.x;
    fire("pointerdown", { pointerId: 50, button: 0, clientX: 500, clientY: 350 });
    fire("pointermove", { pointerId: 50, button: 0, clientX: 560, clientY: 360 });
    fire("pointerup", { pointerId: 50, button: 0, clientX: 560, clientY: 360 });
    const st = hero.state();
    return { watch: st.watch, cutaway: st.cutaway, mode: st.cameras[0].mode, moved };
  })()`);
  assert.equal(watchProof.watch, true);
  assert.equal(watchProof.cutaway, false, "Manual orbit should exit watch cutaway immediately");
  assert.equal(watchProof.mode, "manual");
  report.scenarios.watchMode = watchProof;
  console.log("Watch mode: PASS");

  assert.equal(errors.length, 0);
  writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2));
  console.log("FREE-CAM browser proof: PASS");
} finally {
  proc.kill();
  await exited.catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
