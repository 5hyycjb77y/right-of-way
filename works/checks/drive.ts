import { buildWorks } from "../world";
import { shiftM } from "../layout";
import assert from "node:assert/strict";
import { StrokeIndex, travelDecision } from "../spatial";
import {
  assertLaneFit,
  checkBotTick,
  certifyLanes,
  laneVehicles,
  modelObstacleSnapshot,
  nominalSpeedMmPerTick,
  parkedRigObstacles,
  requiredLaneWidthMm,
  r2Vehicle,
  sourcedHeightReport,
  type ParkedRig,
} from "../drive";
import { MACHINE_SPECS, type MachineConfig } from "../machines/r2-spec";
import type { PathObstacle, Vehicle } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

type XYRange = readonly [number, number];
type DistrictDrive = { district: string; x: XYRange; y: number; active: string; config?: MachineConfig };

const drives: DistrictDrive[] = [
  { district: "CROSSDOCK 8 (empty slot baseline)", x: [-105, -40], y: -15, active: "flatbed" },
  { district: "Drainage Channel causeway", x: [-30, 10], y: -68, active: "tender" },
  { district: "Forge Bay", x: [22, 88], y: -21, active: "broom" },
  { district: "Batch Plant", x: [23, 98], y: -77, active: "reach" },
  { district: "The Dig Site bypass", x: [23, 97], y: 50, active: "telehandler" },
  { district: "Crane Yard", x: [-140, -45], y: 58, active: "broom", config: { brush: "wide" } },
  { district: "Rail Spur", x: [-145, -46], y: -74, active: "flatbed" },
];

const LOAD_CONFIGS: readonly { type: keyof typeof MACHINE_SPECS; config: MachineConfig }[] = [
  { type: "flatbed", config: {} },
  { type: "tender", config: {} },
  { type: "broom", config: {} },
  { type: "reach", config: {} },
  { type: "telehandler", config: {} },
  { type: "broom", config: { brush: "wide" } },
  { type: "flatbed", config: {} },
];

function distanceToLane(x: number, y: number, a: number, b: number, laneY: number): number {
  const clampedX = Math.max(a, Math.min(b, x));
  return Math.hypot(x - clampedX, y - laneY);
}

/** Find seven independently checked, separated parked R2 machines inside
 * the Works bounds and outside the active driver's straight test corridor. */
function parkRigs(
  modelObstacles: readonly PathObstacle[],
  bounds: { x: XYRange; y: XYRange },
  pads: readonly (readonly [number, number, number, number])[],
  drive: DistrictDrive,
  activeVehicle: Vehicle,
): ParkedRig[] {
  const rigs: ParkedRig[] = [];
  const candidates: [number, number][] = [];
  for (const [x0, y0, x1, y1] of pads) {
    for (let x = x0 + 11; x <= x1 - 11; x += 16) {
      for (const y of [y0 + 4, (y0 + y1) / 2, y1 - 4]) candidates.push([x * 1000, y * 1000]);
    }
  }
  for (const [index, entry] of LOAD_CONFIGS.entries()) {
    const vehicle = r2Vehicle(entry.type, entry.config);
    const minX = Math.min(...vehicle.layers.map((l) => l.x[0]));
    const maxX = Math.max(...vehicle.layers.map((l) => l.x[1]));
    const halfY = Math.max(...vehicle.layers.map((l) => Math.max(Math.abs(l.y[0]), Math.abs(l.y[1]))));
    const laneHalf = (Math.max(...activeVehicle.layers.map((l) => l.y[1] - l.y[0])) + widthMm(vehicle)) / 2 + 1200;
    let chosen: ParkedRig | undefined;
    for (const [x, y] of candidates) {
      if (x + minX < bounds.x[0] * 1000 + 1000 || x + maxX > bounds.x[1] * 1000 - 1000 ||
          y - halfY < bounds.y[0] * 1000 + 1000 || y + halfY > bounds.y[1] * 1000 - 1000) continue;
      const onConcretePad = pads.some(([x0, y0, x1, y1]) =>
        x + minX >= x0 * 1000 + 600 && x + maxX <= x1 * 1000 - 600 &&
        y - halfY >= y0 * 1000 + 600 && y + halfY <= y1 * 1000 - 600);
      if (!onConcretePad) continue;
      if (distanceToLane(x / 1000, y / 1000, drive.x[0], drive.x[1], drive.y) * 1000 < laneHalf) continue;
      if (rigs.some((other) => Math.hypot(other.x - x, other.y - y) < 16000)) continue;
      const rig: ParkedRig = { id: `park-${index + 1}`, type: entry.type, vehicle, x, y };
      const obstacles = [...modelObstacles, ...rigs.flatMap(parkedRigObstacles)];
      const parked = checkBotTick(vehicle, x, y, 0, 1, obstacles);
      if (parked.state !== "clear") continue;
      chosen = rig;
      break;
    }
    if (!chosen) throw new Error(`Could not place parked R2 machine ${index + 1} in ${drive.district}`);
    rigs.push(chosen);
  }
  return rigs;
}

function widthMm(vehicle: Vehicle): number {
  return Math.max(...vehicle.layers.map((layer) => layer.y[1] - layer.y[0]));
}

function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
}

function runDistrict(
  modelObstacles: readonly PathObstacle[],
  bounds: { x: XYRange; y: XYRange },
  pads: readonly (readonly [number, number, number, number])[],
  drive: DistrictDrive,
) {
  const activeType = drive.active as keyof typeof MACHINE_SPECS;
  const vehicle = r2Vehicle(activeType, drive.config ?? {});
  const parked = parkRigs(modelObstacles, bounds, pads, drive, vehicle);
  const obstacles = [...modelObstacles, ...parked.flatMap(parkedRigObstacles)];
  const index = new StrokeIndex(obstacles);
  const filteredMs:number[]=[], nearbyCount:number[]=[];
  let omittedPairs=0, retainedPairs=0;
  const stepMax = nominalSpeedMmPerTick(activeType);
  const startX = drive.x[0] * 1000;
  const endX = drive.x[1] * 1000;
  const y = drive.y * 1000;
  let x = startX, direction = endX >= startX ? 1 : -1;
  let movedTicks = 0, blockedTicks = 0, distanceMm = 0;
  let firstHold: { tick: number; obstacle: string | undefined } | undefined;
  const timingsMs: number[] = [];
  for (let tick = 0; tick < 3600; tick++) {
    let remaining = direction > 0 ? endX - x : x - startX;
    if (remaining <= 0) {
      direction *= -1;
      remaining = direction > 0 ? endX - x : x - startX;
    }
    const amount = Math.min(stepMax, remaining);
    const t0 = performance.now();
    const result = checkBotTick(vehicle, x, y, 0, amount * direction, obstacles);
    timingsMs.push(performance.now() - t0);
    const t1 = performance.now();
    const {answer,nearby} = index.check(vehicle,x,y,0,amount*direction);
    filteredMs.push(performance.now()-t1);
    nearbyCount.push(nearby.length);
    // Compare the two independent calls before committing either movement.
    // No tolerance: contact identity, ordering, intervals and every retained
    // layer witness must match. No omitted clearance may be short.
    assert.deepEqual(travelDecision(answer),travelDecision(result),drive.district+" tick "+tick);
    const selected = new Set(nearby.map(o=>o.id));
    assert.deepEqual(answer.clearance,result.clearance.filter(c=>selected.has(c.obstacle)));
    result.segments.forEach((s,i)=>{
      const kept=s.pairs.filter(p=>selected.has(p.obstacle));
      assert.deepEqual(answer.segments[i].pairs,kept);
      retainedPairs+=kept.length;
      omittedPairs+=s.pairs.length-kept.length;
    });
    if (result.state === "clear") {
      x += amount * direction;
      distanceMm += amount;
      movedTicks++;
    } else {
      blockedTicks++;
      if (!firstHold) firstHold = { tick, obstacle: result.firstContact?.obstacle ?? result.touchPossible[0]?.obstacle };
    }
  }
  return {
    district: drive.district,
    activeMachine: activeType,
    activeConfig: drive.config ?? {},
    tickCount: 3600,
    parkedR2Count: parked.length,
    staticObstacleCount: modelObstacles.length,
    totalObstacleCount: obstacles.length,
    activeMovedTicks: movedTicks,
    acceptedTicks: movedTicks,
    refusedTicks: blockedTicks,
    acceptedDistanceMm: Math.round(distanceMm),
    firstHold: firstHold ?? null,
    parity:{compared:filteredMs.length,disagreements:0,retainedPairs,omittedPairs,
      meanCandidates:Number((nearbyCount.reduce((a,b)=>a+b,0)/nearbyCount.length).toFixed(3)),
      maxCandidates:Math.max(...nearbyCount)},
    filteredMs:{
      median:Number(percentile(filteredMs,0.5).toFixed(5)),
      p95:Number(percentile(filteredMs,0.95).toFixed(5)),
      max:Number(Math.max(...filteredMs).toFixed(5)),
    },
    tickCheckMs: {
      median: Number(percentile(timingsMs, 0.5).toFixed(4)),
      p95: Number(percentile(timingsMs, 0.95).toFixed(4)),
      max: Number(Math.max(...timingsMs).toFixed(4)),
    },
  };
}

const original=process.argv.includes("--original");
const world = buildWorks(original?{originalYard:true}:{});
const districtIds=["zone-crossdock8","zone-channel","zone-forge","zone-batch","zone-dig","zone-crane-yard","zone-rail-spur"];
const currentDrives=drives.map((d,i):DistrictDrive=>{
  if(original)return d;
  const [dx,dy]=shiftM(districtIds[i]);
  const bounds=world.map.districts.find(z=>z.zoneId===districtIds[i])!.boundsM;
  const x:XYRange=[d.x[0]+dx,d.x[1]+dx],y=d.y+dy;
  assert.ok(x[0]>=bounds.x[0]&&x[1]<=bounds.x[1]&&y>=bounds.y[0]&&y<=bounds.y[1], d.district);
  return {...d,x,y};
});
const obstacleSnapshot = modelObstacleSnapshot(world.model);
const staticObstacles = obstacleSnapshot.obstacles;
const boundsM = world.map.boundsM as unknown as { x: XYRange; y: XYRange };
const laneFits = certifyLanes(world.model, world.map);
const heightEvidence = sourcedHeightReport();
const margin = Math.min(...laneFits.map((row) => row.marginPerSideMm));
const failedSegments = laneFits.flatMap((row) => row.results
  .filter((r) => r.state !== "clear")
  .map((r) => ({ lane: row.laneId, machine: row.vehicleId, ...r })));
const edgeBounds = laneFits.flatMap((row) => row.results.filter((result) => result.segment >= 0).flatMap((result) => [
  result.edgeClearanceLowerMm?.left ?? null,
  result.edgeClearanceLowerMm?.right ?? null,
]));
const numericEdgeBounds = edgeBounds.filter((lower): lower is number => lower !== null);

// Keep lane findings visible even when one real obstruction refuses a lane.
// The check fails after collecting all geometry results and the load timings.
const runFullLoad = !process.argv.includes("--lanes-only");
const load = runFullLoad ? currentDrives.map((drive) => runDistrict(
  staticObstacles,
  boundsM,
  Object.values(world.map.flatPadsM) as unknown as (readonly [number, number, number, number])[],
  drive,
)) : [];
const report = {
  modelId: world.model.modelId,
  elementCount: Object.keys(world.model.elements).length,
  staticObstacleCount: staticObstacles.length,
  groundExcluded: {
    count: obstacleSnapshot.excludedGround.length,
    byKind: Object.fromEntries([...new Set(obstacleSnapshot.excludedGround.map((item) => item.kind))]
      .sort().map((kind) => [kind, obstacleSnapshot.excludedGround.filter((item) => item.kind === kind).length])),
    unrecognizedGeometrySkippedCount: obstacleSnapshot.unrecognizedUnknownSolidCount,
    knownNonSolidReferenceCount: obstacleSnapshot.nonSolidReferences.length,
    knownNonSolidReferenceKinds: Object.fromEntries([...new Set(obstacleSnapshot.nonSolidReferences.map((item) => item.kind))]
      .sort().map((kind) => [kind, obstacleSnapshot.nonSolidReferences.filter((item) => item.kind === kind).length])),
  },
  machineConfigurations: laneVehicles().map(({ id, vehicle }) => ({
    id,
    widthMm: widthMm(vehicle),
    requiredWidthMm: requiredLaneWidthMm(vehicle),
    heightMm: Math.max(...vehicle.layers.map((l) => l.z[1])),
  })),
  sourcedStowedHeights: heightEvidence,
  laneVehiclePairs: laneFits.length,
  laneSegmentPairs: laneFits.reduce((sum, row) => sum + row.segmentCount, 0),
  sixtyMillimetreMarginChecks: laneFits.length,
  sixtyMillimetreMarginFailures: laneFits.filter((row) => row.marginPerSideMm < 60).length,
  laneWidths: laneFits.map(({ laneId, vehicleId, availableWidthMm, requiredWidthMm, marginPerSideMm, results }) => ({
    laneId, vehicleId, availableWidthMm, requiredWidthMm, marginPerSideMm,
    edgeClearanceBySegment: results.filter((result) => result.segment >= 0).map(({ segment, edgeClearanceLowerMm }) => ({
      segment, edgeClearanceLowerMm,
    })),
  })),
  narrowestLaneMarginPerSideMm: margin,
  laneEdgeClearanceChecks: edgeBounds.length,
  laneEdgeClearanceFailures: edgeBounds.filter((lower) => lower === null || lower < 60).length,
  minimumLaneEdgeClearanceLowerMm: numericEdgeBounds.length ? Math.min(...numericEdgeBounds) : null,
  failedLaneSegments: failedSegments,
  fullLoadRun: runFullLoad,
  load,
};
console.log(JSON.stringify(report, null, 2));
assertLaneFit(laneFits);
if (runFullLoad) {
  const incompleteLoad = load.filter((row) => row.acceptedTicks !== 3600);
  if (incompleteLoad.length) throw new Error(`3600-tick drives did not accept all requested movement steps: ${JSON.stringify(incompleteLoad)}`);
}
