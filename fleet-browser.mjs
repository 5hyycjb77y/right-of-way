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
    const url = pathToFileURL(html).href + query;
    await call("Page.navigate", { url });
    await loaded;
    for (let k = 0; k < 120; k++) {
      if (errors.length) throw Error("Page error on " + query + ": " + errors.join(" | "));
      const ready = await evaluate("document.readyState==='complete'");
      if (ready) return;
      await pause(120);
    }
    throw Error("Timed out loading " + query + ": " + await evaluate("document.querySelector('#load')?.textContent"));
  };


await openFree("");

await snap("fleet.jpg");
for(const id of args.slice(1).map(Number)){
 const url=await evaluate("document.querySelectorAll('a')["+id+"].href");
 await call("Page.navigate",{url});await pause(3050);
 const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
 const scene=await evaluate("document.body.innerText.slice(-150)");
 console.log(id,scene);
 await evaluate("document.querySelector('#drive .go')?.click()");
 if(id<=3){
  await key('KeyW');await key('ArrowUp');await pause(2400);await key('KeyA');await key('ArrowRight');await pause(360);
  for(const code of ['KeyA','ArrowRight','ArrowUp','KeyW'])await key(code,false);
 }
 await snap("mode"+id+".jpg");assert.deepEqual(errors,[]);if(id!==Number(args.at(-1)))await openFree("");
}
}finally{proc.kill();await exited.catch(()=>{})}
