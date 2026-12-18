import assert from "node:assert/strict";
import type { ChainMoveRun } from "../../../../moves-answer/packages/bim-lint/src/move-chain";
import { checkChainMoveCached } from "../../../../moves-answer/packages/bim-lint/src/move-chain";
import type { Match, CrewState } from "../spine/contract";
import { apply, part } from "../author";
import { bayDoor, doorLocalScene, doorWarmupStats } from "../mech/door";
import { fourLeafBay } from "../mech/toys/bay";
import { snapshot } from "../mech/toys/parts";
import { buildWorks } from "../world";
import design from "../works-map.v3.json";

const centre = design.slots.foldingBay.centerM;
const origin: readonly [number, number] = [centre[0] * 1000, centre[1] * 1000];
const base = buildWorks().model;
function install(id: string, stepDegrees = 0.5) {
  const bay = fourLeafBay({ id, levelId: "works-yard", originMm: origin, heightMm: design.slots.foldingBay.heightM * 1000 });
  const model = snapshot(base, bay.commands), rig = bay.rigs[0]!;
  const match: Match = { seed: 0, model, tick: 0, crews: [], mech: new Map(), log: [], hashes: [] };
  rig.target = 88;
  const mechanic = bayDoor({ rigs: [rig], prewarmSteps: true, stepDegrees });
  mechanic.onModelChange?.(match);
  const jamb = rig.leaves.find(leaf => leaf.linkId === "jambLeaf")!;
  function target(angle: number) {
    match.mech.set(jamb.elementId, { elementId: jamb.elementId, kind: "fold-door", value: rig.angle, target: angle });
  }
  function step() {
    const logs = mechanic.preStep?.(match) ?? [];
    match.tick++;
    return logs;
  }
  target(88);
  return { bay, rig, match, mechanic, step, target };
}

function crew(id: string, x: number, y: number): CrewState {
  return { id, team: 0,
    def: { type: "cache-control", name: "cache control", maxSpeed: 1, accel: 1, cab: 2500,
      wheelbase: 1000, track: 1000, maxSteerDeg: 30,
      layers: [{ id: "body", x: [-10, 10], y: [-10, 10], z: [0, 2800] }] },
    pose: { x, y, h: 0 }, v: 0, steer: 0, mast: 0, holdUntil: 0, pinnedSince: null,
    carrying: false, human: false };
}

// Installation compiles both monotone endpoint paths once. The first and later
// unoccupied steps must match an independent full checker call exactly.
const warmStart = performance.now();
const warm = install("bay-cache-baseline"), rig = warm.rig;
const warmupMs = performance.now() - warmStart;
const statsAfterInstall = doorWarmupStats(rig);
assert.equal(statsAfterInstall.warmedSteps, 352);
const firstSpec = { ...rig.spec, from: 0, to: 0.5, start: rig.spec.start };
const baseline = checkChainMoveCached(doorLocalScene(warm.match.model, rig), firstSpec, rig.links);
assert.equal(baseline.answer.state, "clear");
const remoteCrews = Array.from({ length: 8 }, (_, i) => crew("remote-" + i, 500000 + i * 5000, 500000 + i * 1000));
warm.match.crews.push(...remoteCrews);
const samples: number[] = [];
function timedStep() {
  for (const [i, c] of remoteCrews.entries()) c.pose = { ...c.pose, x: c.pose.x + 1 + i, y: c.pose.y - 0.5 };
  const start = performance.now();
  warm.step();
  samples.push(performance.now() - start);
}
timedStep();
assert.deepEqual(rig.lastRun?.answer, baseline.answer, "warm first step must match the full checker answer");
assert.equal(rig.angle, 0.5);
while (rig.angle < 88 - 1e-10) timedStep();
warm.target(0);
while (rig.angle > 1e-10) timedStep();
const ordered = samples.slice().sort((a, b) => a - b);
const p95Ms = ordered[Math.ceil(ordered.length * 0.95) - 1]!;
const maxMs = ordered.at(-1)!;
const warmedStats = doorWarmupStats(rig);
assert.equal(rig.angle, 0);
assert.equal(warmedStats.staticCacheHits, 352);
assert.equal(warmedStats.liveRechecks, 0);
assert.equal(warmedStats.uncachedChecks, 0);
assert.ok(p95Ms <= 4, `warm bay p95 ${p95Ms.toFixed(3)} ms exceeds the 4 ms tick budget`);

// A nearby moving crew bypasses the static answer, blocks the door, then moving
// away invalidates that refusal so the already warmed static step can continue.
const live = install("bay-cache-live");
live.step();
assert.equal(live.rig.angle, 0.5);
const liveHinge = live.rig.spec.frame.originMm;
const blocker = crew("live-door-blocker", liveHinge[0] + 500, liveHinge[1]);
live.match.crews.push(blocker);
live.step();
assert.equal(live.rig.lastRun?.answer.state, "blocked", JSON.stringify({ angle: live.rig.angle,
  state: live.rig.lastRun?.answer.state, contacts: live.rig.lastRun?.answer.contacts }));
assert.ok(doorWarmupStats(live.rig).liveRechecks > 0);
const heldAngle = live.rig.angle;
blocker.pose = { ...blocker.pose, x: blocker.pose.x + 500000, y: blocker.pose.y + 500000 };
live.step();
assert.ok(live.rig.angle > heldAngle, "moving the crew away must clear the old refusal");
assert.equal(live.rig.stoppedBy, undefined);

// A new immutable model snapshot invalidates old warm witnesses. Add a static
// control at the next step's sweep and verify the rebuilt answer sees it.
const edited = install("bay-cache-model-edit");
edited.step();
const editedId = "bay-cache-static-edit";
const editedHinge = edited.rig.spec.frame.originMm;
assert.ok(edited.rig.cache);
edited.match.model = apply(edited.match.model,
  part(editedId, editedHinge[0] + 1000, editedHinge[1] + 50, 2000, 20, 20, 2000));
edited.mechanic.onModelChange?.(edited.match);
const invalidated = doorWarmupStats(edited.rig);
assert.equal(invalidated.modelInvalidations, 1);
assert.equal(invalidated.warmedSteps, 352);
assert.equal(edited.rig.cache, undefined, "model edit must clear the prior run cache");
assert.equal(edited.rig.lastRun, undefined, "model edit must clear the prior run answer");
edited.step();
const editedRun = edited.rig.lastRun as ChainMoveRun | undefined;
assert.equal(editedRun?.answer.state, "blocked");
assert.ok(editedRun?.answer.contacts.some(contact => contact.obstacleId === editedId), "rebuilt witness must name the new model part");

const tinyStep = install("bay-cache-tiny-step", Number.MIN_VALUE);
assert.equal(doorWarmupStats(tinyStep.rig).warmedSteps, 0, "tiny increments must skip prewarm generation before looping");
const preciseStep = install("bay-cache-precision", 0.5000000000000001);
assert.equal(doorWarmupStats(preciseStep.rig).warmedSteps, 352, "distinct floating point steps need distinct cache keys");

console.log(JSON.stringify({
  warmup: { warmedDirectedSteps: statsAfterInstall.warmedSteps, modelInvalidations: invalidated.modelInvalidations,
    installMs: Number(warmupMs.toFixed(3)) },
  steadyState: { ticks: samples.length, remoteMovingCrews: remoteCrews.length, staticCacheHits: warmedStats.staticCacheHits,
    liveRechecks: warmedStats.liveRechecks, uncachedChecks: warmedStats.uncachedChecks,
    p95Ms: Number(p95Ms.toFixed(4)), maxMs: Number(maxMs.toFixed(4)), budgetMs: 4 },
  controls: { baselineAnswerMatches: true, liveCrewBlocked: true, movedCrewRefusalCleared: true,
    changedModelRewarmed: true, newStaticCollisionDetected: true, tinyStepCap: true, fullPrecisionStepKeys: true },
}, null, 2));
