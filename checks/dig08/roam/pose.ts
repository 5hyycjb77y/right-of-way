// The whole machine as rigid bodies: tracks that can lean any way, a house that turns on them, and three links. Every point goes through the same chain, so nothing leans by itself.
import { EXCAVATOR as X } from "../earth/src/linkage"; import { LINES, reachOf as jointReach } from "../tooth/arm"; import type { Base, Joints, P3, Stance, Turn3 } from "./types";
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: P3): P3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
/** Machine point to world, or a direction if `at` is left out. */
export const turn = (r: Turn3, v: P3): P3 => [r[0] * v[0] + r[3] * v[1] + r[6] * v[2], r[1] * v[0] + r[4] * v[1] + r[7] * v[2], r[2] * v[0] + r[5] * v[1] + r[8] * v[2]];
export const place = (b: Base, v: P3): P3 => { const q = turn(b.r, v); return [b.p[0] + q[0], b.p[1] + q[1], b.p[2] + q[2]]; };
/** World to machine. */
export const back = (b: Base, w: P3): P3 => { const d: P3 = [w[0] - b.p[0], w[1] - b.p[1], w[2] - b.p[2]], r = b.r; return [r[0] * d[0] + r[1] * d[1] + r[2] * d[2], r[3] * d[0] + r[4] * d[1] + r[5] * d[2], r[6] * d[0] + r[7] * d[1] + r[8] * d[2]]; };
/** Standing on a plane that rises gx for each metre of x and gn for each metre of n. The nose points along the heading as seen from above. */
export function lean(heading: number, gx: number, gn: number): Turn3 { const c = Math.cos(heading), s = Math.sin(heading), f = unit([c, gx * c + gn * s, -s]), u = unit([-gx, 1, gn]), r = cross(f, u); return [...f, ...u, ...r]; }
export const flat = (x: number, n: number, h: number, heading: number): Base => ({ p: [x, h, -n], r: lean(heading, 0, 0) });
export const headingOf = (b: Base) => Math.atan2(-b.r[2], b.r[0]);
/** Nose up and right side down, radians. */
export const pitchOf = (b: Base) => Math.asin(Math.max(-1, Math.min(1, b.r[1]))), rollOf = (b: Base) => Math.asin(Math.max(-1, Math.min(1, -b.r[7])));
/** Off square, or a mirror: 0 for a true rotation. */
export const squareness = (r: Turn3) => { const f: P3 = [r[0], r[1], r[2]], u: P3 = [r[3], r[4], r[5]], t: P3 = [r[6], r[7], r[8]], c = cross(f, u); return Math.max(Math.abs(dot(f, u)), Math.abs(dot(u, t)), Math.abs(dot(f, t)), Math.abs(dot(f, f) - 1), Math.abs(dot(u, u) - 1), Math.abs(dot(t, t) - 1), Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2])); };

/** The bucket as a frame of its own in the world: p along the floor to the teeth, q out of its back, z across to the machine's right. */
export interface Bucket { readonly pin: P3; readonly p: P3; readonly q: P3; readonly z: P3; put(p: readonly [number, number], z: number): P3 }
export function bucketOf(s: Stance): Bucket {
  const j = s.joints, b = s.base, a1 = j.boom, a2 = a1 + j.stick, a3 = a2 + j.bucket, c = Math.cos(j.yaw), n = Math.sin(j.yaw), arm = (r: number, y: number, z: number): P3 => [r * c + z * n, y, -r * n + z * c];
  const pin = place(b, arm(X.boomPivot[0] + X.stickPivot[0] * Math.cos(a1) + X.bucketPivot[0] * Math.cos(a2), X.boomPivot[1] + X.stickPivot[0] * Math.sin(a1) + X.bucketPivot[0] * Math.sin(a2), 0)), p = turn(b.r, arm(Math.cos(a3), Math.sin(a3), 0)), q = turn(b.r, arm(-Math.sin(a3), Math.cos(a3), 0)), z = turn(b.r, arm(0, 0, 1));
  return { pin, p, q, z, put: (v, w) => [pin[0] + p[0] * v[0] + q[0] * v[1] + z[0] * w, pin[1] + p[1] * v[0] + q[1] * v[1] + z[1] * w, pin[2] + p[2] * v[0] + q[2] * v[1] + z[2] * w] };
}
/** Named points of the arm in the world, for drawing and for holding against another reader. */
export function chain(s: Stance): { root: P3; boomPin: P3; stickPin: P3; bucketPin: P3; teeth: [P3, P3][]; lip: [P3, P3]; shell: [P3, P3][] } {
  const j = s.joints, a1 = j.boom, c = Math.cos(j.yaw), n = Math.sin(j.yaw), at = (r: number, y: number): P3 => place(s.base, [r * c, y, -r * n]), k = bucketOf(s), of = (kind: string) => LINES.filter(l => l.kind === kind).map(l => [k.put(l.p, l.z0), k.put(l.p, l.z1)] as [P3, P3]);
  return { root: s.base.p, boomPin: at(X.boomPivot[0], X.boomPivot[1]), stickPin: at(X.boomPivot[0] + X.stickPivot[0] * Math.cos(a1), X.boomPivot[1] + X.stickPivot[0] * Math.sin(a1)), bucketPin: k.pin, teeth: of("tooth"), lip: of("lip")[0], shell: of("shell") };
}

/** Rotation that takes a to b, as an axis times an angle, in the world. */
function swing(a: Turn3, b: Turn3): { axis: P3; angle: number } {
  // m = b * aT
  const m = (i: number, k: number) => b[i] * a[k] + b[3 + i] * a[3 + k] + b[6 + i] * a[6 + k], v: P3 = [m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1)], s = Math.hypot(...v) / 2, c = (m(0, 0) + m(1, 1) + m(2, 2) - 1) / 2; if (c < -0.999) throw new Error("The tracks turned half round in one tick");
  return s < 1e-15 ? { axis: [0, 1, 0], angle: 0 } : { axis: [v[0] / (2 * s), v[1] / (2 * s), v[2] / (2 * s)], angle: Math.atan2(s, c) };
}
const about = (k: P3, angle: number, v: P3): P3 => { const c = Math.cos(angle), s = Math.sin(angle), x = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
/** Everything between two ticks: joints and root in straight lines, the lean at a steady rate about one axis. This is a choice, and the contact reader and the cut both use it. */
export function motionOf(a: Stance, b: Stance): { at(t: number): Stance; /** No point of the machine out to the teeth travels farther, metres. */ reach: number } {
  const w = swing(a.base.r, b.base.r), A = a.joints, B = b.joints, still = w.angle === 0, move = Math.hypot(b.base.p[0] - a.base.p[0], b.base.p[1] - a.base.p[1], b.base.p[2] - a.base.p[2]), mix = (p: number, q: number, t: number) => p + (q - p) * t;
  return { reach: jointReach(A, B) + move + ARM * w.angle, at: t => t === 0 ? a : t === 1 ? b : ({ joints: { yaw: mix(A.yaw, B.yaw, t), boom: mix(A.boom, B.boom, t), stick: mix(A.stick, B.stick, t), bucket: mix(A.bucket, B.bucket, t) }, base: { p: [mix(a.base.p[0], b.base.p[0], t), mix(a.base.p[1], b.base.p[1], t), mix(a.base.p[2], b.base.p[2], t)], r: still ? a.base.r : [0, 3, 6].flatMap(i => about(w.axis, w.angle * t, [a.base.r[i], a.base.r[i + 1], a.base.r[i + 2]])) as unknown as Turn3 } }) };
}
/** Farthest any bucket steel can be from the root: up the house, out the boom and stick, round the bucket. */
export const ARM = Math.hypot(...X.boomPivot) + X.stickPivot[0] + X.bucketPivot[0] + 1.33;
