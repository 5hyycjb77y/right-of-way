import assert from "node:assert/strict";
import sourceMap from "../works-map.v2.json";
import map from "../works-map.v3.json";
import { certifyWorksTurns, minimumSteeringRadiusMm } from "../turns";
import { laneVehicles } from "../drive";

assert.equal(map.parentMapId, sourceMap.id);
assert.equal(map.id, "the-works-v3");
assert.equal(map.lanes.length, 17, "the expanded map carries all 17 mapped lanes");

const report = certifyWorksTurns();
assert.equal(report.mapId, map.id);
assert.equal(report.sourceMapId, sourceMap.id);
assert.equal(report.support.unknownSolidCount, 0);
assert.ok(report.support.excludedGround.length > 0, "zero-surface support exclusions are explicit");
assert.ok(report.support.retainedRaisedSurfaces.some((surface) => surface.id.includes("forge-ramp-mid-landing") && surface.z[1] === 610),
  "the +610 mm forge landing must remain a collision obstacle");

assert.equal(report.intersectionValidation.valid, true);
assert.equal(report.intersectionValidation.junctionIntersections, 19, "all physical T/cross intersections are found from the segment geometry");
assert.equal(report.intersectionValidation.declaredJunctions, 19);
assert.ok(report.intersectionValidation.checkedSegmentPairs > 0, "all static segment pairs are checked");
assert.equal(report.intersectionValidation.overlappingSegmentPairs, 0, "centerline overlaps are rejected");
assert.equal(report.junctions.length, 19);
assert.equal(report.junctions.filter((junction) => junction.kind === "T").length, 15);
assert.equal(report.junctions.filter((junction) => junction.kind === "cross").length, 4);
assert.ok(report.junctions.every((junction) => junction.checkedManeuvers === (junction.kind === "T" ? 4 : 8)),
  "each T and cross checks every ordered, non-straight pairing between distinct arms");
assert.ok(report.junctions.some((junction) => junction.nonVertexIntersection),
  "intersections inside a lane segment are included in the junction inventory");

assert.equal(report.routeBends.length, 10, "closed-ring and open-route corners are both inventoried");
assert.equal(report.routeBends.filter((bend) => !bend.coveredBy.startsWith("junction-")).length, 6,
  "the four perimeter and two dock corners each receive independent forward and reverse checks");
assert.ok(report.routeBends.some((bend) => bend.laneId === "lane-ring" && bend.atM[0] === -145 && bend.atM[1] === 150),
  "the repeated start/end vertex of the closed ring is included");
assert.ok(report.routeBends.some((bend) => bend.laneId === "lane-perimeter" && bend.atM[0] === -345 && bend.atM[1] === 245),
  "the outer perimeter's repeated start/end vertex is included");

const expectedVehicleIds = laneVehicles().map((vehicle) => vehicle.id).sort();
assert.equal(expectedVehicleIds.length, 6, "the design apron is sized from all six full R2 hulls");
assert.deepEqual([...new Set(report.rows.map((row) => row.vehicleId))].sort(), expectedVehicleIds);
for (const vehicleId of expectedVehicleIds) {
  const expectedRadius = minimumSteeringRadiusMm(vehicleId);
  const rows = report.rows.filter((row) => row.vehicleId === vehicleId);
  assert.ok(rows.length > 0, `${vehicleId} has mapped turn checks`);
  assert.ok(rows.every((row) => Math.abs(row.steeringRadiusMm - expectedRadius) < 0.001), `${vehicleId} uses its R2 steering radius`);
  assert.ok(rows.every((row) => row.state === "clear"), `${vehicleId} clears every mapped turn: ${rows.filter((r) => r.state !== "clear").map((r) => `${r.caseId}:${r.state}/${r.firstContact?.obstacleId ?? r.unresolved.join(",")}`).join("; ")}`);
  assert.ok(rows.every((row) => row.apronEdgeState === "clear"), `${vehicleId} clears the shared 60 mm apron boundary`);
  assert.ok(rows.every((row) => row.apronEdgeClearanceLowerMm !== null && row.apronEdgeClearanceLowerMm >= 60),
    `${vehicleId} has at least 60 mm apron edge clearance`);
}

const controlRows = report.rows.filter((row) => row.kind === "control-60");
assert.equal(controlRows.length, expectedVehicleIds.length);
assert.ok(controlRows.every((row) => row.turnDeg === 60 && row.state === "clear" && row.apronEdgeState === "clear"),
  "each complete hull clears the 60 degree positive control");

const movementRows = report.rows.filter((row) => row.kind !== "control-60");
assert.equal(report.tangentReserves.length, movementRows.length, "each mapped turn and hull gets tangent demand and available reserve");
assert.ok(report.tangentReserves.every((row) => {
  const demand = minimumSteeringRadiusMm(row.vehicleId) * Math.tan(Math.abs(row.turnDeg) * Math.PI / 360);
  return Math.abs(row.tangentDemandMm - demand) < 0.002 &&
    Math.abs(row.entryReserveMm - (row.entryAvailableMm - row.tangentDemandMm - row.entryNextDemandMm)) < 0.002 &&
    Math.abs(row.exitReserveMm - (row.exitAvailableMm - row.tangentDemandMm - row.exitNextDemandMm)) < 0.002 &&
    row.state === (row.entryReserveMm >= -0.001 && row.exitReserveMm >= -0.001 ? "fits" : "too-short");
}), "tangent reserves use the steering radius and adjacent-node turn demand");
assert.ok(report.tangentReserves.every((row) => row.state === "fits"),
  `all mapped movements have straight reserve after tangent demand: ${report.tangentReserves.filter((row) => row.state !== "fits").map((row) => `${row.caseId}/${row.vehicleId}:${row.entryReserveMm}/${row.exitReserveMm}`).join("; ")}`);

assert.ok(report.maxApron, "the largest mapped movement apron is summarized");
assert.equal(report.maxApron?.sharedHullCount, 6);
assert.ok(report.maxApron!.widthM > 0 && report.maxApron!.heightM > 0 && report.maxApron!.areaSqM > 0);
const aprons = [...new Set(movementRows.map((row) => row.caseId))].map((caseId) => movementRows.find((row) => row.caseId === caseId)!);
const largest = aprons.map((row) => {
  const [minX, minY, maxX, maxY] = row.apronBoundsM;
  return { caseId: row.caseId, area: (maxX - minX) * (maxY - minY) };
}).sort((a, b) => b.area - a.area)[0]!;
assert.equal(report.maxApron?.caseId, largest.caseId, "the max-apron summary selects the largest shared movement reservation");
assert.ok(Math.abs(report.maxApron!.areaSqM - largest.area) < 0.002);
for (const caseId of new Set(movementRows.map((row) => row.caseId))) {
  const bounds = movementRows.filter((row) => row.caseId === caseId).map((row) => row.apronBoundsM);
  assert.ok(bounds.every((candidate) => candidate.every((value, index) => value === bounds[0]![index])),
    `${caseId} uses one shared apron sized for every complete hull`);
}

assert.ok(!("eastPortS" in report), "the retired east-port S path is absent");
assert.ok(!("legacyDockForgeTangentFit" in report), "the legacy V2 tangent-fit report is absent");
assert.ok(report.tightest, "a tightest clearance is reported from the real Works model");

console.log(JSON.stringify(report, null, 2));
