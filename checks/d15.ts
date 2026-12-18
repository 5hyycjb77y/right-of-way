import assert from "node:assert/strict";
import { checkSweptPath, type PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { buildWorks } from "../works/world";
import { obstaclesFromModel, r2Vehicle } from "../works/drive";
import { seedWorksToys } from "../works/toys";
import { createModeState } from "../mode-host";
import { Button, type CrewState, type Match, type MachineDef } from "../spine/contract";
import { orderedLog } from "../spine/events";
import {
  craneSite, createPick, D15_DYNAMIC_MODEL_IDS, D15_MAST_ID, D15_MOVING_PART_ID, D15_SAFETY,
  D15_SPUR_SUPPORT_ID, D15_SPUR_ZONE_ID, seedPick, seedSpur,
} from "../works-patches/d15";

const LEVEL = "works-yard";
const { map, model: base } = buildWorks();
const stockSite = craneSite(map), spurSite = craneSite(map, true);
assert.equal(stockSite.x, -224_000);
assert.equal(stockSite.y, 160_000);
assert.equal(stockSite.roadMin, -190_000);
assert.equal(stockSite.canArm, false, "stock lane ends before the D15 swing");
assert.equal(spurSite.roadMin, -219_000);
assert.equal(spurSite.canArm, true, "29 m permanent spur reaches the declared pick arc");

const spur = seedSpur(base);
assert.equal(spur.elements[D15_SPUR_SUPPORT_ID]?.kind, "slab");
assert.equal(spur.elements[D15_SPUR_ZONE_ID]?.kind, "zone");
const baseDriveBodies = obstaclesFromModel(base);
const spurDriveBodies = obstaclesFromModel(spur);
assert.equal(spurDriveBodies.length, baseDriveBodies.length, "the native support slab is not a collision obstacle");
assert(!spurDriveBodies.some(o => o.id === D15_SPUR_SUPPORT_ID));
const withToys = seedWorksToys(spur);
const planted = seedPick(withToys);
assert.equal(planted.elements[D15_MAST_ID]?.kind, "part");
assert.equal(planted.elements[D15_MOVING_PART_ID]?.kind, "part");
assert.deepEqual([...D15_DYNAMIC_MODEL_IDS], [D15_MOVING_PART_ID]);

function crew(id: string, x: number, y: number, height = 1_700, type = "posed D15 actor"): CrewState {
  const def: MachineDef = { type, name: id, maxSpeed: 0, accel: 0, cab: 1_400, cabX: 0, wheelbase: 1, track: 1,
    maxSteerDeg: 0, layers: [{ id: "body", x: [-350, 350], y: [-350, 350], z: [0, height] }] };
  return { id, team: 0, zones: [LEVEL], def, pose: { x, y, z: 0, h: 0, level: LEVEL }, v: 0, steer: 0,
    mast: 0, holdUntil: 0, pinnedSince: null, carrying: false, human: false };
}
function match(model: ModelState, crews: CrewState[], windMps: number | undefined = 16.9): Match {
  const infos = crews.map(c => ({ id: c.id, team: String(c.team), machine: c.def.type }));
  const state: Record<string, any> = { eventOrdinal: 0, worksPickStamps: [], ...(windMps === undefined ? {} : { worksWindMps: windMps }) };
  return {
    state,
    modeState: createModeState("commissioning", 15, infos), scores: [0], rng: 15, seq: 0, workerResults: [],
    replay: false, last: {}, inputs: [], seed: 15, model, tick: 0, crews, mech: new Map(), log: orderedLog(state), hashes: [],
  } as unknown as Match;
}
const controls = crew("operator", -225_000, 171_000);

const stockModel = seedPick(seedWorksToys(base));
const stockMatch = match(stockModel, [controls]);
const stock = createPick(stockMatch, { windMps: () => 16.9 });
stock.action(controls, { throttle: 0, steer: 0, buttons: Button.Use, action: { elementId: "works-pick", raise: true } });
assert.equal(stock.gatesClosed, false, "stock map refuses before closing gates");
assert(stockMatch.log.at(-1)?.call?.text.includes("Stock crane spur does not reach"));

const activeMatch = match(planted, [controls]);
const pick = createPick(activeMatch, { windMps: () => 16.9 });
const route = (moving: readonly PathObstacle[]) => checkSweptPath({
  vehicle: r2Vehicle("flatbed"), start: { x: -187_000, y: spurSite.laneY, headingDeg: 180 },
  segments: [{ kind: "straight", length: 24_000 }], obstacles: [...spurDriveBodies, ...moving],
});
const before = route(pick.obstacles());
assert.equal(before.state, "clear", JSON.stringify(before).slice(0, 1_200));
pick.action(controls, { throttle: 0, steer: 0, buttons: Button.Use, action: { elementId: "works-pick", raise: true } });
assert.equal(pick.gatesClosed, true, "gates close before the hook moves");
assert.deepEqual(pick.obstacles().filter(o => o.id.startsWith("d15-road-game-gate")).map(o => o.id),
  ["d15-road-game-gate-0", "d15-road-game-gate-1"]);
const closed = route(pick.obstacles());
assert.equal(closed.state, "blocked");
assert(closed.firstContact?.obstacle.startsWith("d15-road-game-gate"));

function slot() {
  pick.advance();
  const acceptedOnce = activeMatch.log.length;
  pick.advance();
  assert.equal(activeMatch.log.length, acceptedOnce, "a duplicate host call cannot check twice in one tick");
  activeMatch.tick += 3;
}
const walker = crew("walker-mid-slew", -204_800, 150_000, 1_700, "walker");
activeMatch.crews.push(walker);
const sameTickCount = activeMatch.log.length;
slot();
const walkerVerdict = pick.state.verdict;
assert.equal(pick.angleDeg, 0, "a no-overflight refusal commits no motion prefix");
assert.equal(pick.gatesClosed, true);
assert(walkerVerdict?.kind === "turn" && "answer" in walkerVerdict && walkerVerdict.state === "blocked");
assert(walkerVerdict.answer.contacts.some(c => c.obstacleId.includes("reservation/walker-mid-slew")));
assert(activeMatch.log.at(-1)?.call?.text.startsWith("Sourced rule: no suspended load over people"));
assert.deepEqual(D15_SAFETY.noLoadOverPeople.tag, "sourced");
assert.equal(activeMatch.log.length, sameTickCount + 1);
activeMatch.crews.pop();

const mastActor = crew("raised-mast", -204_800, 150_000, 4_700, "reach");
activeMatch.crews.push(mastActor);
slot();
const physicalVerdict = pick.state.verdict;
assert.equal(pick.angleDeg, 0);
assert(physicalVerdict?.kind === "turn" && "answer" in physicalVerdict && physicalVerdict.state === "blocked");
assert(physicalVerdict.answer.contacts.some(c => c.obstacleId.includes("held/raised-mast")));
assert.equal(activeMatch.log.at(-1)?.call?.basis, "certified");
activeMatch.crews.pop();

const accepted: number[] = [];
for (let i = 0; i < 120 && pick.gatesClosed; i++) {
  const beforeAngle: number = pick.angleDeg;
  slot();
  if (pick.angleDeg !== beforeAngle) accepted.push(pick.angleDeg);
}
assert.deepEqual(accepted, [-5, -10, -15, -20, -25, -30, -35, -40, -45, -50, -55, -60, -65]);
assert.equal(pick.gatesClosed, false);
assert.equal(pick.state.phase, "landed");
assert.equal(pick.state.windSamplesMps.length, 13);
assert(pick.state.windSamplesMps.every(value => value < 17));
const event = activeMatch.log.find(entry => entry.modeEvent?.kind === "commission");
assert(event?.modeEvent?.kind === "commission");
assert.equal(event.modeEvent.item, "crane-pick");
assert.equal(event.modeEvent.basis, "certified");
assert(event.modeEvent.receipt?.startsWith("d15/15/"));
assert.deepEqual((event.modeEvent as any).safety.rules.towerWindCutoutMps.value, 17);
assert.equal((event.modeEvent as any).safety.rules.towerWindCutoutMps.tag, "sourced (secondary)");
const clearance = (pick.state.verdict as any)?.answer?.minimumClearance;
if (clearance?.lowerMm !== undefined) assert.equal(clearance.lowerMm, Math.round(clearance.lowerMm * 1e6) / 1e6);
const afterLand = route(pick.obstacles());
assert.equal(afterLand.state, "clear");

pick.action(controls, { throttle: 0, steer: 0, buttons: Button.Use, action: { elementId: "works-pick", raise: false } });
assert(pick.gatesClosed);
for (let i = 0; i < 120 && pick.gatesClosed; i++) slot();
assert.equal(pick.angleDeg, 0);
assert.equal(activeMatch.log.filter(entry => entry.modeEvent?.kind === "commission").length, 1,
  "return does not issue a second commissioning receipt");

const highWindMatch = match(planted, [crew("wind-operator", -225_000, 171_000)], 17);
const highWind = createPick(highWindMatch);
highWind.action(highWindMatch.crews[0]!, { throttle: 0, steer: 0, buttons: Button.Use,
  action: { elementId: "works-pick", raise: true } });
assert.equal(highWind.gatesClosed, false);
assert(highWindMatch.log.at(-1)?.call?.text.includes("wind cut-out: hold at 17 m/s"));
const missingWindMatch = match(planted, [crew("missing-wind", -225_000, 171_000)]);
delete missingWindMatch.state.worksWindMps;
const missingWind = createPick(missingWindMatch);
missingWind.action(missingWindMatch.crews[0]!, { throttle: 0, steer: 0, buttons: Button.Use,
  action: { elementId: "works-pick", raise: true } });
assert.equal(missingWind.gatesClosed, false, "unknown wind fails closed");

const unknownLinkMatch = match(planted, [crew("link-operator", -225_000, 171_000)]);
const unknownLink = createPick(unknownLinkMatch, { windMps: () => 10, links: () => [{ id: "d15-unknown-link" }] });
unknownLink.action(unknownLinkMatch.crews[0]!, { throttle: 0, steer: 0, buttons: Button.Use,
  action: { elementId: "works-pick", raise: true } });
unknownLink.advance();
assert.equal(unknownLink.angleDeg, 0);
assert.equal(unknownLink.state.verdict?.state, "not-proven");
assert.equal(unknownLink.gatesClosed, true);

// The controller prepares fresh native scenes on every immutable model edit.
const editMatch = match(planted, [crew("edit-operator", -225_000, 171_000)]);
const editPick = createPick(editMatch, { windMps: () => 10 });
editMatch.model = { ...editMatch.model, revision: (Number(editMatch.model.revision) + 1) as ModelState["revision"] };
editPick.onModelChange();
editPick.action(editMatch.crews[0]!, { throttle: 0, steer: 0, buttons: Button.Use,
  action: { elementId: "works-pick", raise: true } });
editPick.advance();
assert.equal(editPick.angleDeg, -5, "post-edit scene is prepared before the next tick");

const outcome = {
  status: "passed",
  stock: { roadMinMm: stockSite.roadMin, canArm: stockSite.canArm },
  authoredSpur: { lane: "lane-crane-spur", extensionZone: D15_SPUR_ZONE_ID, supportSlab: D15_SPUR_SUPPORT_ID,
    roadMinMm: spurSite.roadMin, roadMaxMm: spurSite.roadMax, laneYmm: spurSite.laneY,
    widthMm: spurSite.laneHalf * 2, lengthMm: 29_000, supportExcludedFromCollision: true },
  plant: { movingIds: [...D15_DYNAMIC_MODEL_IDS], mastId: D15_MAST_ID, modelElements: Object.keys(planted.elements).length },
  crossing: { before: before.state, closed: closed.state, closedWitness: closed.firstContact?.obstacle,
    after: afterLand.state },
  safety: { sources: D15_SAFETY, walker: walkerVerdict?.state, raisedActor: physicalVerdict?.state,
    windSamplesMps: pick.state.windSamplesMps, highWindRefused: highWind.state.phase === "idle",
    absentWindRefused: missingWind.state.phase === "idle", unknownLink: unknownLink.state.verdict?.state },
  acceptedPoseDeg: accepted,
  event: event?.modeEvent,
  modelEditPrepared: editPick.angleDeg === -5,
};
console.log(JSON.stringify(outcome, null, 2));
