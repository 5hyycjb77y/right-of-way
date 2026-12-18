// Portable, minimal extract of the upstream avatar chairSlide route controller.
// Source: the game's avatar/walk.ts
// SHA-256: 0661031cf1df67da246b7eb4cae0489e0f741bc46e1383c10bbd9037a5456c43
// `chairSlide` remains a game-rule controller; the A3 swept-path step is also
// run from wheelchair.ts against the same model obstacles for certified hull evidence.
import * as THREE from "three";
import {resolveHorizontalSlide, type ColliderSpatialIndex, type GameWalkConfig} from "../../../../moves-answer/packages/bim-viewer-3d/src/game-walk";
import CHAIR from "./wheelchair.json";

export const CHAIR_STEP_UP_M = CHAIR.thresholds.stepUpMm / 1000;
export const GAME_DEFAULTS: GameWalkConfig = {
  eyeHeightM: 1.65, crouchEyeHeightM: 1.15, walkSpeedMps: 3.2, sprintSpeedMps: 6.5,
  collisionRadiusM: 0.32, maxStepUpM: 0.45, lookSensitivity: 0.0022,
};

export interface ChairBand {readonly part: string; readonly aheadM: number; readonly loM: number; readonly hiM: number; readonly halfWidthM: number}
export interface ChairWalkBinding {
  readonly config: GameWalkConfig;
  readonly basis: Readonly<Record<keyof GameWalkConfig, string>>;
  readonly kerbBands: readonly ChairBand[];
}

export function chairBands(stepUpM = CHAIR_STEP_UP_M): ChairBand[] {
  const c = CHAIR.chair, o = CHAIR.occupant, eyeX = 60, m = (x: number) => Math.round(x) / 1000;
  const hi = (range: readonly number[]) => range[range.length - 1] ?? 0;
  const lo = (range: readonly number[]) => range[0] ?? 0;
  return [
    {part: "torso and head", aheadM: m(hi(o.torsoX) - eyeX), loM: stepUpM, hiM: m(o.headTop), halfWidthM: m(o.torsoHalfWidth)},
    {part: "hands on the push rims", aheadM: m(hi(o.handsX) - eyeX), loM: m(lo(o.handsZ)), hiM: m(hi(o.handsZ)), halfWidthM: m(o.handsHalfWidth)},
    {part: "drive wheels", aheadM: m(c.driveWheelDiameter / 2 - eyeX), loM: stepUpM, hiM: m(c.driveWheelDiameter), halfWidthM: m(c.overallHalfWidth)},
    {part: "frame, seat and casters", aheadM: m(c.casterX + c.casterDiameter / 2 - eyeX), loM: stepUpM, hiM: m(c.seatHeight), halfWidthM: m(c.seatHalfWidth)},
    {part: "knees and feet", aheadM: m(hi(o.kneesFeetX) - eyeX), loM: m(lo(o.kneesFeetZ)), hiM: m(hi(o.kneesFeetZ)), halfWidthM: m(o.kneesFeetHalfWidth)},
  ];
}

const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const KERB_RAY = new THREE.Raycaster(), KERB_FROM = new THREE.Vector3();
const KERB_EPS = 0.0005;
const pickable = (o: THREE.Object3D) => {for (let c: THREE.Object3D | null = o; c; c = c.parent) if (!c.visible || c.userData?.nonPickable === true) return false; return true;};

function surfaceInBand(x: number, z: number, lo: number, hi: number, colliders: readonly THREE.Object3D[]): number | null {
  for (const [from, dir] of [[hi, DOWN], [lo, UP]] as const) {
    KERB_FROM.set(x, from, z);
    KERB_RAY.set(KERB_FROM, dir);
    KERB_RAY.near = 0;
    KERB_RAY.far = hi - lo;
    for (const hit of KERB_RAY.intersectObjects(colliders as THREE.Object3D[], true)) if (pickable(hit.object)) return hit.point.y;
  }
  return null;
}

export interface ChairSlideResult {
  readonly delta: THREE.Vector3;
  readonly kerb?: {readonly part: string; readonly surfaceM: number};
}

/** The upstream controller's slide-then-kerb probe, with its source sweep and band order preserved. */
export function chairSlide(
  eye: THREE.Vector3,
  footY: number,
  desiredDelta: THREE.Vector3,
  colliders: readonly THREE.Object3D[],
  binding: ChairWalkBinding,
  spatialIndex?: ColliderSpatialIndex,
): ChairSlideResult {
  const slid = resolveHorizontalSlide(eye, desiredDelta, colliders, binding.config.collisionRadiusM, spatialIndex);
  const length = Math.hypot(slid.x, slid.z);
  if (length < 1e-6) return {delta: slid};
  const dx = slid.x / length, dz = slid.z / length;
  for (const band of binding.kerbBands) {
    const lo = footY + band.loM + KERB_EPS, hi = footY + band.hiM;
    for (const along of [band.aheadM + length * 0.5, band.aheadM + length]) for (const side of [0, -band.halfWidthM, band.halfWidthM]) {
      const y = surfaceInBand(eye.x + dx * along - dz * side, eye.z + dz * along + dx * side, lo, hi, colliders);
      if (y !== null) return {delta: new THREE.Vector3(0, 0, 0), kerb: {part: band.part, surfaceM: Math.round((y - footY) * 1000) / 1000}};
    }
  }
  return {delta: slid};
}
