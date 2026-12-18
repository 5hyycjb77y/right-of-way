import { gradingSurfaceQuery, readGradingSurfaces } from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { CrewState } from "../spine/contract";
import { SURFACES, SURF_PROFILES, surfaceStep, type Gear, type SurfaceId, type SurfaceStepResult } from "./surface";

type SurfaceTag = Readonly<{ id: string; surface: SurfaceId; x: [number, number]; y: [number, number]; colour: string }>;
export const PAINTED_SURFACES: readonly SurfaceTag[] = [
  // Synthetic v0.3 movement tags; not material imports or ground-support geometry.
  { id: "wash-bay", surface: "mud", x: [27_500, 35_000], y: [-28_300, -19_800], colour: "#a34c1f" },
  { id: "sand-stockpile-edge", surface: "sand", x: [-36_500, -28_900], y: [-29_500, -20_000], colour: "#fed790" },
  { id: "headland", surface: "gravel", x: [-38_000, 38_000], y: [20_000, 32_000], colour: "#819789" },
  { id: "dock-apron", surface: "concrete", x: [-38_000, 38_000], y: [-13_000, 20_000], colour: "#99c4da" },
  { id: "primary-haul-lane", surface: "concrete", x: [-38_000, 38_000], y: [-19_800, -13_000], colour: "#99c4da" },
  { id: "east-transfer", surface: "concrete", x: [38_000, 52_800], y: [-3_500, 3_500], colour: "#99c4da" },
];

export interface SurfaceSnapshot {
  readonly zone: string;
  readonly surface: SurfaceId;
  readonly name: string;
  /** Signed rise/run along the crew's current heading. */
  readonly grade: number;
  readonly gradeBasis: "derived apron TIN" | "flat game datum";
  readonly gear: Gear;
  readonly rr: number;
  readonly mu: number;
  readonly driven: number;
  readonly tractionShare: number;
  readonly gradeCap: number;
  readonly basis: string;
}
export type YardSurfaceSample = SurfaceSnapshot & SurfaceStepResult;

const apronCache = new WeakMap<ModelState, ReturnType<typeof gradingSurfaceQuery>>();
const snapshots = new WeakMap<CrewState, YardSurfaceSample>();
const rad = Math.PI / 180;

/** Synthetic Crossdock ground tags; other maps receive a generic yard/slab label. */
export function classifyYardSurface(p: { x: number; y: number; level: string }) {
  if (p.level !== "yard") return { id: "declared-slab", surface: "concrete" as const };
  return PAINTED_SURFACES.find((surface) => p.x >= surface.x[0] && p.x < surface.x[1] &&
    p.y >= surface.y[0] && p.y < surface.y[1]) ?? { id: "yard-default", surface: "compacted" as const };
}

function apronOf(model: ModelState) {
  const known = apronCache.get(model);
  if (known !== undefined) return known;
  const matches = readGradingSurfaces(model.elements).surfaces.filter((surface) => surface.name === "Apron");
  const evaluator = matches.length === 1 ? gradingSurfaceQuery(model.elements[matches[0]!.id]!) : null;
  apronCache.set(model, evaluator);
  return evaluator;
}

function onYard(level: string) { return level === "yard" || level === "works-yard"; }

function context(model: ModelState, c: CrewState) {
  const crossdock = model.modelId === "crossdock-8";
  const tile = crossdock ? classifyYardSurface(c.pose) : onYard(c.pose.level)
    ? { id: "yard-default", surface: "compacted" as const }
    : { id: "declared-slab", surface: "concrete" as const };
  const slope = onYard(c.pose.level) ? apronOf(model)?.slopeAt?.(c.pose.x, c.pose.y) ?? null : null;
  const heading = c.pose.h * rad;
  // No unique Apron TIN means the existing flat game datum. This never samples
  // the separate Works haul-ramp or Forge TINs as if they were the Crossdock apron.
  const grade = slope ? slope.riseX * Math.cos(heading) + slope.riseY * Math.sin(heading) : 0;
  return {
    zone: tile.id,
    surface: tile.surface,
    name: SURFACES[tile.surface].label,
    grade,
    gradeBasis: slope ? "derived apron TIN" as const : "flat game datum" as const,
  };
}

/** Read-only player-facing surface, traction and grade context at the current pose. */
export function surfaceSnapshot(model: ModelState, c: CrewState): SurfaceSnapshot {
  const at = context(model, c);
  const profile = SURF_PROFILES[c.def.type];
  const neutral = surfaceStep({ type: c.def.type, surface: at.surface, grade: at.grade, loaded: c.carrying,
    velocity: 0, throttle: 0, maxSpeed: c.def.maxSpeed, accel: c.def.accel, rail: c.def.type === "rail" });
  return { ...at, gear: profile?.gear ?? "radial", rr: neutral.rr, mu: neutral.mu,
    driven: neutral.driven, tractionShare: neutral.tractionShare, gradeCap: neutral.gradeCap, basis: neutral.basis };
}

/** Evaluate a single referee step from the same read-only surface snapshot. */
export function readYardSurface(model: ModelState, c: CrewState, throttle: number): YardSurfaceSample {
  const at = surfaceSnapshot(model, c);
  const motion = surfaceStep({ type: c.def.type, surface: at.surface, grade: at.grade, loaded: c.carrying,
    velocity: c.v, throttle, maxSpeed: c.def.maxSpeed, accel: c.def.accel, rail: c.def.type === "rail" });
  return { ...at, ...motion };
}

export function stepYardSurface(model: ModelState, c: CrewState, throttle: number): number {
  const sample = readYardSurface(model, c, throttle);
  snapshots.set(c, sample);
  return sample.velocity;
}

/** Last movement-step diagnostics for HUD hints and deterministic checks. */
export const lastSurface = (c: CrewState): YardSurfaceSample | undefined => snapshots.get(c);
