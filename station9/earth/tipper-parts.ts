// Geometry of the tipping body, in three frames: the fixed subframe (rear axle at grade), the bed (its hinge) and the tailgate (its top pins).
import { Builder, PAINT as C, arc, bone, rounded, strip, type Lod } from "./kit";
import { TIPPER as T, type P2 } from "./linkage";
import { numeral } from "./excavator-parts";

const { hinge: [HX, HY], bed: B, ram: R, deckTop: D } = T;

/** Rails, hinge brackets, ram foot and oil tank, sitting on the flatbed's deck. */
export function subframe(lod: Lod) {
  const b = new Builder(lod);
  b.both(() => {
    b.box(0.86, D + 0.056, 0.3, 5.5, 0.112, 0.08, C.frame, 0.008);
    b.plate([[-2.05, D], [-1.7, D], [-1.74, D + 0.06], ...arc(HX, HY, 0.075, 0, 180, 6), [-2.03, D + 0.05]], 0.355, 0.385, C.frame, { bevel: 0.005 });
    b.plate([[-2.05, D], [-1.7, D], [-1.74, D + 0.06], ...arc(HX, HY, 0.075, 0, 180, 6), [-2.03, D + 0.05]], 0.49, 0.52, C.frame, { bevel: 0.005 });
    b.mid(() => {
      for (const x of [-0.9, 0.3, 1.5, 2.7]) { b.box(x, D + 0.118, 0.3, 0.2, 0.014, 0.085, C.rubber, 0); b.box(x, D + 0.012, 0.44, 0.16, 0.024, 0.22, C.frame, 0.004); for (const z of [0.4, 0.5]) b.bolt(x, D + 0.024, z, "y", 1, 0.016); }
      b.box(-1.88, D + 0.01, 0.44, 0.4, 0.02, 0.24, C.frame, 0);
    });
    // Ram trunnion cheeks.
    b.plate([[HX + R.foot[0] - 0.13, D], [HX + R.foot[0] + 0.13, D], ...arc(HX + R.foot[0], HY + R.foot[1], 0.07, 0, 180, 6)], 0.142, 0.17, C.frame, { bevel: 0.005 });
  });
  for (const x of [-1.5, -0.3, 0.9, 2.1, 3.3]) b.box(x, D + 0.05, 0, 0.09, 0.07, 0.54, C.frame, 0.006);
  b.box(HX + R.foot[0], D + 0.012, 0, 0.32, 0.024, 0.5, C.frame, 0.004);
  b.pin(HX, HY, -0.54, 0.54, 0.04, C.pin, 16, 0.005); b.pin(HX + R.foot[0], HY + R.foot[1], -0.19, 0.19, 0.035, C.pin);
  // Oil tank and pump beside the ram, inside the headboard.
  b.plan(() => b.plate(rounded([[3.72, -0.84], [3.97, -0.84], [3.97, -0.32], [3.72, -0.32]], 0.05), D, D + 0.52, C.jadeDark, { bevel: 0.02 }));
  b.mid(() => {
    b.rod([3.84, D + 0.52, 0.7], [3.84, D + 0.575, 0.7], 0.04, C.chrome, 12); b.box(3.84, D + 0.1, -0.5, 0.2, 0.2, 0.26, C.cast, 0.02); b.rod([3.84, D + 0.12, -0.36], [3.84, D + 0.12, -0.27], 0.06, C.cast, 14);
    b.excluded("hoses and hard lines", () => { b.pipe([[3.8, D + 0.12, -0.28], [3.72, D + 0.03, -0.2], [3.72, D + 0.03, 0.24], [3.78, D + 0.1, 0.34]], 0.016, C.hose, 7, 0.06); b.pipe([[3.88, D + 0.2, -0.5], [3.92, D + 0.3, -0.4], [3.94, D + 0.16, -0.17]], 0.014, C.hose, 7, 0.07); });
  });
  return b.finish("subframe", { mud: 0.5, mudTop: 1.5, dust: 0.5, wear: 0.6 });
}

const W = B.half, WALL = B.floor + B.wall;
/** Inside face of the leaning front wall at height y. */
const slope = (y: number) => (y < 0.72 ? B.front + (B.frontTop - 0.09 - B.front) * (y - B.floor + 0.028) / (0.72 - B.floor + 0.028) : B.frontTop - 0.09 + 0.09 * (y - 0.72) / 0.48);
/** The tray in its hinge frame, resting level at zero tip. */
export function bed(lod: Lod) {
  const b = new Builder(lod), t = 0.028, tail = B.tail;
  b.plate([[tail - 0.02, B.floor - t], [B.front + 0.005, B.floor - t], [B.front + 0.01, B.floor], [tail - 0.02, B.floor]], -W - 0.02, W + 0.02, C.worn, { bevel: 0 });
  b.both(s => {
    // Long sills turn on the hinge pin.
    b.plate([...arc(0, 0, 0.07, 130, 270, 6), [0.1, 0.03], [5.02, 0.03], [5.02, B.floor - t], [-0.045, B.floor - t]], 0.398, 0.477, C.frame, { bevel: 0.005 });
    // Side wall: a steel skin outside, bright and scoured inside.
    b.plate([[tail - 0.01, B.floor - 0.055], [B.front, B.floor - 0.055], [slope(WALL), WALL + 0.01], [tail - 0.01, WALL + 0.01]], W + 0.007, W + 0.029, C.jade, { bevel: 0.004 });
    b.plate([[tail, B.floor], [B.front + 0.02, B.floor], [slope(WALL) - 0.005, WALL], [tail, WALL]], W - 0.001, W + 0.007, C.worn, { bevel: 0 });
    b.box((tail + 5.5) / 2 - 0.02, WALL + 0.035, W + 0.03, 5.5 - tail, 0.075, 0.075, C.jade, 0.012);
    b.box((tail + 5.3) / 2, B.floor - 0.035, W + 0.03, 5.3 - tail, 0.075, 0.07, C.jade, 0.012);
    for (let i = 0; i < 8; i++) { const x = 0.36 + i * 0.66; b.plate([[x - 0.045, B.floor], [x + 0.045, B.floor], [x + 0.03, WALL], [x - 0.03, WALL]], W + 0.028, W + 0.066, C.jade, { bevel: 0.01 }); }
    b.box(tail + 0.033, (B.floor + WALL) / 2, W + 0.034, 0.1, B.wall + 0.13, 0.066, C.jade, 0.012);
    b.plate(bone([tail + 0.03, WALL + 0.02], 0.05, T.gateHinge, 0.042), W + 0.034, W + 0.062, C.jade, { bevel: 0.005 });
    // Tower gussets that carry the ram eye.
    b.excluded("ram tower and eye", () => { b.plate([[5.42, 0.62], [5.52, 0.62], [5.56, 0.86], ...arc(R.eye[0], R.eye[1], 0.07, -40, 110, 6), [5.5, 1.22], [5.5, 0.9]], 0.082, 0.112, C.jade, { bevel: 0.006 }); });
    b.mid(() => {
      b.excluded("decals", () => { for (let i = 0; i < 16; i++) b.box(0.05 + i * 0.33, B.floor - 0.035, W + 0.066, 0.23, 0.032, 0.004, i % 2 ? C.cream : C.scarlet, 0); b.plate([[1.12, 0.34], [2.86, 0.34], [2.98, 0.42], [1.24, 0.42]], W + 0.02, W + 0.031, C.cream, { bevel: 0 }); });
      if (s > 0) b.excluded("decals", () => numeral(b, "01", 4.36, 0.34, 0.24, W + 0.031, C.cream)); else b.excluded("decals", () => b.move(9.0, 0, 0, () => b.turn("y", Math.PI, () => numeral(b, "01", 4.24, 0.34, 0.24, -W - 0.031, C.cream))));
      b.box(tail + 0.03, 0.23, W + 0.068, 0.06, 0.05, 0.012, C.red, 0.004);
    });
  });
  for (let i = 0; i < 11; i++) { const x = i === 0 ? -0.075 : 0.3 + (i - 1) * 0.5; b.box(x, B.floor - t - 0.036, 0, 0.07, 0.07, 2 * W, C.frame, 0); }
  b.mid(() => b.box(6.4, 1.25, 0, 0.03, 0.05, 2 * W, C.cream, 0.008));
  // Front wall leans forward so the ram can pass, then folds into a half canopy over the cab.
  const front: P2[] = [[B.front, B.floor - t], [B.frontTop - 0.09, 0.72], [B.frontTop, 1.2]];
  b.plate(strip([...front].reverse(), 0.026), -W - 0.02, W + 0.02, C.jade, { bevel: 0.004, smoothDeg: 5 });
  b.plate(strip([...front].map(([x, y]): P2 => [x - 0.004, y]), 0.004), -W + 0.01, W - 0.01, C.worn, { bevel: 0, smoothDeg: 5 });
  b.plate([[B.frontTop - 0.02, 1.2], [6.36, 1.25], [6.4, 1.235], [6.4, 1.262], [6.36, 1.278], [B.frontTop - 0.03, 1.228]], -W - 0.02, W + 0.02, C.jade, { bevel: 0.005 });
  b.both(() => {
    b.plate([[B.frontTop - 0.1, WALL - 0.02], [B.frontTop + 0.02, WALL + 0.02], [B.frontTop + 0.03, 1.16], [6.05, 1.225], [B.frontTop - 0.01, 1.225]], W + 0.006, W + 0.03, C.jade, { bevel: 0.004 });
    for (const z of [0.28, 0.62]) { b.plate([[B.front + 0.08, 0.3], [B.front + 0.14, 0.28], [B.frontTop + 0.045, 1.16], [6.3, 1.246], [B.frontTop, 1.21], [B.frontTop - 0.04, 0.86]], z - 0.016, z + 0.016, C.jade, { bevel: 0.004 }); b.plate([[B.frontTop, 1.226], [6.34, 1.274], [6.3, 1.305], [B.frontTop, 1.27]], z - 0.03, z + 0.03, C.jade, { bevel: 0.006 }); }
    b.mid(() => { for (const z of [0.4, 0.8]) { b.box(6.418, 1.25, z, 0.012, 0.03, 0.07, C.amber, 0); } });
  });
  b.excluded("ram tower and eye", () => { b.pin(R.eye[0], R.eye[1], -0.13, 0.13, 0.032, C.pin); b.pin(R.eye[0] - 0.16, R.eye[1] + 0.03, -0.09, 0.09, 0.05, C.jade); });
  return b.finish("bed", { mud: 0.4, mudTop: 0.75, dust: 0.45, wear: 0.95, edge: 0.45 });
}

/** Hangs from its top pins. Local origin is the pin line. */
export function gate(lod: Lod) {
  const b = new Builder(lod), h = 0.68, x = -0.012;
  b.box(x, -h / 2 + 0.02, 0, 0.03, h - 0.04, 2 * W + 0.06, C.jade, 0.005);
  b.box(x + 0.018, -h / 2 + 0.03, 0, 0.006, h - 0.1, 2 * W - 0.02, C.worn, 0);
  for (const y of [-0.035, -h + 0.04]) b.box(x - 0.035, y, 0, 0.055, 0.075, 2 * W + 0.06, C.jade, 0.012);
  for (const z of [-0.96, -0.33, 0.33, 0.96]) b.box(x - 0.033, -h / 2, z, 0.05, h - 0.16, 0.085, C.jade, 0.01);
  b.both(() => {
    b.plate(bone([0, 0], 0.045, [-0.02, -0.12], 0.04), W + 0.0675, W + 0.0885, C.steel, { bevel: 0.004 });
    b.mid(() => { b.box(x - 0.02, -h + 0.05, W + 0.045, 0.07, 0.06, 0.035, C.steel, 0.006); b.pin(x - 0.02, -h + 0.05, W + 0.03, W + 0.085, 0.02, C.pin, 10); });
  });
  b.pin(0, 0, -W - 0.1, W + 0.1, 0.022, C.pin, 12);
  b.mid(() => b.excluded("decals", () => { for (let i = 0; i < 10; i++) { const z = -0.9 + i * 0.2; b.cross(() => b.plate([[z - 0.08, -h + 0.008], [z + 0.02, -h + 0.008], [z + 0.08, -h + 0.072], [z - 0.02, -h + 0.072]], 0.0745, 0.0775, i % 2 ? C.cream : C.scarlet)); } }));
  return b.finish("gate", { mud: 0.5, mudTop: 0.1, dust: 0.3, wear: 0.95, edge: 0.45 });
}

/** Tube radii, barrel first. */
export const RAM_RADII = [0.112, 0.096, 0.081, 0.066, 0.052, 0.038];
/** Stage 0 is the barrel. Each tube runs along +x from the foot pin at full retraction. */
export function ramStage(i: number, lod: Lod) {
  const b = new Builder(lod), r = RAM_RADII[i], L = R.closed, last = i === RAM_RADII.length - 1, end = L + 0.006 * i;
  if (i === 0) {
    b.pin(0, 0, -0.135, 0.135, 0.062, C.jadeDark, 18, 0.008);
    b.lathe([[0, 0.03], [0.09, 0.045], [r, 0.08], [r, L - 0.06], [r + 0.012, L - 0.055], [r + 0.012, L], [RAM_RADII[1] + 0.002, L]], [0, 0, 0], [1, 0, 0], 24, C.jadeDark);
  } else {
    b.rod([0.08, 0, 0], [end, 0, 0], r, C.chrome, 22);
    if (!last) b.rod([end - 0.03, 0, 0], [end + 0.003, 0, 0], r + 0.006, C.steel, 22);
    // The last tube carries the eye.
    if (last) { b.rod([end - 0.01, 0, 0], [1.1, 0, 0], r * 1.1, C.steel, 16, r * 1.25); b.pin(1.14, 0, -0.078, 0.078, 0.055, C.steel, 18, 0.006); }
  }
  return b.finish(`ram-${i}`, { dust: 0, wear: 0.3 });
}
