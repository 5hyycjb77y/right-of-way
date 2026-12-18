import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { part } from "./author";
import {
  contains as d12Contains,
  excavatorPace as d12ExcavatorPace,
  ladleDispatch as d12LadleDispatch,
  ladleZones as dotLadleZones,
  mixerDrive as d12MixerDrive,
  mixerZones as d12MixerZones,
  spoilPlacement as d12SpoilPlacement,
  trenchCut as d12TrenchCut,
  trenchZones as d12TrenchZones,
  utilityZones as d12UtilityZones,
  washout as d12Washout,
  wrapPlanBite as d12WrapPlanBite,
  type Hook as D12Hook,
  type Protection as D12Protection,
  type Zone as D12Zone,
} from "./mech/zones";
import { PAD as WORKS_DIG_TIN_ID, planBite, type DigPlan } from "./mech/dig";

/** Coordinates returned to game code are in model millimetres, with Z up. */
export interface Point2 { readonly x: number; readonly y: number }
export interface Segment2 { readonly a: Point2; readonly b: Point2 }
export interface RuleDecision { readonly allowed: boolean; readonly reason: string }

interface PartBox {
  readonly id: string;
  readonly center: Point2;
  readonly rotationDeg: number;
  readonly sizeX: number;
  readonly sizeY: number;
  readonly zMin: number;
  readonly zMax: number;
  readonly corners: readonly Point2[];
}
interface TinPoint extends Point2 { readonly z: number }
interface TinTriangle { readonly points: readonly [TinPoint, TinPoint, TinPoint] }
interface TinRulePad { readonly id: string; readonly triangles: readonly TinTriangle[] }
interface TrenchBoxSystem {
  readonly id: "r14-trench-box";
  readonly ids: readonly string[];
  readonly center: Point2;
  readonly rotationDeg: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly depthMm: number;
  readonly topZMm: number;
  readonly wallMm: number;
  readonly complete: boolean;
}
interface BarricadeSystem {
  readonly ids: readonly string[];
  readonly center: Point2;
  readonly rotationDeg: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly bottomZMm: number;
  readonly topZMm: number;
  readonly complete: boolean;
}
interface WashoutSystem {
  readonly floor: PartBox;
  readonly walls: readonly PartBox[];
  readonly water: PartBox | null;
  readonly lined: boolean;
  readonly waterContained: boolean;
  readonly stormDrainClearanceMm: number;
  readonly stormDrainIds: readonly string[];
}
interface MixerPose { readonly center: Point2; readonly headingDeg: number }

export interface DerivedRuleZones {
  readonly utilityLines: readonly { readonly id: string; readonly partId: string; readonly segment: Segment2; readonly corridor: readonly Point2[]; readonly halfWidthMm: 1000 }[];
  readonly utilityRegistryComplete: boolean;
  readonly digPad: TinRulePad;
  readonly trenchBox: TrenchBoxSystem;
  readonly barricade: BarricadeSystem;
  readonly ladleRoute: Segment2;
  readonly ladleTrackHalfWidthMm: number;
  readonly ladlePourPad: PartBox;
  readonly washout: WashoutSystem;
  readonly mixer: MixerPose;
}

/** Explicit game registries; every adapter record below is derived from these native placed assets. */
export const R14_REGISTRY = Object.freeze({
  locates: [
    { partId: "r14-utility-water", runId: "r14-registry-locate-water" },
    { partId: "r14-utility-power", runId: "r14-registry-locate-power" },
  ],
  washout: {
    zoneId: "r14-registry-washout-lined",
    floorPartId: "r14-lined-washout",
    wallPartIds: ["r14-washout-north", "r14-washout-south", "r14-washout-east", "r14-washout-west"],
    waterPartId: "r14-washout-water",
  },
  stormDrains: [
    { partId: "r14-storm-drain-1", zoneId: "r14-registry-drain-1" },
    { partId: "r14-storm-drain-2", zoneId: "r14-registry-drain-2" },
  ],
  protection: {
    boxZoneId: "r14-registry-trench-box",
    boxPartIds: ["r14-trench-box-north", "r14-trench-box-south", "r14-trench-box-east", "r14-trench-box-west"],
    railZoneId: "r14-registry-trench-barricade",
    railPartIds: ["r14-trench-rail-north", "r14-trench-rail-south", "r14-trench-rail-east", "r14-trench-rail-west"],
  },
  ladlePartId: "r14-ladle-run",
  mixerPartId: "r14-mixer-anchor",
} as const);

/** R14 parts stay in the compact authoring frame; world placement applies any district translation. */
export function ruleCommands(): Command[] {
  const c: Command[] = [];
  // A located, shallow, horizontal water main beneath the Dig Site TIN.
  c.push(part("r14-utility-water", 62000, 76000, -900, 18000, 100, 100));
  c.push(part("r14-utility-power", 83000, 75000, -1000, 100, 20000, 100));

  // A 4.4 m long, 1.4 m wide, 3.6 m deep open trench box, staged above grade
  // north of the soil pad. Lowering and moving all four model parts is required.
  const bx = 72000, by = 95800, wall = 120, length = 4400, width = 1400, depth = 3600;
  c.push(part("r14-trench-box-north", bx, by + width / 2 - wall / 2, 0, length, wall, depth));
  c.push(part("r14-trench-box-south", bx, by - width / 2 + wall / 2, 0, length, wall, depth));
  c.push(part("r14-trench-box-east", bx + length / 2 - wall / 2, by, 0, wall, width - 2 * wall, depth));
  c.push(part("r14-trench-box-west", bx - length / 2 + wall / 2, by, 0, wall, width - 2 * wall, depth));
  // A separate four-rail ring is the real 1.1 m above-grade barricade; it
  // travels with the box but must be deployed at the cut before D12 registers it.
  const rail = 100, railHeight = 1100;
  c.push(part("r14-trench-rail-north", bx, by + width / 2 - rail / 2, 0, length, rail, railHeight));
  c.push(part("r14-trench-rail-south", bx, by - width / 2 + rail / 2, 0, length, rail, railHeight));
  c.push(part("r14-trench-rail-east", bx + length / 2 - rail / 2, by, 0, rail, width - 2 * rail, railHeight));
  c.push(part("r14-trench-rail-west", bx - length / 2 + rail / 2, by, 0, rail, width - 2 * rail, railHeight));

  // The runway and poured-on pad are separate model geometry. The runway is
  // parallel to Y from -13 m to +23 m at the Forge ladle's working height.
  c.push(part("r14-ladle-run", 54000, 5000, 6000, 1800, 36000, 1800));
  c.push(part("r14-ladle-pan", 54000, 5000, 0, 6000, 6000, 100));

  // A contained, lined washout basin. Water is its own model element so the
  // wet-route rule follows its actual current footprint.
  c.push(part("r14-lined-washout", 90000, -88000, 0, 5000, 4000, 100));
  c.push(part("r14-washout-north", 90000, -86050, 100, 5000, 100, 300));
  c.push(part("r14-washout-south", 90000, -89950, 100, 5000, 100, 300));
  c.push(part("r14-washout-east", 92450, -88000, 100, 100, 4000, 300));
  c.push(part("r14-washout-west", 87550, -88000, 100, 100, 4000, 300));
  c.push(part("r14-washout-water", 90000, -88000, 100, 4500, 3500, 30));

  // Drains are explicit model boxes, so setbacks use their outside edges.
  c.push(part("r14-storm-drain-1", 32000, -94000, -300, 900, 900, 600));
  c.push(part("r14-storm-drain-2", 44000, -94000, -300, 900, 900, 600));

  // A small datum below the paving identifies the batch-mixer slot and its
  // authored heading. The live mixer body remains a moving toy slot.
  c.push(part("r14-mixer-anchor", 62000, -62000, -2200, 100, 100, 100));
  return c;
}

export type DigAction = "machine" | "hand-daylight";
export interface ExcavationProposal {
  /** Centre of the proposed cut, in model millimetres. */
  readonly x: number;
  readonly y: number;
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly rotationDeg?: number;
  readonly depthMm: number;
  /** Optional cut-bottom elevation. When supplied, depth is measured from WorksDig. */
  readonly bottomElevationMm?: number;
  readonly spoilSetbackMm: number;
  readonly unsloped?: boolean;
  /** Conceptual assembly id. It only passes when all four model walls surround this cut. */
  readonly trenchBoxId?: string;
  /** Physical height in mm. Merely claiming a barricade does not meet the rule. */
  readonly barricadeHeightMm?: number;
}
export type ChuteState = "latched" | "unlatched" | "slewing";

const R14_IDS = {
  ladle: "r14-ladle-run",
  ladlePad: "r14-ladle-pan",
  washout: "r14-lined-washout",
  washoutWater: "r14-washout-water",
  mixer: "r14-mixer-anchor",
} as const;
const EPS = 1e-6;

function fail(reason: string): RuleDecision { return { allowed: false, reason }; }
function pass(reason: string): RuleDecision { return { allowed: true, reason }; }
function finite(...values: number[]): boolean { return values.every(Number.isFinite); }
function radians(deg: number): number { return deg * Math.PI / 180; }
function add(a: Point2, b: Point2): Point2 { return { x: a.x + b.x, y: a.y + b.y }; }
function sub(a: Point2, b: Point2): Point2 { return { x: a.x - b.x, y: a.y - b.y }; }
function scale(a: Point2, s: number): Point2 { return { x: a.x * s, y: a.y * s }; }
function dot(a: Point2, b: Point2): number { return a.x * b.x + a.y * b.y; }
function cross(a: Point2, b: Point2): number { return a.x * b.y - a.y * b.x; }
function distance(a: Point2, b: Point2): number { return Math.hypot(a.x - b.x, a.y - b.y); }

function rotate(p: Point2, deg: number): Point2 {
  const r = radians(deg), c = Math.cos(r), s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}
function rectangleCorners(center: Point2, xLength: number, yLength: number, deg: number): Point2[] {
  const hx = xLength / 2, hy = yLength / 2;
  return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]]
    .map(([x, y]) => add(center, rotate({ x: x!, y: y! }, deg)));
}

function levelElevation(model: ModelState, levelId: string): number {
  const level = model.elements[levelId] as unknown as { kind?: string; elevationMm?: number } | undefined;
  if (level?.kind !== "level") throw new Error(`R14 part references missing level ${levelId}`);
  return level.elevationMm ?? 0;
}

/** Read one placed box from the actual PartInstance and PartType geometry. */
function partBoxes(model: ModelState, id: string): PartBox[] {
  const instance = model.elements[id] as unknown as {
    kind?: string; id?: string; typeId?: string; levelId?: string; position?: Point2;
    offsetMm?: number; rotationDeg?: number;
  } | undefined;
  if (!instance || instance.kind !== "part" || !instance.typeId || !instance.position || !instance.levelId) return [];
  const type = model.elements[instance.typeId] as unknown as { kind?: string; definition?: { geometry?: readonly unknown[] } } | undefined;
  if (type?.kind !== "part_type" || !type.definition?.geometry) return [];
  const baseZ = (instance.offsetMm ?? 0) + levelElevation(model, instance.levelId);
  const rotationDeg = instance.rotationDeg ?? 0;
  const result: PartBox[] = [];
  for (const raw of type.definition.geometry) {
    const shape = raw as { kind?: string; center?: readonly number[]; size?: readonly number[] };
    if (shape.kind !== "box" || !shape.center || !shape.size || shape.center.length < 3 || shape.size.length < 3) continue;
    const [cx, cy, cz] = shape.center, [sx, sy, sz] = shape.size;
    if (!finite(cx!, cy!, cz!, sx!, sy!, sz!) || sx! <= 0 || sy! <= 0 || sz! <= 0) continue;
    const center = add(instance.position, rotate({ x: cx!, y: cy! }, rotationDeg));
    const boxRotation = rotationDeg;
    result.push({
      id,
      center,
      rotationDeg: boxRotation,
      sizeX: sx!,
      sizeY: sy!,
      zMin: baseZ + cz! - sz! / 2,
      zMax: baseZ + cz! + sz! / 2,
      corners: rectangleCorners(center, sx!, sy!, boxRotation),
    });
  }
  return result;
}

function firstPartBox(model: ModelState, id: string): PartBox {
  const box = partBoxes(model, id)[0];
  if (!box) throw new Error(`Missing usable model box ${id}`);
  return box;
}

function longAxisSegment(box: PartBox): Segment2 {
  const horizontal = box.sizeX >= box.sizeY;
  const length = horizontal ? box.sizeX : box.sizeY;
  const angle = radians(box.rotationDeg + (horizontal ? 0 : 90));
  const axis = { x: Math.cos(angle), y: Math.sin(angle) };
  const half = scale(axis, length / 2);
  return { a: sub(box.center, half), b: add(box.center, half) };
}

/** The independent Works evaluator uses D12's rectangular corridor, including square end caps. */
function corridorPolygon(segment: Segment2, halfWidthMm: number): Point2[] {
  const axis = sub(segment.b, segment.a), length = distance(segment.a, segment.b);
  if (length <= EPS) return rectangleCorners(segment.a, halfWidthMm * 2, halfWidthMm * 2, 0);
  const ux = scale(axis, 1 / length), uy = { x: -ux.y, y: ux.x };
  return [
    add(add(segment.a, scale(ux, -halfWidthMm)), scale(uy, -halfWidthMm)),
    add(add(segment.b, scale(ux, halfWidthMm)), scale(uy, -halfWidthMm)),
    add(add(segment.b, scale(ux, halfWidthMm)), scale(uy, halfWidthMm)),
    add(add(segment.a, scale(ux, -halfWidthMm)), scale(uy, halfWidthMm)),
  ];
}

function lengthScaleToMm(unit: string): number {
  switch (unit) {
    case "mm": return 1;
    case "cm": return 10;
    case "m": return 1000;
    case "in": return 25.4;
    case "ft": return 304.8;
    default: throw new Error(`The WorksDig surface has unsupported length unit ${unit}`);
  }
}

function readDigPad(model: ModelState): TinRulePad {
  const record = Object.values(model.elements).find((el) =>
    String(el.kind) === "civil.grading_surface" &&
    (String(el.id) === WORKS_DIG_TIN_ID || String((el as unknown as { name?: string }).name) === "WorksDig")) as unknown as {
      id?: string; linearUnit?: string; points?: readonly { easting?: number; northing?: number; elevation?: number }[];
      faces?: readonly { a?: number; b?: number; c?: number }[];
    } | undefined;
  if (!record?.id || !record.points?.length || !record.faces?.length || !record.linearUnit) {
    throw new Error("R14 requires the WorksDig TIN in the model");
  }
  const toMm = lengthScaleToMm(record.linearUnit);
  const points = record.points.map((p) => ({ x: (p.easting ?? NaN) * toMm, y: (p.northing ?? NaN) * toMm, z: (p.elevation ?? NaN) * toMm }));
  if (points.some((p) => !finite(p.x, p.y, p.z))) throw new Error("WorksDig contains a non-finite TIN vertex");
  const triangles: TinTriangle[] = [];
  for (const f of record.faces) {
    const a = f.a, b = f.b, c = f.c;
    if (![a, b, c].every((i) => Number.isInteger(i) && i! >= 0 && i! < points.length)) {
      throw new Error("WorksDig contains a face with an invalid vertex index");
    }
    triangles.push({ points: [points[a!]!, points[b!]!, points[c!]!] });
  }
  return { id: record.id, triangles };
}

function trenchBoxSystem(model: ModelState): TrenchBoxSystem {
  const sides = ["north", "south", "east", "west"] as const;
  const ids = sides.map((side) => `r14-trench-box-${side}`);
  const bySide = Object.fromEntries(sides.map((side) => [side, partBoxes(model, `r14-trench-box-${side}`)[0]])) as
    Record<(typeof sides)[number], PartBox | undefined>;
  const boxes = Object.values(bySide).filter((b): b is PartBox => Boolean(b));
  if (boxes.length === 0) throw new Error("The staged trench box model parts are missing");
  if (boxes.length !== 4 || !bySide.north || !bySide.south || !bySide.east || !bySide.west) {
    const center = boxes.length ? scale(boxes.reduce((sum, b) => add(sum, b.center), { x: 0, y: 0 }), 1 / boxes.length) : { x: 0, y: 0 };
    return { id: "r14-trench-box", ids: boxes.map((b) => b.id), center, rotationDeg: 0, lengthMm: 0, widthMm: 0, depthMm: 0, topZMm: NaN, wallMm: 0, complete: false };
  }
  const north = bySide.north, south = bySide.south, east = bySide.east, west = bySide.west;
  const centroid = scale(boxes.reduce((sum, b) => add(sum, b.center), { x: 0, y: 0 }), 1 / 4);
  const rotationDeg = north.rotationDeg;
  const ux = { x: Math.cos(radians(rotationDeg)), y: Math.sin(radians(rotationDeg)) };
  const uy = { x: -ux.y, y: ux.x };
  const all = boxes.flatMap((b) => b.corners).map((p) => sub(p, centroid));
  const xs = all.map((p) => dot(p, ux)), ys = all.map((p) => dot(p, uy));
  const lengthMm = Math.max(...xs) - Math.min(...xs);
  const widthMm = Math.max(...ys) - Math.min(...ys);
  const zMin = Math.min(...boxes.map((b) => b.zMin)), zMax = Math.max(...boxes.map((b) => b.zMax));
  const close = (a: number, b: number, tolerance = 5) => Math.abs(a - b) <= tolerance;
  const local = (p: Point2) => rotate(sub(p, centroid), -rotationDeg);
  const n = local(north.center), s = local(south.center), e = local(east.center), w = local(west.center);
  const thickness = north.sizeY, endThickness = east.sizeX;
  const endsAreSideways = east.sizeY >= east.sizeX * 4 && west.sizeY >= west.sizeX * 4;
  const sameRotation = boxes.every((b) => Math.abs(((b.rotationDeg - rotationDeg + 540) % 360) - 180) <= 1);
  const sameHeight = boxes.every((b) => close(b.zMin, zMin) && close(b.zMax, zMax));
  const complete = sameRotation && sameHeight && endsAreSideways &&
    close(north.sizeX, south.sizeX) && close(north.sizeY, south.sizeY) &&
    close(n.x, 0) && close(s.x, 0) && close(e.y, 0) && close(w.y, 0) &&
    close(n.y, -s.y) && close(e.x, -w.x) &&
    close(n.y + thickness / 2, widthMm / 2) && close(s.y - thickness / 2, -widthMm / 2) &&
    close(e.x + endThickness / 2, lengthMm / 2) && close(w.x - endThickness / 2, -lengthMm / 2) &&
    close(east.sizeY, widthMm - 2 * thickness) && close(west.sizeY, widthMm - 2 * thickness);
  return { id: "r14-trench-box", ids, center: centroid, rotationDeg, lengthMm, widthMm, depthMm: zMax - zMin, topZMm: zMax, wallMm: thickness, complete };
}

/** Validate the separately modeled four-rail ring and report its measured height. */
function barricadeSystem(model: ModelState): BarricadeSystem {
  const ids = [...R14_REGISTRY.protection.railPartIds];
  const boxes = ids.map((id) => partBoxes(model, id)[0]).filter((box): box is PartBox => Boolean(box));
  const incomplete = (center: Point2 = { x: 0, y: 0 }): BarricadeSystem => ({
    ids: boxes.map((box) => box.id), center, rotationDeg: 0, lengthMm: 0, widthMm: 0,
    heightMm: 0, bottomZMm: NaN, topZMm: NaN, complete: false,
  });
  if (boxes.length !== 4) {
    const center = boxes.length ? scale(boxes.reduce((sum, box) => add(sum, box.center), { x: 0, y: 0 }), 1 / boxes.length) : undefined;
    return incomplete(center);
  }
  const [north, south, east, west] = boxes as [PartBox, PartBox, PartBox, PartBox];
  const center = scale(boxes.reduce((sum, box) => add(sum, box.center), { x: 0, y: 0 }), 1 / 4);
  const rotationDeg = north.rotationDeg;
  const ux = { x: Math.cos(radians(rotationDeg)), y: Math.sin(radians(rotationDeg)) };
  const uy = { x: -ux.y, y: ux.x };
  const corners = boxes.flatMap((box) => box.corners).map((point) => sub(point, center));
  const xs = corners.map((point) => dot(point, ux)), ys = corners.map((point) => dot(point, uy));
  const lengthMm = Math.max(...xs) - Math.min(...xs), widthMm = Math.max(...ys) - Math.min(...ys);
  const bottomZMm = Math.min(...boxes.map((box) => box.zMin)), topZMm = Math.max(...boxes.map((box) => box.zMax));
  const close = (a: number, b: number, tolerance = 5) => Math.abs(a - b) <= tolerance;
  const local = (point: Point2) => rotate(sub(point, center), -rotationDeg);
  const n = local(north.center), s = local(south.center), e = local(east.center), w = local(west.center);
  const thickness = north.sizeY, endThickness = east.sizeX;
  const aligned = boxes.every((box) => Math.abs(((box.rotationDeg - rotationDeg + 540) % 360) - 180) <= 1) &&
    boxes.every((box) => close(box.zMin, bottomZMm) && close(box.zMax, topZMm)) &&
    close(north.sizeX, south.sizeX) && close(north.sizeY, south.sizeY) &&
    close(n.x, 0) && close(s.x, 0) && close(e.y, 0) && close(w.y, 0) &&
    close(n.y, -s.y) && close(e.x, -w.x) &&
    close(n.y + thickness / 2, widthMm / 2) && close(s.y - thickness / 2, -widthMm / 2) &&
    close(e.x + endThickness / 2, lengthMm / 2) && close(w.x - endThickness / 2, -lengthMm / 2) &&
    close(east.sizeY, widthMm - 2 * thickness) && close(west.sizeY, widthMm - 2 * thickness);
  return { ids, center, rotationDeg, lengthMm, widthMm, heightMm: topZMm - bottomZMm, bottomZMm, topZMm, complete: aligned };
}

function polygonContains(poly: readonly Point2[], point: Point2): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (pointSegmentDistance(point, { a, b }) <= 0.5) return true;
    const crosses = (a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInDigPad(pad: TinRulePad, point: Point2): boolean {
  return pad.triangles.some(({ points }) => polygonContains(points, point));
}

function surfaceHeightInTriangle(points: readonly [TinPoint, TinPoint, TinPoint], p: Point2): number | null {
  const [a, b, c] = points;
  const denominator = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
  if (Math.abs(denominator) <= EPS) return null;
  const wa = ((b.y - c.y) * (p.x - c.x) + (c.x - b.x) * (p.y - c.y)) / denominator;
  const wb = ((c.y - a.y) * (p.x - c.x) + (a.x - c.x) * (p.y - c.y)) / denominator;
  const wc = 1 - wa - wb;
  if (wa < -EPS || wb < -EPS || wc < -EPS) return null;
  return wa * a.z + wb * b.z + wc * c.z;
}

/** Surface elevation interpolated from the current model TIN, or null outside it. */
export function tinSurfaceElevationMm(zones: DerivedRuleZones, x: number, y: number): number | null {
  if (!finite(x, y)) return null;
  for (const { points } of zones.digPad.triangles) {
    const z = surfaceHeightInTriangle(points, { x, y });
    if (z !== null) return z;
  }
  return null;
}

/** Measure an edited trench bottom against the current TIN at the excavation centre. */
export function measuredTinCutDepthMm(zones: DerivedRuleZones, x: number, y: number, bottomElevationMm: number): number | null {
  if (!Number.isFinite(bottomElevationMm)) return null;
  const surface = tinSurfaceElevationMm(zones, x, y);
  return surface === null ? null : surface - bottomElevationMm;
}

function pointSegmentDistance(point: Point2, segment: Segment2): number {
  const ab = sub(segment.b, segment.a), len2 = dot(ab, ab);
  if (len2 <= EPS) return distance(point, segment.a);
  const t = Math.max(0, Math.min(1, dot(sub(point, segment.a), ab) / len2));
  return distance(point, add(segment.a, scale(ab, t)));
}

function orientation(a: Point2, b: Point2, c: Point2): number { return cross(sub(b, a), sub(c, a)); }
function onSegment(a: Point2, b: Point2, p: Point2): boolean {
  return Math.min(a.x, b.x) - EPS <= p.x && p.x <= Math.max(a.x, b.x) + EPS &&
    Math.min(a.y, b.y) - EPS <= p.y && p.y <= Math.max(a.y, b.y) + EPS;
}
function segmentsIntersect(a: Segment2, b: Segment2): boolean {
  const o1 = orientation(a.a, a.b, b.a), o2 = orientation(a.a, a.b, b.b);
  const o3 = orientation(b.a, b.b, a.a), o4 = orientation(b.a, b.b, a.b);
  if (((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
      ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))) return true;
  return (Math.abs(o1) <= EPS && onSegment(a.a, a.b, b.a)) || (Math.abs(o2) <= EPS && onSegment(a.a, a.b, b.b)) ||
    (Math.abs(o3) <= EPS && onSegment(b.a, b.b, a.a)) || (Math.abs(o4) <= EPS && onSegment(b.a, b.b, a.b));
}
function segmentDistance(a: Segment2, b: Segment2): number {
  if (segmentsIntersect(a, b)) return 0;
  return Math.min(pointSegmentDistance(a.a, b), pointSegmentDistance(a.b, b), pointSegmentDistance(b.a, a), pointSegmentDistance(b.b, a));
}
function polygonEdges(poly: readonly Point2[]): Segment2[] {
  return poly.map((p, i) => ({ a: p, b: poly[(i + 1) % poly.length]! }));
}
function segmentPolygonDistance(segment: Segment2, polygon: readonly Point2[]): number {
  if (polygonContains(polygon, segment.a) || polygonContains(polygon, segment.b)) return 0;
  return Math.min(...polygonEdges(polygon).map((edge) => segmentDistance(segment, edge)));
}
function polygonDistance(a: readonly Point2[], b: readonly Point2[]): number {
  if (a.some((p) => polygonContains(b, p)) || b.some((p) => polygonContains(a, p))) return 0;
  const ea = polygonEdges(a), eb = polygonEdges(b);
  return Math.min(...ea.flatMap((x) => eb.map((y) => segmentDistance(x, y))));
}
function readWashout(model: ModelState, drains: readonly PartBox[], stormDrainIds: readonly string[]): WashoutSystem {
  const floor = firstPartBox(model, R14_IDS.washout);
  const wallParts = ["north", "south", "east", "west"].map((side) => partBoxes(model, `r14-washout-${side}`)[0] ?? null);
  const walls = wallParts.filter((w): w is PartBox => w !== null);
  const water = partBoxes(model, R14_IDS.washoutWater)[0] ?? null;
  const corners = floor.corners;
  const waterContained = Boolean(water && water.corners.every((p) => polygonContains(corners, p)) && water.zMin >= floor.zMax - 1);
  const bounds = (poly: readonly Point2[]) => ({
    minX: Math.min(...poly.map((p) => p.x)), maxX: Math.max(...poly.map((p) => p.x)),
    minY: Math.min(...poly.map((p) => p.y)), maxY: Math.max(...poly.map((p) => p.y)),
  });
  const f = bounds(corners);
  const lined = wallParts.length === 4 && wallParts.every((base, i) => {
    if (!base) return false;
    const b = bounds(base.corners);
    if (base.zMin < floor.zMax - 1 || base.zMax <= floor.zMax) return false;
    if (i === 0) return Math.abs(b.maxY - f.maxY) <= 1 && b.minX <= f.minX + 1 && b.maxX >= f.maxX - 1;
    if (i === 1) return Math.abs(b.minY - f.minY) <= 1 && b.minX <= f.minX + 1 && b.maxX >= f.maxX - 1;
    if (i === 2) return Math.abs(b.maxX - f.maxX) <= 1 && b.minY <= f.minY + 1 && b.maxY >= f.maxY - 1;
    return Math.abs(b.minX - f.minX) <= 1 && b.minY <= f.minY + 1 && b.maxY >= f.maxY - 1;
  });
  const clearance = Math.min(...drains.map((d) => polygonDistance(floor.corners, d.corners)));
  return { floor, walls, water, lined, waterContained, stormDrainClearanceMm: clearance, stormDrainIds };
}

function ladleRoute(model: ModelState): { route: Segment2; halfWidth: number } {
  const box = firstPartBox(model, R14_IDS.ladle);
  const segment = longAxisSegment(box);
  return { route: segment, halfWidth: Math.min(box.sizeX, box.sizeY) / 2 };
}

function readMixer(model: ModelState): MixerPose {
  const box = firstPartBox(model, R14_IDS.mixer);
  return { center: box.center, headingDeg: box.rotationDeg };
}

/** Derive safety regions from placed model parts and the authored WorksDig TIN. */
export function deriveRuleZones(model: ModelState): DerivedRuleZones {
  const utilityLines = R14_REGISTRY.locates.flatMap(({ partId }) => partBoxes(model, partId).map((box) => {
    const segment = longAxisSegment(box);
    return { id: partId, partId, segment, corridor: corridorPolygon(segment, 1000), halfWidthMm: 1000 as const };
  }));
  if (utilityLines.length === 0) throw new Error("R14 needs at least one placed located utility");
  const pad = readDigPad(model);
  const trenchBox = trenchBoxSystem(model);
  const barricade = barricadeSystem(model);
  const { route: ladle, halfWidth } = ladleRoute(model);
  const pourPad = firstPartBox(model, R14_IDS.ladlePad);
  if (segmentPolygonDistance(ladle, pourPad.corners) > EPS) throw new Error("The model ladle route does not cross its poured-on pad");
  // Keep the legacy evaluator responsive to new authored drain parts; the D12
  // adapter below always receives a concrete list of the resulting zone IDs.
  const drainIds = Object.keys(model.elements).filter((id) => id.startsWith("r14-storm-drain-"));
  const drains = drainIds.flatMap((id) => partBoxes(model, id));
  if (drains.length === 0) throw new Error("R14 needs at least one model storm drain");
  const washout = readWashout(model, drains, drainIds);
  return {
    utilityLines, utilityRegistryComplete: utilityLines.length === R14_REGISTRY.locates.length,
    digPad: pad, trenchBox, barricade, ladleRoute: ladle, ladleTrackHalfWidthMm: halfWidth,
    ladlePourPad: pourPad, washout, mixer: readMixer(model),
  };
}

export interface D12RegistryInput {
  readonly stormDrains?: readonly { readonly partId: string; readonly zoneId: string }[];
  readonly unsloped?: boolean;
  readonly wetRouteActive?: boolean;
}
export interface D12RegistryAdapter {
  /** An immutable working copy with ephemeral native-shaped handles; the saved Works model is never changed. */
  readonly model: ModelState;
  readonly locateIds: readonly string[];
  readonly linedZoneIds: readonly string[];
  readonly drainZoneIds: readonly string[];
  readonly wetRouteZoneIds: readonly string[];
  readonly protection: D12Protection;
}

function partLevelId(model: ModelState, id: string): string {
  return String((model.elements[id] as unknown as { levelId?: string } | undefined)?.levelId ?? "works-yard");
}
function d12OutlineRecord(id: string, levelId: string, outline: readonly Point2[], values: Record<string, unknown>): unknown {
  return {
    id, kind: "zone", version: 0, authoredRev: {}, name: id, purpose: "code_clearance", spaceIds: [],
    bounds: { kind: "outline", levelId, outline }, values,
  };
}
function d12RunRecord(id: string, levelId: string, partId: string, segment: Segment2, z: number): unknown {
  return {
    id, kind: "run_segment", version: 0, authoredRev: {}, levelId, domain: "pipe",
    start: { ...segment.a, z }, end: { ...segment.b, z }, values: { "row.locatedPart": partId },
  };
}
function currentGradeRange(zones: DerivedRuleZones): { readonly top: number; readonly bottom: number } {
  const points = zones.digPad.triangles.flatMap((triangle) => triangle.points);
  return { top: Math.max(...points.map((point) => point.z)), bottom: Math.min(...points.map((point) => point.z)) };
}
function protectionOutline(center: Point2, lengthMm: number, widthMm: number, rotationDeg: number, wallMm: number): Point2[] {
  const innerLength = lengthMm - wallMm * 2, innerWidth = widthMm - wallMm * 2;
  if (innerLength <= 0 || innerWidth <= 0) throw new Error("R14 protection ring has no interior clearance");
  return rectangleCorners(center, innerLength, innerWidth, rotationDeg);
}

/**
 * Bridge the Works model parts into Dot D12's explicit registry API.
 * Records are derived on each immutable snapshot and live only in the adapter
 * copy; they add no saved geometry and point back to their source parts.
 */
export function deriveD12Registry(model: ModelState, input: D12RegistryInput = {}): D12RegistryAdapter {
  const zones = deriveRuleZones(model);
  const elements = { ...model.elements } as Record<string, unknown>;
  const locateIds: string[] = [];
  for (const { partId, runId } of R14_REGISTRY.locates) {
    const box = firstPartBox(model, partId), segment = longAxisSegment(box);
    locateIds.push(runId);
    elements[runId] = d12RunRecord(runId, partLevelId(model, partId), partId, segment, (box.zMin + box.zMax) / 2);
  }

  const liner = R14_REGISTRY.washout;
  const linedZoneIds = [liner.zoneId];
  const canUseLiner = zones.washout.lined && (!zones.washout.water || zones.washout.waterContained);
  elements[liner.zoneId] = d12OutlineRecord(liner.zoneId, partLevelId(model, liner.floorPartId), zones.washout.floor.corners, {
    "row.lined": canUseLiner,
    "row.linerFloorPart": liner.floorPartId,
    "row.linerWallParts": [...liner.wallPartIds],
    "row.waterPart": liner.waterPartId,
  });
  const wetRouteZoneIds: string[] = [];
  if (zones.washout.water && input.wetRouteActive !== false) {
    const water = zones.washout.water;
    const wetZoneId = "r14-registry-ladle-wet-route";
    wetRouteZoneIds.push(wetZoneId);
    // D12 receives the physical water footprint expanded by the real ladle
    // track half-width, so its centerline query matches the swept route envelope.
    elements[wetZoneId] = d12OutlineRecord(
      wetZoneId, partLevelId(model, liner.waterPartId),
      rectangleCorners(water.center, water.sizeX + 2 * zones.ladleTrackHalfWidthMm, water.sizeY + 2 * zones.ladleTrackHalfWidthMm, water.rotationDeg),
      { "row.waterPart": liner.waterPartId, "row.routeHalfWidthMm": zones.ladleTrackHalfWidthMm },
    );
  }

  const drains = input.stormDrains ?? R14_REGISTRY.stormDrains;
  const drainZoneIds = drains.map(({ zoneId }) => zoneId);
  for (const { partId, zoneId } of drains) {
    const drain = firstPartBox(model, partId);
    elements[zoneId] = d12OutlineRecord(zoneId, partLevelId(model, partId), drain.corners, { "row.drainPart": partId });
  }

  const grade = currentGradeRange(zones);
  const box = zones.trenchBox;
  const boxBottom = box.topZMm - box.depthMm;
  const boxReady = box.complete && Math.abs(box.topZMm - grade.top) <= 50 && boxBottom <= grade.bottom + 50;
  const boxZoneIds = boxReady ? [R14_REGISTRY.protection.boxZoneId] : [];
  if (boxReady) {
    const partId = box.ids[0]!;
    elements[R14_REGISTRY.protection.boxZoneId] = d12OutlineRecord(
      R14_REGISTRY.protection.boxZoneId, partLevelId(model, partId),
      protectionOutline(box.center, box.lengthMm, box.widthMm, box.rotationDeg, box.wallMm),
      { "row.protectionPart": partId, "row.protectionParts": [...box.ids], "row.protectionKind": "trench-box", "row.heightMm": box.depthMm },
    );
  }

  const rail = zones.barricade;
  const sameFootprint = rail.complete &&
    distance(rail.center, box.center) <= 5 &&
    Math.abs(rail.lengthMm - box.lengthMm) <= 5 && Math.abs(rail.widthMm - box.widthMm) <= 5 &&
    Math.abs(((rail.rotationDeg - box.rotationDeg + 540) % 360) - 180) <= 1;
  const railReady = sameFootprint && Math.abs(rail.bottomZMm - grade.top) <= 50 && rail.topZMm >= grade.top + 1100;
  const railZoneIds = railReady ? [R14_REGISTRY.protection.railZoneId] : [];
  if (railReady) {
    const partId = rail.ids[0]!;
    elements[R14_REGISTRY.protection.railZoneId] = d12OutlineRecord(
      R14_REGISTRY.protection.railZoneId, partLevelId(model, partId),
      protectionOutline(rail.center, rail.lengthMm, rail.widthMm, rail.rotationDeg, 100),
      { "row.protectionPart": partId, "row.protectionParts": [...rail.ids], "row.protectionKind": "barricade", "row.heightMm": rail.heightMm },
    );
  }

  const adapterModel = { ...model, elements } as unknown as ModelState;
  return {
    model: adapterModel, locateIds, linedZoneIds, drainZoneIds, wetRouteZoneIds,
    protection: { boxZoneIds, railZoneIds, unsloped: input.unsloped ?? true },
  };
}

/** Independently evaluate the explicit locate list against D12's registered run handles. */
export function d12UtilityDecision(adapter: D12RegistryAdapter, x: number, y: number, action: DigAction): RuleDecision {
  if (!finite(x, y)) return fail("Dig location must be finite");
  try {
    const point = { x, y, z: 0 };
    const hit = d12UtilityZones(adapter.model, adapter.locateIds).find((zone) => d12Contains(zone, point));
    if (!hit) return pass("Outside every explicitly located utility corridor");
    return action === "machine"
      ? fail(hit.refusal)
      : pass("Hand daylighting only inside the located utility corridor");
  } catch (error) {
    return fail("Located utility geometry unavailable; digging held: " + (error instanceof Error ? error.message : String(error)));
  }
}

/** Run Dot's pose-bound R22 core on the same saved start and proposed TIN snapshots. */
export function d12TrenchDecision(start: ModelState, current: ModelState, input: D12RegistryInput = {}) {
  const startAdapter = deriveD12Registry(start, input), currentAdapter = deriveD12Registry(current, input);
  return d12TrenchCut(startAdapter.model, currentAdapter.model, deriveRuleZones(start).digPad.id, currentAdapter.protection);
}
export function d12SpoilDecision(start: ModelState, current: ModelState, footprint: readonly Point2[], input: D12RegistryInput = {}) {
  const startAdapter = deriveD12Registry(start, input), currentAdapter = deriveD12Registry(current, input);
  const zones = d12TrenchZones(startAdapter.model, currentAdapter.model, deriveRuleZones(start).digPad.id, currentAdapter.protection);
  return d12SpoilPlacement(zones, footprint);
}
export function d12WashoutDecision(adapter: D12RegistryAdapter, point: Point2) {
  return d12Washout(adapter.model, point, adapter.linedZoneIds, adapter.drainZoneIds);
}

/** Live load pose is supplied by AS6; route and wet-route footprint come from current placed geometry. */
export function d12LadleZones(model: ModelState, pose: { readonly x: number; readonly y: number; readonly z: number }, pouring: boolean, input: D12RegistryInput = {}): D12Zone[] {
  const adapter = deriveD12Registry(model, input), zones = deriveRuleZones(model);
  const hook: D12Hook = {
    partId: R14_REGISTRY.ladlePartId, pose, groundZ: zones.ladlePourPad.zMin, pouring,
    route: [zones.ladleRoute.a, zones.ladleRoute.b], wetZoneIds: adapter.wetRouteZoneIds,
  };
  return dotLadleZones(adapter.model, hook);
}
export function d12LadleDispatchDecision(model: ModelState, pose: { readonly x: number; readonly y: number; readonly z: number }, pouring: boolean, input: D12RegistryInput = {}) {
  const adapter = deriveD12Registry(model, input), zones = deriveRuleZones(model);
  const hook: D12Hook = {
    partId: R14_REGISTRY.ladlePartId, pose, groundZ: zones.ladlePourPad.zMin, pouring,
    route: [zones.ladleRoute.a, zones.ladleRoute.b], wetZoneIds: adapter.wetRouteZoneIds,
  };
  return d12LadleDispatch(adapter.model, hook);
}

function d12MixerRequest(model: ModelState, state: ChuteState) {
  const box = firstPartBox(model, R14_REGISTRY.mixerPartId);
  return {
    partId: R14_REGISTRY.mixerPartId,
    pose: { x: box.center.x, y: box.center.y, z: (box.zMin + box.zMax) / 2 },
    headingDeg: box.rotationDeg, keeperAllowed: state === "latched", slewing: state === "slewing",
  };
}
export function d12MixerDecision(model: ModelState, x: number, y: number, state: ChuteState, z = 0): RuleDecision {
  if (!finite(x, y, z)) return fail("Mixer clearance point must be finite");
  try {
    const adapter = deriveD12Registry(model);
    const hit = d12MixerZones(adapter.model, d12MixerRequest(model, state)).find((zone) => d12Contains(zone, { x, y, z }));
    return hit ? fail(hit.refusal) : pass("Outside the active D12 mixer exclusion sector");
  } catch (error) {
    return fail("Mixer pose unknown; clearance held: " + (error instanceof Error ? error.message : String(error)));
  }
}
export function d12MixerDriveDecision(model: ModelState, state: ChuteState) {
  const adapter = deriveD12Registry(model);
  const result = d12MixerDrive(adapter.model, d12MixerRequest(model, state));
  return result.allowed ? pass("The chute is latched and still") : fail(result.refusal);
}
/** Ruling 27: latching/stowing is free; its moving sweep remains certified by Moves. */
export function mixerTransitionDecision(zones: DerivedRuleZones, x: number, y: number, target: ChuteState): RuleDecision {
  return target === "latched" ? pass("Stowing/latching is free; check its Moves sweep separately")
    : mixerChuteDecision(zones, x, y, target);
}

/** Ruling 26's match pace is 4.5 s/m³, with the source pace kept explicit. */
export function matchExcavationCycleSeconds(volumeM3: number, compression = 4) {
  if (!Number.isFinite(compression) || compression < 1 || compression > 4) throw new RangeError("Match compression must be between 1× and 4×");
  const receipt = d12ExcavatorPace(volumeM3, 1 / compression);
  return {
    seconds: receipt.seconds,
    basis: "game rule · " + compression + "× compressed from sourced 18 s/m³",
    source: "Muse R14 ruling 23, modified by ruling 26",
  };
}

export interface WetRouteTimer {
  readonly wetSinceSeconds: number;
  readonly drySweepStartedSeconds?: number;
}
export interface WetRouteReceipt {
  readonly active: boolean;
  readonly remainingSeconds: number;
  readonly clearedBy?: "4 s broom dry-sweep" | "45 s evaporation";
  readonly basis: "game rule";
  readonly source: "Mission ruling 27";
}
/** Start a visible, four-second broom action without changing the saved water element. */
export function beginWetRouteDrySweep(timer: WetRouteTimer, nowSeconds: number): WetRouteTimer {
  if (!finite(timer.wetSinceSeconds, nowSeconds) || nowSeconds < timer.wetSinceSeconds ||
      (timer.drySweepStartedSeconds !== undefined && !Number.isFinite(timer.drySweepStartedSeconds))) {
    throw new RangeError("Invalid wet-route sweep time");
  }
  return { ...timer, drySweepStartedSeconds: nowSeconds };
}
/** The host advances this game-rule state and includes the wet zone only while active. */
export function wetRouteTimerAt(timer: WetRouteTimer, nowSeconds: number): WetRouteReceipt {
  if (!finite(timer.wetSinceSeconds, nowSeconds) || nowSeconds < timer.wetSinceSeconds ||
      (timer.drySweepStartedSeconds !== undefined &&
       (!Number.isFinite(timer.drySweepStartedSeconds) || timer.drySweepStartedSeconds < timer.wetSinceSeconds))) {
    throw new RangeError("Invalid wet-route timer");
  }
  const swept = timer.drySweepStartedSeconds !== undefined && nowSeconds - timer.drySweepStartedSeconds >= 4;
  const evaporated = nowSeconds - timer.wetSinceSeconds >= 45;
  if (swept) return { active: false, remainingSeconds: 0, clearedBy: "4 s broom dry-sweep", basis: "game rule", source: "Mission ruling 27" };
  if (evaporated) return { active: false, remainingSeconds: 0, clearedBy: "45 s evaporation", basis: "game rule", source: "Mission ruling 27" };
  const evaporationRemaining = 45 - (nowSeconds - timer.wetSinceSeconds);
  const sweepRemaining = timer.drySweepStartedSeconds === undefined
    ? Number.POSITIVE_INFINITY : 4 - (nowSeconds - timer.drySweepStartedSeconds);
  return { active: true, remainingSeconds: Math.max(0, Math.min(evaporationRemaining, sweepRemaining)), basis: "game rule", source: "Mission ruling 27" };
}

/** BIG-W's independent R22 call receives the measured barricade registry, never a claimed height. */
export function registeredTrenchDecision(model: ModelState, cut: ExcavationProposal, unsloped = cut.unsloped ?? true): RuleDecision {
  const zones = deriveRuleZones(model), adapter = deriveD12Registry(model, { unsloped });
  const measuredHeight = adapter.protection.railZoneIds.length ? zones.barricade.heightMm : 0;
  return trenchDecision(zones, { ...cut, unsloped, barricadeHeightMm: measuredHeight });
}

/** Independent spoil check: refuse any pile footprint within 1 m of any modeled cut edge. */
export function spoilPlacementDecision(cut: ExcavationProposal, footprint: readonly Point2[]): RuleDecision {
  if (footprint.length < 3 || !footprint.every((point) => finite(point.x, point.y))) return fail("Spoil footprint is invalid");
  const edges = polygonEdges(cutPolygon(cut));
  const nearLip = edges.some((edge) => polygonDistance(corridorPolygon(edge,1000), footprint) <= EPS);
  return nearLip ? fail("Spoil touches the closed 1.0 m lip band") : pass("Spoil is outside the 1.0 m trench-lip band");
}

/** Independent point check matching D12's live hook, wet route and clipped z interval. */
export function registeredLadleClearanceDecision(
  model: ModelState, x: number, y: number, z: number, pouring: boolean,
  hook: { readonly x: number; readonly y: number; readonly z: number },
  input: D12RegistryInput = {},
): RuleDecision {
  if (!finite(x, y, z, hook.x, hook.y, hook.z)) return fail("Ladle clearance point and hook must be finite");
  const zones = deriveRuleZones(model), point = { x, y };
  if (pointSegmentDistance({ x: hook.x, y: hook.y }, zones.ladleRoute) > zones.ladleTrackHalfWidthMm) {
    return fail("The posed ladle hook is outside its model-authored travel route");
  }
  const groundZ = zones.ladlePourPad.zMin;
  if (z < groundZ || z > hook.z) return pass("Point is outside the modeled ladle load height band");
  const wetPoint = input.wetRouteActive === false ? null : waterOnLadleRoute(zones);
  if (wetPoint && distance(point, { x: hook.x, y: hook.y }) <= 10000) {
    return fail("Wet route creates the D12 10.0 m hook lockout");
  }
  const radius = pouring ? 6000 : 3000;
  return distance(point, { x: hook.x, y: hook.y }) <= radius
    ? fail("Point enters the " + (pouring ? "6.0 m pour" : "3.0 m travel") + " load cylinder")
    : pass("Point is outside the active ladle load cylinder");
}
export function registeredLadleDispatchDecision(model: ModelState, pose: { readonly x: number; readonly y: number; readonly z: number }, pouring: boolean, input: D12RegistryInput = {}): RuleDecision {
  const zones = deriveRuleZones(model);
  if (!finite(pose.x, pose.y, pose.z)) return fail("Ladle pose must be finite");
  return input.wetRouteActive === false || !waterOnLadleRoute(zones)
    ? pass("The modeled hook route is clear of washout water")
    : fail("Wet route lockout; ladle dispatch held");
}

/** R22 protection check wraps the native D9 preview and still returns native proof on clear. */
export async function planWorksBite(...args: Parameters<typeof planBite>): Promise<DigPlan> {
  const [start, head, levelId, spec, target, depthMm, links, planner, capacity] = args;
  const adapter = deriveD12Registry(head);
  const native: typeof planBite = (initial, _registered, level, move, bite, depth, moveLinks, gamePlanner, gameCapacity) =>
    planBite(initial, head, level, move, bite, depth, moveLinks, gamePlanner, gameCapacity);
  const guarded = d12WrapPlanBite(native, adapter.locateIds);
  const plan = await guarded(start, adapter.model, levelId, spec, target, depthMm, links, planner, capacity);
  if (!plan.ok) return plan;
  const protection = d12TrenchDecision(start, plan.prepared.candidate);
  if (!protection.allowed) {
    return { ok: false, call: { basis: "game-rule", text: "Trench protection preflight held; nothing was saved.", detail: protection } };
  }
  return plan;
}

/** 1.0 m either side of a located service; only hand daylighting may enter it. */
export function utilityDigDecision(zones: DerivedRuleZones, x: number, y: number, action: DigAction): RuleDecision {
  if (!finite(x, y)) return fail("Dig location must be finite");
  if (!zones.utilityRegistryComplete) return fail("Located utility registry is incomplete; digging held");
  const point = { x, y };
  const line = zones.utilityLines.find((u) => polygonContains(u.corridor, point));
  if (!line) return pass("Outside every located utility corridor");
  return action === "machine"
    ? fail(`Machine digging is inside the 1.0 m utility corridor for ${line.id}`)
    : pass(`Hand daylighting only inside the 1.0 m utility corridor for ${line.id}`);
}

function cutPolygon(cut: ExcavationProposal): Point2[] {
  return rectangleCorners({ x: cut.x, y: cut.y }, cut.lengthMm, cut.widthMm, cut.rotationDeg ?? 0);
}

function trenchBoxFits(zones: DerivedRuleZones, cut: ExcavationProposal): boolean {
  if (cut.trenchBoxId !== zones.trenchBox.id) return false;
  const box = zones.trenchBox;
  if (!box.complete || Math.abs(box.topZMm) > 50) return false;
  const cutDeg = cut.rotationDeg ?? 0;
  const angleDelta = Math.abs(((cutDeg - box.rotationDeg + 540) % 360) - 180);
  if (angleDelta > 1) return false;
  const slack = 50;
  const usableLength = box.lengthMm - 240 - slack * 2;
  const usableWidth = box.widthMm - 240 - slack * 2;
  return cut.depthMm <= box.depthMm && cutPolygon(cut).every((corner) => {
    const local = rotate(sub(corner, box.center), -box.rotationDeg);
    return Math.abs(local.x) <= usableLength / 2 + EPS && Math.abs(local.y) <= usableWidth / 2 + EPS;
  });
}

/** Apply depth, physical box placement, spoil setback and deep-cut barricade rules. */
export function trenchDecision(zones: DerivedRuleZones, cut: ExcavationProposal): RuleDecision {
  if (!finite(cut.depthMm, cut.spoilSetbackMm, cut.x, cut.y, cut.lengthMm, cut.widthMm, cut.rotationDeg ?? 0, cut.barricadeHeightMm ?? 0) || cut.lengthMm <= 0 || cut.widthMm <= 0 || cut.depthMm < 0) {
    return fail("The proposed trench dimensions must be finite and positive");
  }
  if (cut.spoilSetbackMm <= 1000) return fail("Spoil must clear the closed 1.0 m trench-lip band");
  if (cut.depthMm >= 1200 && !trenchBoxFits(zones, cut)) {
    return fail("A placed trench-box assembly must enclose the cut at depths of 1.2 m or more");
  }
  if (cut.depthMm > 2400 && (cut.unsloped ?? true) && (cut.barricadeHeightMm ?? 0) < 1100) {
    return fail("An unsloped cut deeper than 2.4 m needs a 1.1 m barricade");
  }
  return pass("Trench depth protection, spoil setback and barricade rules are satisfied");
}

/** All four corners must lie inside the model TIN; its undiggable surroundings remain a bypass. */
export function excavationDecision(zones: DerivedRuleZones, cut: ExcavationProposal): RuleDecision {
  if (!finite(cut.x, cut.y, cut.lengthMm, cut.widthMm, cut.depthMm, cut.spoilSetbackMm) || cut.lengthMm <= 0 || cut.widthMm <= 0) {
    return fail("The proposed excavation footprint is invalid");
  }
  const polygon = cutPolygon(cut);
  if (!polygon.every((p) => pointInDigPad(zones.digPad, p))) {
    return fail("Machine excavation is allowed only inside the WorksDig soft-soil TIN");
  }
  if (!zones.utilityRegistryComplete) return fail("Located utility registry is incomplete; excavation held");
  if (zones.utilityLines.some((u) => polygonDistance(u.corridor, polygon) <= EPS)) {
    return fail("The excavation footprint enters a 1.0 m located-utility corridor");
  }
  if (cut.bottomElevationMm !== undefined) {
    const measured = measuredTinCutDepthMm(zones, cut.x, cut.y, cut.bottomElevationMm);
    if (measured === null) return fail("The trench bottom cannot be measured outside the WorksDig TIN");
    if (Math.abs(measured - cut.depthMm) > 1) return fail(`Cut depth ${cut.depthMm} mm does not match the WorksDig measurement ${measured.toFixed(1)} mm`);
    return trenchDecision(zones, { ...cut, depthMm: measured });
  }
  return trenchDecision(zones, cut);
}

/** Sourced approximate excavator cycle, with any match compression labelled. */
export function excavationCycleSeconds(volumeM3: number, compression = 1): { seconds: number; basis: string } {
  if (!finite(volumeM3, compression) || volumeM3 < 0 || compression <= 0) throw new RangeError("Volume must be nonnegative and compression must be positive");
  return { seconds: 18 * volumeM3 / compression, basis: `18 s/m³ source pace; match compression ×${compression} (game tuning)` };
}

function waterOnLadleRoute(zones: DerivedRuleZones): Point2 | null {
  const water = zones.washout.water;
  if (!water) return null;
  const routeFootprint = rectangleCorners(
    water.center, water.sizeX + 2 * zones.ladleTrackHalfWidthMm,
    water.sizeY + 2 * zones.ladleTrackHalfWidthMm, water.rotationDeg,
  );
  if (segmentPolygonDistance(zones.ladleRoute, routeFootprint) > EPS) return null;
  const center = scale(water.corners.reduce((sum, p) => add(sum, p), { x: 0, y: 0 }), 1 / water.corners.length);
  const ab = sub(zones.ladleRoute.b, zones.ladleRoute.a), len2 = dot(ab, ab);
  const t = len2 <= EPS ? 0 : Math.max(0, Math.min(1, dot(sub(center, zones.ladleRoute.a), ab) / len2));
  return add(zones.ladleRoute.a, scale(ab, t));
}

/** Check the 3 m travel and 6 m pour cylinders, with a 10 m wet-route lockout. */
export function ladleClearanceDecision(zones: DerivedRuleZones, x: number, y: number, pouring: boolean, hookPoint?: Point2): RuleDecision {
  if (!finite(x, y)) return fail("Ladle clearance point must be finite");
  const point = { x, y };
  const loadPoint = hookPoint ?? null;
  if (loadPoint && (!finite(loadPoint.x, loadPoint.y) || pointSegmentDistance(loadPoint, zones.ladleRoute) > zones.ladleTrackHalfWidthMm)) {
    return fail("The posed ladle hook is outside its model-authored travel route");
  }
  const wetPoint = waterOnLadleRoute(zones);
  if (wetPoint && distance(point, loadPoint??wetPoint) <= 10000) return fail("Wet washout water on the ladle route creates a 10.0 m steam-hazard lockout");
  const routeDistance = loadPoint ? distance(point, loadPoint) : pointSegmentDistance(point, zones.ladleRoute);
  const required = pouring ? 6000 : 3000;
  return routeDistance <= required
    ? fail(`${required / 1000}.0 m ladle ${pouring ? "pour" : "travel"} exclusion cylinder`)
    : pass(`Outside the ${required / 1000}.0 m ladle ${pouring ? "pour" : "travel"} exclusion cylinder`);
}

/** The lined washout footprint must be complete, contain its modeled water and clear every drain. */
export function washoutDecision(zones: DerivedRuleZones): RuleDecision {
  if (!zones.washout.lined) return fail("Washout requires a modeled floor and four continuous liner curbs");
  if (zones.washout.water && !zones.washout.waterContained) return fail("Washout water must remain inside its lined basin");
  if (zones.washout.stormDrainClearanceMm < 15000) {
    return fail(`Lined washout is ${Math.round(zones.washout.stormDrainClearanceMm)} mm from the nearest storm drain; 15,000 mm is required`);
  }
  return pass(`Lined washout clears the nearest storm drain by ${Math.round(zones.washout.stormDrainClearanceMm)} mm`);
}

/** True only when the transit mixer's chute is latched before truck travel. */
export function mixerDriveDecision(chuteLatched: boolean): RuleDecision {
  return chuteLatched ? pass("Mixer chute is latched") : fail("Mixer travel is interlocked while the chute is unlatched or slewing");
}

/** Apply the 5 m, 180° rear sweep while the modeled chute is moving or unlatched. */
export function mixerChuteDecision(zones: DerivedRuleZones, x: number, y: number, state: ChuteState): RuleDecision {
  if (!finite(x, y)) return fail("Mixer clearance point must be finite");
  if (state === "latched") return pass("Latched chute has no active rear sweep sector");
  const heading = radians(zones.mixer.headingDeg);
  const forward = { x: Math.cos(heading), y: Math.sin(heading) };
  const relative = sub({ x, y }, zones.mixer.center);
  const rearDistance = -dot(relative, forward);
  if (rearDistance < -EPS || distance({ x, y }, zones.mixer.center) > 5000) {
    return pass("Outside the 5.0 m, 180° rear chute sweep sector");
  }
  return fail("Keep clear of the 5.0 m, 180° rear chute sweep while it is unlatched or slewing");
}
