// What the bucket's steel takes out of the ground between two ticks, with the machine leaning any way it likes.
// The bucket is one outline carried straight across its width. Seen from above, however it leans, that is still an outline carried along a straight line, so its underside is one table: height against distance across that line.
// Three tables are kept. `mid` is the steel at a cell's centre and is what the ground becomes. `out` is the lowest the steel can be anywhere in or next to the cell, also between looks. `sure` is the highest it can be if it covers the whole cell.
// Soil over the steel counts as taken; a height grid can't hold an overhang. Nothing here says what soil does when it breaks.
import { EXCAVATOR as X } from "../earth/src/linkage"; import { LIP, LIP_HALF, SHELL, TEETH, TOOTH_HALF } from "../tooth/arm"; import type { Ground } from "../tooth/types";
import { BLOCK, HALF_DIAGONAL, LEAST, PER_M, SIDE, blockOf, centre, keyOf, layOf, makeBlock, type Lay } from "./dirt"; import { bucketOf, motionOf } from "./pose"; import type { Block, Limit, Opened, P3, Part, Stance } from "./types";
type P2 = readonly [number, number];
/** Side on, bucket frame: mouth round to the cutting edge. And a tooth, tip to root. */
export const CHAIN: readonly P2[] = [...SHELL, LIP], TOOTH: readonly P2[] = [X.tooth, [1.088, 0.075]];
/** Longest slide between two looks, metres, and the width of a table column. */
export const STEP = 0.005, BIN = 0.002;
const COLS = 1000, N = SIDE * SIDE;
/** One block this stroke has reached. */
export interface Own { readonly block: Block; readonly lay: Lay; /** Lowest the steel can have been here in this stroke. */ readonly reach: Float32Array; /** Highest it can have been over the whole cell. */ readonly sure: Float32Array; /** Where the steel's own middle went, kept when a limit held the ground up. */ readonly deep: Float32Array; readonly limit: Float64Array; readonly limitTilt: number; /** The host's block, if an earlier cut opened it. */ readonly was: Block | undefined; changed: boolean }
/** A stroke's private copy. The host's ground is read and never written. */
export interface Work { readonly ground: Ground; readonly base: Opened; readonly limit: Limit; readonly own: Map<number, Own>; /** Cells the steel reached where there is no evidence, and where the limit is silent. */ readonly noGround: Set<string>; readonly noTarget: Set<string> }
export const makeWork = (ground: Ground, base: Opened, limit: Limit): Work => ({ ground, base, limit, own: new Map(), noGround: new Set(), noTarget: new Set() });
function own(w: Work, bx: number, bn: number): Own {
  const key = keyOf(bx, bn), known = w.own.get(key); if (known) return known; const lay = layOf(w.ground, bx, bn), limit = new Float64Array(N); let slope = 0;
  for (let i = 0; i < SIDE; i++) for (let k = 0; k < SIDE; k++) { const q = i * SIDE + k; limit[q] = lay.h[q] === lay.h[q] ? w.limit.floor(centre(bx * SIDE + i), centre(bn * SIDE + k), lay.h[q]) ?? NaN : NaN; }
  for (let i = 0; i < SIDE; i++) for (let k = 0; k < SIDE; k++) { const q = i * SIDE + k, a = i ? limit[q] - limit[q - SIDE] : 0, b = k ? limit[q] - limit[q - 1] : 0, s = Math.hypot(a, b); if (s > slope) slope = s; }
  const o: Own = { block: makeBlock(bx, bn, w.base.blocks.get(key)), lay, reach: new Float32Array(N).fill(NaN), sure: new Float32Array(N).fill(NaN), deep: new Float32Array(N).fill(NaN), limit, limitTilt: slope * PER_M * HALF_DIAGONAL, was: w.base.blocks.get(key), changed: false }; w.own.set(key, o); return o;
}

interface Table { a0: number; cols: number; mid: Float64Array; from: Float64Array; end: Uint8Array; out: Float64Array; sure: Float64Array; b0: number; b1: number; low: number; high: number }
const table = (): Table => ({ a0: 0, cols: 0, mid: new Float64Array(COLS), from: new Float64Array(COLS), end: new Uint8Array(COLS), out: new Float64Array(COLS), sure: new Float64Array(COLS), b0: 0, b1: 0, low: 0, high: 0 });
const shell = table(), tooth = table(), raw = new Float64Array(COLS), full = new Float64Array(COLS), part = new Float64Array(COLS), queue = new Int32Array(COLS), pa = new Float64Array(16), ph = new Float64Array(16), pb = new Float64Array(16), py = new Float64Array(16);
/** Running least (sign 1) or greatest (sign -1) of `v` over `r` columns either way. */
function spread(v: Float64Array, n: number, r: number, sign: 1 | -1, to: Float64Array): void { let head = 0, tail = 0; for (let i = 0; i < n + r; i++) { if (i < n) { const x = sign * v[i]; while (tail > head && sign * v[queue[tail - 1]] >= x) tail--; queue[tail++] = i; } const at = i - r; if (at >= 0) { while (queue[head] < at - r) head++; to[at] = v[queue[head]]; } } }
/** Fills one table from points already turned into (across, height at the middle line, along). `pad` columns are left either side. */
function fill(T: Table, count: number, pad: number, rOut: number, rSure: number, last: number): void {
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, low = Infinity, high = -Infinity; for (let i = 0; i < count; i++) { a0 = Math.min(a0, pa[i]); a1 = Math.max(a1, pa[i]); b0 = Math.min(b0, pb[i]); b1 = Math.max(b1, pb[i]); low = Math.min(low, ph[i]); high = Math.max(high, ph[i]); }
  const start = a0 - pad * BIN, cols = Math.min(COLS - pad - 1, Math.ceil((a1 - start) / BIN) + pad); T.a0 = start; T.cols = cols; T.b0 = b0; T.b1 = b1; T.low = low; T.high = high;
  for (let i = 0; i < cols; i++) { T.mid[i] = Infinity; raw[i] = Infinity; full[i] = Infinity; part[i] = -Infinity; }
  for (let i = 0; i + 1 < count; i++) {
    let x0 = pa[i], x1 = pa[i + 1], h0 = ph[i], h1 = ph[i + 1], f0 = pb[i], f1 = pb[i + 1]; if (x0 > x1) { [x0, x1] = [x1, x0]; [h0, h1] = [h1, h0]; [f0, f1] = [f1, f0]; } const wide = x1 - x0, g = wide > 1e-12 ? (h1 - h0) / wide : 0, e = wide > 1e-12 ? (f1 - f0) / wide : 0, c0 = Math.max(0, Math.floor((x0 - start) / BIN)), c1 = Math.min(cols - 1, Math.floor((x1 - start) / BIN));
    for (let c = c0; c <= c1; c++) {
      const l = start + c * BIN, u = l + BIN, p = Math.max(l, x0), q = Math.min(u, x1), hp = g ? h0 + g * (p - x0) : Math.min(h0, h1), hq = g ? h0 + g * (q - x0) : Math.max(h0, h1), lo = Math.min(hp, hq), hi = Math.max(hp, hq), m = l + BIN / 2; if (lo < raw[c]) raw[c] = lo;
      if (m >= x0 && m < x1) { const h = h0 + g * (m - x0); if (h < T.mid[c]) { T.mid[c] = h; T.from[c] = f0 + e * (m - x0); T.end[c] = i === last ? 1 : 0; } }
      if (x0 <= l && x1 >= u) { if (hi < full[c]) full[c] = hi; } else if (hi > part[c]) part[c] = hi;
    }
  }
  // A column no single piece covers is still covered if the outline goes on past both its sides.
  for (let c = 0; c < cols; c++) { const l = start + c * BIN; if (full[c] === Infinity && part[c] > -Infinity && l >= a0 && l + BIN <= a1) full[c] = part[c]; }
  spread(raw, cols, rOut, 1, T.out); spread(full, cols, rSure, -1, T.sure);
}
export interface Swept { /** Cells lowered. */ cells: number; looks: number; /** First look at which each part took ground from the floor of an earlier cut, as shares of the tick. */ took: Map<Part, { from: number; to: number; at: P3 }>; /** Lowest a tooth went under the ground as it was when it got there. */ depth: number; deepest: P3 | null }
/** Highest corner of the source surface near the machine: above it there is nothing to meet. */
function topNear(g: Ground, x: number, z: number, r: number): number { let m = -Infinity; for (const t of g.near(x - r, z - r, x + r, z + r)) for (let k = 0; k < 3; k++) m = Math.max(m, g.points[3 * g.triangles[3 * t + k] + 1]); return m; }
/** Lowers the stroke's own copy along one tick. */
export function sweep(w: Work, a: Stance, b: Stance, step = STEP): Swept {
  const m = motionOf(a, b), n = Math.max(1, Math.ceil(m.reach / step)), slack = m.reach / n / 2, rho = HALF_DIAGONAL + slack, rOut = Math.ceil(rho / BIN), rSure = Math.ceil(HALF_DIAGONAL / BIN), pad = rOut + 1, out: Swept = { cells: 0, looks: 0, took: new Map(), depth: 0, deepest: null }, start = bucketOf(a).pin, top = topNear(w.ground, start[0], start[2], 1.6 + m.reach);
  for (let t = 0; t <= n; t++) {
    const k = bucketOf(m.at(t / n)), zl = Math.hypot(k.z[0], k.z[2]), wx = k.z[0] / zl, wz = k.z[2] / zl, ax = wz, az = -wx, B = k.z[1] / zl, aB = Math.abs(B), half = LIP_HALF * zl, drop = Math.abs(k.z[1]) * LIP_HALF;
    const project = (pts: readonly P2[]) => { let low = Infinity; for (let i = 0; i < pts.length; i++) { const [p, q] = pts[i], vx = k.p[0] * p + k.q[0] * q, vy = k.p[1] * p + k.q[1] * q, vz = k.p[2] * p + k.q[2] * q, along = vx * wx + vz * wz; pa[i] = vx * ax + vz * az; pb[i] = along; py[i] = vy; ph[i] = vy - B * along; if (vy < low) low = vy; } return low; };
    const lowTooth = project(TOOTH), y0 = k.pin[1]; let lowest = lowTooth; for (const [p, q] of CHAIN) lowest = Math.min(lowest, k.p[1] * p + k.q[1] * q); if (y0 + lowest - drop - slack > top) continue; out.looks++;
    fill(tooth, TOOTH.length, pad, rOut, rSure, -1); project(CHAIN); fill(shell, CHAIN.length, pad, rOut, rSure, CHAIN.length - 2); 
    // Top of the side plate at one column: the outline's own upper edge, mouth line and all.
    const plateTop = (al: number) => { let y = -Infinity; for (let i = 0, j = CHAIN.length - 1; i < CHAIN.length; j = i++) { const u = pa[i], v = pa[j]; if ((al < u) === (al < v)) continue; y = Math.max(y, py[i] + (py[j] - py[i]) * (al - u) / (v - u)); } return y; };
    // Along the width the outline slides sideways as it rises when the machine leans; `over` is the most it can.
    const over = Math.max(Math.abs(shell.b0), Math.abs(shell.b1), Math.abs(tooth.b0), Math.abs(tooth.b1)), far = half + over + rho; let A0 = Infinity, A1 = -Infinity;
    for (const T of [shell, tooth]) for (let c = 0; c < T.cols; c++) if (y0 + T.out[c] - aB * far - slack < top) { const l = T.a0 + c * BIN; if (l < A0) A0 = l; if (l + BIN > A1) A1 = l + BIN; } if (A0 > A1) continue;
    // Side plates: where the bucket leans, the lower one hangs out past the floor.
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const al of [A0, A1]) for (const be of [-far, far]) { const x = k.pin[0] + al * ax + be * wx, z = k.pin[2] + al * az + be * wz; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const i0 = Math.floor(x0 * PER_M), i1 = Math.floor(x1 * PER_M), k0 = Math.floor(-z1 * PER_M), k1 = Math.floor(-z0 * PER_M), plate = Math.sign(B) * -1, plateY = plate * k.z[1] * LIP_HALF;
    for (let bx = blockOf(i0); bx <= blockOf(i1); bx++) for (let bn = blockOf(k0); bn <= blockOf(k1); bn++) {
      const mx = (bx + 0.5) * BLOCK - k.pin[0], mz = -(bn + 0.5) * BLOCK - k.pin[2], ma = mx * ax + mz * az, mb = mx * wx + mz * wz, r = BLOCK * Math.SQRT1_2; if (ma < A0 - r || ma > A1 + r || Math.abs(mb) > far + r) continue; let o: Own | null = null;
      for (let i = Math.max(i0, bx * SIDE); i <= Math.min(i1, bx * SIDE + SIDE - 1); i++) for (let j = Math.max(k0, bn * SIDE); j <= Math.min(k1, bn * SIDE + SIDE - 1); j++) {
        const dx = centre(i) - k.pin[0], dz = -centre(j) - k.pin[2], al = dx * ax + dz * az; if (al < A0 || al >= A1) continue; const be = dx * wx + dz * wz; if (be > far || be < -far) continue; const lift = y0 + B * be;
        // The least it can be.
        let lo = Infinity; const c = Math.floor((al - shell.a0) / BIN), inShell = c >= 0 && c < shell.cols; if (inShell && shell.out[c] < Infinity) { if (be >= shell.b0 - half - rho && be <= shell.b1 + half + rho) lo = lift + shell.out[c] - aB * rho - slack; if (aB > 1e-12) lo = Math.max(lo, y0 + shell.low - aB * (half + over) - slack); }
        const d = Math.floor((al - tooth.a0) / BIN), inTooth = d >= 0 && d < tooth.cols; if (inTooth && tooth.out[d] < Infinity) for (const z of TEETH) if (be >= tooth.b0 + (z - TOOTH_HALF) * zl - rho && be <= tooth.b1 + (z + TOOTH_HALF) * zl + rho) { lo = Math.min(lo, lift + tooth.out[d] - aB * rho - slack); break; }
        if (lo >= top) continue; o ??= own(w, bx, bn); const q = (i - bx * SIDE) * SIDE + (j - bn * SIDE), lay = o.lay.h[q]; if (lay !== lay) { if (lo < top) w.noGround.add(`${i},${j}`); continue; } const f = o.block.floor[q], h = o.block.high[q], roof = h === h ? h : lay + o.lay.tilt; if (lo >= roof) continue;
        const L = o.limit[q]; if (L !== L) { w.noTarget.add(`${i},${j}`); continue; } const lowNow = Math.max(lo, L - o.limitTilt); if (!(o.reach[q] <= lowNow)) { o.reach[q] = lowNow - 1e-7; o.changed = true; }
        // The steel at the cell's centre.
        let y = Infinity, who: Part = "shell"; if (inShell && shell.mid[c] < Infinity && Math.abs(be - shell.from[c]) <= half) { y = lift + shell.mid[c]; who = shell.end[c] ? "lip" : "shell"; } else if (inShell && plate && aB > 1e-9 && shell.mid[c] < Infinity && plate * (be - shell.from[c]) > half) { const up = (plate * half - be) / B; if (up <= plateTop(al)) { y = y0 + up + plateY; who = "shell"; } }
        if (inTooth && tooth.mid[d] < Infinity) for (let v = 0; v < TEETH.length; v++) if (Math.abs(be - tooth.from[d] - TEETH[v] * zl) <= TOOTH_HALF * zl) { const h2 = lift + tooth.mid[d]; if (h2 < y) { y = h2; who = `tooth-${v + 1}` as Part; } break; }
        const now = f === f ? f : lay, e = o.was ? o.was.floor[q] : NaN, before = e === e ? e : lay; if (y < now && y < before - LEAST) { if (!(o.deep[q] <= y)) o.deep[q] = y; const to = Math.max(y, L); if (now - y > out.depth && who !== "shell") { out.depth = now - y; out.deepest = [centre(i), y, -centre(j)]; } if (to < now && to < before - LEAST) { o.block.floor[q] = to; o.changed = true; out.cells++; if (e === e && !out.took.has(who)) out.took.set(who, { from: Math.max(0, t - 1) / n, to: t / n, at: [centre(i), now, -centre(j)] }); } }
        // The most it can be, where one whole cell is under it.
        let hi = Infinity; if (inShell && shell.sure[c] < Infinity && be >= shell.b1 - half + rho && be <= shell.b0 + half - rho) hi = lift + shell.sure[c] + aB * HALF_DIAGONAL; if (inTooth && tooth.sure[d] < Infinity) for (const z of TEETH) if (be >= tooth.b1 + (z - TOOTH_HALF) * zl + HALF_DIAGONAL && be <= tooth.b0 + (z + TOOTH_HALF) * zl - HALF_DIAGONAL) { hi = Math.min(hi, lift + tooth.sure[d] + aB * HALF_DIAGONAL); break; }
        if (hi < Infinity) { const s = Math.max(hi, L + o.limitTilt); if (!(o.sure[q] <= s)) { o.sure[q] = s + 1e-7; o.changed = true; } }
      }
    }
  } return out;
}
