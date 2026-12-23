// Geometry of each rigid excavator link, in that link's own frame. Original design; no make or model is copied.
import { Matrix4 } from "three";
import { Builder, PAINT as C, arc, bone, rounded, strip, noise3, type Lod, type Paint } from "./kit";
import { EXCAVATOR as X, RIG, type P2, type P3 } from "./linkage";

/** Stencil numerals drawn as thin plates, so no font is needed. */
export function numeral(b: Builder, text: string, x: number, y: number, h: number, z: number, paint: Paint) {
  const w = h * 0.62, t = h * 0.19, g = h * 0.028;
  const bars: Record<string, [number, number, number, number][]> = {
    "0": [[0, t, t, h - 2 * t], [w - t, t, t, h - 2 * t], [0, 0, w / 2 - g, t], [w / 2 + g, 0, w / 2 - g, t], [0, h - t, w / 2 - g, t], [w / 2 + g, h - t, w / 2 - g, t]],
    "1": [[w * 0.36, 0, t, h], [w * 0.12, h - t * 1.7, w * 0.2, t * 0.9]],
  };
  [...text].forEach((c, i) => { for (const [a, d, sw, sh] of bars[c] ?? []) b.box(x + i * (w + t * 0.7) + a + sw / 2, y + d + sh / 2, z, sw, sh, 0.006, paint, 0); });
}
const pinWithKeeper = (b: Builder, x: number, y: number, half: number, r: number) => {
  b.pin(x, y, -half, half, r, C.pin, 14, 0.006);
  b.fine(() => { for (const s of [-1, 1]) { b.box(x + r * 0.9, y + r * 0.9, s * (half - 0.008), r * 1.5, 0.022, 0.01, C.steel, 0); b.bolt(x + r * 1.4, y + r * 0.9, s * (half - 0.003), "z", s as 1 | -1, 0.01); } });
};

// ---------------------------------------------------------------- undercarriage
const TRACK = { cx: 1.72, cy: 0.455, r: 0.405, z: 1.0, w: 0.5, sag: 0.03 };
/** Point and heading at distance s along the track loop, clockwise from the front of the ground run. */
function trackPath(s: number): { p: P2; a: number } {
  const { cx, cy, r, sag } = TRACK, L = 2 * cx, A = Math.PI * r;
  if (s < L) return { p: [cx - s, cy - r], a: Math.PI };
  s -= L; if (s < A) { const t = -Math.PI / 2 - s / r; return { p: [-cx + r * Math.cos(t), cy + r * Math.sin(t)], a: t - Math.PI / 2 }; }
  s -= A; if (s < L) { const u = s / L, k = Math.sin(u * 3 * Math.PI) ** 2; return { p: [-cx + s, cy + r - sag * k], a: 0 }; }
  s -= L; const t = Math.PI / 2 - s / r; return { p: [cx + r * Math.cos(t), cy + r * Math.sin(t)], a: t - Math.PI / 2 };
}
const trackLoop = (off: number, n: number): P2[] => [...arc(-TRACK.cx, TRACK.cy, TRACK.r + off, 270, 90, n), ...arc(TRACK.cx, TRACK.cy, TRACK.r + off, 90, -90, n)];

export function undercarriage(lod: Lod) {
  const b = new Builder(lod), { cx, cy, r, z, w } = TRACK, total = 4 * cx + 2 * Math.PI * r, shoes = 54;
  b.both(() => {
    if (lod === 2) b.plate([...arc(-cx, cy, 0.455, 270, 90, 4), ...arc(cx, cy, 0.455, 90, -90, 4)], z - w / 2, z + w / 2, C.track);
    else {
      for (let i = 0; i < shoes; i++) {
        const { p, a } = trackPath(total * (i + 0.5) / shoes);
        b.move(p[0], p[1], z, () => b.turn("z", a, () => {
          b.box(0, 0, 0, total / shoes - 0.012, 0.028, w, C.track, 0);
          b.fine(() => { b.box(-0.045, 0.031, 0, 0.018, 0.036, w - 0.01, C.worn, 0); b.box(0.03, 0.025, 0, 0.016, 0.024, w - 0.01, C.worn, 0); });
        }));
      }
      b.plate(trackLoop(-0.02, b.seg(12)), z - 0.085, z + 0.085, C.cast, { holes: [trackLoop(-0.065, b.seg(12))] });
    }
    // Front idler, toothed rear sprocket with its final drive, and the rollers.
    b.mid(() => {
      b.lathe([[0, 0], [0.09, 0], [0.09, 0.05], [0.25, 0.09], [0.33, 0.07], [0.335, 0.27], [0.25, 0.25], [0.09, 0.29], [0.09, 0.36], [0, 0.36]], [cx, cy, z - 0.18], [cx, cy, z], 26, C.cast);
      const teeth = 15, gear = Array.from({ length: teeth * 4 }, (_, i): P2 => { const a = i / (teeth * 4) * 2 * Math.PI, q = [0.33, 0.375, 0.375, 0.33][i % 4]; return [-cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
      b.plate(gear, z - 0.035, z + 0.035, C.cast, { bevel: 0.008, smoothDeg: 5 });
      b.lathe([[0, 0], [0.25, 0], [0.25, 0.16], [0.225, 0.19], [0.15, 0.2], [0.14, 0.235], [0, 0.235]], [-cx, cy, z], [-cx, cy, z + 1], 24, C.marigold);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI; b.bolt(-cx + 0.19 * Math.cos(a), cy + 0.19 * Math.sin(a), z + 0.193, "z", 1, 0.016); }
      for (let i = 0; i < 6; i++) b.lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0.125, 0.04], [0.125, 0.075], [0.095, 0.085], [0.095, 0.255], [0.125, 0.265], [0.125, 0.3], [0.05, 0.31], [0, 0.32]], [-1.15 + i * 0.46, 0.2, z - 0.17], [-1.15 + i * 0.46, 0.2, z], 12, C.cast);
      for (const x of [-0.6, 0.55]) { b.lathe([[0, 0], [0.075, 0], [0.075, 0.24], [0.04, 0.25], [0.04, 0.3], [0, 0.3]], [x, 0.735, z - 0.13], [x, 0.735, z], 12, C.cast); b.box(x, 0.65, z + 0.16, 0.09, 0.17, 0.05, C.marigold); }
    });
    b.plate(rounded([[-1.36, 0.31], [1.22, 0.31], [1.36, 0.42], [1.3, 0.56], [0.9, 0.61], [-0.95, 0.61], [-1.36, 0.56]], 0.05), z - 0.14, z + 0.2, C.marigold, { bevel: 0.03 });
    b.mid(() => {
      b.box(-0.02, 0.45, z + 0.205, 1.9, 0.13, 0.03, C.marigold, 0.012);
      b.plate(rounded([[1.2, 0.36], [1.86, 0.4], [1.86, 0.51], [1.2, 0.55]], 0.03), z + 0.185, z + 0.215, C.marigold, { bevel: 0.01 });
      b.box(-0.25, 0.27, z + 0.17, 1.5, 0.09, 0.02, C.marigold, 0.006);
    });
    for (let i = 0; i < 9; i++) b.bolt(-0.82 + i * 0.2, 0.45, z + 0.22, "z", 1, 0.015);
    b.fine(() => { for (const x of [-0.7, 0.72]) { b.box(x, 0.68, z + 0.23, 0.36, 0.035, 0.07, C.steel); for (const d of [-0.15, 0.15]) b.box(x + d, 0.64, z + 0.215, 0.03, 0.06, 0.04, C.steel, 0); } });
    // Legs from the centre casting to the track frames.
    for (const x of [-0.62, 0.62]) b.cross(() => b.move(0, 0, -x, () => b.plate([[0.25, 0.42], [0.92, 0.36], [0.92, 0.58], [0.25, 0.78]], -0.17, 0.17, C.marigold, { bevel: 0.025 })));
    b.excluded("mud clods", () => {
      for (let i = 0; i < 15; i++) { const u = noise3(i * 3.1, 1, 0, 5), v = noise3(i * 5.7, 2, 0, 6); b.clod(-1.25 + 2.5 * ((i + u) / 15), 0.6 + 0.02 * v, z - 0.1 + 0.27 * v, 0.1 + 0.09 * u, i + 3, 0.24); }
      for (let i = 0; i < 7; i++) { const { p } = trackPath(total * noise3(i * 7.3, 4, 0, 8)); b.clod(p[0], Math.max(0.03, p[1]), z + (noise3(i, 9, 0, 2) - 0.5) * 0.42, 0.055, i + 40, 0.4); }
      for (let i = 0; i < 5; i++) b.clod(-0.92 + i * 0.46, 0.27, z + 0.17, 0.06, i + 70, 0.7);
    });
  });
  b.plan(() => b.plate(rounded([[-0.8, -0.52], [0.8, -0.52], [0.8, 0.52], [-0.8, 0.52]], 0.16), 0.4, 0.78, C.marigold, { bevel: 0.03 }));
  b.rod([0, 0.76, 0], [0, 0.86, 0], 0.64, C.cast, 40, 0.62);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI; b.bolt(0.595 * Math.cos(a), 0.86, 0.595 * Math.sin(a), "y", 1, 0.015); }
  return b.finish("undercarriage", { mud: 0.95, mudTop: 1.05, dust: 0.45, wear: 0.9, edge: 0.7 });
}

// ---------------------------------------------------------------- slewing house
const W = 1.22;
export function house(lod: Lod) {
  const b = new Builder(lod);
  b.rod([0, 0.86, 0], [0, 1.0, 0], 0.57, C.cast, 36);
  // Deck, stepped back beside the boom foot.
  b.plan(() => b.plate(rounded([[0.98, -0.42], [0.98, 0.42], [0.3, 0.46], [0.18, W], [-1.62, W], [-1.62, -W], [0.18, -W], [0.3, -0.46]], 0.05), 0.985, 1.09, C.marigold, { bevel: 0.014 }));
  b.both(() => { b.box(-0.72, 1.035, W - 0.012, 1.72, 0.17, 0.05, C.jade, 0.012); });
  // Boom foot brackets, base pins for the lift cylinders, and a cross tube.
  b.both(() => {
    b.plate([[-0.62, 1.07], [0.96, 1.07], [0.9, 1.26], ...arc(0.6, 1.9, 0.17, 5, 175, 9), [0.2, 1.62], [-0.62, 1.28]], 0.212, 0.248, C.marigold, { bevel: 0.008, holes: [rounded([[0.02, 1.2], [0.42, 1.2], [0.5, 1.56], [0.32, 1.56]], 0.06)] });
    b.plate(bone([0.66, 1.08], 0.105, [0.72, 1.2], 0.07), 0.262, 0.286, C.marigold, { bevel: 0.006 });
    b.plate(bone([0.66, 1.08], 0.105, [0.72, 1.2], 0.07), 0.384, 0.41, C.marigold, { bevel: 0.006 });
    b.rod([0.6, 1.9, 0.24], [0.6, 1.9, 0.285], 0.105, C.marigold, 20, 0.105, 0.012);
  });
  b.excluded("cylinder lugs and pins", () => { b.pin(0.72, 1.2, -0.425, 0.425, 0.04, C.pin); pinWithKeeper(b, 0.6, 1.9, 0.305, 0.055); });
  b.pin(0.05, 1.42, -0.22, 0.22, 0.05, C.marigold);
  // Counterweight, swung to a 2.18 m tail radius.
  const tail = arc(0, 0, 2.18, 180 - 33.4, 180 + 33.4, lod === 0 ? 18 : 8);
  b.plan(() => {
    b.plate([[-1.6, W - 0.02], ...tail, [-1.6, -W + 0.02]], 1.0, 1.98, C.marigold, { bevel: 0.055 });
    b.plate([[-1.6, W - 0.12], ...arc(0, 0, 2.1, 180 - 31, 180 + 31, lod === 0 ? 14 : 6), [-1.6, -W + 0.12]], 1.97, 2.06, C.jade, { bevel: 0.03 });
  });
  b.mid(() => {
    for (const z of [-0.62, 0.62]) { b.pipe([[-1.86, 2.03, z - 0.09], [-1.86, 2.17, z - 0.09], [-1.86, 2.17, z + 0.09], [-1.86, 2.03, z + 0.09]], 0.018, C.steel, 7, 0.07); }
    b.excluded("decals", () => {
      // Tail chevrons follow the casting's curve.
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 6.1 * Math.PI / 180; b.turn("y", Math.PI + a, () => b.cross(() => b.plate([[-0.085, 1.12], [0.02, 1.12], [0.105, 1.34], [0, 1.34]], -2.186, -2.176, i % 2 ? C.cream : C.scarlet))); }
      b.cross(() => numeral(b, "01", -0.2, 1.5, 0.3, 2.182, C.cream));
    });
    for (const z of [-0.95, 0.95]) { b.box(-1.93, 1.86, z, 0.05, 0.07, 0.15, C.black); b.box(-1.957, 1.86, z, 0.02, 0.045, 0.12, C.red, 0.004); }
  });
  // Engine bay across the back and down the right side, with rolled shoulders.
  const hood = (z0: number, z1: number, top: number): P2[] => [[z0, 1.08], [z1, 1.08], ...arc(z1 - 0.17, top - 0.17, 0.17, 0, 90, lod === 0 ? 6 : 3), [z0, top]];
  b.cross(() => {
    b.plate([[-W + 0.02, 1.08], [W - 0.02, 1.08], ...arc(W - 0.19, 1.87, 0.17, 0, 90, lod === 0 ? 6 : 3), ...arc(-W + 0.19, 1.87, 0.17, 90, 180, lod === 0 ? 6 : 3)], 1.17, 1.61, C.marigold, { bevel: 0.02 });
    b.plate(hood(0.35, W - 0.02, 2.04), 0.3, 1.18, C.marigold, { bevel: 0.02 });
  });
  b.mid(() => {
    // Doors, louvres, hinges and latches on the right flank and behind the cab.
    for (const [x, w] of [[-0.98, 0.36], [-0.56, 0.42]] as const) {
      b.box(x, 1.5, W - 0.018, w, 0.66, 0.02, C.marigold, 0.01);
      b.fine(() => { for (let i = 0; i < 8; i++) b.move(x, 1.36 + i * 0.055, W - 0.004, () => b.turn("x", 0.55, () => b.box(0, 0, 0, w * 0.72, 0.034, 0.008, C.frame, 0))); for (const y of [1.25, 1.75]) b.pin(x - w / 2, y, W - 0.02, W + 0.008, 0.014, C.steel, 8); b.box(x + w * 0.38, 1.27, W + 0.004, 0.05, 0.022, 0.02, C.chrome, 0.004); });
    }
    b.both(s => { b.box(-1.39, 1.5, W - 0.018, 0.34, 0.66, 0.02, C.marigold, 0.01); b.fine(() => { if (s < 0) for (let i = 0; i < 9; i++) b.move(-1.39, 1.3 + i * 0.05, W - 0.004, () => b.turn("x", 0.55, () => b.box(0, 0, 0, 0.26, 0.032, 0.008, C.frame, 0))); else { b.box(-1.39, 1.5, W - 0.005, 0.26, 0.42, 0.006, C.grille, 0); for (let i = 0; i < 6; i++) b.box(-1.39, 1.34 + i * 0.065, W + 0.001, 0.26, 0.012, 0.008, C.steel, 0); } }); });
    b.excluded("decals", () => { b.box(-0.95, 1.17, W, 1.26, 0.055, 0.012, C.cream, 0); });
  });
  // Exhaust and air cleaner.
  b.excluded("exhaust and air cleaner", () => {
    b.rod([-0.95, 2.02, 0.78], [-0.95, 2.1, 0.78], 0.055, C.black, 14); b.rod([-0.95, 2.1, 0.78], [-0.95, 2.52, 0.78], 0.085, C.worn, 18, 0.085, 0.025);
    b.pipe([[-0.95, 2.5, 0.78], [-0.95, 2.8, 0.78], [-1.05, 2.92, 0.78]], 0.034, C.worn, 10, 0.1);
    b.mid(() => { b.rod([-0.62, 2.02, 0.72], [-0.62, 2.22, 0.72], 0.05, C.black, 12); b.lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.13, 0.11], [0.09, 0.16], [0, 0.175]], [-0.62, 2.2, 0.72], [-0.62, 3, 0.72], 18, C.jade); });
  });
  // Fuel tank and step on the right front corner.
  b.plan(() => b.plate(rounded([[-0.28, -W + 0.02], [0.17, -W + 0.02], [0.17, -0.5], [-0.28, -0.5]], 0.07, 4), 1.09, 1.66, C.marigold, { bevel: 0.025 }));
  b.mid(() => {
    b.box(-0.055, 1.672, 0.86, 0.36, 0.014, 0.6, C.steel, 0); b.fine(() => { for (let i = 0; i < 7; i++) b.box(-0.055, 1.682, 0.62 + i * 0.08, 0.34, 0.01, 0.014, C.worn, 0); });
    b.rod([-0.17, 1.66, 0.62], [-0.17, 1.73, 0.62], 0.05, C.chrome, 14, 0.05, 0.008);
    b.excluded("handrails, steps and mirror", () => {
      b.pipe([[0.14, 1.1, W + 0.05], [0.14, 2.3, W + 0.05], [-0.28, 2.3, W + 0.05], [-0.28, 2.0, W - 0.04]], 0.016, C.cream, 8, 0.08);
      b.pipe([[-0.35, 2.03, 0.42], [-0.35, 2.36, 0.42], [-1.5, 2.36, 0.42], [-1.5, 2.03, 0.42]], 0.015, C.cream, 8, 0.08); b.pipe([[-0.9, 2.36, 0.42], [-0.9, 2.03, 0.42]], 0.015, C.cream, 8);
      b.pipe([[0.17, 2.55, -W], [0.2, 2.6, -W - 0.1], [0.2, 2.3, -W - 0.1]], 0.012, C.black, 7, 0.05); b.box(0.2, 2.36, -W - 0.1, 0.03, 0.32, 0.15, C.black, 0.01); b.box(0.183, 2.36, -W - 0.1, 0.006, 0.28, 0.12, C.chrome, 0);
      b.pipe([[-0.6, 1.5, -W], [-0.6, 1.5, -W - 0.05], [-0.6, 2.2, -W - 0.05], [-0.6, 2.2, -W]], 0.013, C.chrome, 7, 0.04);
    });
  });
  // Valve bank, oil tank and hard lines between the brackets.
  b.mid(() => {
    b.box(-0.82, 1.3, 0, 0.5, 0.42, 0.54, C.frame, 0.02); b.rod([-1.12, 1.66, 0.02], [-0.42, 1.66, 0.02], 0.17, C.jade, 22, 0.17, 0.03); b.rod([-0.6, 1.8, 0.02], [-0.6, 1.88, 0.02], 0.045, C.chrome, 12);
    b.box(-0.32, 1.2, 0, 0.3, 0.2, 0.34, C.cast, 0.012);
    b.fine(() => { for (let i = 0; i < 5; i++) { const z = -0.12 + i * 0.06; b.pipe([[-0.3, 1.28, z], [-0.3, 1.4 + 0.03 * i, z], [0.1, 1.55, z], [0.14, 1.72, z]], 0.014, C.steel, 6, 0.06); b.box(-0.18, 1.32, z, 0.05, 0.05, 0.035, C.steel, 0); } });
    b.box(0.13, 1.72, 0, 0.05, 0.09, 0.36, C.frame, 0.008);
  });
  cab(b);
  return b.finish("house", { mud: 0.55, mudTop: 1.35, dust: 0.35, wear: 0.6, edge: 0.42 });
}

const CAB = { x0: -1.1, x1: 0.18, zl: -1.22, zr: -0.36, sill: 1.72, top: 2.86 };
function cab(b: Builder) {
  const { x0, x1, zl, zr, sill, top } = CAB, mid = (zl + zr) / 2, wide = zr - zl, n = b.lod === 0 ? 4 : 2;
  const upper: P2[] = [[x0, sill], [x1, sill], [0.075, top], [x0 + 0.05, top]];
  const side = (z0: number, z1: number, holes: P2[][]) => {
    b.plate([[x0, 1.09], [x1 - 0.01, 1.09], [x1, sill], [x0, sill]], z0, z1, C.marigold, { bevel: 0.006 });
    b.plate(upper, z0, z1, C.cream, { bevel: 0.006, holes: holes.map(h => rounded(h, 0.06, n)) });
  };
  side(zl, zl + 0.045, [[[-0.5, 1.79], [0.115, 1.79], [0.03, 2.77], [-0.5, 2.77]], [[-1.01, 1.86], [-0.62, 1.86], [-0.62, 2.77], [-0.98, 2.77]]]);
  side(zr - 0.045, zr, [[[-1.0, 1.79], [0.115, 1.79], [0.03, 2.77], [-0.96, 2.77]]]);
  b.box(x1 - 0.022, 1.4, mid, 0.045, 0.62, wide - 0.08, C.marigold, 0.008);
  b.box(x0 + 0.025, 1.4, mid, 0.045, 0.62, wide - 0.08, C.marigold, 0.008);
  // Raked windscreen frame, split across the middle, and a rear window.
  b.move(x1 - 0.022, sill, mid, () => b.turn("z", Math.atan2(top - sill, 0.105) - Math.PI / 2, () => {
    for (const y of [0.03, 0.6, 1.1]) b.box(0, y, 0, 0.045, y === 0.6 ? 0.035 : 0.075, wide - 0.05, C.cream, 0.006);
    for (const z of [-1, 1]) b.box(0, 0.57, z * (wide / 2 - 0.045), 0.04, 1.14, 0.05, C.cream, 0.006);
    b.fine(() => { b.box(0.03, 0.09, 0.05, 0.015, 0.03, 0.05, C.black, 0); b.move(0.036, 0.1, 0.05, () => b.turn("x", 0.7, () => b.box(0, 0.2, 0, 0.008, 0.4, 0.014, C.black, 0))); });
  }));
  for (const y of [sill + 0.04, top - 0.05]) b.box(x0 + 0.045, y, mid, 0.045, 0.09, wide - 0.06, C.cream, 0.006);
  for (const z of [zl + 0.07, zr - 0.07]) b.box(x0 + 0.045, (sill + top) / 2, z, 0.04, top - sill, 0.06, C.cream, 0.006);
  // Roof with a shallow visor and a hatch.
  b.plan(() => b.plate(rounded([[x0 - 0.05, -(zr + 0.04)], [0.195, -(zr + 0.04)], [0.195, -(zl - 0.02)], [x0 - 0.05, -(zl - 0.02)]], 0.09, n), top - 0.01, top + 0.11, C.cream, { bevel: 0.04 }));
  b.mid(() => {
    b.box(-0.48, top + 0.115, mid, 0.5, 0.03, 0.46, C.cream, 0.012); b.box(-0.465, sill + 0.004, zl - 0.004, 1.26, 0.05, 0.012, C.jade, 0); b.box(-0.465, sill + 0.004, zr + 0.004, 1.26, 0.05, 0.012, C.jade, 0); b.box(x1 + 0.002, sill + 0.004, mid, 0.012, 0.05, wide - 0.02, C.jade, 0);
    for (const z of [zl + 0.14, zr - 0.14]) { b.excluded("work lamps", () => { b.box(0.13, top + 0.13, z, 0.03, 0.06, 0.04, C.black, 0); b.lathe([[0, 0], [0.045, 0.01], [0.075, 0.07], [0.078, 0.1], [0.07, 0.1]], [0.08, top + 0.19, z], [1, top + 0.1, z], 16, C.black); b.lathe([[0.07, 0.094], [0, 0.11]], [0.08, top + 0.19, z], [1, top + 0.1, z], 16, C.lamp); }); }
    // Door shut-lines, handle and kick plate.
    for (const [x, y, sx, sy] of [[-0.56, 1.95, 0.012, 1.7], [0.145, 1.42, 0.012, 0.6], [-0.21, 1.125, 0.7, 0.012]] as const) b.box(x, y, zl - 0.001, sx, sy, 0.008, C.black, 0);
    b.box(-0.45, 1.6, zl - 0.018, 0.13, 0.025, 0.03, C.chrome, 0.006); b.box(-0.21, 1.2, zl - 0.004, 0.62, 0.11, 0.008, C.steel, 0);
    b.excluded("decals", () => b.at(new Matrix4().makeRotationY(Math.PI), () => numeral(b, "01", 0.05, 1.33, 0.2, -zl + 0.004, C.cream)));
    // Seat, console, levers and floor.
    b.box(-0.45, 1.13, mid, 1.2, 0.05, wide - 0.1, C.rubber, 0); b.box(-0.62, 1.33, mid, 0.34, 0.36, 0.4, C.frame, 0.01);
    b.box(-0.58, 1.55, mid, 0.5, 0.12, 0.5, C.seat, 0.04); b.move(-0.84, 1.86, mid, () => b.turn("z", 0.16, () => b.box(0, 0, 0, 0.11, 0.6, 0.48, C.seat, 0.04)));
    for (const s of [-1, 1]) { b.box(-0.45, 1.5, mid + s * 0.32, 0.55, 0.16, 0.09, C.frame, 0.015); b.fine(() => { b.pipe([[-0.24, 1.55, mid + s * 0.32], [-0.22, 1.78, mid + s * 0.32], [-0.16, 1.9, mid + s * 0.3]], 0.011, C.steel, 6, 0.06); b.clod(-0.155, 1.92, mid + s * 0.3, 0.033, 5, 1, C.black); b.pipe([[-0.02, 1.15, mid + s * 0.1], [0.02, 1.5, mid + s * 0.1], [-0.03, 1.72, mid + s * 0.11]], 0.012, C.steel, 6, 0.08); b.clod(-0.03, 1.74, mid + s * 0.11, 0.032, 6, 1, C.black); }); }
    b.box(0.1, 1.62, mid + 0.18, 0.07, 0.17, 0.3, C.frame, 0.012);
  });
}
/** Flat panes, drawn in one transparent mesh. */
export function cabGlass(lod: Lod) {
  const b = new Builder(lod), { x0, x1, zl, zr, sill, top } = CAB, mid = (zl + zr) / 2, w = zr - zl;
  const pane = (q: P3[], n: P3) => b.quad(q[0], q[1], q[2], q[3], n, C.lamp);
  pane([[0.12, 1.77, zl + 0.022], [-0.52, 1.77, zl + 0.022], [-0.52, 2.79, zl + 0.022], [0.03, 2.79, zl + 0.022]], [0, 0, -1]);
  pane([[-0.6, 1.84, zl + 0.022], [-1.03, 1.84, zl + 0.022], [-1.0, 2.79, zl + 0.022], [-0.6, 2.79, zl + 0.022]], [0, 0, -1]);
  pane([[-1.02, 1.77, zr - 0.022], [0.12, 1.77, zr - 0.022], [0.03, 2.79, zr - 0.022], [-0.98, 2.79, zr - 0.022]], [0, 0, 1]);
  pane([[x1 - 0.022, sill, zr - 0.05], [x1 - 0.022, sill, zl + 0.05], [0.055, top - 0.03, zl + 0.05], [0.055, top - 0.03, zr - 0.05]], [1, 0.09, 0]);
  pane([[x0 + 0.045, sill, mid - w / 2 + 0.06], [x0 + 0.045, sill, mid + w / 2 - 0.06], [x0 + 0.045, top, mid + w / 2 - 0.06], [x0 + 0.045, top, mid - w / 2 + 0.06]], [-1, 0, 0]);
  return b.finish("glass", { dust: 0, wear: 0 });
}

// ---------------------------------------------------------------- arm
export function boom(lod: Lod) {
  const b = new Builder(lod), n = lod === 0 ? 8 : 4;
  const foot = arc(0, 0, 0.15, 110, 250, n), body: P2[] = [[0.42, -0.2], [0.9, -0.19], [1.7, -0.1], [2.6, -0.065], [3.7, -0.075], [4.8, -0.12], [4.8, 0.115], [3.9, 0.185], [3.1, 0.255], [2.4, 0.284], [1.5, 0.275], [0.5, 0.21]];
  b.plate([...foot, ...body], -0.165, 0.165, C.marigold, { bevel: 0.012 });
  // Flanges stand proud of the webs like a welded box section.
  b.plate(strip([[0.38, 0.195], [0.5, 0.212], [1.5, 0.277], [2.4, 0.286], [3.1, 0.257], [3.9, 0.187], [4.8, 0.117]], 0.014), -0.188, 0.188, C.marigold, { bevel: 0.004 });
  b.plate(strip([[4.8, -0.122], [3.7, -0.077], [2.6, -0.067], [1.7, -0.102], [0.9, -0.192], [0.42, -0.202]], 0.014), -0.188, 0.188, C.marigold, { bevel: 0.004 });
  b.pin(0, 0, -0.203, 0.203, 0.14, C.marigold, 24, 0.012);
  b.both(() => {
    b.plate([[4.45, -0.105], ...arc(5.6, 0, 0.175, -78, 82, n), [4.45, 0.13]], 0.143, 0.183, C.marigold, { bevel: 0.008 });
    b.rod([5.6, 0, 0.18], [5.6, 0, 0.225], 0.115, C.marigold, 20, 0.115, 0.012);
    b.rod([2.2, 0.03, 0.16], [2.2, 0.03, 0.245], 0.12, C.marigold, 20, 0.105, 0.012);
    b.excluded("cylinder lugs and pins", () => { b.plate([[2.38, 0.27], [2.86, 0.26], ...arc(2.62, 0.46, 0.075, 0, 180, n)], 0.082, 0.112, C.marigold, { bevel: 0.006 }); });
    b.excluded("decals", () => { b.mid(() => { b.plate([[1.0, 0.02], [1.9, 0.09], [1.96, 0.17], [1.0, 0.1]], 0.166, 0.17, C.jade); for (let i = 0; i < 3; i++) { const x = 2.42 + i * 0.17; b.plate([[x, 0.05], [x + 0.09, 0.052], [x + 0.17, 0.172], [x + 0.08, 0.17]], 0.166, 0.17, C.jade); } }); });
    b.excluded("hard lines", () => b.mid(() => {
      b.pipe([[0.42, 0.3, 0.13], [0.6, 0.275, 0.13], [1.5, 0.335, 0.13], [2.4, 0.355, 0.142], [3.1, 0.32, 0.142], [3.9, 0.24, 0.142], [4.35, 0.2, 0.142]], 0.014, C.steel, 6, 0.1);
      b.pipe([[0.42, 0.3, 0.09], [0.6, 0.275, 0.09], [1.5, 0.335, 0.09], [2.28, 0.355, 0.09]], 0.014, C.steel, 6, 0.1);
      b.fine(() => { for (const [x, y] of [[0.9, 0.285], [1.5, 0.32], [2.1, 0.335], [3.1, 0.305], [3.7, 0.25], [4.2, 0.205]] as const) { b.box(x, y, 0.12, 0.05, 0.05, 0.09, C.frame, 0.004); b.bolt(x, y + 0.025, 0.115, "y", 1, 0.009); } });
    }));
  });
  b.excluded("cylinder lugs and pins", () => { b.pin(2.2, 0.03, -0.4, 0.4, 0.042, C.pin, 14, 0.006); pinWithKeeper(b, 5.6, 0, 0.245, 0.05); b.pin(2.62, 0.46, -0.13, 0.13, 0.036, C.pin); });
  b.excluded("work lamps", () => b.mid(() => { b.box(1.62, 0.12, -0.2, 0.05, 0.08, 0.06, C.black, 0); b.lathe([[0, 0], [0.05, 0.01], [0.08, 0.07], [0.083, 0.1], [0.074, 0.1]], [1.6, 0.12, -0.27], [2.6, -0.28, -0.27], 16, C.black); b.lathe([[0.074, 0.093], [0, 0.11]], [1.6, 0.12, -0.27], [2.6, -0.28, -0.27], 16, C.lamp); }));
  return b.finish("boom", { mud: 0.18, mudTop: 0.6, dust: 0.45, wear: 0.65 });
}
export function stick(lod: Lod) {
  const b = new Builder(lod), n = lod === 0 ? 7 : 4;
  b.plate([[-0.19, -0.125], [0.3, -0.13], [1.2, -0.125], [2.4, -0.105], ...arc(2.9, 0, 0.105, -85, 85, n), [2.4, 0.108], [1.2, 0.165], [0.4, 0.175], [-0.19, 0.115]], -0.105, 0.105, C.marigold, { bevel: 0.01 });
  b.plate(strip([[-0.1, 0.13], [0.4, 0.177], [1.2, 0.167], [2.4, 0.11], [2.74, 0.108]], 0.012), -0.122, 0.122, C.marigold, { bevel: 0.004 });
  b.plate(strip([[2.74, -0.106], [2.4, -0.107], [1.2, -0.127], [0.3, -0.132]], 0.012), -0.122, 0.122, C.marigold, { bevel: 0.004 });
  b.both(() => {
    b.excluded("cylinder lugs and pins", () => { b.plate([...arc(-0.41, -0.02, 0.085, 100, 262, n), [-0.16, -0.125], [0.1, -0.125], [0.1, 0.13], [-0.16, 0.12]], 0.062, 0.12, C.marigold, { bevel: 0.007 }); });
    b.excluded("cylinder lugs and pins", () => { b.plate([[0.68, 0.165], [1.0, 0.162], ...arc(0.83, 0.275, 0.062, 0, 180, n)], 0.062, 0.086, C.marigold, { bevel: 0.005 }); });
    b.excluded("hard lines", () => b.mid(() => { b.pipe([[0.42, 0.21, 0.095], [0.75, 0.2, 0.1], [1.05, 0.2, 0.1]], 0.012, C.steel, 6, 0.06); }));
    b.excluded("decals", () => b.mid(() => b.plate([[1.25, -0.03], [2.15, -0.02], [2.15, 0.035], [1.25, 0.05]], 0.106, 0.11, C.jade)));
  });
  b.pin(0, 0, -0.138, 0.138, 0.125, C.marigold, 22, 0.01); b.pin(2.9, 0, -0.14, 0.14, 0.1, C.steel, 20, 0.01); b.excluded("cylinder lugs and pins", () => b.pin(2.6, -0.02, -0.19, 0.19, 0.068, C.steel, 16, 0.008));
  b.excluded("cylinder lugs and pins", () => { b.pin(-0.41, -0.02, -0.14, 0.14, 0.034, C.pin); b.pin(0.83, 0.275, -0.105, 0.105, 0.03, C.pin); pinWithKeeper(b, 2.6, -0.02, 0.25, 0.034); });
  return b.finish("stick", { mud: 0.3, mudTop: 0.8, dust: 0.45, wear: 0.75 });
}
export function rocker(lod: Lod) {
  const b = new Builder(lod), L = RIG.rocker.length;
  b.both(() => { b.plate(bone([0, 0], 0.066, [L, 0], 0.056), 0.195, 0.228, C.marigold, { bevel: 0.006 }); b.rod([L, 0, 0.068], [L, 0, 0.196], 0.045, C.steel, 14); });
  pinWithKeeper(b, L, 0, 0.29, 0.032); return b.finish("rocker", { mud: 0.35, mudTop: 1, dust: 0.3, wear: 0.9 });
}
export function link(lod: Lod) {
  const b = new Builder(lod);
  b.both(() => b.plate(bone([0, 0], 0.058, [RIG.link.length, 0], 0.062), 0.236, 0.268, C.steel, { bevel: 0.006 }));
  return b.finish("link", { mud: 0.35, mudTop: 1, dust: 0.25, wear: 0.9 });
}

// ---------------------------------------------------------------- bucket
/** Outer shell line from the mouth at the stick, round the back and heel, to the cutting edge. */
export const SHELL: P2[] = [[0.19, -0.29], [0.182, 0.02], [0.2, 0.13], [0.255, 0.215], [0.36, 0.272], [0.5, 0.29], [0.68, 0.312], [0.8, 0.312], [0.92, 0.272], [1.02, 0.185], [1.1, 0.075], [1.122, 0.04]];
/** The struck line across the mouth. */
export const MOUTH: readonly [P2, P2] = [[0.19, -0.29], [1.1, 0.03]];
export function bucket(lod: Lod) {
  const b = new Builder(lod), H = X.bucketWidth / 2, t = 0.026, line = lod === 2 ? SHELL.filter((_, i) => i % 2 === 0 || i === SHELL.length - 1) : SHELL;
  b.plate(strip([...line].reverse(), t), -H + 0.03, H - 0.03, C.worn, { bevel: 0, smoothDeg: 50 });
  b.both(() => {
    b.plate([...line, [1.06, 0.016], [0.7, -0.111], [0.4, -0.216]], H - 0.03, H - 0.004, C.worn, { bevel: 0.006 });
    b.mid(() => { b.plate([[0.5, -0.19], [0.7, -0.122], [1.06, 0.004], [1.13, 0.03], [1.09, 0.1], [0.98, 0.055], [0.72, -0.04], [0.5, -0.115]], H - 0.042, H, C.steel, { bevel: 0.006 }); b.plate(strip([[0.19, -0.292], [0.55, -0.166]], 0.03), H - 0.045, H - 0.002, C.steel); });
    // Hanger ears carry the bucket pin and the link lug.
    b.excluded("bucket hanger ears", () => { b.plate([...arc(0, 0, 0.1, 118, 262, 6), [0.2, -0.13], [0.23, 0.15], [0.42, 0.268], [0.36, 0.3], ...arc(RIG.link.lug[0], RIG.link.lug[1], 0.062, 40, 165, 5)], 0.146, 0.186, C.steel, { bevel: 0.007 }); });
  });
  b.excluded("cylinder lugs and pins", () => { pinWithKeeper(b, 0, 0, 0.215, 0.046); pinWithKeeper(b, RIG.link.lug[0], RIG.link.lug[1], 0.285, 0.032); });
  // Cutting edge and five teeth. Every tip lands exactly on the reference corner.
  b.plate([[1.03, 0.115], [1.055, 0.14], [1.142, 0.03], [1.128, 0.01]], -H + 0.002, H - 0.002, C.pin, { bevel: 0.003 });
  const T = X.tooth, root: P2 = [1.088, 0.075], d = Math.atan2(T[1] - root[1], T[0] - root[0]), len = Math.hypot(T[0] - root[0], T[1] - root[1]);
  for (let i = 0; i < 5; i++) {
    const z = -H + 0.05 + i * (2 * H - 0.1) / 4;
    b.at(new Matrix4().makeRotationZ(d).setPosition(root[0], root[1], z), () => {
      b.plate([[-0.02, -0.032], [0.09, -0.026], [0.09, 0.02], [-0.02, 0.026]], -0.042, 0.042, C.cast, { bevel: 0.005 });
      b.plate([[0.075, -0.026], [len, 0], [0.075, 0.021]], -0.031, 0.031, C.pin, { bevel: 0.004, smoothDeg: 5 });
      b.fine(() => b.pin(0.045, 0, -0.05, 0.05, 0.01, C.steel, 8));
    });
  }
  b.mid(() => { for (const z of [-0.3, -0.1, 0.1, 0.3]) b.plate(strip([[1.085, 0.095], [1.02, 0.188], [0.92, 0.275], [0.8, 0.315], [0.68, 0.315], [0.5, 0.293]], -0.012), z - 0.03, z + 0.03, C.steel, { bevel: 0.003 }); });
  b.excluded("mud clods", () => { for (let i = 0; i < 16; i++) { const u = noise3(i * 2.7, 0, 0, 12), v = noise3(i * 4.1, 0, 5, 13), k = SHELL[2 + (i % 8)]; b.clod(k[0] + 0.03 * (u - 0.5), k[1] + 0.005, (v - 0.5) * 0.8, 0.03 + 0.035 * u, i + 90, 0.45); } });
  return b.finish("bucket", { mud: 0.85, mudTop: 2.2, dust: 0.25, wear: 1 });
}

// ---------------------------------------------------------------- cylinders, each along +x from its own pin
export interface CylinderSpec { barrel: number; rod: number; r: number; rodR: number; z: number[]; eye: number }
export const CYLINDERS: Record<"boomCyl" | "stickCyl" | "bucketCyl", CylinderSpec> = {
  boomCyl: { barrel: RIG.boomCyl.barrel, rod: RIG.boomCyl.rod, r: 0.068, rodR: 0.038, z: [-0.335, 0.335], eye: 0.042 },
  stickCyl: { barrel: RIG.stickCyl.barrel, rod: RIG.stickCyl.rod, r: 0.07, rodR: 0.04, z: [0], eye: 0.05 },
  bucketCyl: { barrel: RIG.bucketCyl.barrel, rod: RIG.bucketCyl.rod, r: 0.056, rodR: 0.032, z: [0], eye: 0.05 },
};
export function barrel(name: string, s: CylinderSpec, lod: Lod) {
  const b = new Builder(lod);
  for (const z of s.z) {
    b.pin(0, 0, z - s.eye, z + s.eye, s.r * 0.95, C.jadeDark, 18, 0.008);
    b.lathe([[0, 0.03], [s.r * 0.85, 0.05], [s.r, 0.075], [s.r, s.barrel - 0.1], [s.r + 0.012, s.barrel - 0.095], [s.r + 0.012, s.barrel - 0.012], [s.r, s.barrel], [s.rodR + 0.004, s.barrel], [s.rodR + 0.004, s.barrel + 0.012], [s.rodR * 0.98, s.barrel + 0.012]], [0, 0, z], [1, 0, z], 20, C.jadeDark);
    b.fine(() => { for (const x of [0.14, s.barrel - 0.17]) { b.rod([x, s.r - 0.01, z], [x, s.r + 0.035, z], 0.018, C.steel, 8); b.rod([x, s.r + 0.03, z], [x, s.r + 0.055, z], 0.024, C.pin, 6); } b.pipe([[s.barrel - 0.17, s.r + 0.05, z], [s.barrel - 0.24, s.r + 0.06, z], [0.32, s.r + 0.03, z], [0.26, s.r + 0.03, z]], 0.01, C.steel, 6, 0.05); });
  }
  return b.finish(`${name}-barrel`, { mud: 0.2, mudTop: 0.5, dust: 0.45, wear: 0.4 });
}
/** Drawn back from the driven pin toward the barrel, so its eye stays on the pin. */
export function rodEnd(name: string, s: CylinderSpec, lod: Lod) {
  const b = new Builder(lod);
  for (const z of s.z) { b.pin(0, 0, z - s.eye, z + s.eye, s.rodR * 1.65, C.steel, 18, 0.006); b.rod([-s.rod, 0, z], [-s.rodR, 0, z], s.rodR, C.chrome, 16); b.rod([-0.12, 0, z], [-0.03, 0, z], s.rodR * 1.25, C.steel, 14, s.rodR * 1.5); }
  return b.finish(`${name}-rod`, { dust: 0, wear: 0 });
}
