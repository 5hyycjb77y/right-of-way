// When does a moving straight edge first meet the ground, and on which triangle?
// At one instant the height of an edge over flat triangles is a chain of straight pieces, so its least value is at an end or where the edge crosses a triangle's side: read exactly, no spacing to choose.
// Between instants the edge cannot fall faster than a known speed, so a gap of h buys h / speed ticks of certainty. That is how a thin ridge or a fast pass cannot slip through.
import type { Edge, Ground, P3, Touch } from "./types";
/** Metres. Nearer than this is called a touch. */
export const TOUCH = 1e-6;
export interface Look { /** Least height over the ground, metres. Infinity if none of the edge is over ground. */ low: number; at: P3; triangle: number; /** True if some of the edge is where there is no ground to read. */ bare: boolean }
export function lookAt(g: Ground, a: P3, b: P3): Look {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], out: Look = { low: Infinity, at: [a[0], a[1], a[2]], triangle: -1, bare: false }, P = g.points, T = g.triangles, cover: [number, number][] = [], X0 = Math.min(a[0], b[0]), X1 = Math.max(a[0], b[0]), Z0 = Math.min(a[2], b[2]), Z1 = Math.max(a[2], b[2]);
  for (const t of g.near(X0, Z0, X1, Z1)) {
    // Clip the edge, seen from above, to the triangle; inside it the height difference is one straight line.
    let s0 = 0, s1 = 1; const i = 3 * T[3 * t], j = 3 * T[3 * t + 1], k = 3 * T[3 * t + 2], q = [i, j, k], area = (P[j] - P[i]) * (P[k + 2] - P[i + 2]) - (P[k] - P[i]) * (P[j + 2] - P[i + 2]), sg = Math.sign(area); let gone = false;
    for (let e = 0; e < 3 && !gone; e++) { const m = q[e], n = q[(e + 1) % 3], nx = -(P[n + 2] - P[m + 2]) * sg, nz = (P[n] - P[m]) * sg, L = Math.hypot(nx, nz), f0 = (nx * (a[0] - P[m]) + nz * (a[2] - P[m + 2])) / L, df = (nx * dx + nz * dz) / L; if (Math.abs(df) < 1e-15) { if (f0 < -1e-9) gone = true; } else { const s = -f0 / df; if (df > 0) s0 = Math.max(s0, s - 1e-12); else s1 = Math.min(s1, s + 1e-12); } if (s0 > s1) gone = true; }
    if (gone) continue; cover.push([s0, s1]); const gx = ((P[j + 1] - P[i + 1]) * (P[k + 2] - P[i + 2]) - (P[k + 1] - P[i + 1]) * (P[j + 2] - P[i + 2])) / area, gz = ((P[k + 1] - P[i + 1]) * (P[j] - P[i]) - (P[j + 1] - P[i + 1]) * (P[k] - P[i])) / area;
    for (const s of s0 === s1 ? [s0] : [s0, s1]) { const x = a[0] + dx * s, z = a[2] + dz * s, y = a[1] + dy * s, h = y - (P[i + 1] + gx * (x - P[i]) + gz * (z - P[i + 2])); if (h < out.low - 1e-12 || (h < out.low + 1e-12 && t < out.triangle)) { out.low = Math.min(h, out.low); out.at = [x, y, z]; out.triangle = t; } }
  }
  cover.sort((p, q) => p[0] - q[0]); let to = 0; for (const [p, q] of cover) { if (p > to + 1e-9) break; to = Math.max(to, q); } out.bare = to < 1 - 1e-9; return out;
}
/** The steepest a triangle near a box can be: how much the ground may rise for each metre travelled. */
export function steepest(g: Ground, x0: number, z0: number, x1: number, z1: number): number { let m = 0; const P = g.points, T = g.triangles; for (const t of g.near(x0, z0, x1, z1)) { const [i, j, k] = [3 * T[3 * t], 3 * T[3 * t + 1], 3 * T[3 * t + 2]], A = (P[j] - P[i]) * (P[k + 2] - P[i + 2]) - (P[k] - P[i]) * (P[j + 2] - P[i + 2]); m = Math.max(m, Math.hypot(((P[j + 1] - P[i + 1]) * (P[k + 2] - P[i + 2]) - (P[k + 1] - P[i + 1]) * (P[j + 2] - P[i + 2])) / A, ((P[k + 1] - P[i + 1]) * (P[j] - P[i]) - (P[j + 1] - P[i + 1]) * (P[k] - P[i])) / A)); } return m; }
export interface Motion { id: string; kind: Edge["kind"]; /** The edge at t, 0..1 between two ticks. */ at(t: number): [P3, P3]; /** No point of it travels farther than this in the whole tick, metres. */ reach: number }
export interface Cross { reading: Touch["reading"]; /** 0..1 inside the tick: still clear at `from`, touching at `to`. */ from: number; to: number; at: P3 | null; triangle: number; low: number; bare: boolean; looks: number }
/** Walks one edge through one tick. `want` "touch" finds the first moment it meets the ground, "leave" the first moment it is clear again. */
export function walk(g: Ground, m: Motion, want: "touch" | "leave" = "touch", from = 0, budget = 4000): Cross {
  const [a0, b0] = m.at(0), r = m.reach, s = steepest(g, Math.min(a0[0], b0[0]) - r, Math.min(a0[2], b0[2]) - r, Math.max(a0[0], b0[0]) + r, Math.max(a0[2], b0[2]) + r), fall = r * Math.sqrt(1 + s * s) * (1 + 1e-9) + 1e-15, sign = want === "touch" ? 1 : -1; let t = from, low = Infinity, bare = false, looks = 0, last = from;
  for (;;) { const [a, b] = m.at(t), k = lookAt(g, a, b); looks++; bare ||= k.bare; low = Math.min(low, k.low); const h = want === "touch" ? k.low : k.low === Infinity ? Infinity : -k.low;
    if (want === "touch" ? k.low <= TOUCH : k.low > TOUCH) return { reading: "touch", from: last, to: t, at: k.triangle < 0 ? null : k.at, triangle: k.triangle, low, bare, looks };
    if (t >= 1) return { reading: bare ? "unknown" : "miss", from, to: 1, at: null, triangle: -1, low, bare, looks }; if (looks >= budget) return { reading: "unknown", from: t, to: 1, at: null, triangle: -1, low, bare, looks };
    // Over bare ground there is nothing to be near to, so look again after 5 mm of travel rather than leaping.
    last = t; const step = h === Infinity ? 0.005 / Math.max(fall, 1e-12) : Math.max(sign * k.low / fall, TOUCH / 2 / fall); t = Math.min(1, t + (bare ? Math.min(step, 0.005 / fall) : step)); }
}
