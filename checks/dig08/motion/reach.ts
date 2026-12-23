// Closed-form reach: two links and an elbow that only bends one way. Angles come from the law of cosines and are checked against solveExcavator in the tests.
import { DEG, EXCAVATOR as X, clamp, rot, type P2 } from "../earth/src/linkage"; import { SHELL } from "../earth/src/excavator-parts"; import { LEVEL as LV } from "../earth/viewer/poses"; import { PIVOT } from "../contract/site"; import type { Joints, P3 } from "../contract/types"; import { selfGap } from "./shapes";
/** Boom, stick, bucket. */
export type A3 = [number, number, number];
/** Absolute bucket angle that levels the struck line. */
export const LEVEL = LV, TAU = 2 * Math.PI, A = X.stickPivot[0], B = X.bucketPivot[0], STEEL: readonly P2[] = [X.tooth, ...SHELL], R = X.range;
const EPS = 1e-9, fit = (v: number, r: readonly [number, number]) => (v < r[0] - EPS || v > r[1] + EPS ? NaN : clamp(v, r[0], r[1]));
/** Boom and stick that put the bucket pin at (r, y) in the arm plane, or null. */
export function pinTo(r: number, y: number): P2 | null {
  const dx = r - X.boomPivot[0], dy = y - X.boomPivot[1], d = Math.hypot(dx, dy); if (!(d <= A + B && d >= A - B)) return null;
  const boom = fit(Math.atan2(dy, dx) + Math.acos((A * A + d * d - B * B) / (2 * A * d)), R.boom), stick = fit(Math.acos((A * A + B * B - d * d) / (2 * A * B)) - Math.PI, R.stick); return boom === boom && stick === stick ? [boom, stick] : null;
}
/** Tooth tip at (r, y) with the bucket at an absolute angle. Whole turns of the attitude are the same bucket. */
export function toothTo(r: number, y: number, att: number): A3 | null { const t = rot(X.tooth, att), p = pinTo(r - t[0], y - t[1]); if (!p) return null; const a2 = p[0] + p[1], mid = (R.bucket[0] + R.bucket[1]) / 2, b = fit(att - a2 - TAU * Math.round((att - a2 - mid) / TAU), R.bucket); return b === b ? [p[0], p[1], b] : null; }
export const pinOf = (a: A3): P2 => { const a2 = a[0] + a[1]; return [X.boomPivot[0] + A * Math.cos(a[0]) + B * Math.cos(a2), X.boomPivot[1] + A * Math.sin(a[0]) + B * Math.sin(a2)]; };
export const attOf = (a: A3) => a[0] + a[1] + a[2];
export const toothOf = (a: A3): P2 => { const p = pinOf(a), t = rot(X.tooth, attOf(a)); return [p[0] + t[0], p[1] + t[1]]; };
/** How far the struck line is off level, radians. Positive leans toward the machine, over the lip. */
export const tiltOf = (a: A3) => attOf(a) - LEVEL;
/** The most level bucket the range allows with the pin here. */
export function loadedAt(r: number, y: number, level = LEVEL): A3 | null { const p = pinTo(r, y); return p && [p[0], p[1], clamp(level - p[0] - p[1], R.bucket[0], R.bucket[1])]; }
const span = (pts: readonly P2[], att: number, axis: 0 | 1, sign: 1 | -1) => { const c = Math.cos(att), s = Math.sin(att); let m = -Infinity; for (const p of pts) m = Math.max(m, sign * (axis ? p[0] * s + p[1] * c : p[0] * c - p[1] * s)); return sign * m; };
/** Lowest drawn bucket steel below the pin, and lowest corner of the Moves outline below the pin. */
export const steelLow = (att: number) => span(STEEL, att, 1, -1), outlineLow = (att: number) => span(X.outline.bucket, att, 1, -1);
/** Tooth tip height above the bucket's lowest steel. */
export const heel = (att: number) => rot(X.tooth, att)[1] - steelLow(att);
export const armOf = (j: Joints): A3 => [j.boom, j.stick, j.bucket], jointsOf = (yaw: number, a: A3): Joints => ({ yaw, boom: a[0], stick: a[1], bucket: a[2] });
export const polar = (e: number, n: number): P2 => [Math.hypot(e - PIVOT.e, n - PIVOT.n), Math.atan2(n - PIVOT.n, e - PIVOT.e)];
export function toothAt(site: P3, attitude: number): Joints | null { if (![...site, attitude].every(Number.isFinite)) return null; const [r, yaw] = polar(site[0], site[1]), a = toothTo(r, site[2], attitude); return a && selfGap(yaw, ...a) > 0 ? jointsOf(yaw, a) : null; }
export { DEG };
