// Rung A5 · walk binding. An AvatarSpec becomes the game's first-person walk settings (moves-answer
// packages/bim-viewer-3d/src/game-walk.ts GameWalkConfig), and a chair user gets one extra game rule the walk controller
// does not have: a "kerb probe" that stops the chair at anything it cannot roll onto.
//
//   walkBindingFor(spec, measures, { match })  the config, its per-field basis, and whether stairs are allowed;
//                                   match "ranked" puts everyone on one standard hull per mobility (MatchMode)
//   chairSlide(...)                 resolveHorizontalSlide, then the kerb probe (use for manual-wheelchair crew)
//
// Why the kerb probe: the controller casts its wall rays at the eye and 0.45 m below it (game-walk.ts:277, read). A seated
// eye of about 1.29 m probes at 1.29 and 0.84 m, so anything lower (a bench, a threshold, the first risers of a stair)
// is never seen as a wall, and the 13 mm step-up limit only stops the chair *climbing*, not entering. Without the probe the
// chair rolls into a stair at floor level (avatar/checks/a5-walk.md shows it, ran). The swept-path referee
// (avatar/wheelchair.ts, rung A3) stays the authority on door fit and turning; this binding is what the camera does.
//
// Labels: ran = measured on the built rig · read = from a source file or standard · game rule = a design choice · ROUGH.

import * as THREE from "three";
import { resolveHorizontalSlide, type ColliderSpatialIndex, type GameWalkConfig } from "../../../moves-answer/packages/bim-viewer-3d/src/game-walk";
import { morphWeights, normalizeSpec, type AvatarSpec, type CrewMeasures } from "./spec";
import CHAIR from "./wheelchair.json";

/** The game's own defaults (game-walk.ts:31-39, read). Copied, not imported, so this module's numbers are visible here. */
export const GAME_DEFAULTS: GameWalkConfig = {
  eyeHeightM: 1.65, crouchEyeHeightM: 1.15, walkSpeedMps: 3.2, sprintSpeedMps: 6.5,
  collisionRadiusM: 0.32, maxStepUpM: 0.45, lookSensitivity: 0.0022,
};

/** Crouch eye as a share of standing eye: the game's default ratio 1.15 / 1.65 (read), kept for every body. */
export const CROUCH_RATIO = GAME_DEFAULTS.crouchEyeHeightM / GAME_DEFAULTS.eyeHeightM;
/** Radius = half the bideltoid breadth + this (clothes, arm swing). ROUGH game rule: neutral body gives 0.30 m vs the game's 0.32. */
export const RADIUS_ALLOWANCE_M = 0.04;
/** Hip joint above the seat cushion in the seated pose: the runtime's value (runtime.ts, seated pose; game rule, ROUGH). */
export const HIP_ABOVE_SEAT_M = 0.095;
/** ADA 2010 404.2.5: thresholds 13 mm max (read 17 Dec; wheelchair.json basis). The chair's step-up limit. */
export const CHAIR_STEP_UP_M = 0.013;
/**
 * Chair speed as a share of the game's walk/sprint. Game rule: parity (1.0), so choosing a chair is never a handicap in a
 * PvP match. A real manual chair self-propels at roughly 1.0-1.3 m/s against about 1.4 m/s walking (ROUGH, not sourced);
 * a "realism" setting would be about 0.8. A design call (RETURN.md).
 */
export const CHAIR_SPEED_SHARE = 1.0;

export type FieldBasis = "ran" | "read" | "game rule" | "ROUGH";

/**
 * Match config flag (design call, 18 Dec). "ranked": two standard hulls, one per mobility, so no body choice changes what a
 * player can see over or squeeze past; the avatar still looks as designed.
 *   walkers: the game's own defaults, eye 1.65, crouch 1.15, radius 0.32 m;
 *   chair users ("seated standard", design call 18 Dec): one seated eye of 1.28 m (SAM's, ran) on the chair's own hull: its
 *   collision half-width, its side profile for the kerb probe and its 13 mm step-up, all from wheelchair.json.
 * "casual" and "free-roam": body-true (the rig's own eye and width). Mobility rules stay in every mode: a chair user's
 * 13 mm step-up and no stairs come from the chair, not the body. Game rule.
 */
export type MatchMode = "ranked" | "casual" | "free-roam";
export const RANKED_STANDARD = {
  eyeHeightM: GAME_DEFAULTS.eyeHeightM,
  crouchEyeHeightM: GAME_DEFAULTS.crouchEyeHeightM,
  collisionRadiusM: GAME_DEFAULTS.collisionRadiusM,
} as const;
/** Ranked chair users: SAM's seated eye (1.282 m from the binding, 1.288 m on the posed rig; ran), rounded. A seated
 *  player does not crouch. The radius and the kerb bands are the chair's own (wheelchair.json), the same for every body. */
export const RANKED_SEATED_STANDARD = {
  eyeHeightM: 1.28,
  crouchEyeHeightM: 1.28,
  collisionRadiusM: CHAIR.occupant.handsHalfWidth / 1000,
} as const;

export interface WalkBinding {
  readonly mode: "walking" | "manual-wheelchair";
  /** The match config this binding was made for. */
  readonly match: MatchMode;
  /** true when eye, crouch and radius are the ranked standard rather than this body's own. */
  readonly standardised: boolean;
  readonly config: GameWalkConfig;
  /** Where each number comes from. */
  readonly basis: Readonly<Record<keyof GameWalkConfig, string>>;
  /** false for chair users: the garage's stairs are not a route (A3 R5: Blocked at riser 1, certified). */
  readonly stairs: boolean;
  /** Chair users: the side profile the kerb probe checks (chairBands). Empty for walkers. */
  readonly kerbBands: readonly ChairBand[];
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function walkBindingFor(specIn: AvatarSpec, measures: CrewMeasures, opts: { readonly match?: MatchMode } = {}): WalkBinding {
  const match = opts.match ?? "casual";
  const body = bodyBinding(specIn, measures);
  if (match !== "ranked") return { ...body, match, standardised: false };
  if (body.mode === "manual-wheelchair") {
    const rule = "game rule: ranked seated standard for every chair user (SAM's seated eye 1.28 m; design call 18 Dec), not this body's own";
    return {
      ...body,
      match,
      standardised: true,
      config: { ...body.config, ...RANKED_SEATED_STANDARD },
      basis: { ...body.basis, eyeHeightM: rule, crouchEyeHeightM: rule + "; a seated player doesn't crouch",
        collisionRadiusM: "game rule: the chair's own hull, the same for every chair user (occupant's hands on the push rims, half-width 340 mm, wheelchair.json)" },
    };
  }
  const rule = "game rule: ranked standard for every walker (the game default; design call 18 Dec), not this body's own";
  return {
    ...body,
    match,
    standardised: true,
    config: { ...body.config, ...RANKED_STANDARD },
    basis: { ...body.basis, eyeHeightM: rule, crouchEyeHeightM: rule, collisionRadiusM: rule },
  };
}

type BodyBinding = Omit<WalkBinding, "match" | "standardised">;

function bodyBinding(specIn: AvatarSpec, measures: CrewMeasures): BodyBinding {
  const spec = normalizeSpec(specIn);
  const mw = morphWeights(spec, measures);
  const eye = mw.measure("eyeZ"), hip = mw.measure("hipZ"), delt = mw.measure("bideltoid");
  if (spec.mobility.mode === "walking") {
    return {
      mode: "walking",
      stairs: true,
      kerbBands: [],
      config: {
        ...GAME_DEFAULTS,
        eyeHeightM: r3(eye),
        crouchEyeHeightM: r3(eye * CROUCH_RATIO),
        collisionRadiusM: r3(delt / 2 + RADIUS_ALLOWANCE_M),
      },
      basis: {
        eyeHeightM: "ran: the rig's eye height for this body (morph measures × scale)",
        crouchEyeHeightM: "game rule: standing eye × 1.15/1.65 (the game's own ratio, read)",
        walkSpeedMps: "read: game default (bodies don't change speed: PvP fairness, game rule)",
        sprintSpeedMps: "read: game default (as walk)",
        collisionRadiusM: "ROUGH: half the rig's bideltoid breadth (ran) + 0.04 m",
        maxStepUpM: "read: game default 0.45 m",
        lookSensitivity: "read: game default",
      },
    };
  }
  const seat = CHAIR.chair.seatHeight / 1000;
  const seatedEye = seat + HIP_ABOVE_SEAT_M + (eye - hip);
  return {
    mode: "manual-wheelchair",
    stairs: false,
    kerbBands: chairBands(CHAIR_STEP_UP_M),
    config: {
      ...GAME_DEFAULTS,
      eyeHeightM: r3(seatedEye),
      crouchEyeHeightM: r3(seatedEye),
      walkSpeedMps: r3(GAME_DEFAULTS.walkSpeedMps * CHAIR_SPEED_SHARE),
      sprintSpeedMps: r3(GAME_DEFAULTS.sprintSpeedMps * CHAIR_SPEED_SHARE),
      collisionRadiusM: CHAIR.occupant.handsHalfWidth / 1000,
      maxStepUpM: CHAIR_STEP_UP_M,
    },
    basis: {
      eyeHeightM: "ran (formula checked on the posed rig): seat 0.49 + hip above seat 0.095 + the body's hip-to-eye",
      crouchEyeHeightM: "game rule: a seated player doesn't crouch (same as eye)",
      walkSpeedMps: "game rule: parity with walkers (CHAIR_SPEED_SHARE 1.0)",
      sprintSpeedMps: "game rule: parity with walkers",
      collisionRadiusM: "ROUGH: occupant's hands on the push rims, half-width 340 mm (wheelchair.json)",
      maxStepUpM: "read: ADA 2010 404.2.5 threshold 13 mm",
      lookSensitivity: "read: game default",
    },
  };
}

// ------------------------------------------------------------------ kerb probe (chair users only)

/**
 * The chair and its occupant seen from the side, as bands ahead of the eye (all from wheelchair.json, ROUGH). The eye
 * rides over the hip, 60 mm ahead of the drive axle (the runtime's seated pose; game rule). A band is blocked by any
 * collider surface (a top or an underside) inside [loM, hiM] above the chair's floor at the band's front edge.
 */
export interface ChairBand { readonly part: string; readonly aheadM: number; readonly loM: number; readonly hiM: number; readonly halfWidthM: number }

export function chairBands(stepUpM = CHAIR_STEP_UP_M): ChairBand[] {
  const c = CHAIR.chair, o = CHAIR.occupant, eyeX = 60, m = (x: number) => Math.round(x) / 1000;
  const hi = (r: readonly number[]) => r[r.length - 1] ?? 0, lo = (r: readonly number[]) => r[0] ?? 0;
  return [
    { part: "torso and head", aheadM: m(hi(o.torsoX) - eyeX), loM: stepUpM, hiM: m(o.headTop), halfWidthM: m(o.torsoHalfWidth) },
    { part: "hands on the push rims", aheadM: m(hi(o.handsX) - eyeX), loM: m(lo(o.handsZ)), hiM: m(hi(o.handsZ)), halfWidthM: m(o.handsHalfWidth) },
    { part: "drive wheels", aheadM: m(c.driveWheelDiameter / 2 - eyeX), loM: stepUpM, hiM: m(c.driveWheelDiameter), halfWidthM: m(c.overallHalfWidth) },
    { part: "frame, seat and casters", aheadM: m(c.casterX + c.casterDiameter / 2 - eyeX), loM: stepUpM, hiM: m(c.seatHeight), halfWidthM: m(c.seatHalfWidth) },
    { part: "knees and feet", aheadM: m(hi(o.kneesFeetX) - eyeX), loM: m(lo(o.kneesFeetZ)), hiM: m(hi(o.kneesFeetZ)), halfWidthM: m(o.kneesFeetHalfWidth) },
  ];
}

const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const KERB_RAY = new THREE.Raycaster();
const KERB_FROM = new THREE.Vector3();
const KERB_EPS = 0.0005;

const pickable = (o: THREE.Object3D) => { for (let c: THREE.Object3D | null = o; c; c = c.parent) if (!c.visible || c.userData?.nonPickable === true) return false; return true; };

/** A collider surface inside [lo, hi] (world y) on the vertical at x, z: a top seen from hi looking down, or an underside seen from lo looking up. */
function surfaceInBand(x: number, z: number, lo: number, hi: number, colliders: readonly THREE.Object3D[]): number | null {
  for (const [from, dir] of [[hi, DOWN], [lo, UP]] as const) {
    KERB_FROM.set(x, from, z);
    KERB_RAY.set(KERB_FROM, dir);
    KERB_RAY.near = 0;
    KERB_RAY.far = hi - lo;
    for (const h of KERB_RAY.intersectObjects(colliders as THREE.Object3D[], true)) if (pickable(h.object)) return h.point.y;
  }
  return null;
}

export interface ChairSlideResult {
  readonly delta: THREE.Vector3;
  /** Set when the kerb probe stopped the move: which band met what, and the surface's height above the chair's floor. */
  readonly kerb?: { readonly part: string; readonly surfaceM: number };
}

/**
 * The walk controller's slide, then the kerb probe: each band of the chair checks the strip its front edge sweeps this
 * frame (centre line and both sides). A threshold over 13 mm stops the casters, a stair's first riser or a bench stops the
 * feet, a table top stops the torso once the knees are under it. Walls and door jambs are left to the controller's wall
 * rays and, for a certified answer, the A3 referee (wheelchair.ts chairStep): a ray that starts inside a wall sees nothing.
 * Game rule.
 */
export function chairSlide(
  eye: THREE.Vector3,
  footY: number,
  desiredDelta: THREE.Vector3,
  colliders: readonly THREE.Object3D[],
  binding: WalkBinding,
  spatialIndex?: ColliderSpatialIndex,
): ChairSlideResult {
  const slid = resolveHorizontalSlide(eye, desiredDelta, colliders, binding.config.collisionRadiusM, spatialIndex);
  const len = Math.hypot(slid.x, slid.z);
  if (len < 1e-6) return { delta: slid };
  const dx = slid.x / len, dz = slid.z / len;
  for (const b of binding.kerbBands) {
    const lo = footY + b.loM + KERB_EPS, hi = footY + b.hiM;
    for (const along of [b.aheadM + len * 0.5, b.aheadM + len]) for (const side of [0, -b.halfWidthM, b.halfWidthM]) {
      const y = surfaceInBand(eye.x + dx * along - dz * side, eye.z + dz * along + dx * side, lo, hi, colliders);
      if (y !== null) return { delta: new THREE.Vector3(0, 0, 0), kerb: { part: b.part, surfaceM: r3(y - footY) } };
    }
  }
  return { delta: slid };
}
