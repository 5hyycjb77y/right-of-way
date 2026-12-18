import type { TurnMoveAnswer } from "../../../moves-answer/packages/bim-lint/src/moves";
import { partDefinition, type Command, type ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { MACHINE_SPECS, type MachineSpec } from "./machines/r2-spec";
import { apply, yard } from "./author";
import { laneVehicles, modelObstacleSnapshot, type ModelObstacleSnapshot } from "./drive";
import { buildWorks } from "./world";
import { checkContinuousTurn } from "./turn-sweep";
import v2 from "./works-map.v2.json";
import v3 from "./works-map.v3.json";

export const TURN_CLEARANCE_MM = 60;
const RAIL_THICKNESS_MM = 10;
// The shared apron already includes the rule and 1 mm for numerical enclosure.
// Its declared edge must coincide with the inside face of the checking rail.
const RAIL_STANDOFF_MM = RAIL_THICKNESS_MM / 2;
const radians = (deg: number) => deg * Math.PI / 180;
const degrees = (rad: number) => rad * 180 / Math.PI;
const wrapDeg = (deg: number): number => {
  let out = ((deg % 360) + 360) % 360;
  if (out > 180) out -= 360;
  return Math.abs(out) < 1e-9 ? 0 : out;
};
const keyOf = (x: number, y: number) => `${Math.round(x * 1_000_000)}|${Math.round(y * 1_000_000)}`;

type XY = readonly [number, number];
type Bounds2 = { minX: number; minY: number; maxX: number; maxY: number };
type Lane = (typeof v3.lanes)[number];
type Junction = (typeof v3.turningAnalysis.junctions)[number];

export interface WorksTurnCase {
  id: string;
  kind: "route-bend" | "junction-turn" | "control-60";
  atM: XY;
  fromHeadingDeg: number;
  turnDeg: number;
  laneIds: string[];
  reason: string;
}

export interface WorksTurnRow {
  caseId: string;
  kind: WorksTurnCase["kind"];
  atM: XY;
  laneIds: string[];
  vehicleId: string;
  config: Readonly<Record<string, string>>;
  wheelbaseMm: number;
  maxSteerDeg: number;
  steeringRadiusMm: number;
  fromHeadingDeg: number;
  turnDeg: number;
  startRearAxleM: XY;
  pivotLocalMm: XY;
  sweptHullBoundsM: [number, number, number, number];
  apronBoundsM: [number, number, number, number];
  state: TurnMoveAnswer["state"];
  apronEdgeState: TurnMoveAnswer["state"];
  intervals: ReturnType<typeof checkContinuousTurn>["spans"];
  apronEdgeClearanceLowerMm: number | null;
  minimumClearanceLowerMm: number | null;
  minimumClearanceUpperMm: number | null;
  tightestObstacle: string | null;
  firstContact: TurnMoveAnswer["contacts"][number] | null;
  unresolved: string[];
  floorSupportClearanceMm: number;
}

export interface WorksTurnsReport {
  mapId: string;
  sourceMapId: string;
  method: string;
  support: { excludedGround: ModelObstacleSnapshot["excludedGround"]; retainedRaisedSurfaces: { id: string; z: readonly [number, number] }[]; unknownSolidCount: 0 };
  junctions: { id: string; atM: XY; kind: string; armHeadingsDeg: number[]; laneIds: string[]; nonVertexIntersection: boolean; checkedManeuvers: number }[];
  routeBends: { laneId: string; atM: XY; coveredBy: string }[];
  intersectionValidation: { checkedSegmentPairs: number; junctionIntersections: number; declaredJunctions: number; overlappingSegmentPairs: number; valid: true };
  rows: WorksTurnRow[];
  tangentReserves: { caseId: string; vehicleId: string; laneIds: string[]; turnDeg: number; tangentDemandMm: number;
    entryLaneId: string; entryAvailableMm: number; entryNextDemandMm: number; entryReserveMm: number;
    exitLaneId: string; exitAvailableMm: number; exitNextDemandMm: number; exitReserveMm: number;
    state: "fits" | "too-short" }[];
  maxApron: { caseId: string; boundsM: [number, number, number, number]; widthM: number; heightM: number; areaSqM: number; sharedHullCount: number } | null;
  tightest: { caseId: string; vehicleId: string; lowerClearanceMm: number | null; obstacle: string | null } | null;
}

function specFor(id: string): MachineSpec {
  const type = id === "broom-wide" ? "broom" : id;
  const spec = MACHINE_SPECS[type];
  if (!spec) throw new Error(`No R2 steering record for ${id}`);
  return spec;
}

export function minimumSteeringRadiusMm(vehicleId: string): number {
  const spec = specFor(vehicleId);
  return spec.wheelbase / Math.tan(radians(spec.maxSteerDeg));
}

const GEOMETRY_EPS = 1e-8;
const ANGLE_EPS = 1e-6;

function segmentsOf(lanes: readonly Lane[]) {
  return lanes.flatMap((lane) => lane.polylineM.slice(1).map((point, index) => {
    const from = lane.polylineM[index]!;
    const to = point;
    if (from.length < 2 || to.length < 2) throw new Error(`${lane.id}: malformed route point`);
    const [x1, y1] = from, [x2, y2] = to;
    if (![x1, y1, x2, y2].every(Number.isFinite) || Math.hypot(x2! - x1!, y2! - y1!) <= GEOMETRY_EPS) {
      throw new Error(`${lane.id}: invalid or zero-length route segment`);
    }
    return { laneId: lane.id, index, a: [x1!, y1!] as XY, b: [x2!, y2!] as XY };
  }));
}

function containsPointOnSegment(point: XY, a: XY, b: XY): boolean {
  const cross = (point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0]);
  if (Math.abs(cross) > GEOMETRY_EPS * Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]))) return false;
  const dot = (point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1]);
  const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  return dot >= -GEOMETRY_EPS && dot <= len2 + GEOMETRY_EPS;
}

function armsAt(point: XY, segments: ReturnType<typeof segmentsOf>): number[] {
  const arms: number[] = [];
  for (const segment of segments) {
    if (!containsPointOnSegment(point, segment.a, segment.b)) continue;
    for (const endpoint of [segment.a, segment.b]) {
      if (Math.hypot(endpoint[0] - point[0], endpoint[1] - point[1]) < GEOMETRY_EPS) continue;
      const signed = wrapDeg(degrees(Math.atan2(endpoint[1] - point[1], endpoint[0] - point[0])));
      const angle = (signed + 360) % 360;
      if (!arms.some((existing) => sameAngle(existing, angle))) arms.push(angle);
    }
  }
  return arms.sort((a, b) => a - b);
}

function laneIdsAt(point: XY, segments: ReturnType<typeof segmentsOf>): string[] {
  return [...new Set(segments.filter((s) => containsPointOnSegment(point, s.a, s.b)).map((s) => s.laneId))].sort();
}

function cross(a: XY, b: XY): number { return a[0] * b[1] - a[1] * b[0]; }

type RouteSegment = ReturnType<typeof segmentsOf>[number];

function segmentIntersection(a: RouteSegment, b: RouteSegment): { points: XY[]; overlaps: boolean } {
  const r: XY = [a.b[0] - a.a[0], a.b[1] - a.a[1]];
  const s: XY = [b.b[0] - b.a[0], b.b[1] - b.a[1]];
  const qmp: XY = [b.a[0] - a.a[0], b.a[1] - a.a[1]];
  const rxs = cross(r, s), qmpxr = cross(qmp, r);
  const scale = Math.max(1, Math.hypot(...r), Math.hypot(...s));
  if (Math.abs(rxs) <= GEOMETRY_EPS * scale) {
    if (Math.abs(qmpxr) > GEOMETRY_EPS * scale) return { points: [], overlaps: false };
    const length2 = r[0] * r[0] + r[1] * r[1];
    const t0 = (qmp[0] * r[0] + qmp[1] * r[1]) / length2;
    const bma: XY = [b.b[0] - a.a[0], b.b[1] - a.a[1]];
    const t1 = (bma[0] * r[0] + bma[1] * r[1]) / length2;
    const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(1, Math.max(t0, t1));
    if (hi < lo - GEOMETRY_EPS) return { points: [], overlaps: false };
    if (hi - lo > GEOMETRY_EPS) return { points: [[a.a[0] + lo * r[0], a.a[1] + lo * r[1]], [a.a[0] + hi * r[0], a.a[1] + hi * r[1]]], overlaps: true };
    const t = (lo + hi) / 2;
    return { points: [[a.a[0] + t * r[0], a.a[1] + t * r[1]]], overlaps: false };
  }
  const t = cross(qmp, s) / rxs, u = cross(qmp, r) / rxs;
  if (t < -GEOMETRY_EPS || t > 1 + GEOMETRY_EPS || u < -GEOMETRY_EPS || u > 1 + GEOMETRY_EPS) {
    return { points: [], overlaps: false };
  }
  const tc = Math.max(0, Math.min(1, t));
  return { points: [[a.a[0] + tc * r[0], a.a[1] + tc * r[1]]], overlaps: false };
}

function staticIntersections(segments: ReturnType<typeof segmentsOf>): { points: XY[]; checkedPairs: number; overlappingPairs: number } {
  const points = new Map<string, XY>();
  let overlappingPairs = 0;
  let checkedPairs = 0;
  for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
    checkedPairs++;
    const hit = segmentIntersection(segments[i]!, segments[j]!);
    if (hit.overlaps) overlappingPairs++;
    for (const point of hit.points) points.set(keyOf(point[0], point[1]), point);
  }
  return { points: [...points.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]), checkedPairs, overlappingPairs };
}

function isClosed(lane: Lane): boolean {
  const first = lane.polylineM[0]!, last = lane.polylineM[lane.polylineM.length - 1]!;
  return Math.hypot(first[0]! - last[0]!, first[1]! - last[1]!) <= GEOMETRY_EPS;
}

function routeBends(lanes: readonly Lane[]): { forward: WorksTurnCase; reverse: WorksTurnCase; atM: XY }[] {
  const out: { forward: WorksTurnCase; reverse: WorksTurnCase; atM: XY }[] = [];
  for (const lane of lanes) {
    const closed = isClosed(lane);
    const uniqueCount = closed ? lane.polylineM.length - 1 : lane.polylineM.length;
    const indices = closed ? Array.from({ length: uniqueCount }, (_, i) => i) : Array.from({ length: Math.max(0, uniqueCount - 2) }, (_, i) => i + 1);
    for (const i of indices) {
      const previous = closed ? (i + uniqueCount - 1) % uniqueCount : i - 1;
      const next = closed ? (i + 1) % uniqueCount : i + 1;
      const a = lane.polylineM[previous]!, p = lane.polylineM[i]!, b = lane.polylineM[next]!;
      const at: XY = [p[0]!, p[1]!];
      const incoming = degrees(Math.atan2(p[1]! - a[1]!, p[0]! - a[0]!));
      const outgoing = degrees(Math.atan2(b[1]! - p[1]!, b[0]! - p[0]!));
      const turnDeg = wrapDeg(outgoing - incoming);
      if (Math.abs(turnDeg) < ANGLE_EPS) continue;
      out.push({ atM: at, forward: {
        id: `${lane.id}-bend-${i}-forward`,
        kind: "route-bend",
        atM: at,
        fromHeadingDeg: wrapDeg(incoming),
        turnDeg,
        laneIds: [lane.id],
        reason: `${lane.id} polyline bends at ${at[0]},${at[1]} m`,
      }, reverse: {
        id: `${lane.id}-bend-${i}-reverse`,
        kind: "route-bend",
        atM: at,
        fromHeadingDeg: wrapDeg(outgoing + 180),
        turnDeg: wrapDeg(-turnDeg),
        laneIds: [lane.id],
        reason: `${lane.id} reverse traversal of the bend at ${at[0]},${at[1]} m`,
      } });
    }
  }
  return out;
}

function sameAngle(a: number, b: number): boolean { return Math.abs(wrapDeg(a - b)) <= ANGLE_EPS; }

function junctionTurns(segments: ReturnType<typeof segmentsOf>): { cases: WorksTurnCase[]; junctions: WorksTurnsReport["junctions"]; intersectionValidation: WorksTurnsReport["intersectionValidation"] } {
  const cases: WorksTurnCase[] = [];
  const junctions: WorksTurnsReport["junctions"] = [];
  const staticResult = staticIntersections(segments);
  if (staticResult.overlappingPairs > 0) throw new Error(`WORKS lanes have ${staticResult.overlappingPairs} positive-length overlapping segment pair(s)`);
  const actualPoints = staticResult.points.filter((p) => armsAt(p, segments).length >= 3);
  const actualKeys = actualPoints.map((p) => keyOf(p[0], p[1])).sort();
  const declaredKeys = v3.turningAnalysis.junctions.map((j) => keyOf(j.atM[0], j.atM[1])).sort();
  if (JSON.stringify(actualKeys) !== JSON.stringify(declaredKeys)) {
    throw new Error(`V3 junction inventory ${declaredKeys.join(";")} disagrees with segment intersections ${actualKeys.join(";")}`);
  }
  for (const junction of v3.turningAnalysis.junctions as readonly Junction[]) {
    const point: XY = [junction.atM[0], junction.atM[1]];
    const arms = armsAt(point, segments);
    const expected = [...junction.armHeadingsDeg].sort((a, b) => a - b);
    if (arms.length !== expected.length || expected.some((heading) => !arms.some((actual) => sameAngle(actual, heading)))) {
      throw new Error(`${junction.id}: v3 arm headings ${expected.join(",")} disagree with actual lane segments ${arms.join(",")}`);
    }
    const expectedArmCount = junction.kind === "T" ? 3 : junction.kind === "cross" ? 4 : 0;
    if (arms.length !== expectedArmCount) throw new Error(`${junction.id}: declared ${junction.kind} has ${arms.length} geometric arms`);
    let count = 0;
    for (const fromArm of arms) for (const toArm of arms) {
      if (fromArm === toArm) continue;
      const fromHeadingDeg = wrapDeg(fromArm + 180);
      const turnDeg = wrapDeg(toArm - fromHeadingDeg);
      if (Math.abs(turnDeg) <= ANGLE_EPS) continue;
      const id = `${junction.id}-${fromArm}-to-${toArm}`;
      cases.push({ id, kind: "junction-turn", atM: point, fromHeadingDeg, turnDeg,
        laneIds: laneIdsAt(point, segments), reason: junction.reason });
      count++;
    }
    const incident = segments.filter((s) => containsPointOnSegment(point, s.a, s.b));
    const nonVertexIntersection = incident.some((s) =>
      Math.hypot(s.a[0] - point[0], s.a[1] - point[1]) > GEOMETRY_EPS && Math.hypot(s.b[0] - point[0], s.b[1] - point[1]) > GEOMETRY_EPS);
    junctions.push({ id: junction.id, atM: point, kind: junction.kind, armHeadingsDeg: arms,
      laneIds: laneIdsAt(point, segments), nonVertexIntersection, checkedManeuvers: count });
  }
  return { cases, junctions, intersectionValidation: {
    checkedSegmentPairs: staticResult.checkedPairs,
    junctionIntersections: actualPoints.length,
    declaredJunctions: v3.turningAnalysis.junctions.length,
    overlappingSegmentPairs: staticResult.overlappingPairs,
    valid: true,
  } };
}

export function deriveWorksTurnCases(): { cases: WorksTurnCase[]; junctions: WorksTurnsReport["junctions"]; routeBends: WorksTurnsReport["routeBends"]; intersectionValidation: WorksTurnsReport["intersectionValidation"] } {
  if (v3.parentMapId !== v2.id) throw new Error(`V3 parent map ${v3.parentMapId} does not match V2 ${v2.id}`);
  const segments = segmentsOf(v3.lanes as readonly Lane[]);
  const junction = junctionTurns(segments);
  const bendPairs = routeBends(v3.lanes as readonly Lane[]);
  const junctionKeys = new Set(v3.turningAnalysis.junctions.map((j) => keyOf(j.atM[0], j.atM[1])));
  const caseByPoint = new Map<string, WorksTurnCase[]>();
  for (const entry of junction.cases) {
    const key = keyOf(entry.atM[0], entry.atM[1]);
    caseByPoint.set(key, [...(caseByPoint.get(key) ?? []), entry]);
  }
  const ordinaryBends = bendPairs.filter((pair) => !junctionKeys.has(keyOf(pair.atM[0], pair.atM[1])));
  const bendCases = ordinaryBends.flatMap((pair) => [pair.forward, pair.reverse]);
  const covered: WorksTurnsReport["routeBends"] = [];
  for (const pair of bendPairs) {
    const bend = pair.forward;
    const junctionCandidates = caseByPoint.get(keyOf(bend.atM[0], bend.atM[1])) ?? [];
    const match = junctionCandidates.find((candidate) => sameAngle(candidate.fromHeadingDeg, bend.fromHeadingDeg) && sameAngle(candidate.turnDeg, bend.turnDeg));
    const explicit = bendCases.find((candidate) => candidate.id === bend.id);
    const coveredBy = match?.id ?? explicit?.id ?? "";
    if (!coveredBy) throw new Error(`${bend.laneIds[0]} bend at ${bend.atM.join(",")} was not included in the turn inventory`);
    const reverseCovered = junctionCandidates.some((candidate) => sameAngle(candidate.fromHeadingDeg, pair.reverse.fromHeadingDeg) && sameAngle(candidate.turnDeg, pair.reverse.turnDeg)) ||
      bendCases.some((candidate) => candidate.id === pair.reverse.id);
    if (!reverseCovered) throw new Error(`${bend.laneIds[0]} reverse bend at ${bend.atM.join(",")} was not included in the turn inventory`);
    covered.push({ laneId: bend.laneIds[0]!, atM: bend.atM, coveredBy });
  }
  const controls = (v3.turningAnalysis as unknown as { controls?: { id: string; atM: number[]; fromHeadingDeg: number; turnDeg: number; reason: string }[] }).controls ?? [];
  const controlCases: WorksTurnCase[] = controls.map((control) => ({
    id: control.id, kind: "control-60", atM: [control.atM[0]!, control.atM[1]!],
    fromHeadingDeg: control.fromHeadingDeg, turnDeg: control.turnDeg, laneIds: [], reason: control.reason,
  }));
  if (controlCases.length < 1 || controlCases.some((c) => Math.abs(c.turnDeg) !== 60)) {
    throw new Error("V3 must declare at least one exact 60 degree turn control");
  }
  return { cases: [...junction.cases, ...bendCases, ...controlCases], junctions: junction.junctions, routeBends: covered,
    intersectionValidation: junction.intersectionValidation };
}

function angleCandidates(a: number, b: number, from: number, to: number): number[] {
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const start = Math.atan2(b, a);
  const out = [from, to];
  for (let k = -4; k <= 4; k++) {
    const candidate = start + k * Math.PI;
    if (candidate > lo + 1e-12 && candidate < hi - 1e-12) out.push(candidate);
  }
  return out;
}

function sweptBoundsForTurn(vehicle: ReturnType<typeof laneVehicles>[number]["vehicle"], atM: XY, headingDeg: number, turnDeg: number, radiusMm: number): Bounds2 {
  const hx = atM[0] * 1000, hy = atM[1] * 1000;
  const heading = radians(headingDeg), delta = radians(turnDeg), sign = Math.sign(turnDeg);
  const tangent = radiusMm * Math.tan(Math.abs(delta) / 2);
  const cosH = Math.cos(heading), sinH = Math.sin(heading);
  const cX = hx - tangent * cosH - sign * radiusMm * sinH;
  const cY = hy - tangent * sinH + sign * radiusMm * cosH;
  const bounds: Bounds2 = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const layer of vehicle.layers) for (const x of layer.x) for (const y of layer.y) {
    const ry = y - sign * radiusMm;
    const ax = x * cosH - ry * sinH;
    const bx = -ry * cosH - x * sinH;
    const ay = x * sinH + ry * cosH;
    const by = -ry * sinH + x * cosH;
    for (const phi of angleCandidates(ax, bx, 0, delta)) {
      const gx = cX + ax * Math.cos(phi) + bx * Math.sin(phi);
      bounds.minX = Math.min(bounds.minX, gx);
      bounds.maxX = Math.max(bounds.maxX, gx);
    }
    for (const phi of angleCandidates(ay, by, 0, delta)) {
      const gy = cY + ay * Math.cos(phi) + by * Math.sin(phi);
      bounds.minY = Math.min(bounds.minY, gy);
      bounds.maxY = Math.max(bounds.maxY, gy);
    }
  }
  return bounds;
}

function unionBounds(items: readonly Bounds2[]): Bounds2 {
  if (!items.length) throw new Error("cannot make an apron without moving hulls");
  return items.reduce((out, b) => ({
    minX: Math.min(out.minX, b.minX), minY: Math.min(out.minY, b.minY),
    maxX: Math.max(out.maxX, b.maxX), maxY: Math.max(out.maxY, b.maxY),
  }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
}

function expanded(bounds: Bounds2, by: number): Bounds2 {
  return { minX: bounds.minX - by, minY: bounds.minY - by, maxX: bounds.maxX + by, maxY: bounds.maxY + by };
}

function boundsM(bounds: Bounds2): [number, number, number, number] {
  return [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].map((mmValue) => Number((mmValue / 1000).toFixed(3))) as [number, number, number, number];
}

function zeroGroundOnly(model: ModelState): { model: ModelState; excluded: ModelObstacleSnapshot["excludedGround"]; retainedRaisedSurfaces: { id: string; z: readonly [number, number] }[] } {
  const source = modelObstacleSnapshot(model);
  const excludedIds = new Set(source.excludedGround.map((item) => item.id));
  const levels = new Map<string, number>();
  for (const element of Object.values(model.elements)) if (element.kind === "level") levels.set(element.id, element.elevationMm);
  const excluded: ModelObstacleSnapshot["excludedGround"] = [];
  const retainedRaisedSurfaces = source.obstacles
    .filter((obstacle) => obstacle.id.includes("forge-ramp-mid-landing") && obstacle.z[0] > 0)
    .map((obstacle) => ({ id: obstacle.id, z: obstacle.z }));
  const elements = Object.fromEntries(Object.entries(model.elements).filter(([id, element]) => {
    if (!excludedIds.has(id)) return true;
    const kind = String(element.kind);
    if (kind === "civil.grading_surface") {
      excluded.push({ id, kind, reason: "terrain support is outside the obstacle-only turn check" });
      return false;
    }
    if (element.kind === "slab" && element.placement?.kind === "area") {
      const levelMm = levels.get(element.placement.levelId) ?? 0;
      const topMm = levelMm + element.placement.offsetMm + (element.placement.vertical === "bottom" ? element.thickness : 0);
      if (Math.abs(topMm) <= 1e-7) {
        excluded.push({ id, kind: element.kind, reason: "zero-surface level-zero pavement; support is outside the obstacle-only turn check" });
        return false;
      }
      if (!retainedRaisedSurfaces.some((surface) => surface.id === id)) {
        retainedRaisedSurfaces.push({ id, z: [topMm, topMm + element.thickness] });
      }
    }
    return true;
  }));
  return { model: { ...model, elements }, excluded, retainedRaisedSurfaces };
}

function placeBox(model: ModelState, id: string, x: number, y: number, center: readonly [number, number, number], size: readonly [number, number, number], typeName: string): ModelState {
  const definition = partDefinition("WORKS turn certificate", {
    typeName, category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
    geometry: [{ kind: "box", center: [center[0], center[1], center[2]], size: [size[0], size[1], size[2]] }],
    symbol: [{ kind: "rect", center: [center[0], center[1]], size: [size[0], size[1]] }],
    tagFields: ["mark"], source: { kind: "builtin", libraryVersion: "works-turns-1" },
  });
  const command: Command = { type: "place_part", partId: id, typeId: `${id}-type`, levelId: yard,
    position: { x, y }, mark: id, partType: definition };
  return apply(model, command);
}

function addApronRails(model: ModelState, bounds: Bounds2, tag: string): ModelState {
  const minX = bounds.minX - RAIL_STANDOFF_MM, maxX = bounds.maxX + RAIL_STANDOFF_MM;
  const minY = bounds.minY - RAIL_STANDOFF_MM, maxY = bounds.maxY + RAIL_STANDOFF_MM;
  const width = maxX - minX, depth = maxY - minY, height = 7000;
  let out = model;
  out = placeBox(out, `turn-rail-${tag}-south`, minX, minY,
    [width / 2, 0, height / 2], [width, RAIL_THICKNESS_MM, height], `turn-apron-${tag}-south`);
  out = placeBox(out, `turn-rail-${tag}-north`, minX, maxY,
    [width / 2, 0, height / 2], [width, RAIL_THICKNESS_MM, height], `turn-apron-${tag}-north`);
  out = placeBox(out, `turn-rail-${tag}-west`, minX, minY,
    [0, depth / 2, height / 2], [RAIL_THICKNESS_MM, depth, height], `turn-apron-${tag}-west`);
  out = placeBox(out, `turn-rail-${tag}-east`, maxX, minY,
    [0, depth / 2, height / 2], [RAIL_THICKNESS_MM, depth, height], `turn-apron-${tag}-east`);
  return out;
}

export function vehiclePart(model: ModelState, vehicleId: string, vehicle: ReturnType<typeof laneVehicles>[number]["vehicle"], x: number, y: number, headingDeg: number): ModelState {
  const geometry = vehicle.layers.map((layer) => ({ kind: "box" as const,
    center: [(layer.x[0] + layer.x[1]) / 2, (layer.y[0] + layer.y[1]) / 2, (layer.z[0] + layer.z[1]) / 2] as [number, number, number],
    size: [layer.x[1] - layer.x[0], layer.y[1] - layer.y[0], layer.z[1] - layer.z[0]] as [number, number, number],
  }));
  const definition = partDefinition("WORKS R2 stowed vehicle hull", {
    typeName: `R2 stowed hull · ${vehicleId}`, category: "generic", typeParams: [], typeValues: {},
    instanceParams: [], connectors: [], geometry, symbol: geometry.map(({center,size})=>({
      kind: "rect" as const, center: [center[0],center[1]] as [number,number], size: [size[0],size[1]] as [number,number],
    })), tagFields: ["mark"],
    source: { kind: "builtin", libraryVersion: "R2 stowed hull / drive.ts" },
  });
  const command: Command = { type: "place_part", partId: `turn-moving-${vehicleId}`, typeId: `turn-moving-${vehicleId}-type`,
    levelId: yard, position: { x, y }, rotationDeg: headingDeg, mark: `turn moving ${vehicleId}`, partType: definition };
  return apply(model, command);
}

function minimalEdgeModel(base: ModelState): ModelState {
  const elements = Object.fromEntries(Object.entries(base.elements).filter(([id, element]) => id === yard && element.kind === "level"));
  return { ...base, elements, connections: [] };
}

function buildTurnRow(
  staticBase: ModelState,
  vehicleRow: ReturnType<typeof laneVehicles>[number],
  turnCase: WorksTurnCase,
  sharedApron: Bounds2,
  apronRailModel: ModelState,
): WorksTurnRow {
  const spec = specFor(vehicleRow.id);
  const radiusMm = minimumSteeringRadiusMm(vehicleRow.id);
  const sweep = sweptBoundsForTurn(vehicleRow.vehicle, turnCase.atM, turnCase.fromHeadingDeg, turnCase.turnDeg, radiusMm);
  const heading = radians(turnCase.fromHeadingDeg);
  const tangent = radiusMm * Math.tan(Math.abs(radians(turnCase.turnDeg)) / 2);
  const startX = turnCase.atM[0] * 1000 - tangent * Math.cos(heading);
  const startY = turnCase.atM[1] * 1000 - tangent * Math.sin(heading);
  const moved = vehiclePart(staticBase, vehicleRow.id, vehicleRow.vehicle, startX, startY, turnCase.fromHeadingDeg);
  const answer = checkContinuousTurn(moved, {
    kind: "turn", partId: `turn-moving-${vehicleRow.id}`, localAxis: [0, 0, 1],
    localPivotMm: [0, Math.sign(turnCase.turnDeg) * radiusMm, 0], fromDeg: 0, toDeg: turnCase.turnDeg,
  }, []);
  const edgeMoved = vehiclePart(apronRailModel, vehicleRow.id, vehicleRow.vehicle, startX, startY, turnCase.fromHeadingDeg);
  const edgeAnswer = checkContinuousTurn(edgeMoved, {
    kind: "turn", partId: `turn-moving-${vehicleRow.id}`, localAxis: [0, 0, 1],
    localPivotMm: [0, Math.sign(turnCase.turnDeg) * radiusMm, 0], fromDeg: 0, toDeg: turnCase.turnDeg,
  }, []);
  const ground = vehicleRow.vehicle.layers.reduce((z, layer) => Math.min(z, layer.z[0]), Infinity);
  const clearance = answer.minimumClearance;
  return {
    caseId: turnCase.id, kind: turnCase.kind, atM: turnCase.atM, laneIds: turnCase.laneIds,
    vehicleId: vehicleRow.id, config: vehicleRow.config,
    wheelbaseMm: spec.wheelbase, maxSteerDeg: spec.maxSteerDeg, steeringRadiusMm: Number(radiusMm.toFixed(3)),
    fromHeadingDeg: turnCase.fromHeadingDeg, turnDeg: turnCase.turnDeg,
    startRearAxleM: [Number((startX / 1000).toFixed(6)), Number((startY / 1000).toFixed(6))],
    pivotLocalMm: [0, Math.round(Math.sign(turnCase.turnDeg) * radiusMm)],
    sweptHullBoundsM: boundsM(sweep), apronBoundsM: boundsM(sharedApron),
    state: answer.state,
    apronEdgeState: edgeAnswer.state,
    intervals: answer.spans,
    apronEdgeClearanceLowerMm: edgeAnswer.minimumClearance?.lowerMm ?? null,
    minimumClearanceLowerMm: clearance?.lowerMm ?? null,
    minimumClearanceUpperMm: clearance?.upperMm ?? null,
    tightestObstacle: clearance?.obstacleId ?? null,
    firstContact: answer.contacts[0] ?? null,
    unresolved: answer.unresolved,
    floorSupportClearanceMm: ground,
  };
}

interface LaneNode { atM: XY; stationM: number; kind: "endpoint" | "corner" | "junction" }
interface LaneGeometry { laneId: string; closed: boolean; points: XY[]; cumulativeM: number[]; totalM: number; nodes: LaneNode[]; segments: RouteSegment[] }

function laneGeometries(lanes: readonly Lane[], segments: ReturnType<typeof segmentsOf>, junctions: readonly XY[]): LaneGeometry[] {
  return lanes.map((lane) => {
    const points = lane.polylineM.map((p) => [p[0]!, p[1]!] as XY);
    const closed = isClosed(lane), uniqueCount = closed ? points.length - 1 : points.length;
    const laneSegments = segments.filter((s) => s.laneId === lane.id);
    const cumulativeM = [0];
    for (const segment of laneSegments) cumulativeM.push(cumulativeM[cumulativeM.length - 1]! + Math.hypot(segment.b[0] - segment.a[0], segment.b[1] - segment.a[1]));
    const totalM = cumulativeM[cumulativeM.length - 1]!;
    const nodes: LaneNode[] = [];
    const normalizedStation = (station: number) => closed && Math.abs(station - totalM) <= GEOMETRY_EPS ? 0 : station;
    const addNode = (atM: XY, stationM: number, kind: LaneNode["kind"]) => {
      const station = normalizedStation(stationM);
      const existing = nodes.find((node) => Math.abs(node.stationM - station) <= GEOMETRY_EPS);
      if (existing) {
        if (kind === "junction" || (kind === "corner" && existing.kind === "endpoint")) {
          existing.kind = kind;
          existing.atM = atM;
        }
      } else nodes.push({ atM, stationM: station, kind });
    };
    if (!closed) {
      addNode(points[0]!, 0, "endpoint");
      addNode(points[points.length - 1]!, totalM, "endpoint");
    }
    const cornerIndices = closed ? Array.from({ length: uniqueCount }, (_, i) => i) : Array.from({ length: Math.max(0, uniqueCount - 2) }, (_, i) => i + 1);
    for (const i of cornerIndices) {
      const previous = closed ? (i + uniqueCount - 1) % uniqueCount : i - 1;
      const next = closed ? (i + 1) % uniqueCount : i + 1;
      const a = points[previous]!, p = points[i]!, b = points[next]!;
      const incoming = degrees(Math.atan2(p[1] - a[1], p[0] - a[0]));
      const outgoing = degrees(Math.atan2(b[1] - p[1], b[0] - p[0]));
      if (Math.abs(wrapDeg(outgoing - incoming)) > ANGLE_EPS) addNode(p, cumulativeM[i]!, "corner");
    }
    for (const junction of junctions) for (const segment of laneSegments) {
      if (!containsPointOnSegment(junction, segment.a, segment.b)) continue;
      const dx = segment.b[0] - segment.a[0], dy = segment.b[1] - segment.a[1];
      const length = Math.hypot(dx, dy), length2 = length * length;
      const t = ((junction[0] - segment.a[0]) * dx + (junction[1] - segment.a[1]) * dy) / length2;
      addNode(junction, cumulativeM[segment.index]! + Math.max(0, Math.min(1, t)) * length, "junction");
    }
    nodes.sort((a, b) => a.stationM - b.stationM);
    return { laneId: lane.id, closed, points, cumulativeM, totalM, nodes, segments: laneSegments };
  });
}

function stationOnSegment(geometry: LaneGeometry, segment: RouteSegment, point: XY): number {
  const dx = segment.b[0] - segment.a[0], dy = segment.b[1] - segment.a[1];
  const length = Math.hypot(dx, dy), length2 = length * length;
  const t = ((point[0] - segment.a[0]) * dx + (point[1] - segment.a[1]) * dy) / length2;
  const station = geometry.cumulativeM[segment.index]! + Math.max(0, Math.min(1, t)) * length;
  return geometry.closed && Math.abs(station - geometry.totalM) <= GEOMETRY_EPS ? 0 : station;
}

interface ArmReach { laneId: string; availableM: number; nextNode: LaneNode }

function nextNodeOnArm(geometries: readonly LaneGeometry[], point: XY, outwardBearingDeg: number): ArmReach | null {
  const candidates: (ArmReach & { distance: number })[] = [];
  for (const geometry of geometries) for (const segment of geometry.segments) {
    if (!containsPointOnSegment(point, segment.a, segment.b)) continue;
    const segmentBearing = wrapDeg(degrees(Math.atan2(segment.b[1] - segment.a[1], segment.b[0] - segment.a[0])));
    const forward = sameAngle(outwardBearingDeg, segmentBearing);
    const reverse = sameAngle(outwardBearingDeg, segmentBearing + 180);
    if (!forward && !reverse) continue;
    const station = stationOnSegment(geometry, segment, point);
    const direction = forward ? 1 : -1;
    for (const node of geometry.nodes) {
      let distance = direction > 0 ? node.stationM - station : station - node.stationM;
      if (geometry.closed) {
        distance = (distance % geometry.totalM + geometry.totalM) % geometry.totalM;
        if (distance <= GEOMETRY_EPS && geometry.nodes.length === 1) distance = geometry.totalM;
      }
      if (distance <= GEOMETRY_EPS) continue;
      if (!geometry.closed && distance < -GEOMETRY_EPS) continue;
      candidates.push({ laneId: geometry.laneId, availableM: distance, nextNode: node, distance });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance || a.laneId.localeCompare(b.laneId));
  const best = candidates[0];
  return best ? { laneId: best.laneId, availableM: best.availableM, nextNode: best.nextNode } : null;
}

function tangentDemandMm(vehicleId: string, turnDeg: number): number {
  return minimumSteeringRadiusMm(vehicleId) * Math.tan(Math.abs(radians(turnDeg)) / 2);
}

function maxDemandAtArm(turnCases: readonly WorksTurnCase[], point: XY, outwardBearingDeg: number, vehicleId: string): number {
  let max = 0;
  for (const turnCase of turnCases) {
    if (turnCase.kind === "control-60" || keyOf(turnCase.atM[0], turnCase.atM[1]) !== keyOf(point[0], point[1])) continue;
    const incomingArm = wrapDeg(turnCase.fromHeadingDeg + 180);
    const outgoingArm = wrapDeg(turnCase.fromHeadingDeg + turnCase.turnDeg);
    if (sameAngle(incomingArm, outwardBearingDeg) || sameAngle(outgoingArm, outwardBearingDeg)) {
      max = Math.max(max, tangentDemandMm(vehicleId, turnCase.turnDeg));
    }
  }
  return max;
}

function tangentReserveRows(turnCases: readonly WorksTurnCase[], lanes: readonly Lane[], junctions: readonly XY[], vehicles: ReturnType<typeof laneVehicles>): WorksTurnsReport["tangentReserves"] {
  const segments = segmentsOf(lanes);
  const geometries = laneGeometries(lanes, segments, junctions);
  const rows: WorksTurnsReport["tangentReserves"] = [];
  for (const turnCase of turnCases) {
    if (turnCase.kind === "control-60") continue;
    const entryBearing = wrapDeg(turnCase.fromHeadingDeg + 180);
    const exitBearing = wrapDeg(turnCase.fromHeadingDeg + turnCase.turnDeg);
    const entryReach = nextNodeOnArm(geometries, turnCase.atM, entryBearing);
    const exitReach = nextNodeOnArm(geometries, turnCase.atM, exitBearing);
    if (!entryReach || !exitReach) throw new Error(`${turnCase.id}: a movement arm is not connected to a route segment`);
    for (const vehicle of vehicles) {
      const demand = tangentDemandMm(vehicle.id, turnCase.turnDeg);
      const entryNextDemand = maxDemandAtArm(turnCases, entryReach.nextNode.atM, entryBearing + 180, vehicle.id);
      const exitNextDemand = maxDemandAtArm(turnCases, exitReach.nextNode.atM, exitBearing + 180, vehicle.id);
      const entryAvailable = entryReach.availableM * 1000;
      const exitAvailable = exitReach.availableM * 1000;
      const entryReserve = entryAvailable - demand - entryNextDemand;
      const exitReserve = exitAvailable - demand - exitNextDemand;
      rows.push({ caseId: turnCase.id, vehicleId: vehicle.id, laneIds: turnCase.laneIds, turnDeg: turnCase.turnDeg,
        tangentDemandMm: Number(demand.toFixed(3)), entryLaneId: entryReach.laneId,
        entryAvailableMm: Number(entryAvailable.toFixed(3)), entryNextDemandMm: Number(entryNextDemand.toFixed(3)),
        entryReserveMm: Number(entryReserve.toFixed(3)), exitLaneId: exitReach.laneId,
        exitAvailableMm: Number(exitAvailable.toFixed(3)), exitNextDemandMm: Number(exitNextDemand.toFixed(3)),
        exitReserveMm: Number(exitReserve.toFixed(3)), state: entryReserve >= -1e-6 && exitReserve >= -1e-6 ? "fits" : "too-short" });
    }
  }
  return rows;
}

export function certifyWorksTurns(): WorksTurnsReport {
  const { model: supportedModel, excluded, retainedRaisedSurfaces } = zeroGroundOnly(buildWorks().model);
  const snapshot = modelObstacleSnapshot(supportedModel);
  if (snapshot.unrecognizedUnknownSolidCount !== 0) throw new Error("Works turn fixture has unknown solids");
  const derived = deriveWorksTurnCases();
  const vehicles = laneVehicles();
  if (vehicles.length !== 6 || new Set(vehicles.map((vehicle) => vehicle.id)).size !== 6) {
    throw new Error(`Turn aprons require six distinct complete R2 hulls; found ${vehicles.length}`);
  }
  const rows = derived.cases.flatMap((turnCase) => {
    const sharedApron = expanded(unionBounds(vehicles.map((vehicle) => sweptBoundsForTurn(vehicle.vehicle, turnCase.atM,
      turnCase.fromHeadingDeg, turnCase.turnDeg, minimumSteeringRadiusMm(vehicle.id)))), TURN_CLEARANCE_MM + 1);
    const edgeModel = addApronRails(minimalEdgeModel(supportedModel), sharedApron,
      turnCase.id.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 60));
    return vehicles.map((vehicle) => buildTurnRow(supportedModel, vehicle, turnCase, sharedApron, edgeModel));
  });
  const tangentReserves = tangentReserveRows(derived.cases, v3.lanes as readonly Lane[],
    v3.turningAnalysis.junctions.map((junction) => [junction.atM[0], junction.atM[1]] as XY), vehicles);
  const apronCandidates = [...new Set(rows.filter((row) => row.kind !== "control-60").map((row) => row.caseId))]
    .map((caseId) => rows.find((row) => row.caseId === caseId)!)
    .map((row) => {
      const [minX, minY, maxX, maxY] = row.apronBoundsM;
      const widthM = maxX - minX, heightM = maxY - minY;
      return { caseId: row.caseId, boundsM: row.apronBoundsM, widthM, heightM, areaSqM: widthM * heightM };
    });
  const maxApronRow = apronCandidates.sort((a, b) => b.areaSqM - a.areaSqM)[0];
  const good = rows.filter((row) => row.kind!=="control-60"&&row.minimumClearanceLowerMm !== null);
  const tightestRow = good.sort((a, b) => a.minimumClearanceLowerMm! - b.minimumClearanceLowerMm!)[0];
  return {
    mapId: v3.id, sourceMapId: v3.parentMapId,
    method: v3.turningAnalysis.method,
    support: { excludedGround: excluded, retainedRaisedSurfaces, unknownSolidCount: 0 },
    junctions: derived.junctions, routeBends: derived.routeBends,
    intersectionValidation: derived.intersectionValidation, rows, tangentReserves,
    maxApron: maxApronRow ? { ...maxApronRow, sharedHullCount: vehicles.length } : null,
    tightest: tightestRow ? { caseId: tightestRow.caseId, vehicleId: tightestRow.vehicleId,
      lowerClearanceMm: tightestRow.minimumClearanceLowerMm, obstacle: tightestRow.tightestObstacle } : null,
  };
}
