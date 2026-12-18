import assert from "node:assert/strict";
import type { PathObstacle } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { obstaclesFromModel } from "../drive";
import { fourLeafBay } from "../mech/toys/bay";
import { readBox } from "../mech/toys/solids";
import { solidBounds } from "../spatial";
import { createWorksToys, seedWorksToys, worksToyCommands } from "../toys";
import { buildWorks } from "../world";
import { measure } from "./measure";
import { shiftM, shiftMm } from "../layout";
import design from "../works-map.v3.json";

const { model } = buildWorks();
const seeded = seedWorksToys(model);
assert.notEqual(seeded, model);
assert.equal(Object.keys(seeded.elements).length, Object.keys(model.elements).length +
  worksToyCommands().filter(c => c.type === "place_part").length * 2);
assert.throws(() => createWorksToys(model), /seed the Works toy parts/i);
assert.throws(() => seedWorksToys(seeded), /already exist/i);

// Keep the authored bay centred on its map coordinate, inside its reserved
// movement workspace, north of the lift, and clear of the built yard.
const foldingBay = design.slots.foldingBay;
const workspace = design.slots.rigWorkspacesM.foldingBay.map(x => x * 1000);
const liftWorkspace = design.slots.rigWorkspacesM.lift.map(x => x * 1000);
const [craneDx, craneDy] = shiftM("zone-crane-yard");
const [craneDxMm, craneDyMm] = shiftMm("zone-crane-yard");
const [forgeDxMm, forgeDyMm] = shiftMm("zone-forge");
const [batchDxMm, batchDyMm] = shiftMm("zone-batch");
assert.deepEqual(foldingBay.centerM, [-144 + craneDx, 101 + craneDy]);
assert.deepEqual(design.slots.shedLift.centerM, [-144 + craneDx, 77.75 + craneDy]);
assert.deepEqual(design.slots.rigWorkspacesM.lift, [-145 + craneDx, 76 + craneDy, -143 + craneDx, 79.5 + craneDy]);
const bayLayout = fourLeafBay({ id: "works-as6-freestanding-bay", levelId: "works-yard",
  originMm: [foldingBay.centerM[0] * 1000, foldingBay.centerM[1] * 1000], heightMm: foldingBay.heightM * 1000 });
assert.equal(bayLayout.rigs.length, 2);
assert.equal(bayLayout.commands.filter(c => c.type === "place_part").length, 4);
const sweepRects = bayLayout.rigs.map(rig => {
  const b = rig.sweepBound;
  assert.ok(b.min.x >= workspace[0]! && b.min.y >= workspace[1]! &&
    b.max.x <= workspace[2]! && b.max.y <= workspace[3]!, rig.id);
  assert.equal(b.min.z, 0);
  assert.equal(b.max.z, foldingBay.heightM * 1000);
  return [b.min.x, b.min.y, b.max.x, b.max.y] as const;
});
assert.ok(sweepRects.every(r => r[1] > liftWorkspace[3]!), "bay swing workspace must remain north of the lift workspace");
const staticSolids = obstaclesFromModel(seeded);
const bayParts = staticSolids.filter(o => o.id.startsWith("works-as6-freestanding-bay-"));
assert.equal(bayParts.length, 4, "the model must contain both independent two-leaf doors");
const bayPartIds = new Set(bayParts.map(o => o.id));
const bayExtents = bayParts.map(solidBounds).reduce((a, b) => ({
  left: Math.min(a.left, b.left), right: Math.max(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom), top: Math.max(a.top, b.top),
}), { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity });
assert.ok(Math.abs((bayExtents.left + bayExtents.right) / 2 - foldingBay.centerM[0] * 1000) < 1);
assert.ok(Math.abs((bayExtents.bottom + bayExtents.top) / 2 - foldingBay.centerM[1] * 1000) < 1);
assert.ok(bayExtents.left >= workspace[0]! && bayExtents.bottom >= workspace[1]! &&
  bayExtents.right <= workspace[2]! && bayExtents.top <= workspace[3]!);
const environmentalContacts = staticSolids.filter(o => !bayPartIds.has(o.id) && bayLayout.rigs.some(rig => {
  const b = rig.sweepBound, x = solidBounds(o);
  return b.min.x <= x.right && b.max.x >= x.left && b.min.y <= x.top && b.max.y >= x.bottom &&
    b.min.z <= o.z[1] && b.max.z >= o.z[0];
}));
assert.deepEqual(environmentalContacts.map(o => o.id), [], "the bay's full swings must clear the built yard");
assert.deepEqual(readBox(seeded,"d10-scissor-platform").centre,[-144000+craneDxMm,77750+craneDyMm,-100]);
assert.deepEqual(readBox(seeded,"works-as6-mixer-chute/chute-carrier").centre,[63400+batchDxMm,-62000+batchDyMm,1950]);
assert.deepEqual(readBox(seeded,"forge-trunnion").centre,[44000+forgeDxMm,5000+forgeDyMm,3900]);
assert.deepEqual(readBox(seeded,"d10-bridge-leaf").centre,[-6000,10000,-150],"the channel bridge stays fixed");

// Invalid crew envelopes are rejected before a scheduled driver or tick changes.
const probe = createWorksToys(seeded);
const box = (id: string): Extract<PathObstacle,{kind:"box"}> => ({ id, kind: "box", x: [0, 100], y: [0, 100], z: [0, 200] });
const invalid: readonly { name: string; input: readonly PathObstacle[]; error: RegExp | (new (...args: never[]) => Error) }[] = [
  { name: "non-box crew", input: [{ id: "post-crew", kind: "post", at: [0, 0], radius: 20, z: [0, 100] }], error: TypeError },
  { name: "reversed bounds", input: [{ ...box("reversed"), x: [100, 0] }], error: RangeError },
  { name: "duplicate crew id", input: [box("same"), box("same")], error: TypeError },
  { name: "missing crew id", input: [box("")], error: TypeError },
  { name: "non-finite yaw", input: [{ ...box("bad-yaw"), rotDeg: Number.NaN }], error: TypeError },
];
for (const control of invalid) {
  const before = probe.stats();
  assert.throws(() => probe.step(control.input), control.error, control.name);
  assert.deepEqual(probe.stats(), before, control.name + " must not advance the bank");
}
assert.throws(() => fourLeafBay({ id: "bad-bay", levelId: "works-yard", originMm: [0, 0], trackOffsetMm: 2000 }), RangeError);

// Exercise the complete yard clock. A rig earns an accepted count only when
// its own model-backed pose changes after its checker returned a clear result.
const run = measure(createWorksToys(seeded), 3600);
type PerRig = { busy: boolean; busyTicks: number; calls: number; accepted: number; held: number; hz: number; elapsedHz: number };
const rigStats = run.rigs as { ticks: number; installed: number; contactHz: number; maxConcurrentBusy: number;
  perRig: Record<string, PerRig> };
assert.equal(run.ticks, 3600);
assert.equal(run.crewCount, 8);
assert.equal(run.checks, 3600 * 8);
assert.equal(run.accepted, 3600 * 8);
assert.ok(run.routes.every(r => r.moved === 3600 && r.holds === 0));
assert.equal(rigStats.ticks, 3600);
assert.equal(rigStats.installed, 8);
assert.equal(rigStats.contactHz, 10);
assert.equal(rigStats.maxConcurrentBusy, 6);
const expectedRigs = [
  "bay-door:works-as6-freestanding-bay-left",
  "bay-door:works-as6-freestanding-bay-right",
  "works-as6-chute",
  "forge-carrier",
  "d10-scissor",
  "d10-lift-bridge",
];
assert.deepEqual(Object.keys(rigStats.perRig), [...expectedRigs,"d13-crossing-consist","d14-batch-belt"]);
for (const [id, stats] of Object.entries(rigStats.perRig)) {
  if(!expectedRigs.includes(id)){assert.deepEqual([stats.busyTicks,stats.calls,stats.accepted,stats.held],[0,0,0,0]);continue;}
  assert.equal(stats.busyTicks, 3600, id + " busy coverage");
  assert.equal(stats.calls, 600, id + " 10 Hz call count");
  assert.equal(stats.accepted, 600, id + " accepted movement count");
  assert.equal(stats.held, 0, id + " held movement count");
  assert.equal(stats.hz, 10, id + " busy rate");
  assert.equal(stats.elapsedHz, 10, id + " elapsed rate");
}

console.log(JSON.stringify({
  bayPlacement: { centerM: foldingBay.centerM, heightM: foldingBay.heightM, leafCount: bayParts.length,
    movementWorkspaceM: design.slots.rigWorkspacesM.foldingBay, liftWorkspaceM: design.slots.rigWorkspacesM.lift,
    fullSweepFitsWorkspace: true, environmentContacts: environmentalContacts.length,
    liftShiftedWithCrane: true, forgeShiftedWithForge: true, chuteShiftedWithBatch: true, bridgeUnshifted: true },
  negativeControls: { rejected: invalid.map(c => c.name), rejectedInvalidBayDimensions: true,
    bankUnchangedOnInvalidInput: true, duplicateSeedRejected: true, unseededDriverRejected: true },
  fullCycle: { ticks: run.ticks, movingCrews: run.crewCount, acceptedCrewMoves: run.accepted,
    acceptedRigMovesEach: 600, rigRateHz: 10, rigs: Object.fromEntries(Object.entries(rigStats.perRig).map(([id, s]) =>
      [id, { calls: s.calls, accepted: s.accepted, held: s.held, hz: s.elapsedHz }])) },
  timingsMs: { median: run.totalTickMs.median, p95: run.totalTickMs.p95, max: run.totalTickMs.max, over4ms:run.totalTickMs.over4ms },
}, null, 2));
