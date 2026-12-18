import { aabbOfPoints } from "../../../moves-answer/packages/bim-lint/src/geometry/convex";
import { chainMoveScene } from "../../../moves-answer/packages/bim-lint/src/moves";
import {
  checkSweptPath,
  type PathObstacle,
  type Vehicle,
  type VehiclePath,
} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { turnedBox } from "../../../moves-answer/packages/bim-lint/src/move-vehicle";
import {
  MACHINE_SPECS,
  SOURCED_STOWED_HEIGHT_MM,
  resolveParts,
  toVehicle,
  type MachineConfig,
  type MachineSpec,
} from "./machines/r2-spec";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";

/** R2 boxes are in mm at the rear axle, x forward, y left and z up. */
export function r2Vehicle(type: keyof typeof MACHINE_SPECS, options: MachineConfig = {}): Vehicle {
  const spec = MACHINE_SPECS[type] as MachineSpec;
  return toVehicle(spec, options);
}

export const R2_TYPES = Object.keys(MACHINE_SPECS) as (keyof typeof MACHINE_SPECS)[];

export interface ModelObstacleSnapshot {
  obstacles: PathObstacle[];
  excludedGround: { id: string; kind: string; reason: string }[];
  nonSolidReferences: { id: string; kind: string; reason: string }[];
  unrecognizedUnknownSolidCount: 0;
}

/** The native Moves reader is the source of every static model obstacle.
 * Only identified civil ground surfaces and level-zero slabs are excluded.
 * Unknown solid bodies fail closed. Nonphysical references carry no solid. */
export function modelObstacleSnapshot(model: ModelState): ModelObstacleSnapshot {
  const { obstacleBodies } = chainMoveScene(model, { partId: "" }, [], []);
  const obstacles: PathObstacle[] = [];
  const levelsAtZero = new Set(Object.values(model.elements)
    .filter((element) => element.kind === "level" && element.elevationMm === 0)
    .map((element) => element.id));
  const excludedGround: ModelObstacleSnapshot["excludedGround"] = [];
  const nonSolidReferences: ModelObstacleSnapshot["nonSolidReferences"] = [];
  for (const [id, body] of obstacleBodies) {
    const element = model.elements[id];
    const elementKind = element ? String(element.kind) : "unresolved";
    if (elementKind === "civil.grading_surface") {
      excludedGround.push({ id, kind: elementKind, reason: "terrain support is outside the obstacle-only vehicle check" });
      continue;
    }
    if (element?.kind === "slab" && element.placement && levelsAtZero.has(element.placement.levelId) &&
        body.pieces.length>0 && body.pieces.every(piece=>piece.points.every(p=>p.z<=0))) {
      excludedGround.push({ id, kind: elementKind, reason: "level-zero pavement / ground slab; support is outside the obstacle-only vehicle check" });
      continue;
    }
    if (body.grade === "reference") {
      nonSolidReferences.push({ id, kind: elementKind, reason: body.reason });
      continue;
    }
    if (body.grade === "unknown" || body.pieces.length === 0) {
      throw new Error(`Cannot certify lane through ${id}: model body is ${body.grade} (${body.reason})`);
    }
    for (const [index, piece] of body.pieces.entries()) {
      const { min, max } = aabbOfPoints(piece.points);
      const corners = new Set(piece.points.map((p) => `${p.x}|${p.y}|${p.z}`));
      const axisBox = piece.points.length === 8 && corners.size === 8 && piece.points.every((p) =>
        (p.x === min.x || p.x === max.x) && (p.y === min.y || p.y === max.y) && (p.z === min.z || p.z === max.z));
      const rotated = !axisBox && body.grade === "exact" ? turnedBox(piece.points) : null;
      const partId = body.pieces.length === 1 ? id : `${id}#${index}`;
      if (axisBox) {
        obstacles.push({
          id: partId, kind: "box", x: [min.x, max.x], y: [min.y, max.y], z: [min.z, max.z],
          grade: body.grade === "exact" ? "exact" : "outer",
        });
      } else if (rotated) {
        obstacles.push({ id: partId, kind: "box", ...rotated, grade: "exact" });
      } else {
        // AABB encloses the complete convex solid, so it may reject a fit but
        // cannot certify a clearance the source body did not establish.
        obstacles.push({
          id: partId, kind: "box", x: [min.x, max.x], y: [min.y, max.y], z: [min.z, max.z], grade: "outer",
        });
      }
    }
  }
  return { obstacles, excludedGround, nonSolidReferences, unrecognizedUnknownSolidCount: 0 };
}

export function obstaclesFromModel(model: ModelState): PathObstacle[] {
  return modelObstacleSnapshot(model).obstacles;
}

/** Return every stowed R2 hull, including the alternate 5.8 m broom head. */
export function laneVehicles(): { id: string; vehicle: Vehicle; config: MachineConfig }[] {
  const rows = R2_TYPES.map((type) => ({ id: type, vehicle: r2Vehicle(type), config: {} }));
  rows.push({ id: "broom-wide", vehicle: r2Vehicle("broom", { brush: "wide" }), config: { brush: "wide" } });
  return rows;
}

export function requiredLaneWidthMm(vehicle: Vehicle): number {
  const bodyWidth = Math.max(...vehicle.layers.map((l) => l.y[1] - l.y[0]));
  return bodyWidth + 120; // Ruling 18: 60 mm side margin.
}

const maxZ = (vehicle: Vehicle) => Math.max(...vehicle.layers.map((l) => l.z[1]));
const maxX = (vehicle: Vehicle) => Math.max(...vehicle.layers.map((l) => l.x[1]));
const minX = (vehicle: Vehicle) => Math.min(...vehicle.layers.map((l) => l.x[0]));
const widthMm = (vehicle: Vehicle) => Math.max(...vehicle.layers.map((l) => l.y[1] - l.y[0]));

function laneEdges(
  laneId: string,
  a: readonly [number, number],
  b: readonly [number, number],
  laneWidthMm: number,
  vehicle: Vehicle,
): PathObstacle[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  if (!(length > 0)) throw new Error(`${laneId}: zero-length centerline`);
  const ux = dx / length, uy = dy / length, nx = -uy, ny = ux, angle = Math.atan2(dy, dx) * 180 / Math.PI;
  // Extend the edge lines past both ends so the entire machine hull is
  // measured against the same corridor, including front and rear overhang.
  const rear = Math.max(0, -minX(vehicle)) + 100;
  const front = Math.max(0, maxX(vehicle)) + 100;
  const halfLength = (length + rear + front) / 2;
  const midX = (a[0] + b[0]) / 2 + ux * (front - rear) / 2;
  const midY = (a[1] + b[1]) / 2 + uy * (front - rear) / 2;
  const halfWidth = laneWidthMm / 2;
  const vertical: readonly [number, number] = [0, Math.max(6000, maxZ(vehicle) + 100)];
  return [-1, 1].map((side) => {
    // A 10 mm test rail centered 5 mm outside the map edge makes its inner
    // face coincide with the published lane boundary.
    const cx = midX + nx * (halfWidth + 5) * side, cy = midY + ny * (halfWidth + 5) * side;
    return {
      id: `lane-edge/${laneId}/${side < 0 ? "left" : "right"}`,
      kind: "box" as const,
      x: [cx - halfLength, cx + halfLength] as const,
      y: [cy - 5, cy + 5] as const,
      z: vertical,
      rotDeg: angle,
      clearance: 60,
      grade: "exact" as const,
    };
  });
}

export interface LaneFit {
  laneId: string;
  vehicleId: string;
  requiredWidthMm: number;
  availableWidthMm: number;
  marginPerSideMm: number;
  segmentCount: number;
  results: {
    segment: number;
    state: string;
    firstContact?: string;
    possibleContacts?: string[];
    halt?: string;
    edgeClearanceLowerMm?: { left: number | null; right: number | null };
  }[];
}

/** Check every straight centerline leg with the real R2 geometry, all native
 * model solids, and parallel lane-edge obstacles. No turning or grade claim. */
export function certifyLanes(
  model: ModelState,
  map: { lanes: readonly { id: string; widthM: number; polylineM: readonly (readonly number[])[] }[] },
): LaneFit[] {
  const staticObstacles = obstaclesFromModel(model);
  const vehicles = laneVehicles();
  const report: LaneFit[] = [];
  for (const lane of map.lanes) {
    const width = lane.widthM * 1000;
    for (const { id: vehicleId, vehicle } of vehicles) {
      const required = requiredLaneWidthMm(vehicle);
      const margin = (width - widthMm(vehicle)) / 2;
      const results: LaneFit["results"] = [];
      if (width < required) {
        results.push({ segment: -1, state: "blocked", halt: `width short by ${(required - width).toFixed(1)} mm` });
      } else {
        for (let i = 1; i < lane.polylineM.length; i++) {
          const pa = lane.polylineM[i - 1]!, pb = lane.polylineM[i]!;
          if (pa.length < 2 || pb.length < 2 || ![pa[0], pa[1], pb[0], pb[1]].every(Number.isFinite)) {
            throw new Error(`${lane.id}: malformed polyline point at segment ${i - 1}`);
          }
          const a: [number, number] = [pa[0]! * 1000, pa[1]! * 1000];
          const b: [number, number] = [pb[0]! * 1000, pb[1]! * 1000];
          const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
          const obstacles = [...staticObstacles, ...laneEdges(lane.id, a, b, width, vehicle)];
          const path: VehiclePath = {
            vehicle,
            start: { x: a[0], y: a[1], headingDeg: Math.atan2(dy, dx) * 180 / Math.PI },
            segments: [{ kind: "straight", length }],
            obstacles,
          };
          const result = checkSweptPath(path);
          const edgeClearanceLowerMm = {
            left: result.clearance.find((item) => item.obstacle === `lane-edge/${lane.id}/left`)?.lower ?? null,
            right: result.clearance.find((item) => item.obstacle === `lane-edge/${lane.id}/right`)?.lower ?? null,
          };
          results.push({
            segment: i - 1,
            state: result.state,
            edgeClearanceLowerMm,
            ...(result.firstContact ? { firstContact: result.firstContact.obstacle } : {}),
            ...(result.touchPossible.length ? { possibleContacts: result.touchPossible.map(contact=>contact.obstacle) } : {}),
            ...(result.halt ? { halt: result.halt.reason } : {}),
          });
        }
      }
      report.push({
        laneId: lane.id, vehicleId, requiredWidthMm: required, availableWidthMm: width,
        marginPerSideMm: margin, segmentCount: results.length, results,
      });
    }
  }
  return report;
}

export function assertLaneFit(report: readonly LaneFit[]): void {
  const failed = report.flatMap((row) => row.results
    .filter((r) => r.state !== "clear")
    .map((r) => `${row.laneId} / ${row.vehicleId} segment ${r.segment}: ${r.state} ${r.firstContact ?? ""} ${r.halt ?? ""}`));
  const short = report.filter((r) => r.marginPerSideMm < 60)
    .map((r) => `${r.laneId} / ${r.vehicleId}: ${r.marginPerSideMm.toFixed(1)} mm per side`);
  const edgeFailures = report.flatMap((row) => row.results
    .filter((r) => r.segment >= 0 && (
      r.edgeClearanceLowerMm?.left === null || r.edgeClearanceLowerMm?.left === undefined ||
      r.edgeClearanceLowerMm.right === null || r.edgeClearanceLowerMm.right === undefined ||
      r.edgeClearanceLowerMm.left < 60 || r.edgeClearanceLowerMm.right < 60
    ))
    .map((r) => `${row.laneId} / ${row.vehicleId} segment ${r.segment}: lane edge lower bounds ${JSON.stringify(r.edgeClearanceLowerMm)} mm, need at least 60 on each side`));
  if (failed.length || short.length || edgeFailures.length) throw new Error([...short, ...failed, ...edgeFailures].join("\n"));
}

/** Four actual source envelopes and one explicitly rough telehandler shape. */
export function sourcedHeightReport() {
  return Object.entries(SOURCED_STOWED_HEIGHT_MM).map(([type, heightMm]) => {
    const vehicle = r2Vehicle(type as keyof typeof MACHINE_SPECS);
    const modelHeight = maxZ(vehicle);
    if (modelHeight > heightMm + 50) throw new Error(`${type} modeled stowed height ${modelHeight} mm exceeds sourced ${heightMm} mm by more than 50 mm`);
    return { type, sourceHeightMm: heightMm, modelTopMm: modelHeight, basis: "MISSION-SWEET8 ruling 9; R-A sourced stowed height" };
  });
}

export interface ParkedRig {
  id: string;
  type: keyof typeof MACHINE_SPECS;
  vehicle: Vehicle;
  x: number;
  y: number;
}

/** Vehicle solid layers become fixed outer-bound scene obstacles for load runs. */
export function parkedRigObstacles(rig: ParkedRig): PathObstacle[] {
  return rig.vehicle.layers.map((layer) => ({
    id: `parked-machine/${rig.id}/${layer.id}`, kind: "box" as const,
    x: [rig.x + layer.x[0], rig.x + layer.x[1]] as const,
    y: [rig.y + layer.y[0], rig.y + layer.y[1]] as const,
    z: layer.z, grade: "outer" as const,
  }));
}

export function checkBotTick(
  vehicle: Vehicle,
  x: number,
  y: number,
  headingDeg: number,
  distanceMm: number,
  obstacles: readonly PathObstacle[],
): ReturnType<typeof checkSweptPath> {
  return checkSweptPath({
    vehicle,
    start: { x, y, headingDeg },
    segments: [{ kind: "straight", length: distanceMm }],
    obstacles,
  });
}

export function nominalSpeedMmPerTick(type: keyof typeof MACHINE_SPECS): number {
  // Source max speed is mm/s. The 60 Hz referee receives one 1/60 second step.
  return MACHINE_SPECS[type].maxSpeed / 60;
}
