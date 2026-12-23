// What the steel sweeps out of the ground, on a fine grid over the marked strip.
// A cell goes down to the lowest steel that has been straight above or in it: five teeth 62 mm wide, then the cutting edge and the shell behind them, 0.9 m wide. The soil over the steel counts as taken; a height grid can't hold an overhang.
// Nothing here says what soil does when it breaks: no caving, no heave, no swell.
import { EXCAVATOR as X } from "../earth/src/linkage"; import { LIP, LIP_HALF, SHELL, TEETH, TOOTH_HALF, between, bucketAt, reachOf } from "./arm"; import { EXPERIMENTAL_DEPTH, STRIP, fromStrip } from "./site"; import type { Ground, Joints, Opened } from "./types";
type P2 = readonly [number, number];
/** Bucket-frame steel seen side on: the shell from mouth to cutting edge, and a tooth from its tip to its root on the shell. */
export const CHAIN: readonly P2[] = [...SHELL, LIP], TOOTH: readonly P2[] = [X.tooth, [1.088, 0.075]];
/** Longest slide between two looks, metres. */
export const STEP = 0.005; /** Slices of the side-on outline, metres. Each keeps the lowest steel in it, so a wide slice digs too deep: 5 mm made the volume 0.4 % too large. */ export const BIN_SIZE = 0.002;
/** Lowering a cell by less than this is rounding, not digging. Metres. */
export const LEAST = 1e-5;
export const makeOpened = (cell: number = STRIP.cell): Opened => { const nu = Math.round((STRIP.u1 - STRIP.u0) / cell), nw = Math.round((STRIP.w1 - STRIP.w0) / cell); return { u0: STRIP.u0, w0: STRIP.w0, cell, nu, nw, floor: new Float32Array(nu * nw).fill(NaN), version: 0 }; };
const lays = new WeakMap<Ground, Map<string, Float32Array>>();
/** The ground as it lay at every cell centre, NaN where there is none. Worked out once a ground: don't write on it. */
export function layOf(g: Ground, o: Opened): Float32Array { const of = lays.get(g) ?? new Map<string, Float32Array>(), key = [o.u0, o.w0, o.cell, o.nu, o.nw].join(); lays.set(g, of); const known = of.get(key); if (known) return known; const out = new Float32Array(o.nu * o.nw); for (let i = 0; i < o.nu; i++) for (let k = 0; k < o.nw; k++) out[i * o.nw + k] = g.at(...fromStrip(o.u0 + (i + 0.5) * o.cell, o.w0 + (k + 0.5) * o.cell))?.y ?? NaN; of.set(key, out); return out; }
/** Lowest height of a side-on chain in each bin of forward distance. Every segment fills every bin it passes, at its own lowest there. */
function shadow(chain: readonly P2[], r0: number, y0: number, c: number, s: number, from: number, low: Float64Array, BIN: number): void {
  low.fill(Infinity); for (let i = 0; i + 1 < chain.length; i++) { const p = chain[i], q = chain[i + 1]; let a = r0 + p[0] * c - p[1] * s, b = r0 + q[0] * c - q[1] * s, ya = y0 + p[0] * s + p[1] * c, yb = y0 + q[0] * s + q[1] * c; if (a > b) { [a, b] = [b, a]; [ya, yb] = [yb, ya]; } const k = b - a > 1e-12 ? (yb - ya) / (b - a) : 0;
    for (let n = Math.max(0, Math.floor((a - from) / BIN)); n <= Math.min(low.length - 1, Math.floor((b - from) / BIN)); n++) { const u = Math.max(a, from + n * BIN), v = Math.min(b, from + (n + 1) * BIN), h = k ? Math.min(ya + k * (u - a), ya + k * (v - a)) : Math.min(ya, yb); if (h < low[n]) low[n] = h; } } }
const SPAN = 2.8;
/** Lowers `work` along one tick. `deep` keeps the steel's own depth where a limit held the floor up. Returns how much of the strip changed and whether steel went under ground outside it. */
export function sweep(work: Opened, lay: Float32Array, deep: Float32Array, g: Ground, stand: { y: number }, a: Joints, b: Joints, limit = EXPERIMENTAL_DEPTH, step = STEP, BIN = BIN_SIZE): { cells: number; outside: boolean } {
  const reach = reachOf(a, b), n = Math.max(1, Math.ceil(reach / step)); const BINS = Math.round(SPAN / BIN), shell = new Float64Array(BINS), tooth = new Float64Array(BINS); let cells = 0, outside = false; const { cell, nu, nw, u0, w0, floor } = work;
  for (let t = 1; t <= n; t++) {
    const j = between(a, b, t / n), k = bucketAt(j, stand), c = Math.cos(k.angle), s = Math.sin(k.angle), cy = Math.cos(j.yaw), sy = Math.sin(j.yaw), cp = Math.cos(k.plane), sp = Math.sin(k.plane), r0 = k.pin[0] * cp - k.pin[2] * sp, y0 = k.pin[1], from = r0 - BINS * BIN / 2;
    let lowest = Infinity; for (const p of CHAIN) lowest = Math.min(lowest, y0 + p[0] * s + p[1] * c); lowest = Math.min(lowest, y0 + X.tooth[0] * s + X.tooth[1] * c); if (lowest > 1) continue;
    shadow(CHAIN, r0, y0, c, s, from, shell, BIN); shadow(TOOTH, r0, y0, c, s, from, tooth, BIN); let ra = Infinity, rb = -Infinity; for (let i = 0; i < BINS; i++) if (shell[i] < 1 || tooth[i] < 1) { ra = Math.min(ra, i); rb = Math.max(rb, i); } if (ra > rb) continue;
    const R0 = from + ra * BIN, R1 = from + (rb + 1) * BIN; let uu0 = Infinity, uu1 = -Infinity, ww0 = Infinity, ww1 = -Infinity; for (const r of [R0, R1]) for (const z of [-LIP_HALF, LIP_HALF]) { const u = r * cy + z * sy, w = -r * sy + z * cy; uu0 = Math.min(uu0, u); uu1 = Math.max(uu1, u); ww0 = Math.min(ww0, w); ww1 = Math.max(ww1, w); const y = Math.min(shell[r === R0 ? ra : rb], tooth[r === R0 ? ra : rb]); if (u < u0 || u > u0 + nu * cell || w < w0 || w > w0 + nw * cell) { const h = g.at(...fromStrip(u, w)); if (h && y < h.y - 0.005) outside = true; } }
    for (let i = Math.max(0, Math.floor((uu0 - u0) / cell)); i <= Math.min(nu - 1, Math.floor((uu1 - u0) / cell)); i++) for (let q = Math.max(0, Math.floor((ww0 - w0) / cell)); q <= Math.min(nw - 1, Math.floor((ww1 - w0) / cell)); q++) {
      const u = u0 + (i + 0.5) * cell, w = w0 + (q + 0.5) * cell, z = u * sy + w * cy; if (Math.abs(z) > LIP_HALF) continue; const bin = Math.floor((u * cy - w * sy - from) / BIN); if (bin < 0 || bin >= BINS) continue; let y = shell[bin]; if (tooth[bin] < y) for (const m of TEETH) if (Math.abs(z - m) <= TOOTH_HALF) { y = tooth[bin]; break; }
      const m = i * nw + q, now = floor[m], was = now === now ? now : lay[m]; if (!(y < was - LEAST)) continue; if (y < (deep[m] === deep[m] ? deep[m] : Infinity)) deep[m] = y; const f = Math.max(y, lay[m] - limit); if (f < was - LEAST) { floor[m] = f; cells++; } }
  } if (cells) work.version++; return { cells, outside };
}
