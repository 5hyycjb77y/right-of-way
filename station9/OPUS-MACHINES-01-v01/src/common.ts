// Pieces several machines share: running gear, wheels, cabs, louvres, lamps and rails. Original design; no make or model is copied.
import { Builder, PAINT as C, arc, noise3, rounded, type Lod, type Paint } from "./kit";
import type { P2, P3 } from "./linkage";
import { along, loop, type TrackShape } from "./tracks";
import { numeral } from "./excavator-parts";

/** Idler, sprocket, rollers and frame for both tracks. The shoes are drawn apart, so they can turn. */
export function runningGear(b: Builder, t: TrackShape, rollers: number, paint: Paint = C.marigold) {
  const { cx, cy, r, z } = t, k = r / 0.4, x0 = -cx + r * 0.95, x1 = cx - r * 0.95, y = cy;
  b.both(() => {
    if (b.lod === 2) b.plate([...arc(-cx, cy, r - 0.06, 270, 90, 4), ...arc(cx, cy, r - 0.06, 90, -90, 4)], z - 0.12, z + 0.12, C.cast);
    b.mid(() => {
      b.lathe([[0, 0], [0.09, 0], [0.09, 0.05], [0.25, 0.09], [0.315, 0.07], [0.32, 0.27], [0.25, 0.25], [0.09, 0.29], [0.09, 0.36], [0, 0.36]].map(([a, d]): P2 => [a * k, d]), [cx, cy, z - 0.18], [cx, cy, z], 28, C.cast);
      const teeth = 15, gear = Array.from({ length: teeth * 4 }, (_, i): P2 => { const a = i / (teeth * 4) * 2 * Math.PI, q = [0.3, 0.345, 0.345, 0.3][i % 4] * k; return [-cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
      b.plate(gear, z - 0.03, z + 0.03, C.cast, { bevel: 0.008, smoothDeg: 5 });
      b.lathe([[0, 0], [0.23, 0], [0.23, 0.16], [0.205, 0.19], [0.14, 0.2], [0.13, 0.235], [0, 0.235]].map(([a, d]): P2 => [a * k, d]), [-cx, cy, z], [-cx, cy, z + 1], 26, paint);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI; b.bolt(-cx + 0.17 * k * Math.cos(a), cy + 0.17 * k * Math.sin(a), z + 0.195, "z", 1, 0.016 * k); }
      for (let i = 0; i < rollers; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / rollers; b.lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0.12, 0.04], [0.12, 0.075], [0.09, 0.085], [0.09, 0.255], [0.12, 0.265], [0.12, 0.3], [0.05, 0.31], [0, 0.32]].map(([a, d]): P2 => [a * k, d]), [x, cy - r + 0.155 * k, z - 0.17], [x, cy - r + 0.155 * k, z], 14, C.cast); }
      for (const u of [0.28, 0.72]) { const x = x0 + (x1 - x0) * u; b.rod([x, cy + r - 0.17 * k, z - 0.13], [x, cy + r - 0.17 * k, z + 0.13], 0.065 * k, C.cast, 14, 0.065 * k, 0.012); b.box(x, cy + r - 0.24 * k, z + 0.16, 0.08, 0.14 * k, 0.05, paint, 0.008); }
    });
    b.plate(rounded([[x0, y - 0.13 * k], [x1 - 0.1, y - 0.13 * k], [x1 + 0.05, y - 0.03], [x1, y + 0.1 * k], [x1 - 0.4, y + 0.15 * k], [x0 + 0.35, y + 0.15 * k], [x0, y + 0.1 * k]], 0.05), z - 0.14, z + 0.2, paint, { bevel: 0.03 });
    b.mid(() => { b.box((x0 + x1) / 2, y - 0.005, z + 0.205, (x1 - x0) * 0.72, 0.12 * k, 0.03, paint, 0.012); b.plate(rounded([[x1 - 0.12, y - 0.09], [cx + 0.12, y - 0.05], [cx + 0.12, y + 0.06], [x1 - 0.12, y + 0.1]], 0.03), z + 0.185, z + 0.215, paint, { bevel: 0.01 }); for (let i = 0; i < 9; i++) b.bolt(x0 + 0.3 + i * (x1 - x0 - 0.6) / 8, y - 0.005, z + 0.22, "z", 1, 0.015); });
    b.excluded("mud clods", () => {
      for (let i = 0; i < 16; i++) { const u = noise3(i * 3.1, 1, 0, 5), v = noise3(i * 5.7, 2, 0, 6); b.clod(x0 + (x1 - x0) * ((i + u) / 16), y + 0.14 * k + 0.02 * v, z - 0.1 + 0.27 * v, 0.09 + 0.09 * u, i + 3, 0.24); }
      for (let i = 0; i < 5; i++) { const { p } = along(t, loop(t) * noise3(i * 7.3, 4, 0, 8)); b.clod(p[0] * 0.93, Math.max(0.1, p[1]), z + 0.19, 0.05, i + 40, 0.4); }
    });
  });
}
export interface WheelShape { R: number; w: number; rim: number; lugs: number; face: 1 | -1 }
/** A lugged tyre on a dished rim, about its own hub. */
export function wheel(name: string, { R, w, rim, lugs, face }: WheelShape) {
  return (lod: Lod) => {
    const b = new Builder(lod), h = w / 2, d = R - rim;
    b.lathe([[rim, -h * 0.72], [rim + d * 0.25, -h * 0.94], [rim + d * 0.6, -h], [R - 0.07, -h * 0.93], [R - 0.035, -h * 0.78], [R - 0.03, 0], [R - 0.035, h * 0.78], [R - 0.07, h * 0.93], [rim + d * 0.6, h], [rim + d * 0.25, h * 0.94], [rim, h * 0.72]], [0, 0, 0], [0, 0, 1], 40, C.rubber);
    b.mid(() => { for (let i = 0; i < lugs * 2; i++) { const s = i % 2 ? 1 : -1; b.turn("z", i / (lugs * 2) * 2 * Math.PI, () => { b.move(0, R - 0.02, s * h * 0.47, () => b.turn("y", s * 0.62, () => b.box(0, 0, 0, 0.075, 0.05, h * 1.05, C.rubber, 0.008))); b.move(0.035, R - 0.075, s * h * 0.93, () => b.turn("x", s * 0.35, () => b.box(0, 0, 0, 0.085, 0.11, 0.045, C.rubber, 0.008))); }); } });
    const f = face, o = h * 0.72;
    b.lathe([[rim + 0.012, o], [rim - 0.01, o + 0.012], [rim - 0.03, o - 0.02], [rim - 0.05, o * 0.35], [rim * 0.62, o * 0.12], [rim * 0.55, o * 0.12], [rim * 0.52, o * 0.8], [rim * 0.4, o * 0.92], [0, o * 0.92]], [0, 0, 0], [0, 0, f], 32, [C.cream, C.cream, C.cream, C.cream, C.cream, C.cast, C.cast, C.cast]);
    b.lathe([[rim, -o], [rim * 0.9, -o * 0.9], [0, -o * 0.6]], [0, 0, 0], [0, 0, f], 24, C.frame);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI, q = rim * 0.73; b.bolt(q * Math.cos(a), q * Math.sin(a), f * o * 0.2, "z", f, 0.02); }
    b.excluded("mud clods", () => { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = rim * 0.8; b.clod(q * Math.cos(a), q * Math.sin(a), f * o * 0.26, 0.05 + 0.04 * noise3(i, 2, 0, 4), i + 20, 0.6); } });
    return b.finish(name, { mud: 0.7, mudTop: 2.4, dust: 0.15, wear: 0.4 });
  };
}
export interface CabShape { x0: number; x1: number; zl: number; zr: number; floor: number; sill: number; top: number; rake: number; number?: string; body?: Paint; wheel?: boolean; stripe?: boolean }
/** A glazed cab you can see into: posts, doors, roof, seat, levers, and a wheel if it steers by one. */
export function cab(b: Builder, o: CabShape) {
  const { x0, x1, zl, zr, floor, sill, top, rake, body = C.marigold } = o, mid = (zl + zr) / 2, wide = zr - zl, n = b.lod === 0 ? 4 : 2, L = x1 - x0, H = top - sill;
  for (const [z0, z1] of [[zl, zl + 0.045], [zr - 0.045, zr]]) {
    b.plate([[x0, floor], [x1, floor], [x1, sill], [x0, sill]], z0, z1, body, { bevel: 0.006 }); const xm = x0 + L * 0.36;
    b.plate([[x0, sill], [x1, sill], [x1 - rake, top], [x0 + 0.05, top]], z0, z1, C.cream, { bevel: 0.006, holes: [rounded([[xm + 0.04, sill + 0.07], [x1 - 0.075, sill + 0.07], [x1 - rake - 0.06, top - 0.08], [xm + 0.04, top - 0.08]], 0.06, n), rounded([[x0 + 0.09, sill + 0.13], [xm - 0.04, sill + 0.13], [xm - 0.04, top - 0.08], [x0 + 0.12, top - 0.08]], 0.05, n)] });
  }
  for (const x of [x1 - 0.022, x0 + 0.022]) b.box(x, (floor + sill) / 2, mid, 0.045, sill - floor, wide - 0.08, body, 0.008);
  const slope = Math.hypot(H, rake); b.move(x1 - 0.022, sill, mid, () => b.turn("z", Math.atan2(H, -rake) - Math.PI / 2, () => {
    for (const y of [0.03, slope - 0.04]) b.box(0, y, 0, 0.045, 0.075, wide - 0.05, C.cream, 0.006); for (const z of [-1, 1]) b.box(0, slope / 2, z * (wide / 2 - 0.045), 0.042, slope, 0.055, C.cream, 0.006);
    b.fine(() => { for (const s of [-1, 1]) { b.box(0.03, 0.09, s * wide * 0.2, 0.015, 0.03, 0.05, C.black, 0); b.move(0.036, 0.1, s * wide * 0.2, () => b.turn("x", s * 0.6, () => b.box(0, 0.2, 0, 0.008, 0.4, 0.014, C.black, 0))); } });
  }));
  for (const y of [sill + 0.04, top - 0.05]) b.box(x0 + 0.045, y, mid, 0.045, 0.09, wide - 0.06, C.cream, 0.006); for (const z of [zl + 0.07, zr - 0.07]) b.box(x0 + 0.045, (sill + top) / 2, z, 0.04, H, 0.06, C.cream, 0.006);
  b.plan(() => b.plate(rounded([[x0 - 0.05, -(zr + 0.03)], [x1 - rake + 0.14, -(zr + 0.03)], [x1 - rake + 0.14, -(zl - 0.03)], [x0 - 0.05, -(zl - 0.03)]], 0.1, n), top - 0.01, top + 0.11, C.cream, { bevel: 0.04 }));
  b.mid(() => {
    b.box((x0 + x1) / 2 - 0.05, top + 0.115, mid, L * 0.42, 0.03, wide * 0.5, C.cream, 0.012);
    if (o.stripe !== false) { for (const z of [zl - 0.003, zr + 0.003]) b.box((x0 + x1) / 2, sill + 0.004, z, L, 0.05, 0.012, C.jade, 0); b.box(x1 + 0.002, sill + 0.004, mid, 0.012, 0.05, wide - 0.02, C.jade, 0); }
    for (const s of [-1, 1]) lamp(b, [x1 - rake + 0.02, top + 0.18, mid + s * (wide / 2 - 0.13)], [1, -0.1, 0], 0.07);
    for (const [z, s] of [[zl, -1], [zr, 1]] as const) { const xm = x0 + L * 0.36; b.box(xm, (floor + top) / 2 + 0.02, z + s * 0.001, 0.012, top - floor - 0.08, 0.008, C.black, 0); b.box(xm + 0.14, sill - 0.12, z + s * 0.018, 0.13, 0.025, 0.03, C.chrome, 0.006); b.fine(() => { for (const y of [floor + 0.12, sill + 0.2, top - 0.2]) b.rod([x1 - 0.03 - (y > sill ? rake * (y - sill) / H : 0), y - 0.04, z + s * 0.012], [x1 - 0.03 - (y > sill ? rake * (y - sill) / H : 0), y + 0.04, z + s * 0.012], 0.013, C.steel, 8); b.pipe([[xm + 0.05, sill + 0.05, z], [xm + 0.05, sill + 0.05, z + s * 0.05], [xm + 0.05, sill + 0.6, z + s * 0.05], [xm + 0.05, sill + 0.6, z]], 0.012, C.chrome, 7, 0.04); }); }
    if (o.number) digits(b, o.number, (x0 + x1) / 2 + 0.12, (floor + sill) / 2 - 0.09, 0.19, zl, zr);
    const seat = x0 + L * 0.4; b.box((x0 + x1) / 2, floor + 0.03, mid, L - 0.1, 0.05, wide - 0.1, C.rubber, 0); b.box(seat, floor + 0.2, mid, 0.34, 0.3, 0.4, C.frame, 0.01); b.box(seat + 0.04, floor + 0.42, mid, 0.5, 0.12, 0.5, C.seat, 0.04); b.move(seat - 0.23, floor + 0.74, mid, () => b.turn("z", 0.16, () => { b.box(0, 0, 0, 0.11, 0.6, 0.48, C.seat, 0.04); b.box(0.01, 0.38, 0, 0.09, 0.14, 0.26, C.seat, 0.03); }));
    for (const s of [-1, 1]) if (wide > 0.8) { b.box(seat + 0.12, floor + 0.38, mid + s * 0.33, 0.52, 0.16, 0.09, C.frame, 0.015); b.fine(() => { b.pipe([[seat + 0.3, floor + 0.44, mid + s * 0.33], [seat + 0.33, floor + 0.66, mid + s * 0.33], [seat + 0.38, floor + 0.78, mid + s * 0.31]], 0.011, C.steel, 6, 0.06); b.clod(seat + 0.385, floor + 0.8, mid + s * 0.31, 0.033, 5, 1, C.black); }); }
    if (o.wheel) steering(b, [x1 - 0.24, floor + 0.05, mid], [x1 - 0.38, floor + 0.78, mid]); b.box(x1 - 0.09, sill - 0.06, mid, 0.1, 0.18, wide * 0.5, C.frame, 0.012);
  });
}
export function cabGlass(name: string, o: CabShape) {
  return (lod: Lod) => {
    const b = new Builder(lod), { x0, x1, zl, zr, sill, top, rake } = o, t = 0.022, q = (p: P3[], n: P3) => b.quad(p[0], p[1], p[2], p[3], n, C.lamp);
    for (const s of [-1, 1]) { const z = s < 0 ? zl + t : zr - t, p: P3[] = [[x0 + 0.06, sill + 0.05, z], [x1 - 0.05, sill + 0.05, z], [x1 - rake - 0.04, top - 0.05, z], [x0 + 0.08, top - 0.05, z]]; q(s > 0 ? p : p.reverse(), [0, 0, s]); }
    q([[x1 - t, sill, zr - 0.05], [x1 - t, sill, zl + 0.05], [x1 - rake - t, top - 0.03, zl + 0.05], [x1 - rake - t, top - 0.03, zr - 0.05]], [1, rake / (top - sill), 0]); q([[x0 + 0.045, sill, zl + 0.06], [x0 + 0.045, sill, zr - 0.06], [x0 + 0.045, top, zr - 0.06], [x0 + 0.045, top, zl + 0.06]], [-1, 0, 0]);
    return b.finish(name, { dust: 0, wear: 0 });
  };
}
/** A number stencilled on both flanks, reading the right way round on each. */
export function digits(b: Builder, text: string, x: number, y: number, h: number, zl: number, zr: number, paint: Paint = C.cream) {
  const w = h * 0.62 * text.length + h * 0.13 * (text.length - 1);
  b.excluded("decals", () => { b.move(0, 0, 0, () => numeral(b, text, x - w / 2, y, h, zr + 0.004, paint)); b.move(2 * x, 0, 0, () => b.turn("y", Math.PI, () => numeral(b, text, x - w / 2, y, h, -zl + 0.004, paint))); });
}
export function steering(b: Builder, foot: P3, hub: P3, r = 0.17) {
  b.rod(foot, hub, 0.022, C.black, 10); b.fine(() => { const n = 24, d = [hub[0] - foot[0], hub[1] - foot[1]], l = Math.hypot(d[0], d[1]), u: P2 = [d[1] / l, -d[0] / l]; b.pipe(Array.from({ length: n + 1 }, (_, i): P3 => { const a = i / n * 2 * Math.PI; return [hub[0] + u[0] * r * Math.sin(a), hub[1] + u[1] * r * Math.sin(a), hub[2] + r * Math.cos(a)]; }), 0.013, C.black, 6, 0.01); for (const a of [0.5, 2.6, 4.7]) b.rod(hub, [hub[0] + u[0] * r * Math.sin(a), hub[1] + u[1] * r * Math.sin(a), hub[2] + r * Math.cos(a)], 0.01, C.black, 6); });
}
export function lamp(b: Builder, at: P3, dir: P3, r = 0.075, glass: Paint = C.lamp) {
  b.excluded("work lamps", () => { const to: P3 = [at[0] + dir[0], at[1] + dir[1], at[2] + dir[2]]; b.box(at[0], at[1] - r * 0.9, at[2], 0.03, r, 0.04, C.black, 0); b.lathe([[0, -r * 0.6], [r * 0.6, -r * 0.5], [r, r * 0.2], [r * 1.04, r * 0.55], [r * 0.93, r * 0.55]], at, to, 16, C.black); b.lathe([[r * 0.93, r * 0.48], [0, r * 0.68]], at, to, 16, glass); });
}
/** An amber turning lamp. */
export function beacon(b: Builder, x: number, y: number, z: number) { b.excluded("work lamps", () => { b.rod([x, y, z], [x, y + 0.05, z], 0.06, C.black, 16); b.lathe([[0.052, 0], [0.056, 0.07], [0.04, 0.11], [0, 0.12]], [x, y + 0.05, z], [x, y + 1, z], 16, C.amber); }); }
/** A door panel with slats, its hinges and a latch, on both flanks at half width z. */
export function louvres(b: Builder, x: number, y: number, z: number, w: number, h: number, paint: Paint = C.marigold) {
  b.mid(() => b.both(() => { b.box(x, y, z, w, h, 0.02, paint, 0.01); b.fine(() => { const n = Math.floor(h * 0.62 / 0.055); for (let i = 0; i < n; i++) b.move(x, y - h * 0.27 + i * 0.055, z + 0.014, () => b.turn("x", 0.55, () => b.box(0, 0, 0, w * 0.72, 0.034, 0.008, C.frame, 0))); for (const s of [-1, 1]) b.pin(x - w / 2, y + s * h * 0.36, z - 0.01, z + 0.022, 0.014, C.steel, 8); b.box(x + w * 0.36, y - h * 0.4, z + 0.018, 0.05, 0.022, 0.02, C.chrome, 0.004); }); }));
}
export function exhaust(b: Builder, x: number, y: number, z: number, h: number) {
  b.excluded("exhaust and air cleaner", () => { b.rod([x, y, z], [x, y + 0.08, z], 0.06, C.black, 14); b.rod([x, y + 0.08, z], [x, y + h * 0.55, z], 0.085, C.worn, 18, 0.085, 0.025); b.pipe([[x, y + h * 0.53, z], [x, y + h * 0.87, z], [x - 0.1, y + h, z]], 0.036, C.worn, 10, 0.1); });
}
export function airCleaner(b: Builder, x: number, y: number, z: number) { b.excluded("exhaust and air cleaner", () => b.mid(() => { b.rod([x, y, z], [x, y + 0.2, z], 0.05, C.black, 12); b.lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.13, 0.11], [0.09, 0.16], [0, 0.175]], [x, y + 0.18, z], [x, y + 1, z], 18, C.jade); })); }
export const rail = (b: Builder, points: P3[], r = 0.016) => b.excluded("handrails, steps and mirror", () => b.mid(() => b.pipe(points, r, C.cream, 8, 0.08)));
export function mirror(b: Builder, x: number, y: number, z: number, s: 1 | -1) { b.excluded("handrails, steps and mirror", () => b.mid(() => { b.pipe([[x, y, z], [x + 0.04, y + 0.05, z + s * 0.2], [x + 0.04, y - 0.3, z + s * 0.2]], 0.012, C.black, 7, 0.05); b.box(x + 0.04, y - 0.18, z + s * 0.2, 0.03, 0.32, 0.17, C.black, 0.01); b.box(x + 0.022, y - 0.18, z + s * 0.2, 0.006, 0.28, 0.14, C.chrome, 0); })); }
/** Slanted scarlet and cream bars across the back of a machine, facing -x. */
export function chevrons(b: Builder, x: number, y: number, h: number, half: number, n: number) { b.excluded("decals", () => b.mid(() => b.cross(() => { const w = 2 * half / n; for (let i = 0; i < n; i++) { const z = -half + i * w, k = Math.min(w * 0.6, half - z - w * 0.98); b.plate([[z, y], [z + w * 0.98, y], [z + w * 0.98 + k, y + h], [z + k, y + h]], -x, -x + 0.008, i % 2 ? C.cream : C.scarlet, { bevel: 0 }); } }))); }
/** Open tread plate steps on the outside of a machine. */
export function steps(b: Builder, x: number, ys: number[], z0: number, z1: number, w = 0.34) { b.excluded("handrails, steps and mirror", () => b.mid(() => { for (const y of ys) { b.box(x, y, (z0 + z1) / 2, w, 0.022, Math.abs(z1 - z0), C.steel, 0.004); b.fine(() => { for (let i = 0; i < 4; i++) b.box(x, y + 0.014, z0 + (z1 - z0) * (i + 0.5) / 4, w - 0.03, 0.01, 0.012, C.worn, 0); }); } for (const s of [-1, 1]) b.box(x + s * w / 2, (ys[0] + ys[ys.length - 1]) / 2, (z0 + z1) / 2, 0.02, Math.abs(ys[0] - ys[ys.length - 1]) + 0.05, 0.05, C.frame, 0); })); }
/** Curved mudguard in strips, so the paint has enough points to fade smoothly across it. */
export function fender(b: Builder, x: number, y: number, r: number, a0: number, a1: number, z0: number, z1: number) {
  const seg = b.lod === 0 ? Math.round(Math.abs(a0 - a1) / 5) : 12, strips = b.lod === 0 ? 5 : 1, w = (z1 - z0) / strips;
  for (let i = 0; i < strips; i++) b.plate([...arc(x, y, r, a0, a1, seg), ...arc(x, y, r - 0.04, a1, a0, seg)], z0 + i * w, z0 + (i + 1) * w, C.marigold, { bevel: strips > 1 ? 0 : 0.006 });
}
