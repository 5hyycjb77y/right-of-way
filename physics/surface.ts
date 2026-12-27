// SURF/1: pure fixed-step movement for the synthetic yard, not vehicle/slope certification.
import {SURF_VERSION} from "./surface-version";
export {SURF_VERSION};
export const CLASSIC_REPLAY = "right-of-way/4" as const;
export const SURF_REPLAY = "right-of-way/4-surface-1" as const;
export const LEGACY_REPLAY = "right-of-way/3" as const;

export type SurfaceId = "concrete" | "compacted" | "gravel" | "sand" | "mud";
export type Gear = "radial" | "bias" | "steel-track";
type Surface = Readonly<{ rr: Record<Gear, number>; mu: Record<Gear, number>; label: string }>;
// RR: sourced Cat estimates. Game terrain-to-penetration mapping: judgement.
// Grip: Muse secondary handbook table; selection and proxies: judgement.
export const SURFACES: Readonly<Record<SurfaceId, Surface>> = {
  concrete: { rr: { radial: .012, bias: .015, "steel-track": 0 }, mu: { radial: .8, bias: .8, "steel-track": .45 }, label: "Dry concrete" },
  compacted: { rr: { radial: .025, bias: .03, "steel-track": 0 }, mu: { radial: .6, bias: .6, "steel-track": .9 }, label: "Compacted fill" },
  gravel: { rr: { radial: .10, bias: .10, "steel-track": .02 }, mu: { radial: .35, bias: .35, "steel-track": .35 }, label: "Loose gravel" },
  sand: { rr: { radial: .10, bias: .10, "steel-track": .02 }, mu: { radial: .20, bias: .20, "steel-track": .30 }, label: "Loose sand" },
  mud: { rr: { radial: .20, bias: .20, "steel-track": .08 }, mu: { radial: .45, bias: .45, "steel-track": .70 }, label: "Soft mud" },
};

export interface SurfaceProfile {
  readonly gear: Gear;
  readonly emptyDriven: number;
  readonly loadedDriven: number;
  readonly emptyGrade: number;
  readonly loadedGrade: number;
  readonly basis: string;
}
const fallback: SurfaceProfile = {
  gear: "radial", emptyDriven: .60, loadedDriven: .55, emptyGrade: .18, loadedGrade: .12,
  basis: "grade and axle fractions: game rule",
};
export const SURF_PROFILES: Readonly<Record<string, SurfaceProfile>> = {
  flatbed: { gear: "radial", emptyDriven: .55, loadedDriven: .50, emptyGrade: .20, loadedGrade: .15, basis: "Port yard-tractor launch/sustained proxy (judgement); axle fractions game rule" },
  tender: { ...fallback, emptyGrade: .20, loadedGrade: .14 },
  broom: { gear: "radial", emptyDriven: .62, loadedDriven: .62, emptyGrade: .25, loadedGrade: .25, basis: "25% game cap informed by unconfirmed spec-sheet listing; axle fractions game rule" },
  reach: { gear: "radial", emptyDriven: .69, loadedDriven: .78, emptyGrade: .38, loadedGrade: .24, basis: "SANY type reference at 1 mph; axle fractions game rule" },
  telehandler: { gear: "radial", emptyDriven: 1, loadedDriven: 1, emptyGrade: .554, loadedGrade: .324, basis: "Manitou type reference; ideal all-wheel driven fraction is game rule" },
  mixer: { gear: "radial", emptyDriven: .67, loadedDriven: .61, emptyGrade: .26, loadedGrade: .26, basis: "6-speed reference applied as game cap; axle fractions game rule" },
  excavator: { gear: "steel-track", emptyDriven: 1, loadedDriven: 1, emptyGrade: .70, loadedGrade: .70, basis: "tracked type climb reference, not working slope; axle fraction and cap game rule" },
};

export const G = 9806.65; // mm/s², conventional standard gravity
export const BENCH_SPEED = 32 / 3.6 * 1000; // mm/s, reference example only
export const BRAKING_DISTANCE = { service: 13_800, secondary: 27_600 } as const; // ISO 3450:2011 Table 3 “all other” at 32 km/h
// End-of-tick velocity integration loses at most v/(2·60) of stop distance for constant deceleration.
const brakeAt = (distance: number) => BENCH_SPEED ** 2 / (2 * (distance + BENCH_SPEED / 120));
export const BRAKING_LIMIT = { service: brakeAt(BRAKING_DISTANCE.service), secondary: brakeAt(BRAKING_DISTANCE.secondary) } as const;
export const RAIL_CAP = 15 * 1609.344 / 3600 * 1000; // mm/s, Rule 105(b) number used as a game ceiling

/** Validate the independently versioned archive format and movement-rule field. */
export function replayPhysics(format: unknown, physics: unknown): typeof SURF_VERSION | undefined {
  if ((format === LEGACY_REPLAY || format === CLASSIC_REPLAY) && physics === undefined) return undefined;
  if (format === SURF_REPLAY && physics === SURF_VERSION) return SURF_VERSION;
  throw new Error("Replay format and movement rules do not match.");
}

export interface SurfaceStepInput {
  readonly type: string;
  readonly surface: SurfaceId;
  /** Rise/run in the direction the vehicle is facing. */
  readonly grade: number;
  readonly loaded: boolean;
  readonly velocity: number;
  readonly throttle: number;
  readonly maxSpeed: number;
  readonly accel: number;
  readonly rail?: boolean;
}
export type SurfaceRegime = "hold" | "service" | "secondary" | "traction" | "grade" | "drive";
export interface SurfaceStepResult {
  readonly velocity: number;
  readonly regime: SurfaceRegime;
  readonly rr: number;
  readonly mu: number;
  readonly driven: number;
  readonly grade: number;
  readonly gradeCap: number;
  readonly spin: number;
  readonly limit: number;
  readonly tractionShare: number;
  readonly basis: string;
}

export function surfaceStep(x: SurfaceStepInput): SurfaceStepResult {
  const profile = SURF_PROFILES[x.type] ?? fallback;
  const surface = SURFACES[x.surface];
  const rr = surface.rr[profile.gear], mu = surface.mu[profile.gear];
  const driven = x.loaded ? profile.loadedDriven : profile.emptyDriven;
  const gradeCap = x.loaded ? profile.loadedGrade : profile.emptyGrade;
  const throttle = Math.max(-1, Math.min(1, x.throttle));
  const sign = Math.sign(x.velocity) || Math.sign(throttle);
  const grade = x.grade * sign, normal = G / Math.sqrt(1 + grade * grade);
  const rolling = normal * (rr + grade), traction = normal * mu * driven;
  const limit = Math.min(x.maxSpeed * (sign < 0 ? .45 : 1), x.rail ? RAIL_CAP : Infinity);
  const speed = Math.abs(x.velocity), target = (Math.sign(throttle) === sign ? Math.abs(throttle) : 0) * limit;
  const gradeLimited = grade > gradeCap;
  let regime: SurfaceRegime = "hold", acceleration = 0, spin = 0;
  if (sign && target < speed) {
    const secondary = throttle !== 0 && Math.sign(throttle) !== sign;
    regime = secondary ? "secondary" : "service"; // Opposite throttle selects the backup ramp (game rule).
    const brakingLimit = BRAKING_LIMIT[regime];
    // Total effective deceleration capped, including rolling and slope terms.
    acceleration = -Math.min((speed - target) * 60, brakingLimit, Math.min(brakingLimit, normal * mu) + rolling);
  } else if (sign && throttle !== 0) {
    const wanted = Math.max(0, Math.min(x.accel, (target - speed) * 60 + rolling));
    const push = gradeLimited ? 0 : Math.min(wanted, traction);
    spin = gradeLimited ? 0 : Math.max(0, wanted - traction) / normal;
    regime = gradeLimited ? "grade" : spin > 0 ? "traction" : "drive";
    acceleration = push - rolling;
  }
  const velocity = sign * Math.max(0, Math.min(limit, speed + acceleration / 60));
  return { velocity, regime, rr, mu, driven, grade, gradeCap, spin, limit, tractionShare: mu * driven, basis: profile.basis };
}
