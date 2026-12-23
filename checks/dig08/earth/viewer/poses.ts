// Pose finding for the viewer and the checks. Not for the game: Astra owns the digging loop and its controls.
import { EXCAVATOR as X, TIPPER as T, rot, smooth, type ExcavatorPose, type TipperPose } from "../src/linkage";
export const D = Math.PI / 180, PIVOT = [0, 6] as const, TRUCK = [-1, 0] as const, BITES = 6;
export interface Arm { boom: number; stick: number; bucket: number }
/** Joint angles that put the bucket pivot at (r, y) in the arm plane with an absolute bucket angle. Null when out of reach or out of range. */
export function reach(r: number, y: number, bucketAbs: number): Arm | null {
  const [a, b] = [X.stickPivot[0], X.bucketPivot[0]], dx = r - X.boomPivot[0], dy = y - X.boomPivot[1], d = Math.hypot(dx, dy), R = X.range; if (d > a + b || d < a - b) return null;
  const inner = Math.acos((a * a + b * b - d * d) / (2 * a * b)), boom = Math.atan2(dy, dx) + Math.acos((a * a + d * d - b * b) / (2 * a * d)), stick = inner - Math.PI, bucket = bucketAbs - boom - stick;
  return boom >= R.boom[0] && boom <= R.boom[1] && stick >= R.stick[0] && stick <= R.stick[1] && bucket >= R.bucket[0] && bucket <= R.bucket[1] ? { boom, stick, bucket } : null;
}
/** Same, for the tooth tip, trying bucket attitudes from steep to flat. */
export const dig = (r: number, y: number) => { for (let q = -80; q >= -130; q -= 5) { const t = rot(X.tooth, q * D), p = reach(r - t[0], y - t[1], q * D); if (p) return p; } return null; };
/** The brief's twelve cells, in its row order. Site east and north, metres. */
export const cells = Array.from({ length: 12 }, (_, i) => ({ id: `cell-${i + 1}`, e: -1.35 + 0.9 * (i % 4), n: 10.5 + 4 / 3 * Math.floor(i / 4) }));
/** Bucket angle, world frame, that levels the struck line. */
export const LEVEL = -199.4 * D;
export const carry: Arm = { boom: 45 * D, stick: LEVEL - X.range.bucket[0] - 45 * D, bucket: X.range.bucket[0] };
const over = Math.hypot(TRUCK[0] + 1 - PIVOT[0], PIVOT[1]);
export const hold = reach(over, 4, -148 * D), pour = reach(over + 0.25, 3.9, 12 * D);

/** One load, as a pure function of time: six bites into the tray, then a tip. Soil in the bucket plus soil in the tray never changes except while digging or tipping. */
export const BITE = 15, TIP = 13, LENGTH = BITES * BITE + TIP;
type Key = [t: number, yaw: number, arm: Arm, litres: number, name: string];
const bites: Key[][] = [2, 1, 6, 5, 3, 0].map(i => cells[i]).map(c => {
  const at = (dn: number, y: number) => { const n = c.n + dn - PIVOT[1], e = c.e - PIVOT[0], p = dig(Math.hypot(e, n), y); if (!p) throw new Error(`${c.id} out of reach`); return { yaw: Math.atan2(n, e), p }; };
  const a = at(0.6, 0.9), b = at(2 / 3, 0), m = at(0, -0.5), z = at(-2 / 3, -0.5), Y = 1.5 * Math.PI, open: Arm = { boom: 59 * D, stick: -138 * D, bucket: -40 * D };
  return [[0, a.yaw, a.p, 0, "reach"], [1.3, b.yaw, b.p, 0, "dig"], [2.7, m.yaw, m.p, 320, "dig"], [3.9, z.yaw, z.p, 600, "curl"], [5.8, z.yaw, carry, 600, "swing"], [8.4, Y, carry, 600, "reach over"], [9.5, Y, hold!, 600, "pour"], [11.3, Y, pour!, 0, "return"], [12.2, Y, open, 0, "return"]] as Key[];
});
const mix = (p: number, q: number, t: number) => (p === q || t <= 0 ? p : t >= 1 ? q : p + (q - p) * t);
export function load(time: number): { ex: ExcavatorPose; tip: TipperPose; phase: string } {
  const t = Math.min(LENGTH, Math.max(0, time)), home: Arm = { boom: 38 * D, stick: -112 * D, bucket: -62 * D };
  if (t >= BITES * BITE) {
    const u = t - BITES * BITE, up = smooth(1, 6, u) * (1 - smooth(8.5, 12.5, u)), swing = smooth(0, 2.5, u), k = smooth(2.5, 4, u), a = bites[5][8][2], L = (p: number, q: number) => mix(p, q, k);
    return { ex: { yaw: mix(1.5 * Math.PI, Math.PI / 2, swing), boom: L(a.boom, home.boom), stick: L(a.stick, home.stick), bucket: L(a.bucket, home.bucket), litres: 0 }, tip: { tip: T.maxTip * up, litres: Math.round(T.fullLitres * (1 - smooth(4.2, 7.6, u))) }, phase: u < 6 ? "tip" : u < 8.5 ? "empty" : "lower" };
  }
  // On the way back the arm swings clear of the truck before it lowers.
  const i = Math.floor(t / BITE), u = t - i * BITE, keys = bites[i], next: Key = i < BITES - 1 ? [BITE, ...bites[i + 1][0].slice(1)] as Key : [BITE, ...keys[8].slice(1)] as Key, all = [...keys, next];
  let k = 0; while (k < all.length - 2 && u >= all[k + 1][0]) k++;
  const [t0, y0, a, l0, name] = all[k], [t1, y1, b, l1] = all[k + 1], s = smooth(t0, t1, u), w = k === 8 ? smooth(t0 + (t1 - t0) * 0.45, t1, u) : s, L = (p: number, q: number) => mix(p, q, w), litres = Math.round(L(l0, l1)), landed = k >= 7 ? 600 : k === 6 ? 600 - litres : 0;
  return { ex: { yaw: mix(y0, y1, s), boom: L(a.boom, b.boom), stick: L(a.stick, b.stick), bucket: L(a.bucket, b.bucket), litres }, tip: { tip: 0, litres: i * 600 + landed }, phase: `bite ${i + 1} · ${name}` };
}
