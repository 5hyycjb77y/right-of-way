import assert from "node:assert/strict";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { garage, walker } from "../garage";
import { MACHINE_SPECS, toVehicle } from "../machines/spec";
import { chair, CHAIR_CLEAR_FLOOR_MM, CHAIR_OCCUPIED_95TH_MM } from "../chair";
import { seatDef } from "../seats";
import { CHAIR_STEP_UP_MAX_MM, CHAIR_STOP_AT_MM, CHAIR_THRESHOLD_SOURCES, evaluateChairStepUp } from "../threshold";

const flatbed = toVehicle(MACHINE_SPECS.flatbed!);
const walkerBody = walker.layers.find(layer => layer.id === "body");
assert.ok(walkerBody, "walker has a body layer");
assert.deepEqual(walkerBody.z, [0, 1800], "walker keeps its body geometry, not a vehicle undercarriage band");
assert.equal(walker.layers.some(layer => layer.id === "undercarriage"), false);

const start = { x: -8000, y: 0, headingDeg: 0 };
const segments = [{ kind: "straight" as const, length: 16000 }];
const route = (vehicle: typeof flatbed, riseMm: number) => checkSweptPath({
  vehicle,
  start,
  segments,
  obstacles: [{ kind: "box", id: `threshold-${riseMm}mm`, x: [-150, 150], y: [-150, 150], z: [0, riseMm] }],
});

for (const [id, spec] of Object.entries(MACHINE_SPECS)) {
  const band = toVehicle(spec).layers.find(layer => layer.id === "undercarriage");
  assert.ok(band, `${id} has its vehicle undercarriage layer`);
  assert.deepEqual(band.z, [50, 450], `${id} vehicle-only undercarriage band`);
}

const vehicleWalkerResults = [13, 15].map(riseMm => {
  const vehicleResult = route(flatbed, riseMm);
  const walkerResult = route(walker, riseMm);
  assert.equal(vehicleResult.state, "clear", `flatbed undercarriage clears a ${riseMm} mm threshold below its 50 mm band`);
  assert.equal(walkerResult.state, "blocked", `walker body collides with a ${riseMm} mm threshold`);
  return { riseMm, vehicle: vehicleResult.state, walker: walkerResult.state };
});

const chair13 = evaluateChairStepUp(CHAIR_STEP_UP_MAX_MM);
assert.equal(chair13.action, "step", "chair rule allows the maximum 13 mm step");
assert.equal(chair13.basis, "game-rule");
assert.equal(CHAIR_THRESHOLD_SOURCES.maxStepUp.basis, "sourced", "the 13 mm limit retains its standards source label");
assert.equal(CHAIR_THRESHOLD_SOURCES.stopAt.basis, "game-rule", "15 mm is a gameplay boundary, not a standard");
assert.deepEqual(CHAIR_OCCUPIED_95TH_MM, {width: 702, length: 1183});
assert.deepEqual(CHAIR_CLEAR_FLOOR_MM, {width: 760, length: 1220});
assert.equal("speedOverride" in chair13, false, "threshold rule does not override speed");
const chair15 = evaluateChairStepUp(CHAIR_STOP_AT_MM);
assert.equal(chair15.action, "stop", "chair rule stops at 15 mm");
assert.equal(chair15.reason, "stop-height-reached");
assert.equal("speedOverride" in chair15, false, "threshold rule does not override speed");
assert.equal(evaluateChairStepUp(14).action, "stop", "a rise above the 13 mm step-up maximum is not allowed");

assert.equal(seatDef("chair", "works"), chair, "the sized chair remains playable in The Works");
assert.equal([...garage, walker].some(machine => machine.type === "chair" || machine.type === "wheelchair"), false,
  "chair remains a Works-specific seat choice rather than a garage vehicle");

console.log(JSON.stringify({
  vehicleBandsMm: [...Object.entries(MACHINE_SPECS)].map(([id, spec]) => ({
    id,
    z: toVehicle(spec).layers.find(layer => layer.id === "undercarriage")!.z,
  })),
  walkerBodyMm: walkerBody.z,
  vehicleWalkerResults,
  chairRule: {
    basis: chair13.basis,
    limitBasis: CHAIR_THRESHOLD_SOURCES.maxStepUp.basis,
    limitSource: CHAIR_THRESHOLD_SOURCES.maxStepUp.title,
    maxStepUpMm: CHAIR_STEP_UP_MAX_MM,
    occupied95thMm: CHAIR_OCCUPIED_95TH_MM,
    conservativeClearFloorMm: CHAIR_CLEAR_FLOOR_MM,
    stopAtMm: CHAIR_STOP_AT_MM,
    stopAtBasis: CHAIR_THRESHOLD_SOURCES.stopAt.basis,
    at13: chair13.action,
    at15: chair15.action,
    physicalRouteCertified: false,
    playableWorksSeat: true,
    genericGarageEntry: false,
  },
}, null, 2));
