// What the tracks stand on. Two flat strips, rigid, on the ground as it is now: the body comes to rest on the points that carry its weight, and leans as they make it.
// "plumb" is the old way: upright at the ground's height under the middle, whatever the tracks do. It is kept apart and never mixed in.
import { EXCAVATOR as X } from "../earth/src/linkage"; import { flat, lean, pitchOf, place, rollOf } from "./pose"; import type { Base, Dirt, Foot, Gap, Joints, P3, Support } from "./types";
/** The part of a track that lies on the ground: the flat run between the end wheels as drawn, 3.44 m, and a shoe's width. The 4.4 by 2.6 m box XL steers by is the outline of the whole undercarriage, not this. */
export const TRACK = { half: 1.72, inner: 0.75, outer: 1.25 } as const;
/** Sample spacing on a strip, metres. The corners of the source triangles under a track are read as well. */
export const SPACING = 0.086, ROWS = 6;
/** Game limits. Nobody's rating. Radians. */
export const LEAN = { pitch: 20 * Math.PI / 180, roll: 12 * Math.PI / 180 } as const;
/** Assumed weights, tonnes, each at its own middle. Only their ratio matters, and only to where the machine rocks. */
export const WEIGHTS = { tracks: 8, house: 9.5, boom: 2.1, stick: 1.1, bucket: 0.9 } as const;
/** Middle of the weight in the machine's frame. */
export function weightAt(j: Joints): P3 { const a1 = j.boom, a2 = a1 + j.stick, a3 = a2 + j.bucket, [bx, by] = X.boomPivot, sx = bx + X.stickPivot[0] * Math.cos(a1), sy = by + X.stickPivot[0] * Math.sin(a1), kx = sx + X.bucketPivot[0] * Math.cos(a2), ky = sy + X.bucketPivot[0] * Math.sin(a2), W = WEIGHTS, all = W.tracks + W.house + W.boom + W.stick + W.bucket, r = (W.house * -0.75 + W.boom * (bx + sx) / 2 + W.stick * (sx + kx) / 2 + W.bucket * (kx + 0.6 * Math.cos(a3))) / all, y = (W.tracks * 0.45 + W.house * 1.5 + W.boom * (by + sy) / 2 + W.stick * (sy + ky) / 2 + W.bucket * (ky + 0.6 * Math.sin(a3))) / all; return [r * Math.cos(j.yaw), y, -r * Math.sin(j.yaw)]; }

interface Sample { track: "left" | "right"; x: number; z: number }
const STRIPS: Sample[] = (["left", "right"] as const).flatMap(track => Array.from({ length: Math.round(2 * TRACK.half / SPACING) + 1 }, (_, i) => Array.from({ length: ROWS }, (_, k) => ({ track, x: -TRACK.half + i * SPACING, z: (track === "left" ? -1 : 1) * (TRACK.inner + (TRACK.outer - TRACK.inner) * k / (ROWS - 1)) }))).flat());
interface Point { u: number; v: number; h: number; on: string; track: "left" | "right"; at: P3 }
interface Plane { a: number; b: number; c: number; feet: number[] }
const through = (p: readonly Point[]): [number, number, number] | null => { const [A, B, C] = p, x1 = B.u - A.u, y1 = B.v - A.v, z1 = B.h - A.h, x2 = C.u - A.u, y2 = C.v - A.v, z2 = C.h - A.h, d = x1 * y2 - y1 * x2; if (Math.abs(d) < 1e-12) return null; const b = (z1 * y2 - y1 * z2) / d, c = (x1 * z2 - z1 * x2) / d; return [A.h - b * A.u - c * A.v, b, c]; };
const holds = (p: readonly Point[], u: number, v: number) => { const s = (a: Point, b: Point) => (b.u - a.u) * (v - a.v) - (b.v - a.v) * (u - a.u), q = [s(p[0], p[1]), s(p[1], p[2]), s(p[2], p[0])]; return Math.min(...q) >= -1e-12 || Math.max(...q) <= 1e-12; };
/** The lowest plane that no point is above, lowest where the weight is. Swaps one carrying point at a time. */
export function rest(points: readonly Point[], u: number, v: number): Plane | null {
  const far = 1e3, deep = -1e4, fake = (x: number, y: number): Point => ({ u: u + x, v: v + y, h: deep, on: "", track: "left", at: [0, 0, 0] }), all = [...points, fake(far, 0), fake(-far, far), fake(-far, -far)], n = points.length; let on = [n, n + 1, n + 2];
  for (let turn = 0; turn < 400; turn++) {
    const f = through(on.map(i => all[i])); if (!f) return null; let worst = 1e-10, who = -1; for (let i = 0; i < n; i++) { const over = all[i].h - f[0] - f[1] * all[i].u - f[2] * all[i].v; if (over > worst) { worst = over; who = i; } }
    if (who < 0) return on.some(i => i >= n) ? null : { a: f[0], b: f[1], c: f[2], feet: on };
    // Keep the weight inside the three points, and of the ways to do that take the one that lifts the plane most.
    let best: number[] | null = null, top = -Infinity; for (let k = 0; k < 3; k++) { const t = on.map((i, m) => (m === k ? who : i)), p = t.map(i => all[i]); if (!holds(p, u, v)) continue; const g = through(p); if (!g) continue; const h = g[0] + g[1] * u + g[2] * v; if (h > top) { top = h; best = t; } } if (!best) return null; on = best;
  } return null;
}
const gapOf = (g: number[]): Gap => g.length ? { min: Math.min(...g), max: Math.max(...g), mean: g.reduce((s, v) => s + v, 0) / g.length, touching: g.filter(v => v < 0.01).length / g.length } : { min: NaN, max: NaN, mean: NaN, touching: 0 };
/** Points on both strips with the ground under them, for a body standing as `base`. */
function read(d: Dirt, base: Base): { points: Point[]; missing: number } {
  const points: Point[] = []; let missing = 0; for (const s of STRIPS) { const w = place(base, [s.x, 0, s.z]), g = d.at(w[0], -w[2]); if (!g) { missing++; continue; } points.push({ u: w[0] - base.p[0], v: base.p[2] - w[2], h: g.h, on: g.on, track: s.track, at: [w[0], g.h, w[2]] }); }
  // Corners of the source triangles that fall under a track: on bare ground nothing between the samples can stand higher than these.
  const c = base.p, r = 2.2, G = d.ground, seen = new Set<number>(), f = base.r, l = Math.hypot(f[0], f[2]);
  for (const t of G.near(c[0] - r, c[2] - r, c[0] + r, c[2] + r)) for (let k = 0; k < 3; k++) { const i = G.triangles[3 * t + k]; if (seen.has(i)) continue; seen.add(i); const X0 = G.points[3 * i], Z0 = G.points[3 * i + 2], x = X0 - c[0], z = Z0 - c[2], a = (x * f[0] + z * f[2]) / l, b = (z * f[0] - x * f[2]) / l; if (Math.abs(a) > TRACK.half || Math.abs(b) < TRACK.inner || Math.abs(b) > TRACK.outer) continue; const g = d.at(X0, -Z0); if (g && !g.cut) points.push({ u: x, v: -z, h: g.h, on: g.on, track: b < 0 ? "left" : "right", at: [X0, g.h, Z0] }); }
  return { points, missing };
}
const AREA_EACH = (2 * TRACK.half * (TRACK.outer - TRACK.inner) * 2) / STRIPS.length, off = { u: 0, v: 0 };
/** The old way: upright, at the ground's height under the middle. */
export function plumb(d: Dirt, x: number, n: number, heading: number): Support {
  const g = d.at(x, n), base = flat(x, n, g?.h ?? 0, heading), { points, missing } = read(d, base), gaps = (t: string) => gapOf(points.filter(p => p.track === t).map(p => base.p[1] - p.h));
  return { how: "plumb", state: g && !missing ? "resting" : "unknown", base, pitch: 0, roll: 0, feet: [], gaps: { left: gaps("left"), right: gaps("right") }, rock: null, unknown: missing * AREA_EACH, why: g ? "Upright by rule. The tracks may hang or be buried; the gaps say so." : "No ground under the middle." };
}
/** The body at rest on both strips, with its weight where the arm puts it. */
export function fitted(d: Dirt, x: number, n: number, heading: number, joints: Joints): Support {
  const w = weightAt(joints), start = d.at(x, n)?.h ?? 0; let base = flat(x, n, start, heading), plane: Plane | null = null, points: Point[] = [], missing = 0, com = off;
  for (let i = 0; i < 6; i++) { ({ points, missing } = read(d, base)); const c = place(base, w); com = { u: c[0] - x, v: -c[2] - n }; plane = rest(points, com.u, com.v); if (!plane) break; const next: Base = { p: [x, plane.a, -n], r: lean(heading, plane.b, plane.c) }, moved = Math.max(Math.abs(next.p[1] - base.p[1]), ...next.r.map((v, k) => Math.abs(v - base.r[k]))); base = next; if (moved < 1e-9) break; }
  const over = (p: Point) => plane!.a + plane!.b * p.u + plane!.c * p.v - p.h, gaps = (t: string) => gapOf(plane ? points.filter(p => p.track === t).map(over) : []);
  if (!plane) return { how: "fitted", state: "unknown", base, pitch: 0, roll: 0, feet: [], gaps: { left: gaps("left"), right: gaps("right") }, rock: null, unknown: missing * AREA_EACH, why: "Too little known ground to stand on. Shown upright; that is not a finding." };
  const feet = plane.feet.map((i): Foot => ({ id: `${points[i].track}/${points[i].on}`, track: points[i].track, at: points[i].at }));
  return { how: "fitted", state: missing ? "unknown" : "resting", base, pitch: pitchOf(base), roll: rollOf(base), feet, gaps: { left: gaps("left"), right: gaps("right") }, rock: tip(points, points.filter(p => over(p) < 1e-4), com, heading), unknown: missing * AREA_EACH, why: missing ? "Some of a track is over ground nobody has evidence for. If that ground is higher than it looks from here, the lean is wrong." : "Resting on the ground as it is now." };
}
/** How far the weight can move before the machine tips, and what it tips to. Points within a tenth of a millimetre of the plane all carry. */
function tip(points: readonly Point[], on: readonly Point[], com: { u: number; v: number }, heading: number): Support["rock"] {
  const h = hull(on); if (h.length < 3) return null; let margin = Infinity, out = [0, 0]; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b.u - a.u, b.v - a.v), m = ((b.u - a.u) * (com.v - a.v) - (b.v - a.v) * (com.u - a.u)) / l; if (m < margin) { margin = m; out = [(b.v - a.v) / l, -(b.u - a.u) / l]; } }
  const p = rest(points, com.u + out[0] * (Math.max(0, margin) + 1e-3), com.v + out[1] * (Math.max(0, margin) + 1e-3)); if (!p) return { margin: Math.max(0, margin), pitch: NaN, roll: NaN };
  const other: Base = { p: [0, 0, 0], r: lean(heading, p.b, p.c) }; return { margin: Math.max(0, margin), pitch: pitchOf(other), roll: rollOf(other) };
}
function hull(p: readonly Point[]): Point[] { const s = [...p].sort((a, b) => a.u - b.u || a.v - b.v), half = (q: Point[]) => { const o: Point[] = []; for (const c of q) { while (o.length > 1 && (o[o.length - 1].u - o[o.length - 2].u) * (c.v - o[o.length - 2].v) - (o[o.length - 1].v - o[o.length - 2].v) * (c.u - o[o.length - 2].u) <= 1e-15) o.pop(); o.push(c); } o.pop(); return o; }; return s.length < 3 ? [] : [...half(s), ...half(s.reverse())]; }
/** May the tracks go from one stand to the next? Says what stops them. */
export function allowed(from: Support, to: Support): { ok: boolean; why: string; pitch: [before: number, after: number, limit: number]; roll: [before: number, after: number, limit: number] } {
  const pitch: [number, number, number] = [from.pitch, to.pitch, LEAN.pitch], roll: [number, number, number] = [from.roll, to.roll, LEAN.roll], worse = (a: [number, number, number]) => Math.abs(a[1]) > a[2] && Math.abs(a[1]) > Math.abs(a[0]);
  const why = to.state === "unknown" ? "No evidence for the ground under a track." : worse(roll) ? `It would lean ${(Math.abs(to.roll) * 180 / Math.PI).toFixed(0)} degrees sideways. The game stops at ${(LEAN.roll * 180 / Math.PI).toFixed(0)}.` : worse(pitch) ? `It would lean ${(Math.abs(to.pitch) * 180 / Math.PI).toFixed(0)} degrees nose ${to.pitch > 0 ? "up" : "down"}. The game stops at ${(LEAN.pitch * 180 / Math.PI).toFixed(0)}.` : ""; return { ok: !why, why, pitch, roll };
}
