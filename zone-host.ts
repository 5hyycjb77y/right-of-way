// D12 host boundary: registries and host state are explicit; D12 owns decisions.
import type { ModelState } from "../../moves-answer/packages/bim-kernel/src/index";
import type { planBite } from "./mech/dig";
import { PAD } from "./mech/dig";
import {
  contains, locatedRunSegments, mixerZones, spoilPlacement, trenchCut, trenchZones, wrapPlanBite, wrapPlanBiteWithRuns,
  type LocatedRun, type Mixer, type Polygon, type Protection, type Zone, type XY, type XYZ,
} from "./mech/zones";
import type { Call } from "./spine/contract";

export interface TrenchBoxPartRegistration {
  /** Explicit D12 protection-zone key. It must also be listed in protection.boxZoneIds. */
  readonly zoneId: string;
  /** Four physical panels whose actual placed geometry forms the open trench box. */
  readonly partIds: readonly [string, string, string, string];
  /** Optional registry expectations. The outline is still derived from model geometry. */
  readonly heightMm?: number;
  readonly wallMm?: number;
}
export interface DigZoneRegistries {
  /** Native run_segment IDs explicitly registered as located by the host. */
  readonly locatedRunSegmentIds: readonly string[];
  /** Registry projection for adapters whose source model stores located parts instead of native runs. */
  readonly locatedRuns?: readonly LocatedRun[];
  /** D12 protection flags/zone IDs explicitly registered by the host. */
  readonly protection: Protection;
  /** Optional physical assembly registration; it adds transient derived geometry only. */
  readonly trenchBoxParts?: readonly TrenchBoxPartRegistration[];
}
export type CutGuardOptions = { readonly spoilFootprint?: Polygon };
export type PreparedCutDecision =
  | { readonly allowed: true; readonly basis: "game rule"; readonly cut: ReturnType<typeof trenchCut>; readonly spoil?: ReturnType<typeof spoilPlacement> }
  | { readonly allowed: false; readonly basis: "game rule"; readonly stage: "cut" | "spoil" | "unknown"; readonly refusal: string; readonly detail?: string; readonly cut?: ReturnType<typeof trenchCut>; readonly spoil?: ReturnType<typeof spoilPlacement> };

export function guardPlanBite(native: typeof planBite, registries: DigZoneRegistries): typeof planBite {
  if (registries.locatedRuns) return wrapPlanBiteWithRuns(native, model => {
    const byId = new Map<string, LocatedRun>();
    for (const run of [...registries.locatedRuns!, ...locatedRunSegments(model, registries.locatedRunSegmentIds)]) {
      const old = byId.get(run.id);
      if (old && (old.start.x !== run.start.x || old.start.y !== run.start.y || old.end.x !== run.end.x || old.end.y !== run.end.y))
        throw new Error("Located run registry geometry conflicts: " + run.id);
      byId.set(run.id, run);
    }
    return [...byId.values()];
  });
  return wrapPlanBite(native, registries.locatedRunSegmentIds);
}

type BoxPart = { id: string; center: XY; corners: Polygon; sizeX: number; sizeY: number; rotationDeg: number; zMin: number; zMax: number };
type PartRecord = { kind?: string; typeId?: string; levelId?: string; position?: XY; offsetMm?: number; rotationDeg?: number };
type PartTypeRecord = { kind?: string; definition?: { geometry?: readonly { kind?: string; center?: readonly number[]; size?: readonly number[] }[] } };
const rotate = (p: XY, deg: number): XY => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; };
const add = (a: XY, b: XY): XY => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: XY, b: XY): XY => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: XY, b: XY): number => a.x * b.x + a.y * b.y;
const around = (center: XY, sx: number, sy: number, deg: number): Polygon => [
  [-sx / 2, -sy / 2], [sx / 2, -sy / 2], [sx / 2, sy / 2], [-sx / 2, sy / 2],
].map(([x, y]) => add(center, rotate({ x: x!, y: y! }, deg)));

function onePartBox(model: ModelState, id: string): BoxPart | undefined {
  const part = model.elements[id] as unknown as PartRecord | undefined;
  if (part?.kind !== "part" || !part.typeId || !part.levelId || !part.position || !Number.isFinite(part.position.x) || !Number.isFinite(part.position.y)) return;
  const type = model.elements[part.typeId] as unknown as PartTypeRecord | undefined;
  const boxes = type?.kind === "part_type" ? type.definition?.geometry?.filter(g => g.kind === "box") : undefined;
  if (!boxes || boxes.length !== 1) return;
  const box = boxes[0]!, [cx, cy, cz] = box.center ?? [], [sx, sy, sz] = box.size ?? [];
  const rotationDeg = part.rotationDeg ?? 0;
  const level = model.elements[part.levelId] as unknown as { kind?: string; elevationMm?: number } | undefined;
  if (level?.kind !== "level" || ![cx, cy, cz, sx, sy, sz, rotationDeg, part.offsetMm ?? 0, level.elevationMm ?? 0].every(Number.isFinite) || sx! <= 0 || sy! <= 0 || sz! <= 0) return;
  const center = add(part.position, rotate({ x: cx!, y: cy! }, rotationDeg));
  const corners = around(center, sx!, sy!, rotationDeg);
  const baseZ = (part.offsetMm ?? 0) + (level.elevationMm ?? 0);
  return { id, center, corners, sizeX: sx!, sizeY: sy!, rotationDeg, zMin: baseZ + cz! - sz! / 2, zMax: baseZ + cz! + sz! / 2 };
}

function flatPadElevation(model: ModelState): number | undefined {
  const tin = model.elements[PAD] as unknown as { kind?: string; linearUnit?: string; points?: readonly { elevation?: number }[] } | undefined;
  if (tin?.kind !== "civil.grading_surface" || !tin.points?.length) return;
  const scale = ({ mm: 1, m: 1000, ft: 304.8, in: 25.4 } as Record<string, number>)[tin.linearUnit ?? ""];
  const zs = tin.points.map(p => Number(p.elevation) * scale);
  if (!scale || zs.some(z => !Number.isFinite(z)) || !zs.every(z => z === zs[0])) return;
  return zs[0];
}

function derivedBoxProtection(model: ModelState, registration: TrenchBoxPartRegistration, gradeZ: number): ModelState["elements"][string] | undefined {
  if (!registration.zoneId || new Set(registration.partIds).size !== 4) return;
  const parts = registration.partIds.map(id => onePartBox(model, id));
  if (parts.some(p => !p)) return;
  const boxes = parts as BoxPart[];
  const angle = boxes.reduce((longest, box) => Math.max(box.sizeX, box.sizeY) > Math.max(longest.sizeX, longest.sizeY) ? box : longest).rotationDeg;
  if (boxes.some(b => Math.abs(((b.rotationDeg - angle + 540) % 360) - 180) > 1)) return;
  const center = { x: boxes.reduce((sum, b) => sum + b.center.x, 0) / boxes.length, y: boxes.reduce((sum, b) => sum + b.center.y, 0) / boxes.length };
  const local = (p: XY) => rotate(sub(p, center), -angle);
  const extents = boxes.map(b => {
    const ps = b.corners.map(p => local(p));
    const c = local(b.center);
    return { b, c, minX: Math.min(...ps.map(p => p.x)), maxX: Math.max(...ps.map(p => p.x)), minY: Math.min(...ps.map(p => p.y)), maxY: Math.max(...ps.map(p => p.y)) };
  });
  const longWalls = extents.filter(x => x.b.sizeX >= x.b.sizeY * 2);
  const endWalls = extents.filter(x => x.b.sizeY >= x.b.sizeX * 2);
  if (longWalls.length !== 2 || endWalls.length !== 2 || extents.length !== 4) return;
  const north = longWalls.find(x => x.c.y > 0), south = longWalls.find(x => x.c.y < 0);
  const east = endWalls.find(x => x.c.x > 0), west = endWalls.find(x => x.c.x < 0);
  if (!north || !south || !east || !west || new Set([north.b.id, south.b.id, east.b.id, west.b.id]).size !== 4) return;
  const tol = 5;
  const close = (a: number, b: number) => Math.abs(a - b) <= tol;
  const bounds = { minX: Math.min(...extents.map(x => x.minX)), maxX: Math.max(...extents.map(x => x.maxX)), minY: Math.min(...extents.map(x => x.minY)), maxY: Math.max(...extents.map(x => x.maxY)) };
  if (Math.abs(north.c.x) > tol || Math.abs(south.c.x) > tol || Math.abs(east.c.y) > tol || Math.abs(west.c.y) > tol ||
      ![north, south].every(x => close(x.minX, bounds.minX) && close(x.maxX, bounds.maxX)) ||
      !close(north.maxY, bounds.maxY) || !close(south.minY, bounds.minY) ||
      !close(east.maxX, bounds.maxX) || !close(west.minX, bounds.minX) ||
      ![east, west].every(x => (close(x.minY, south.maxY) && close(x.maxY, north.minY)) || (close(x.minY, bounds.minY) && close(x.maxY, bounds.maxY)))) return;
  const inner = { minX: west.maxX, maxX: east.minX, minY: south.maxY, maxY: north.minY };
  if (!(inner.minX < inner.maxX && inner.minY < inner.maxY)) return;
  const zMin = Math.min(...boxes.map(b => b.zMin)), zMax = Math.max(...boxes.map(b => b.zMax));
  if (Math.abs(zMax - gradeZ) > 50 || zMin >= gradeZ || zMax - zMin <= 0) return;
  const wallThicknesses = [bounds.maxY - north.minY, south.maxY - bounds.minY, bounds.maxX - east.minX, west.maxX - bounds.minX];
  if (!wallThicknesses.every(v => Number.isFinite(v) && v > 0) ||
      (registration.heightMm !== undefined && (!Number.isFinite(registration.heightMm) || Math.abs(registration.heightMm - (zMax - zMin)) > tol)) ||
      (registration.wallMm !== undefined && (!Number.isFinite(registration.wallMm) || wallThicknesses.some(v => Math.abs(v - registration.wallMm!) > tol)))) return;
  const toWorld = (p: XY) => add(center, rotate(p, angle));
  const outline = [toWorld({ x: inner.minX, y: inner.minY }), toWorld({ x: inner.maxX, y: inner.minY }), toWorld({ x: inner.maxX, y: inner.maxY }), toWorld({ x: inner.minX, y: inner.maxY })];
  return {
    id: registration.zoneId,
    kind: "zone",
    bounds: { kind: "outline", outline },
    values: { "row.protectionPart": registration.partIds[0], "row.protectionKind": "trench-box", "row.heightMm": zMax - zMin, "row.depthMm": zMax - zMin },
  } as unknown as ModelState["elements"][string];
}

function withRegisteredBoxGeometry(model: ModelState, registries: DigZoneRegistries, gradeZ: number): ModelState {
  const elements = { ...model.elements };
  const active = new Set(registries.protection.boxZoneIds);
  for (const registration of registries.trenchBoxParts ?? []) {
    if (!active.has(registration.zoneId) || elements[registration.zoneId]) continue;
    const derived = derivedBoxProtection(model, registration, gradeZ);
    if (derived) elements[registration.zoneId] = derived;
  }
  return { ...model, elements };
}

export function guardPreparedCut(
  start: ModelState,
  prepared: { readonly candidate: ModelState },
  registries: DigZoneRegistries,
  options: CutGuardOptions = {},
): PreparedCutDecision {
  const gradeZ = flatPadElevation(start);
  if (gradeZ === undefined) return { allowed: false, basis: "game rule", stage: "unknown", refusal: "Trench preflight unknown; cut held.", detail: "The saved D12 start pad is unavailable or not planar." };
  const candidate = withRegisteredBoxGeometry(prepared.candidate, registries, gradeZ);
  const cut = trenchCut(start, candidate, PAD, registries.protection);
  if (!cut.allowed) return { allowed: false, basis: "game rule", stage: cut.refusal ? "unknown" : "cut", refusal: cut.refusal ?? (cut.blocks.map(z => z.refusal).join(" ") || "Trench protection missing; cut held."), ...(cut.detail ? { detail: cut.detail } : {}), cut };
  if (options.spoilFootprint !== undefined) {
    if (options.spoilFootprint.length < 3 || !options.spoilFootprint.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)))
      return { allowed: false, basis: "game rule", stage: "spoil", refusal: "Spoil footprint unavailable; placement held.", cut };
    try {
      const zones = trenchZones(start, candidate, PAD, registries.protection);
      const spoil = spoilPlacement(zones, options.spoilFootprint);
      if (!spoil.allowed) return { allowed: false, basis: "game rule", stage: "spoil", refusal: spoil.refusal ?? (spoil.blocks.map(z => z.refusal).join(" ") || "Spoil placement held."), cut, spoil };
      return { allowed: true, basis: "game rule", cut, spoil };
    } catch (e) {
      return { allowed: false, basis: "game rule", stage: "unknown", refusal: "Spoil preflight unknown; placement held.", detail: String(e), cut };
    }
  }
  return { allowed: true, basis: "game rule", cut };
}

export type WetRouteTimer = { readonly wetSinceTick: number; readonly sweepStartedAtTick?: number };
export const WET_EVAPORATION_TICKS = 45 * 60;
export const BROOM_SWEEP_TICKS = 4 * 60;
function validTick(tick: number): boolean { return Number.isSafeInteger(tick) && tick >= 0; }
export function markWetRoute(tick: number): WetRouteTimer {
  if (!validTick(tick)) throw new RangeError("Invalid wet-route tick.");
  return { wetSinceTick: tick };
}
export function wetRouteDryAt(timer: WetRouteTimer): number {
  if (!validTick(timer.wetSinceTick) || (timer.sweepStartedAtTick !== undefined && !validTick(timer.sweepStartedAtTick))) throw new RangeError("Invalid wet-route timer.");
  const evaporates = timer.wetSinceTick + WET_EVAPORATION_TICKS;
  const swept = timer.sweepStartedAtTick === undefined ? Number.POSITIVE_INFINITY : timer.sweepStartedAtTick + BROOM_SWEEP_TICKS;
  return Math.min(evaporates, swept);
}
export function wetRouteActive(timer: WetRouteTimer, tick: number): boolean {
  if (!validTick(tick)) throw new RangeError("Invalid wet-route tick.");
  return tick < wetRouteDryAt(timer);
}
export function beginDrySweep(timer: WetRouteTimer, tick: number): { readonly started: boolean; readonly timer: WetRouteTimer; readonly call: Call } {
  if (!validTick(tick)) throw new RangeError("Invalid wet-route tick.");
  if (!wetRouteActive(timer, tick)) return { started: false, timer, call: { basis: "game-rule", text: "Route already dry · broom sweep not needed" } };
  const next = { ...timer, sweepStartedAtTick: timer.sweepStartedAtTick ?? tick };
  return { started: true, timer: next, call: { basis: "game-rule", text: "Broom dry-sweep started · 4 s game rule", detail: { durationTicks: BROOM_SWEEP_TICKS, dryAtTick: wetRouteDryAt(next) } } };
}
/** Missing timer data for a declared wet zone is held as wet until the host resolves it. */
export function activeWetZoneIds(ids: readonly string[], timers: Readonly<Record<string, WetRouteTimer | undefined>>, tick: number): string[] {
  if (!validTick(tick)) throw new RangeError("Invalid wet-route tick.");
  return ids.filter(id => { const timer = timers[id]; return !timer || wetRouteActive(timer, tick); });
}

export type ChuteZoneAction = "latch" | "stow" | "unlatch" | "slew";
export type ChuteTransitionDecision = { readonly allowed: true; readonly basis: "game-rule"; readonly requiresMovesContact: true } | { readonly allowed: false; readonly basis: "game-rule"; readonly refusal: string; readonly zone?: Zone };
/** Zone rules only block unlatching/slewing into an occupied sector; stowing/latching keeps the Moves sweep. */
export function mixerZoneTransition(model: ModelState, mixer: Mixer, action: ChuteZoneAction, occupants: readonly XYZ[]): ChuteTransitionDecision {
  if (action === "stow" || action === "latch") return { allowed: true, basis: "game-rule", requiresMovesContact: true };
  if (occupants.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)))
    return { allowed: false, basis: "game-rule", refusal: "Crew positions unavailable; chute movement held." };
  try {
    const zone = mixerZones(model, { ...mixer, keeperAllowed: false, slewing: action === "slew" })[0]!;
    if (occupants.some(p => contains(zone, p))) return { allowed: false, basis: "game-rule", refusal: zone.refusal, zone };
    return { allowed: true, basis: "game-rule", requiresMovesContact: true };
  } catch (e) {
    return { allowed: false, basis: "game-rule", refusal: "Mixer pose/sector unknown; chute movement held." };
  }
}

export interface WorkRegistryView {
  readonly utilityLines: readonly { readonly id: string; readonly segment: { readonly a: XY; readonly b: XY } }[];
  readonly digPad: { readonly id: string };
  readonly trenchBox: { readonly id: string; readonly ids: readonly string[] };
  readonly washout: { readonly floor: { readonly id: string; readonly corners: Polygon }; readonly lined: boolean; readonly waterContained: boolean; readonly water: { readonly id: string; readonly corners: Polygon } | null };
}
export interface WorkRegistryAdapterOptions {
  /** Explicit Work drain registrations. The Works evaluator's output contains only the nearest setback. */
  readonly stormDrainPartIds: readonly string[];
  readonly unsloped: boolean;
}
export interface AdaptedWorkRegistries {
  readonly model: ModelState;
  readonly dig: DigZoneRegistries;
  readonly linedZoneIds: readonly string[];
  readonly stormDrainZoneIds: readonly string[];
  readonly wetZoneIds: readonly string[];
}
function registrationZone(id: string, outline: Polygon, values: Record<string, unknown> = {}): ModelState["elements"][string] {
  return { id, kind: "zone", bounds: { kind: "outline", outline }, values } as unknown as ModelState["elements"][string];
}
/** Project BIG-W's explicit part registries to D12's native model records without mutating the fixture. */
export function adaptWorkRegistry(model: ModelState, works: WorkRegistryView, options: WorkRegistryAdapterOptions): AdaptedWorkRegistries {
  const elements = { ...model.elements } as Record<string, unknown>;
  const tin = elements[works.digPad.id] as { kind?: string; points?: readonly { easting: number; northing: number; elevation: number }[]; linearUnit?: string } | undefined;
  if (tin?.kind !== "civil.grading_surface" || !tin.points?.length) throw new Error("Works registry has no D12-compatible Dig TIN.");
  const scale = ({ mm: 1, cm: 10, m: 1000, ft: 304.8, in: 25.4 } as Record<string, number>)[tin.linearUnit ?? ""];
  if (!scale) throw new Error("Works Dig TIN unit is unsupported by the D12 adapter.");
  const pad = { ...tin, id: PAD, linearUnit: "mm", points: tin.points.map(p => ({ ...p, easting: p.easting * scale, northing: p.northing * scale, elevation: p.elevation * scale })) };
  elements[PAD] = pad;
  const locatedRuns = works.utilityLines.map(line => ({ id: line.id, start: line.segment.a, end: line.segment.b }));
  const linedZoneId = `d12-lined-${works.washout.floor.id}`;
  elements[linedZoneId] = registrationZone(linedZoneId, works.washout.floor.corners, { "row.lined": works.washout.lined && works.washout.waterContained, "row.protectionPart": works.washout.floor.id });
  const stormDrainZoneIds = options.stormDrainPartIds.map((id, i) => {
    const footprint = onePartBox(model, id);
    if (!footprint) throw new Error("Work storm-drain geometry unavailable: " + id);
    const zoneId = `d12-drain-${i}-${id}`;
    elements[zoneId] = registrationZone(zoneId, footprint.corners, { "row.stormDrainPart": id });
    return zoneId;
  });
  const wetZoneIds = works.washout.water ? [`d12-water-${works.washout.water.id}`] : [];
  if (works.washout.water) elements[wetZoneIds[0]!] = registrationZone(wetZoneIds[0]!, works.washout.water.corners, { "row.waterPart": works.washout.water.id });
  const boxZoneId = `d12-protection-${works.trenchBox.id}`;
  const boxParts = works.trenchBox.ids.length === 4 ? [{ zoneId: boxZoneId, partIds: works.trenchBox.ids as unknown as TrenchBoxPartRegistration["partIds"] }] : [];
  const adapted = { ...model, elements } as unknown as ModelState;
  return {
    model: adapted,
    dig: { locatedRunSegmentIds: [], locatedRuns, protection: { boxZoneIds: [boxZoneId], railZoneIds: [], unsloped: options.unsloped }, trenchBoxParts: boxParts },
    linedZoneIds: [linedZoneId], stormDrainZoneIds, wetZoneIds,
  };
}
