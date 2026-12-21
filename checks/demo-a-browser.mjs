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
    await call("Page.addScriptToEvaluateOnNewDocument",{source:`
      window.__probe={starts:[],speech:0};
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        const b=this.buffer,clip=document.querySelector("[data-clip]")?.dataset.clip;
        if(b&&!this.loop&&clip){
          const a=b.getChannelData(0);let peak=0;
          for(let j=0;j<a.length;j+=16)peak=Math.max(peak,Math.abs(a[j]));
          window.__probe.starts.push({clip,d:b.duration,peak,ctx:this.context.state});
        }
        return start.apply(this,args);
      };
      if(window.speechSynthesis)speechSynthesis.speak=()=>{window.__probe.speech++};
    `});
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


  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.slice(-1).toLowerCase()});
  await openFree("?intro=0&map=works&mode=solo&shift=prix&bell=1&pick=reach&items=1");
  await pause(1600);await key("KeyW");await pause(4300);await key("KeyQ");await key("KeyQ",false);await pause(1600);
  const proof=await evaluate("({...window.__probe,bank:document.getElementById('row-voice-bank')?.textContent.length,ui:document.body.innerText.slice(0,210)})");
  console.log(proof);await snap("first-bell.jpg");assert.deepEqual(errors,[]);
  await openFree("?intro=0&map=works&shift=free&mode=solo&pick=pumper&other=flatbed");
  await pause(1600);
  const read=()=>evaluate("document.querySelector('.readout')?.textContent");
  await key("KeyA");await pause(1800);const left=await read();await key("KeyA",false);
  await key("KeyD");await pause(2800);const right=await read();await key("KeyD",false);
  await key("KeyS");await pause(1100);const reverse=await read();
  console.log({left,right,reverse});await snap("reverse.jpg");assert.deepEqual(errors,[]);
  assert.match(left,/L [\d.]+°/);assert.equal(right,left.replace("L ","R "));assert.match(reverse,/REV/);
  assert.equal(proof.speech,0);assert(proof.starts.some(v=>v.peak>0&&v.ctx==="running"));
}finally{proc.kill();await exited.catch(()=>{})}
