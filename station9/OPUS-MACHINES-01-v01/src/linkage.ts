// Pure kinematics. No Three.js and no state, so the same numbers drive the models, the checks and the data file.
// Frames are right-handed with +x forward, +y up and +z to the machine's right. Metres and radians.
export type P2 = readonly [number, number];
export type P3 = [number, number, number];

export const DEG = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Smoothstep from 0 at a to 1 at b. b may be below a. */
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rot = (p: P2, a: number): P2 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
export const add = (a: P2, b: P2): P2 => [a[0] + b[0], a[1] + b[1]];
export const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Finite or throw: a NaN pose must never reach a matrix and quietly hide the machine. */
export function finite(name: string, v: number): number {
  if (!Number.isFinite(v)) throw new RangeError(`${name} must be a finite number, got ${v}`);
  return v;
}

// ---------------------------------------------------------------- excavator
/** The three Moves pivots, each in its parent link's frame. */
export const EXCAVATOR = {
  boomPivot: [0.6, 1.9] as P2,
  stickPivot: [5.6, 0] as P2,
  bucketPivot: [2.9, 0] as P2,
  /** Tooth tip in the bucket frame: the reference outline's farthest corner from the bucket pivot (radius 1.254). */
  tooth: [1.25, -0.1] as P2,
  bucketWidth: 0.9,
  biteLitres: 600,
  /** Moves ranges, radians. */
  range: { boom: [-20 * DEG, 60 * DEG], stick: [-160 * DEG, -35 * DEG], bucket: [-100 * DEG, 70 * DEG] },
  /** The Moves outlines, each in its own link frame. */
  outline: {
    boom: [[0.5, -0.3], [5.8, -0.22], [5.8, 0.22], [0.5, 0.35]] as P2[],
    stick: [[-0.4, -0.18], [3.0, -0.14], [3.0, 0.14], [-0.4, 0.2]] as P2[],
    bucket: [[-0.1, -0.2], [0.9, -0.55], [1.25, -0.1], [0.9, 0.35], [0.1, 0.25]] as P2[],
  },
} as const;

/** Cylinder pins and the bucket's four-bar. `base` sits in the parent link's frame, `eye` in the driven link's. */
export const RIG = {
  boomCyl: { base: [0.72, 1.2] as P2, eye: [2.2, 0.03] as P2, barrel: 1.84, rod: 1.82 },
  stickCyl: { base: [2.62, 0.46] as P2, eye: [-0.41, -0.02] as P2, barrel: 2.48, rod: 2.48 },
  bucketCyl: { base: [0.83, 0.275] as P2, barrel: 1.32, rod: 1.32 },
  /** Rocker pivots on the stick; the link joins the rocker tip to the bucket lug. */
  rocker: { pivot: [2.6, -0.02] as P2, length: 0.485 },
  link: { lug: [0.15, 0.26] as P2, length: 0.456 },
} as const;

export interface ExcavatorPose { yaw: number; boom: number; stick: number; bucket: number; litres: number }
export interface Strut { base: P2; eye: P2; length: number; angle: number }
export interface ExcavatorSolution {
  /** Absolute link angles in the arm plane. */
  a1: number; a2: number; a3: number;
  /** Pins in the arm plane of the slewing house, (forward, up). */
  boomPin: P2; stickPin: P2; bucketPin: P2; tooth: P2;
  rockerPin: P2; rockerTip: P2; lug: P2; rockerAngle: number; linkAngle: number;
  boomCyl: Strut; stickCyl: Strut; bucketCyl: Strut;
}
const strut = (base: P2, eye: P2): Strut => ({ base, eye, length: dist(base, eye), angle: Math.atan2(eye[1] - base[1], eye[0] - base[0]) });

/** Closed form for every pin. The arm plane is the house's own x-y plane. */
export function solveExcavator(boom: number, stick: number, bucket: number): ExcavatorSolution {
  const X = EXCAVATOR, R = RIG;
  const a1 = boom, a2 = boom + stick, a3 = a2 + bucket;
  const boomPin = X.boomPivot;
  const stickPin = add(boomPin, rot(X.stickPivot, a1));
  const bucketPin = add(stickPin, rot(X.bucketPivot, a2));
  const tooth = add(bucketPin, rot(X.tooth, a3));
  // Four-bar, solved in the stick frame where the ground link is fixed.
  const k = add(X.bucketPivot, rot(R.link.lug, bucket)), r = R.rocker.pivot, m = R.rocker.length, n = R.link.length;
  const dx = k[0] - r[0], dy = k[1] - r[1], d = Math.hypot(dx, dy);
  const along = (m * m - n * n + d * d) / (2 * d), h2 = m * m - along * along;
  if (!(h2 > 0)) throw new RangeError(`Bucket linkage cannot close at bucket=${bucket}`);
  const h = Math.sqrt(h2);
  const tip: P2 = [r[0] + (along * dx - h * dy) / d, r[1] + (along * dy + h * dx) / d];
  const toArm = (p: P2) => add(stickPin, rot(p, a2));
  const rockerPin = toArm(r), rockerTip = toArm(tip), lug = toArm(k);
  return {
    a1, a2, a3, boomPin, stickPin, bucketPin, tooth, rockerPin, rockerTip, lug,
    rockerAngle: Math.atan2(rockerTip[1] - rockerPin[1], rockerTip[0] - rockerPin[0]),
    linkAngle: Math.atan2(lug[1] - rockerTip[1], lug[0] - rockerTip[0]),
    boomCyl: strut(R.boomCyl.base, add(boomPin, rot(R.boomCyl.eye, a1))),
    stickCyl: strut(add(boomPin, rot(R.stickCyl.base, a1)), add(stickPin, rot(R.stickCyl.eye, a2))),
    bucketCyl: strut(toArm(R.bucketCyl.base), rockerTip),
  };
}
/** Arm-plane point (forward r, up y, right z) to root-local x/y/z for a yaw. Yaw turns +x toward -z, which is east toward north. */
export const slew = (r: number, y: number, z: number, yaw: number): P3 =>
  [r * Math.cos(yaw) + z * Math.sin(yaw), y, -r * Math.sin(yaw) + z * Math.cos(yaw)];

// ---------------------------------------------------------------- tipper
export const TIPPER = {
  /** Origin is the RoW flatbed's rear axle at grade. */
  hinge: [-1.9, 1.22] as P2,
  deckTop: 1.122,
  cabStart: 4.272,
  envelope: [-2.177, 6.321] as P2,
  maxTip: 45 * DEG,
  fullLitres: 3600,
  biteLitres: 600,
  /** Bed inside, measured from the hinge at zero tip: floor top, tail edge, front wall foot, wall height and half width. */
  bed: { floor: 0.18, tail: -0.155, front: 5.25, frontTop: 5.51, wall: 0.58, half: 1.0 },
  gateHinge: [-0.198, 0.80] as P2,
  /** Front ram: foot on the deck, eye on the bed's front tower (both from the hinge at zero tip). */
  ram: { foot: [5.72, -0.01] as P2, eye: [5.72, 1.13] as P2, closed: 1.06, stages: 5 },
} as const;

export interface TipperPose { tip: number; litres: number }
export interface TipperSolution { foot: P2; eye: P2; length: number; angle: number; gate: number; tail: P2; gateBottom: P2 }
export function solveTipper(tip: number): TipperSolution {
  const T = TIPPER, foot = add(T.hinge, T.ram.foot), eye = add(T.hinge, rot(T.ram.eye, tip));
  const gatePin = add(T.hinge, rot(T.gateHinge, tip));
  return {
    foot, eye, length: dist(foot, eye), angle: Math.atan2(eye[1] - foot[1], eye[0] - foot[0]),
    // Unlatched, the gate hangs plumb from its top pins, so it turns back by exactly the tip angle.
    gate: -tip,
    tail: add(T.hinge, rot([T.bed.tail - 0.02, T.bed.floor], tip)),
    gateBottom: [gatePin[0], gatePin[1] - 0.68],
  };
}
/** How far stage i (0 is the first to leave the barrel) has slid, largest tube first. */
export function ramStages(length: number): number[] {
  const { eye, foot, stages } = TIPPER.ram, l0 = dist(eye, foot), l1 = solveTipper(TIPPER.maxTip).length;
  const each = (l1 - l0) / stages;
  let left = Math.max(0, length - l0);
  return Array.from({ length: stages }, () => { const s = Math.min(each, left); left -= s; return s; });
}
