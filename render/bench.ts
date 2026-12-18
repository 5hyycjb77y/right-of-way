import type { WebGLRenderer, PerspectiveCamera } from "three";

const q = new URLSearchParams(location.search);
export const bench = q.has("bench");
export const single = bench && q.get("views") === "1";
export const seed = 3;
const duration = Math.max(1, Math.min(120, Number(q.get("bench")) || 60)) * 1000;
const intervals: number[] = [], cpu: number[] = [], simulation: number[] = [], submission: number[] = [];
const draws: number[] = [], triangles: number[] = [];
const costs:number[]=[],pixel=new Uint8Array(4);
const syncCost=q.get("pace")==="cost";
let first = 0, start = 0, last = 0, begin = 0, sim = 0, render = 0, finished = false;
function summary(values: number[]) {
  const a = values.slice().sort((a,b) => a-b);
  const p = (x: number) => +a[Math.max(0, Math.ceil(x*a.length)-1)]!.toFixed(3);
  return { median:p(.5), p95:p(.95), p99:p(.99), worst:p(1) };
}
// Same 20 s dolly on every pass, offset by half a turn for the second view.
export function camera(cam: PerspectiveCamera, i: number, time: number) {
  const a = time * Math.PI / 10 + i * Math.PI;
  cam.position.set(36*Math.sin(a), 10 + 5*Math.cos(a*2), 29*Math.cos(a));
  cam.lookAt(0, 1, 0);
}
export function openFrame(r: WebGLRenderer, now: number) {
  if (!bench || finished) return;
  begin = performance.now();
  r.info.autoReset = false; r.info.reset();
  if (start) intervals.push(now-last);
  last = now;
}
export function ticked() { sim = performance.now(); }
export function drawing() { render = performance.now(); }
export function lit() {
  if (first) return;
  first=performance.now();
  requestAnimationFrame(() => { (window as any).rowFirstPaint = performance.now(); });
}
export function closeFrame(r: WebGLRenderer, meta: unknown = null) {
  if (!bench || finished) return;
  const end = performance.now();
  lit();
  // Separate diagnostic only. Force completion of this frame before timing it
  // to distinguish tiers whose normal presentation is limited by the display.
  if(syncCost) {
    const ctx=r.getContext();
    ctx.readPixels(0,0,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,pixel);
    costs.push(performance.now()-begin);
  }
  if (!start && end-first >= 1000) start = last;
  if (!start) return;
  cpu.push(end-begin); simulation.push(sim-begin); submission.push(end-render);
  draws.push(r.info.render.calls); triangles.push(r.info.render.triangles);
  if (last-start < duration) return;
  finished = true;
  const gl = r.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
  // Allow pending garbage to settle before sampling the heap. DPR is reported
  // alongside dimensions so before/after runs can be compared at the same scale.
  const gc=(window as any).gc;
  if(typeof gc==="function") gc();
  const mem = (performance as any).memory;
  const report = { seed, views:single ? 1 : 2, elapsedMs:last-start, frames:intervals.length,
    firstSubmitMs:first, firstLitProxyMs:(window as any).rowFirstPaint, frameMs:summary(intervals),
    fps:intervals.length*1000/(last-start), hitchesOver50:intervals.filter(v=>v>50).length,
    cpuMs:summary(cpu), simulationMs:summary(simulation), viewAndHudMs:summary(submission),
    syncCostMs:syncCost?summary(costs):undefined,
    calls:summary(draws), triangles:summary(triangles), programs:r.info.programs?.length,
    textures:r.info.memory.textures, geometries:r.info.memory.geometries,
    heapBytes:mem?.usedJSHeapSize ?? null, heapLimit:mem?.jsHeapSizeLimit ?? null,
    gpu:ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    drawingBuffer:[gl.drawingBufferWidth, gl.drawingBufferHeight], dpr:r.getPixelRatio(), meta:typeof meta==="function"?meta():meta };
  (window as any).rowBench = report;
  console.log("ROW_BENCH",JSON.stringify(report));
}
