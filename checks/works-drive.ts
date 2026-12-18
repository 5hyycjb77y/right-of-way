import assert from "node:assert/strict";
import { checkSweptPath, type PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { buildWorks } from "../works/world";
import { seedWorksToys } from "../works/toys";
import { chair } from "../chair";
import { machine, walker } from "../garage";
import { posedVehicle } from "../mech/bodies";
import { createWorksDrive, worksElevation, worksSight } from "../works-drive";
import type { CrewState, Match, MechState, MachineDef } from "../spine/contract";

const base = buildWorks().model;
const model = seedWorksToys(base);
const roads = createWorksDrive(base);
assert.equal(roads.report.elementCount, 729, "drive snapshot must use the full expanded Works model");
assert(roads.report.nativeBodyCount > roads.report.obstacles.length);
assert(roads.report.obstacles.length > 250 && roads.report.obstacles.length < 400,
  "native model solids must remain in the driving inventory after support exclusions");
assert.equal(roads.report.nonSolidReferences.length, 0, "no Works body may be silently dropped as an unresolved reference");
assert(roads.report.excludedRouteSupport.some((item) => item.id === "pulpit-floor"),
  "gallery support remains in the model while its slab volume is omitted from collision");

const bridgeId = "d10-bridge-leaf";
const mech = new Map<string, MechState>([[bridgeId, {
  elementId: bridgeId, kind: "toy-turn", value: 0, target: 0,
}]]);
const match = { model, mech, state: {} } as unknown as Match;
function crew(id: string, def: MachineDef, x: number, y: number, level = "works-yard"): CrewState {
  return { id, team: 0, zones: [level], def, pose: { x, y, z: 0, h: 0, level }, v: 0, steer: 0,
    mast: def.mast?.loweredTop ?? 0, holdUntil: 0, pinnedSince: null, carrying: false, human: true };
}

const flatbed = machine("flatbed");
const bridgeProbe = crew("bridge-probe", flatbed, -18_000, 10_000);
const start = { x: -18_000, y: 10_000, headingDeg: 0 };
const cross = [{ kind: "straight" as const, length: 28_000 }];
const downObstacles = roads.obstaclesFor(match, bridgeProbe, []);
const down = checkSweptPath({ vehicle: flatbed, start, segments: cross, obstacles: downObstacles });
assert.equal(down.state, "clear", "the raised route gate must leave the lowered bridge crossing usable");
assert(downObstacles.length < roads.report.obstacles.length,
  "the broad-phase query must reduce the 729-element scene to local obstacles");

mech.set(bridgeId, { elementId: bridgeId, kind: "toy-turn", value: 90, target: 90 });
const raisedObstacles = roads.obstaclesFor(match, bridgeProbe, []);
const raised = checkSweptPath({ vehicle: flatbed, start, segments: cross, obstacles: raisedObstacles });
assert.notEqual(raised.state, "clear", "a vehicle crossed the Works channel bridge while it was raised");
mech.set(bridgeId, { elementId: bridgeId, kind: "toy-turn", value: 0, target: 90 });
const raising = checkSweptPath({ vehicle: flatbed, start, segments: cross,
  obstacles: roads.obstaclesFor(match, bridgeProbe, []) });
assert.notEqual(raising.state, "clear", "a crossing remained open after a raise request began");

const causewayCrew = crew("causeway-probe", flatbed, -18_000, -68_000);
const causeway = checkSweptPath({ vehicle: flatbed,
  start: { x: -18_000, y: -68_000, headingDeg: 0 }, segments: cross,
  obstacles: roads.obstaclesFor(match, causewayCrew, []) });
assert.equal(causeway.state, "clear", "the fixed south causeway must remain open with the bridge raised or down");
mech.set(bridgeId, { elementId: bridgeId, kind: "toy-turn", value: 0, target: 0 });

const boundaryCrew = crew("boundary-probe", flatbed, 398_000, 0);
const boundary = checkSweptPath({ vehicle: flatbed,
  start: { x: 398_000, y: 0, headingDeg: 0 }, segments: [{ kind: "straight", length: 5_000 }],
  obstacles: roads.obstaclesFor(match, boundaryCrew, []) });
assert.notEqual(boundary.state, "clear", "a vehicle left the Works ground bounds");

// Read the actual ramp center from its native side-edge bodies; edge parts are
// intentionally kept as collision geometry.
const edgeBoxes = roads.report.obstacles.filter((obstacle): obstacle is Extract<PathObstacle, { kind: "box" }> =>
  obstacle.kind === "box" && obstacle.id.startsWith("forge-ramp-edge"));
assert.equal(edgeBoxes.length, 2, "both native Forge ramp edge bodies must remain solid");
const rampCenterX = (edgeBoxes[0]!.x[1] + edgeBoxes[1]!.x[0]) / 2;
const pulpitOpen = worksSight(base, { x: rampCenterX, y: 26_000, z: 2_000 }, { x: rampCenterX, y: 30_000, z: 2_000 });
const pulpitWall = worksSight(base, { x: rampCenterX - 4_000, y: 26_000, z: 2_000 }, { x: rampCenterX - 4_000, y: 30_000, z: 2_000 });
assert.equal(pulpitOpen, 1, "the Forge Gallery route remains visible through its modeled 2 m opening");
assert.equal(pulpitWall, 0, "Works sight must still stop at the real pulpit wall");

const ramp = crew("ramp-walker", walker, rampCenterX, 4_000);
roads.obstaclesFor(match, ramp, []); // Bind the model-derived TIN profile for worksElevation.
const machineRamp = crew("machine-ramp", flatbed, rampCenterX, 9_000);
const machineRampResult = checkSweptPath({ vehicle: flatbed,
  start: { x: machineRamp.pose.x, y: machineRamp.pose.y, headingDeg: 90 },
  segments: [{ kind: "straight", length: 1_500 }], obstacles: roads.obstaclesFor(match, machineRamp, []) });
assert.notEqual(machineRampResult.state, "clear", "a flatbed fit through the 1.5 m step-free ramp");
let y = ramp.pose.y;
for (let tick = 0; tick < 120 && y < 32_000; tick++) {
  const step = Math.min(250, 32_000 - y);
  const result = checkSweptPath({ vehicle: posedVehicle(ramp),
    start: { x: ramp.pose.x, y, headingDeg: 90 }, segments: [{ kind: "straight", length: step }],
    obstacles: roads.obstaclesFor(match, ramp, []) });
  assert.equal(result.state, "clear", `walker stopped on the native Forge route at y=${y}`);
  y += step;
  ramp.pose.y = y;
  worksElevation(ramp);
}
assert.equal(ramp.pose.y, 32_000, "walker reaches the actual Forge Gallery approach");
assert.equal(ramp.pose.z, 1_220, "gallery floor follows the Works model level");
assert.equal(ramp.pose.level, "works-gallery");
const galleryPose = { ...ramp.pose };
ramp.pose.y = 38_000; // beyond the actual pulpit floor edge
worksElevation(ramp);
assert.equal(ramp.pose.y, galleryPose.y, "walker cannot continue off the modeled gallery support");
assert.equal(ramp.v, 0, "a gallery edge hold stops the walker");

const chairProbe = crew("ramp-chair", chair, rampCenterX, 4_000);
roads.obstaclesFor(match, chairProbe, []);
let chairY = chairProbe.pose.y;
for (let tick = 0; tick < 120 && chairY < 32_000; tick++) {
  const step = Math.min(250, 32_000 - chairY);
  const result = checkSweptPath({ vehicle: posedVehicle(chairProbe),
    start: { x: chairProbe.pose.x, y: chairY, headingDeg: 90 }, segments: [{ kind: "straight", length: step }],
    obstacles: roads.obstaclesFor(match, chairProbe, []) });
  assert.equal(result.state, "clear", `chair stopped on the native Forge route at y=${chairY}`);
  chairY += step;
  chairProbe.pose.y = chairY;
  worksElevation(chairProbe);
}
assert.equal(chairProbe.pose.y, 32_000, "760 × 1,220 mm conservative chair envelope reaches the Forge Gallery approach");
assert.equal(chairProbe.pose.z, 1_220);

console.log(JSON.stringify({
  modelElements: roads.report.elementCount,
  nativeBodies: roads.report.nativeBodyCount,
  nativeObstacles: roads.report.obstacles.length,
  excludedGround: roads.report.excludedGround.length,
  excludedForgeSupport: roads.report.excludedRouteSupport.length,
  localChannelCandidates: downObstacles.length,
  bridge: { down: down.state, raised: raised.state, causeway: causeway.state },
  pendingRaise: raising.state,
  siteBoundary: boundary.state,
  machineAtRamp: machineRampResult.state,
  sight: { pulpitOpening: pulpitOpen, pulpitWall: pulpitWall },
  ramp: { walker: { x: ramp.pose.x, y: ramp.pose.y, z: ramp.pose.z, level: ramp.pose.level },
    chair: { x: chairProbe.pose.x, y: chairProbe.pose.y, z: chairProbe.pose.z, level: chairProbe.pose.level },
    edgeHold: { y: galleryPose.y, v: ramp.v } },
}, null, 2));
