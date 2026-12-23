// Opened ground in world tiles: 1 m tiles as XL has them, 0.2 m blocks inside them, 20 mm cells inside those. Only ground that has been cut is stored. It belongs to the world, so moving the machine can't touch it.
import type { Ground } from "../tooth/types"; import type { Block, Dirt, Opened, PatchBlock } from "./types";
export const PER_M = 50, CELL = 1 / PER_M, SIDE = 10, BLOCK = SIDE / PER_M, AREA = CELL * CELL;
/** Lowering a cell by less than this, against the ground before the stroke, is rounding and not digging. Metres. */
export const LEAST = 1e-5;
/** Half a cell's diagonal: how far the ground under a cell can be from its centre. */
export const HALF_DIAGONAL = CELL * Math.SQRT1_2;
export const cellOf = (v: number) => Math.floor(v * PER_M), centre = (i: number) => (i + 0.5) / PER_M, blockOf = (i: number) => Math.floor(i / SIDE);
const OFF = 1 << 20, WIDE = 1 << 21; export const keyOf = (bx: number, bn: number) => (bx + OFF) * WIDE + (bn + OFF);
/** The world tile a cell belongs to. A cell belongs to one tile and one only. */
export const tileOf = (i: number) => Math.floor(i / PER_M);
/** XL's own number for a tile, or null outside its 50 by 62. */
export const xlTile = (tx: number, tn: number): number | null => (tx >= -25 && tx < 25 && tn >= -13 && tn < 49 ? tx + 25 + 50 * (tn + 13) : null);
export const nothing: Opened = Object.freeze({ revision: 1, blocks: new Map() });

/** The source surface under one block, worked out once a ground. */
export interface Lay { readonly h: Float64Array; /** Triangle under each centre, -1 where some of the cell has no evidence. */ readonly triangle: Int32Array; /** How far the surface can be from its height at a cell's centre, inside the cell. */ readonly tilt: number; readonly top: number }
const lays = new WeakMap<Ground, Map<number, Lay>>();
export function layOf(g: Ground, bx: number, bn: number): Lay {
  let m = lays.get(g); if (!m) lays.set(g, m = new Map()); const key = keyOf(bx, bn), known = m.get(key); if (known) return known;
  const h = new Float64Array(SIDE * SIDE), triangle = new Int32Array(SIDE * SIDE), corner = new Uint8Array((SIDE + 1) ** 2), P = g.points, T = g.triangles; let steep = 0, top = -Infinity;
  for (let i = 0; i <= SIDE; i++) for (let k = 0; k <= SIDE; k++) corner[i * (SIDE + 1) + k] = g.at((bx * SIDE + i) / PER_M, -(bn * SIDE + k) / PER_M) ? 1 : 0;
  for (const t of g.near(bx * BLOCK, -(bn + 1) * BLOCK, (bx + 1) * BLOCK, -bn * BLOCK)) { const [i, j, k] = [3 * T[3 * t], 3 * T[3 * t + 1], 3 * T[3 * t + 2]], A = (P[j] - P[i]) * (P[k + 2] - P[i + 2]) - (P[k] - P[i]) * (P[j + 2] - P[i + 2]); steep = Math.max(steep, Math.hypot(((P[j + 1] - P[i + 1]) * (P[k + 2] - P[i + 2]) - (P[k + 1] - P[i + 1]) * (P[j + 2] - P[i + 2])) / A, ((P[k + 1] - P[i + 1]) * (P[j] - P[i]) - (P[j + 1] - P[i + 1]) * (P[k] - P[i])) / A)); }
  for (let i = 0; i < SIDE; i++) for (let k = 0; k < SIDE; k++) { const q = i * SIDE + k, c = i * (SIDE + 1) + k, whole = corner[c] && corner[c + 1] && corner[c + SIDE + 1] && corner[c + SIDE + 2], a = whole ? g.at(centre(bx * SIDE + i), -centre(bn * SIDE + k)) : null; h[q] = a ? a.y : NaN; triangle[q] = a ? a.triangle : -1; if (a && a.y > top) top = a.y; }
  const lay = { h, triangle, tilt: steep * HALF_DIAGONAL, top: top + steep * HALF_DIAGONAL }; m.set(key, lay); return lay;
}
export const makeBlock = (bx: number, bn: number, from?: Block): Block => ({ bx, bn, floor: from ? from.floor.slice() : new Float32Array(SIDE * SIDE).fill(NaN), low: from ? from.low.slice() : new Float32Array(SIDE * SIDE).fill(NaN), high: from ? from.high.slice() : new Float32Array(SIDE * SIDE).fill(NaN) });
/** Ground as it is now: the cut floor where there is one, the source surface where there isn't. */
export function dirtOf(ground: Ground, opened: Opened): Dirt {
  return { ground, at(x, n) { const i = cellOf(x), k = cellOf(n), b = opened.blocks.get(keyOf(blockOf(i), blockOf(k))); if (b) { const f = b.floor[(i - b.bx * SIDE) * SIDE + (k - b.bn * SIDE)]; if (f === f) return { h: f, on: `cell ${i},${k}`, cut: true }; } const g = ground.at(x, -n); return g ? { h: g.y, on: ground.faces[g.triangle], cut: false } : null; } };
}
/** Applies a patch to a copy. The blocks it doesn't touch are shared, the ones it does are new. */
export function applied(o: Opened, patch: readonly PatchBlock[], revision: number): Opened {
  const blocks = new Map(o.blocks); for (const p of patch) { const key = keyOf(p.bx, p.bn), b = makeBlock(p.bx, p.bn, blocks.get(key)); p.cells.forEach((q, i) => { b.floor[q] = p.floor[i] ?? NaN; b.low[q] = p.low[i]; b.high[q] = p.high[i] ?? NaN; }); blocks.set(key, b); } return Object.freeze({ revision, blocks });
}
/** Bank measure of all that has gone from the source surface: what the cells say, and what it must lie between. */
export function gone(g: Ground, o: Opened): { volume: number; low: number; high: number; area: number; cells: number } {
  let volume = 0, low = 0, high = 0, cells = 0; for (const b of o.blocks.values()) { const l = layOf(g, b.bx, b.bn); for (let q = 0; q < SIDE * SIDE; q++) { const f = b.floor[q]; if (b.low[q] !== b.low[q]) continue; if (f === f) { volume += l.h[q] - f; cells++; } if (b.high[q] === b.high[q]) low += Math.max(0, l.h[q] - l.tilt - b.high[q]); high += Math.max(0, l.h[q] + l.tilt - b.low[q]); } } return { volume: volume * AREA, low: low * AREA, high: high * AREA, area: cells * AREA, cells };
}
