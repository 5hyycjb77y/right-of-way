// Wheel loader, hinged in the middle. The bucket is worked by a rocker and link on the centre line, solved from fixed pin distances.
import { Builder, PAINT as C, arc, bone, noise3, rounded, strip, type Lod } from "./kit";
import { DEG, add, clamp, dist, rot, type P2 } from "./linkage";
import { createMachine, type Spec } from "./machine";
import { airCleaner, beacon, cab, cabGlass, chevrons, exhaust, fender, lamp, louvres, mirror, rail, steps, wheel, type CabShape, type WheelShape } from "./common";

const R = 0.76, AX = 1.5, HALF = 1.0, CAB: CabShape = { x0: -1.36, x1: -0.16, zl: -0.68, zr: 0.68, floor: 1.46, sill: 2.02, top: 3.12, rake: 0.08, number: "03", wheel: true };
/** Fixed pins. `arm` ones are in the arm's frame, `lug` in the bucket's, `front` ones on the front frame. */
export const PINS = { arm: [0.95, 1.86] as P2, bucket: [2.42, 0] as P2, rocker: [1.35, 0.28] as P2, low: 0.55, high: 0.4, bend: 175 * DEG, link: 1.02, lug: [-0.08, 0.42] as P2, tilt: [0.34, 2.0] as P2, lift: [0.5, 0.96] as P2, liftArm: [1.3, -0.12] as P2 };
/** Rocker and link angles for an arm angle and a bucket angle, both measured from level ground. */
export function solveLoader(arm: number, bucket: number) {
  const rel = bucket - arm, K = add(PINS.bucket, rot(PINS.lug, rel)), c = PINS.rocker, d = dist(K, c), cos = (PINS.low ** 2 + d * d - PINS.link ** 2) / (2 * PINS.low * d);
  if (Math.abs(cos) > 1) throw new RangeError(`the loader link cannot reach: arm ${arm}, bucket ${bucket}`);
  const low = Math.atan2(K[1] - c[1], K[0] - c[0]) - Math.acos(cos), P = add(c, rot([PINS.low, 0], low)); return { rel, low, foot: P, link: Math.atan2(K[1] - P[1], K[0] - P[0]) };
}
function rear(lod: Lod) {
  const b = new Builder(lod);
  b.plate(rounded([[-2.9, 0.62], [-0.3, 0.55], [-0.24, 0.72], [-0.24, 1.08], [-2.9, 1.08]], 0.05), -0.42, 0.42, C.marigold, { bevel: 0.03 });
  b.plan(() => { for (const y of [0.56, 1.0]) b.plate([[-0.42, -0.3], [-0.06, -0.15], ...arc(0, 0, 0.14, -70, 70, 6), [-0.06, 0.15], [-0.42, 0.3]], y, y + 0.07, C.marigold, { bevel: 0.01 }); }); b.rod([0, 0.52, 0], [0, 1.12, 0], 0.062, C.pin, 18, 0.062, 0.008);
  b.rod([-AX, R, -0.8], [-AX, R, 0.8], 0.13, C.cast, 18); b.lathe([[0, -0.28], [0.16, -0.24], [0.26, 0], [0.16, 0.24], [0, 0.28]], [-AX, R, 0], [1, R, 0], 20, C.cast);
  // Engine hood, tail weight and grille.
  b.plate(rounded([[-1.36, 1.05], [-3.0, 1.05], [-3.12, 1.2], [-3.08, 1.8], [-2.92, 1.98], [-1.36, 2.16]], 0.08, 4), -0.64, 0.64, C.marigold, { bevel: 0.06 });
  b.plan(() => b.plate(rounded([[-2.72, -1.02], [-3.2, -0.96], [-3.36, -0.6], [-3.36, 0.6], [-3.2, 0.96], [-2.72, 1.02]], 0.12, 4), 0.62, 1.2, C.jade, { bevel: 0.05 })); chevrons(b, -3.362, 0.8, 0.2, 0.58, 7);
  b.box(-3.105, 1.52, 0, 0.03, 0.46, 0.96, C.black, 0.004); b.mid(() => { for (let i = 0; i < 7; i++) b.box(-3.122, 1.34 + i * 0.062, 0, 0.02, 0.03, 0.96, C.grille, 0.005); b.both(() => { b.box(-3.1, 1.86, 0.5, 0.05, 0.08, 0.17, C.black); b.box(-3.13, 1.86, 0.5, 0.016, 0.055, 0.14, C.red, 0.004); lamp(b, [-2.98, 2.08, 0.46], [-1, -0.2, 0], 0.065); }); });
  louvres(b, -1.7, 1.6, 0.645, 0.5, 0.72); louvres(b, -2.28, 1.56, 0.645, 0.54, 0.68); louvres(b, -2.8, 1.5, 0.645, 0.36, 0.52); b.excluded("decals", () => b.both(() => b.mid(() => b.plate([[-1.44, 2.02], [-2.94, 1.86], [-2.94, 1.9], [-1.44, 2.065]], 0.638, 0.645, C.jade))));
  exhaust(b, -1.78, 2.1, 0.3, 0.95); airCleaner(b, -2.24, 2.06, -0.26);
  b.both(() => {
    // Mudguard, tank under the platform and the platform itself.
    fender(b, -AX, R, 0.9, 158, 14, 0.66, 1.28); b.mid(() => b.plate([...arc(-AX, R, 0.905, 158, 14, 18), ...arc(-AX, R, 0.85, 14, 158, 18)], 1.265, 1.29, C.frame, { bevel: 0.004 }));
    b.plate(rounded([[-0.62, 0.94], [-0.2, 0.94], [-0.2, 1.44], [-1.3, 1.44], [-1.3, 1.36], [-0.78, 1.2]], 0.05), 0.4, 0.98, C.marigold, { bevel: 0.02 }); b.box(-0.72, 1.452, 0.84, 1.1, 0.02, 0.34, C.steel, 0.004); b.fine(() => { for (let i = 0; i < 12; i++) b.box(-1.2 + i * 0.088, 1.466, 0.84, 0.02, 0.01, 0.3, C.worn, 0); });
    rail(b, [[-0.22, 1.46, 0.98], [-0.22, 2.2, 0.98], [-0.42, 2.42, 0.74]]); rail(b, [[-1.44, 2.14, 0.6], [-1.44, 2.42, 0.6], [-2.86, 2.28, 0.6], [-2.86, 1.98, 0.6]]);
    b.excluded("cylinder lugs and pins", () => { b.box(-0.55, 0.78, 0.43, 0.14, 0.18, 0.05, C.marigold, 0.008); b.rod([-0.55, 0.7, 0.36], [-0.55, 0.86, 0.36], 0.034, C.pin, 12); });
  });
  steps(b, -0.42, [0.5, 0.72, 0.94], -1.12, -0.98); steps(b, -0.42, [0.5, 0.72, 0.94], 0.98, 1.12); b.box(-0.76, 1.42, 0, 1.2, 0.1, 1.34, C.frame, 0.012);
  cab(b, CAB); beacon(b, -1.16, 3.22, -0.42); mirror(b, -0.24, 2.94, 0.68, 1); mirror(b, -0.24, 2.94, -0.68, -1);
  return b.finish("loader-rear", { mud: 0.75, mudTop: 1.45, dust: 0.4, wear: 0.6, edge: 0.45 });
}
function front(lod: Lod) {
  const b = new Builder(lod), n = lod === 0 ? 7 : 4;
  b.plan(() => { for (const y of [0.64, 0.92]) b.plate([[0.4, -0.3], [0.06, -0.15], ...arc(0, 0, 0.13, 250, 110, 6), [0.06, 0.15], [0.4, 0.3]], y, y + 0.07, C.marigold, { bevel: 0.01 }); });
  b.both(() => {
    b.plate([[0.28, 0.58], [1.9, 0.56], [2.02, 0.7], [1.96, 0.94], [1.42, 1.2], ...arc(PINS.arm[0], PINS.arm[1], 0.19, -10, 170, n), [0.62, 1.5], [0.28, 1.16]], 0.27, 0.33, C.marigold, { bevel: 0.012, holes: [rounded([[0.62, 0.92], [1.12, 0.92], [1.0, 1.42], [0.78, 1.3]], 0.07)] });
    b.rod([PINS.arm[0], PINS.arm[1], 0.32], [PINS.arm[0], PINS.arm[1], 0.42], 0.13, C.marigold, 20, 0.13, 0.01);
    b.plate([[0.24, 1.2], [0.62, 1.34], [0.66, 1.72], ...arc(PINS.tilt[0], PINS.tilt[1], 0.09, 20, 200, 6)], 0.075, 0.11, C.marigold, { bevel: 0.008 });
    b.excluded("cylinder lugs and pins", () => { b.plate(bone(PINS.lift, 0.1, [0.72, 0.86], 0.12), 0.33, 0.35, C.marigold, { bevel: 0.005 }); b.pin(PINS.lift[0], PINS.lift[1], 0.3, 0.47, 0.045, C.pin, 14, 0.006); b.pin(PINS.arm[0], PINS.arm[1], 0.3, 0.58, 0.06, C.pin, 16, 0.006); b.box(0.45, 0.78, 0.36, 0.14, 0.18, 0.06, C.marigold, 0.008); b.rod([0.45, 0.7, 0.36], [0.45, 0.86, 0.36], 0.034, C.pin, 12); });
    fender(b, AX, R, 0.9, 150, 40, 0.7, 1.28); b.box(0.9, 1.28, 0.56, 0.3, 0.05, 0.4, C.marigold, 0.01); b.excluded("work lamps", () => { b.rod([0.95, 1.5, 1.0], [0.95, 1.96, 1.0], 0.024, C.frame, 10); }); lamp(b, [0.97, 2.02, 1.0], [1, -0.12, 0], 0.095); b.mid(() => b.box(0.93, 1.9, 1.0, 0.05, 0.06, 0.1, C.amber, 0.01));
  });
  b.box(1.1, 0.82, 0, 1.6, 0.46, 0.56, C.marigold, 0.03); b.box(0.45, 1.24, 0, 0.3, 0.12, 0.56, C.marigold, 0.01); b.rod([PINS.arm[0], 1.5, -0.3], [PINS.arm[0], 1.5, 0.3], 0.07, C.marigold, 16); b.excluded("cylinder lugs and pins", () => b.pin(PINS.tilt[0], PINS.tilt[1], -0.14, 0.14, 0.04, C.pin, 14, 0.006));
  b.rod([AX, R, -0.8], [AX, R, 0.8], 0.13, C.cast, 18); b.lathe([[0, -0.28], [0.16, -0.24], [0.26, 0], [0.16, 0.24], [0, 0.28]], [AX, R, 0], [9, R, 0], 20, C.cast);
  b.mid(() => { for (const z of [-0.2, -0.14, 0.14, 0.2]) b.pipe([[0.3, 1.06, z], [0.4, 1.32, z], [0.78, 1.36, z]], 0.013, C.steel, 6, 0.06); });
  return b.finish("loader-front", { mud: 0.8, mudTop: 1.4, dust: 0.4, wear: 0.75 });
}
function arm(lod: Lod) {
  const b = new Builder(lod), n = lod === 0 ? 8 : 4, L = PINS.bucket[0];
  b.both(() => {
    b.plate([...arc(0, 0, 0.17, 100, 265, n), [0.7, -0.1], ...arc(PINS.liftArm[0], PINS.liftArm[1], 0.1, 200, 340, 6), [1.75, 0.0], ...arc(L, 0, 0.125, -100, 80, n), [1.95, 0.27], [1.5, 0.42], [1.1, 0.42], [0.6, 0.31]], 0.44, 0.52, C.marigold, { bevel: 0.014 });
    b.rod([0, 0, 0.42], [0, 0, 0.55], 0.12, C.marigold, 20, 0.12, 0.012); b.rod([L, 0, 0.42], [L, 0, 0.54], 0.105, C.steel, 20, 0.105, 0.01); b.excluded("decals", () => b.mid(() => { b.plate([[0.5, 0.06], [1.05, 0.17], [1.05, 0.25], [0.5, 0.14]], 0.521, 0.526, C.jade); for (let i = 0; i < 3; i++) { const x = 1.62 + i * 0.13; b.plate([[x, 0.1], [x + 0.07, 0.09], [x + 0.11, 0.2], [x + 0.04, 0.22]], 0.521, 0.526, C.jade); } }));
    b.excluded("cylinder lugs and pins", () => { b.pin(PINS.liftArm[0], PINS.liftArm[1], 0.3, 0.55, 0.045, C.pin, 14, 0.006); });
  });
  b.rod([PINS.rocker[0], PINS.rocker[1], -0.45], [PINS.rocker[0], PINS.rocker[1], 0.45], 0.1, C.marigold, 22);
  return b.finish("loader-arm", { mud: 0.35, mudTop: 0.7, dust: 0.5, wear: 0.75 });
}
function rocker(lod: Lod) {
  const b = new Builder(lod), h = rot([PINS.high, 0], PINS.bend); b.plate(bone([0, 0], 0.17, [PINS.low, 0], 0.085), -0.062, 0.062, C.marigold, { bevel: 0.014 }); b.plate(bone([0, 0], 0.165, h, 0.08), -0.06, 0.06, C.marigold, { bevel: 0.014 });
  b.pin(0, 0, -0.1, 0.1, 0.135, C.marigold, 22, 0.01); b.excluded("cylinder lugs and pins", () => { b.pin(PINS.low, 0, -0.13, 0.13, 0.04, C.pin, 14, 0.006); b.pin(h[0], h[1], -0.09, 0.09, 0.036, C.pin); }); return b.finish("loader-rocker", { mud: 0.3, mudTop: 0.6, dust: 0.4, wear: 0.85 });
}
function link(lod: Lod) { const b = new Builder(lod); b.both(() => b.plate(bone([0, 0], 0.075, [PINS.link, 0], 0.075), 0.074, 0.104, C.steel, { bevel: 0.008 })); b.mid(() => b.box(PINS.link / 2, 0, 0, 0.3, 0.05, 0.15, C.steel, 0.008)); return b.finish("loader-link", { mud: 0.5, mudTop: 0.6, dust: 0.3, wear: 0.9 }); }
/** Bucket shell in section: cutting edge, floor, back, spill guard. The pin is the origin. */
export const SCOOP: P2[] = [[1.24, -0.16], [0.42, -0.16], [0.2, -0.12], [0.09, 0.02], [0.07, 0.3], [0.13, 0.62], [0.27, 0.92]];
const floorAt = (x: number) => (x > 0.42 ? -0.16 : x > 0.2 ? -0.12 - 0.04 * (x - 0.2) / 0.22 : 0.02 - 0.14 * clamp((x - 0.09) / 0.11, 0, 1));
function scoop(lod: Lod) {
  const b = new Builder(lod), H = 1.32, t = 0.026;
  b.plate(strip(SCOOP, t), -H + 0.02, H - 0.02, C.marigold, { bevel: 0, smoothDeg: 50 }); b.plate(strip(SCOOP.map(([x, y]): P2 => [x + 0.004, y + 0.03]), 0.004), -H + 0.05, H - 0.05, C.worn, { bevel: 0, smoothDeg: 50 });
  b.both(() => { b.plate([...SCOOP, [0.62, 0.52], [1.12, -0.02]], H - 0.045, H, C.marigold, { bevel: 0.01 }); b.plate([[1.24, -0.17], [1.24, -0.12], [1.12, 0.0], [0.62, 0.55], [0.56, 0.5], [1.06, -0.08], [1.06, -0.17]], H - 0.052, H + 0.012, C.steel, { bevel: 0.006 });
    for (const [z0, z1] of [[0.355, 0.41], [0.56, 0.615]] as const) b.plate([...arc(0, 0, 0.12, 100, 270, 7), [0.3, -0.18], [0.2, -0.13], [0.09, 0.02], [0.09, 0.22]], z0, z1, C.marigold, { bevel: 0.01 });
    b.plate([[0.09, 0.1], ...arc(PINS.lug[0], PINS.lug[1], 0.085, 250, 90, 7), [0.12, 0.56]], 0.112, 0.15, C.marigold, { bevel: 0.01 }); b.excluded("cylinder lugs and pins", () => b.pin(0, 0, 0.34, 0.64, 0.055, C.pin, 14, 0.006)); });
  b.excluded("cylinder lugs and pins", () => b.pin(PINS.lug[0], PINS.lug[1], -0.17, 0.17, 0.042, C.pin, 14, 0.006));
  b.plate([[1.0, -0.185], [1.36, -0.185], [1.37, -0.175], [1.2, -0.13], [1.0, -0.13]], -H - 0.012, H + 0.012, C.pin, { bevel: 0.004 }); b.mid(() => { for (let i = 0; i < 8; i++) { const z = -H + 0.09 + i * (2 * H - 0.18) / 7; b.plate([[1.14, -0.2], [1.34, -0.2], [1.54, -0.18], [1.36, -0.11], [1.14, -0.11]], z - 0.05, z + 0.05, C.cast, { bevel: 0.01 }); } });
  b.mid(() => { b.box(0.04, 0.72, 0, 0.12, 0.09, 2 * H - 0.2, C.marigold, 0.012); for (const z of [-1.0, 1.0]) b.plate(strip([[0.2, -0.13], [0.08, 0.02], [0.06, 0.3], [0.12, 0.62]], -0.06), z - 0.03, z + 0.03, C.marigold, { bevel: 0.006 }); });
  b.excluded("mud clods", () => { for (let i = 0; i < 20; i++) { const u = noise3(i * 2.7, 0, 0, 12), v = noise3(i * 4.1, 0, 5, 13); b.clod(0.45 + 0.7 * u, -0.125, (v - 0.5) * 2.4, 0.035 + 0.04 * u, i + 90, 0.45); } });
  return b.finish("loader-bucket", { mud: 0.75, mudTop: 0.75, dust: 0.3, wear: 1, edge: 0.4 });
}
const W = (face: 1 | -1): WheelShape => ({ R, w: 0.56, rim: 0.37, lugs: 15, face }), HUBS: [string, string, number, 1 | -1][] = [["rl", "root", -AX, -1], ["rr", "root", -AX, 1], ["fl", "front", AX, -1], ["fr", "front", AX, 1]], half = 1.235;
export const LOADER: Spec = {
  name: "loader", title: "Wheel loader", number: "03",
  joints: [{ key: "arm", label: "Arm up", unit: "°", min: -44, max: 44, home: -34 }, { key: "bucket", label: "Bucket back", unit: "°", min: -45, max: 45, home: 38 }, { key: "steer", label: "Steer left", unit: "°", min: -35, max: 35, home: 0 }, { key: "load", label: "Soil held", unit: "%", min: 0, max: 100, home: 0 }],
  groups: { front: ["root", [0, 0, 0]], arm: ["front", [PINS.arm[0], PINS.arm[1], 0]], rocker: ["arm", [PINS.rocker[0], PINS.rocker[1], 0]], link: ["arm", [0, 0, 0]], bucket: ["arm", [PINS.bucket[0], 0, 0]], ...Object.fromEntries(HUBS.map(([k, on, x, s]) => [`wheel-${k}`, [on, [x, R, s * HALF]] as const])) },
  parts: [{ name: "loader-rear", make: rear, on: "root", skin: "clean" }, { name: "loader-front", make: front, on: "front", skin: "clean" }, { name: "loader-arm", make: arm, on: "arm", skin: "clean" }, { name: "loader-rocker", make: rocker, on: "rocker", skin: "clean" }, { name: "loader-link", make: link, on: "link", skin: "clean" }, { name: "loader-bucket", make: scoop, on: "bucket", skin: "clean" }, { name: "loader-glass", make: cabGlass("loader-glass", CAB), on: "root", skin: "glass" },
    ...HUBS.map(([k, , , s]) => ({ name: s < 0 ? "loader-wheel-l" : "loader-wheel-r", make: wheel(s < 0 ? "loader-wheel-l" : "loader-wheel-r", W(s)), on: `wheel-${k}`, skin: "muddy" as const }))],
  rams: [
    ...[-0.385, 0.385].map((z, i) => ({ name: `loader-lift-${i}`, spec: { barrel: 1.12, rod: 1.18, r: 0.056, rodR: 0.036, z: [0], eye: 0.045 }, from: ["front", [PINS.lift[0], PINS.lift[1], z]] as const, to: ["arm", [PINS.liftArm[0], PINS.liftArm[1], z]] as const })),
    { name: "loader-tilt", spec: { barrel: 1.22, rod: 1.24, r: 0.068, rodR: 0.04, z: [0], eye: 0.06 }, from: ["front", [PINS.tilt[0], PINS.tilt[1], 0]], to: ["rocker", [...rot([PINS.high, 0], PINS.bend), 0] as [number, number, number]] },
    ...[-0.36, 0.36].map((z, i) => ({ name: `loader-steer-${i}`, spec: { barrel: 0.62, rod: 0.62, r: 0.04, rodR: 0.024, z: [0], eye: 0.035 }, from: ["root", [-0.55, 0.78, z]] as const, to: ["front", [0.45, 0.78, z]] as const })),
  ],
  soil: { on: "bucket", field: { nx: 16, nz: 24, x0: 0.1, x1: 1.24, half: half + 0.03, base: x => floorAt(x) + 0.03, up: 1, seed: 41 }, full: 1.45, hi: 1.5, shape: (level, x, z) => { const u = (x - 0.1) / 1.14, room = Math.max(0, 0.84 - 1.02 * u), heap = 0.34 * Math.sin(Math.PI * clamp(u * 0.9 + 0.05, 0, 1)) * (1 - Math.abs(z / 1.3) ** 2.6); return Math.min(room, level * (0.95 - 0.6 * u)) + clamp(level - 0.45, 0, 0.75) * 1.3 * heap * (0.85 + 0.3 * noise3(x * 5, z * 5, 0, 8)); } },
  move(p, g) {
    const a = p.arm * DEG, w = p.bucket * DEG, s = solveLoader(a, w); g.front.rotation.y = p.steer * DEG; g.arm.rotation.z = a; g.bucket.rotation.z = s.rel; g.rocker.rotation.z = s.low; g.link.position.set(s.foot[0], s.foot[1], 0); g.link.rotation.z = s.link;
  },
  roll(l, r, g) { for (const [k, , , s] of HUBS) g[`wheel-${k}`].rotation.z = -(s < 0 ? l : r) / R; },
};
export const createLoader = (o?: { lod?: Lod }) => createMachine(LOADER, o);
export const loaderParts = { "loader-rear": rear, "loader-front": front, "loader-arm": arm, "loader-rocker": rocker, "loader-link": link, "loader-bucket": scoop, "loader-wheel-l": wheel("loader-wheel-l", W(-1)), "loader-wheel-r": wheel("loader-wheel-r", W(1)) };
