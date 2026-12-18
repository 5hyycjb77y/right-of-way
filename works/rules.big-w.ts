import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { part } from "./author";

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
  readonly complete: boolean;
}
interface WashoutSystem {
  readonly floor: PartBox;
  readonly walls: readonly PartBox[];
  readonly water: PartBox | null;
  readonly lined: boolean;
  readonly waterContained: boolean;
  readonly stormDrainClearanceMm: number;
}
interface MixerPose { readonly center: Point2; readonly headingDeg: number }

export interface DerivedRuleZones {
  readonly utilityLines: readonly { readonly id: string; readonly segment: Segment2; readonly halfWidthMm: 1000 }[];
  readonly digPad: TinRulePad;
  readonly trenchBox: TrenchBoxSystem;
  readonly ladleRoute: Segment2;
  readonly ladleTrackHalfWidthMm: number;
  readonly ladlePourPad: PartBox;
  readonly washout: WashoutSystem;
  readonly mixer: MixerPose;
}

/** R14 scene parts. The trench box is an open four-wall steel assembly. */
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
    String(el.kind) === "civil.grading_surface" && String((el as unknown as { name?: string }).name) === "WorksDig") as unknown as {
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
    const center = scale(boxes.reduce((sum, b) => add(sum, b.center), { x: 0, y: 0 }), 1 / boxes.length);
    return { id: "r14-trench-box", ids: boxes.map((b) => b.id), center, rotationDeg: 0, lengthMm: 0, widthMm: 0, depthMm: 0, topZMm: NaN, complete: false };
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
  return { id: "r14-trench-box", ids, center: centroid, rotationDeg, lengthMm, widthMm, depthMm: zMax - zMin, topZMm: zMax, complete };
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
function readWashout(model: ModelState, drains: readonly PartBox[]): WashoutSystem {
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
  return { floor, walls, water, lined, waterContained, stormDrainClearanceMm: clearance };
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
  const utilityIds = Object.keys(model.elements).filter((id) => id.startsWith("r14-utility-"));
  const utilityLines = utilityIds.flatMap((id) => partBoxes(model, id).map((box) => ({ id, segment: longAxisSegment(box), halfWidthMm: 1000 as const })));
  if (utilityLines.length === 0) throw new Error("R14 needs at least one placed located utility");
  const pad = readDigPad(model);
  const trenchBox = trenchBoxSystem(model);
  const { route: ladle, halfWidth } = ladleRoute(model);
  const pourPad = firstPartBox(model, R14_IDS.ladlePad);
  if (segmentPolygonDistance(ladle, pourPad.corners) > EPS) throw new Error("The model ladle route does not cross its poured-on pad");
  const drainIds = Object.keys(model.elements).filter((id) => id.startsWith("r14-storm-drain-"));
  const drains = drainIds.flatMap((id) => partBoxes(model, id));
  if (drains.length === 0) throw new Error("R14 needs at least one model storm drain");
  const washout = readWashout(model, drains);
  return { utilityLines, digPad: pad, trenchBox, ladleRoute: ladle, ladleTrackHalfWidthMm: halfWidth, ladlePourPad: pourPad, washout, mixer: readMixer(model) };
}

/** 1.0 m either side of a located service; only hand daylighting may enter it. */
export function utilityDigDecision(zones: DerivedRuleZones, x: number, y: number, action: DigAction): RuleDecision {
  if (!finite(x, y)) return fail("Dig location must be finite");
  const point = { x, y };
  const line = zones.utilityLines.find((u) => pointSegmentDistance(point, u.segment) <= u.halfWidthMm);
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
  if (cut.spoilSetbackMm < 1000) return fail("Spoil must remain at least 1.0 m from the trench lip");
  if (cut.depthMm >= 1200 && !trenchBoxFits(zones, cut)) {
    return fail("A placed trench-box assembly must enclose the cut at depths of 1.2 m or more");
  }
  if (cut.depthMm > 2400 && (cut.barricadeHeightMm ?? 0) < 1100) {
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
  if (zones.utilityLines.some((u) => segmentPolygonDistance(u.segment, polygon) <= u.halfWidthMm)) {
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
  if (!water || segmentPolygonDistance(zones.ladleRoute, water.corners) > zones.ladleTrackHalfWidthMm) return null;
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
  if (wetPoint && distance(point, wetPoint) < 10000) return fail("Wet washout water on the ladle route creates a 10.0 m steam-hazard lockout");
  const routeDistance = loadPoint ? distance(point, loadPoint) : pointSegmentDistance(point, zones.ladleRoute);
  const required = pouring ? 6000 : 3000;
  return routeDistance < required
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
