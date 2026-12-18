import assert from "node:assert/strict";
import {newMatch, idle} from "../spine/match";
import {roster} from "../spine/bots";
import {Button} from "../spine/contract";
import type {WorksYardState} from "../works-yard";

const CAR_IDS = ["d13-shunter", "d13-flatcar-1", "d13-flatcar-2", "d13-flatcar-3"] as const;
const ARM_IDS = ["d13-arm-north", "d13-arm-south"] as const;
const BAY_JAMBS = [
  "works-as6-freestanding-bay-left-jamb-leaf",
  "works-as6-freestanding-bay-right-jamb-leaf",
] as const;
const BAY_ACTORS = [
  ...BAY_JAMBS,
  "works-as6-freestanding-bay-left-far-leaf",
  "works-as6-freestanding-bay-right-far-leaf",
] as const;

async function main() {
  const crews = () => roster().map(c => ({...c, human: true}));
  const game = await newMatch(5308, crews(), undefined, undefined, {map: "works"});
  const {m} = game;
  const yard = () => m.state.worksYard as WorksYardState;
  const events = () => yard().recentEvents.filter(event => typeof event.type === "string") as {type: string; basis: string; tick: number}[];
  const use = async (crewId: string, elementId: string) => {
    await game.step({[crewId]: {...idle, buttons: Button.Use, action: {elementId}}});
    await game.step({[crewId]: idle});
  };
  async function waitFor(label: string, predicate: () => boolean, maxTicks: number) {
    const start = m.tick;
    while (!predicate() && m.tick - start < maxTicks) await game.step();
    assert(predicate(), `${label} did not complete within ${maxTicks} ticks: ${JSON.stringify({
      tick: m.tick,
      rail: yard().rail,
      bridge: yard().bridge,
      bay: BAY_JAMBS.map(id => ({id, joint: m.mech.get(id), actor: yard().actors[id]})),
      bayCalls: m.log.filter(entry => /bay|door/i.test(entry.call?.text ?? "")).slice(-8).map(entry => entry.call?.text),
      events: events().slice(-8),
    })}`);
    return m.tick - start;
  }

  try {
    game.warmup();
    const [trainOperator, bayOperator, bridgeOperator] = m.crews;
    assert(trainOperator && bayOperator && bridgeOperator);
    assert.equal(m.state.options.map, "works");
    assert.deepEqual(yard().rail.angles, [90, 90]);

    // X in the Works UI sends Use/works-train. Observe the live consist move
    // through both checked arms and finish its scheduled shuttle.
    await use(trainOperator.id, "works-train");
    const trainStart = m.tick;
    const activeTicks = await waitFor("D13 train departure", () => {
      const rail = yard().rail;
      return rail.phase === "go-east" && rail.offsetMm > 0 && events().some(event => event.type === "train.depart");
    }, 1700);
    const crossingClock = m.state.crossingClock as {warn: number; proof: number; down: number; depart: number};
    const crossingTiming = {
      warningTicks: crossingClock.depart - crossingClock.warn,
      descentTicks: crossingClock.down - crossingClock.proof,
      downDwellTicks: crossingClock.depart - crossingClock.down,
    };
    assert(crossingTiming.warningTicks >= 1200,
      `D13 departure must follow at least 1,200 warning ticks: ${JSON.stringify(crossingClock)}`);
    assert.equal(crossingTiming.descentTicks, 720,
      `D13 arms must take exactly 720 ticks to descend after proof: ${JSON.stringify(crossingClock)}`);
    assert(crossingTiming.downDwellTicks >= 300,
      `D13 departure must dwell at least 300 ticks after the arms are down: ${JSON.stringify(crossingClock)}`);
    const activeRail = yard().rail;
    assert.deepEqual(activeRail.angles, [0, 0], "both D13 arms must be down while the consist crosses");
    assert.deepEqual(ARM_IDS.map(id => m.mech.get(id)?.value), [0, 0], "lowered arms must be present in the live mechanism state");
    assert(CAR_IDS.every(id => yard().actors[id]?.kind === "rail-toy"), "the active consist must publish all four live car actors");
    assert(CAR_IDS.every(id => Number.isFinite(m.mech.get(id)?.value)), "all four consist cars must share live movement state");

    const crossingTicks = await waitFor("D13 shuttle completion and arm return", () =>
      events().some(event => event.type === "train.clear" && event.tick >= trainStart) &&
      events().some(event => event.type === "crossing.up" && event.tick >= trainStart) &&
      yard().rail.phase === "idle", 2500);
    const completedRail = yard().rail;
    assert.equal(completedRail.offsetMm, 0, "the shuttle must return to its home siding offset");
    assert.deepEqual(completedRail.angles, [90, 90]);
    assert.deepEqual(ARM_IDS.map(id => m.mech.get(id)?.value), [90, 90], "both D13 arms must finish raised");
    assert.deepEqual(events().filter(event => ["crossing.down", "train.depart", "train.clear", "crossing.up"].includes(event.type))
      .map(event => event.type), ["crossing.down", "train.depart", "train.clear", "crossing.up"]);

    // O and H from the UI operate the folding bay and lift bridge through the
    // same per-tick Use actions used during a match.
    const closedBay = yard().actors;
    assert(BAY_ACTORS.every(id => closedBay[id]?.kind === "bay-leaf"), "the model must publish all four bay leaves");
    await game.step({
      [bayOperator.id]: {...idle, buttons: Button.Use, action: {elementId: "works-bay"}},
      [bridgeOperator.id]: {...idle, buttons: Button.Use, action: {elementId: "d10-bridge-leaf"}},
    });
    await game.step({[bayOperator.id]: idle, [bridgeOperator.id]: idle});
    // At the 20 Hz rig ceiling, the two doors and bridge need about 528 match
    // ticks for 176 checked 0.5-degree door moves; leave a small scheduling margin.
    const equipmentTicks = await waitFor("bay opening and bridge raise", () =>
      BAY_JAMBS.every(id => m.mech.get(id)?.value === 88 && m.mech.get(id)?.target === 88) &&
      yard().bridge.angleDeg === 90 && yard().bridge.targetDeg === 90, 600);
    const openBay = yard().actors;
    assert(BAY_ACTORS.some(id => {
      const before = closedBay[id], after = openBay[id];
      return !!before && !!after && (before.x !== after.x || before.y !== after.y || before.h !== after.h);
    }), "opening the bay must move at least one published leaf pose");
    assert.equal(yard().bridge.angleDeg, 90);
    assert.equal(yard().actors["d10-bridge-leaf"]?.tiltDeg, 90, "raised bridge pose must be published to the live scene");

    await use(bridgeOperator.id, "d10-bridge-leaf");
    const bridgeReturnTicks = await waitFor("bridge return", () => yard().bridge.angleDeg === 0 && yard().bridge.targetDeg === 0, 300);
    assert.equal(yard().actors["d10-bridge-leaf"]?.tiltDeg, 0, "returned bridge pose must be published to the live scene");
    assert(m.log.some(entry => entry.call?.basis === "certified" && /Bridge follows proved step/.test(entry.call.text)),
      "the bridge movement must include a certified step receipt");

    console.log(JSON.stringify({
      status: "passed",
      map: yard().mapId,
      D13: {
        activeTicks,
        completionTicks: crossingTicks,
        crossingTiming,
        phases: events().filter(event => ["crossing.down", "train.depart", "train.clear", "crossing.up"].includes(event.type)),
        activeRail,
        completedRail,
        armValuesDuringTransit: [0, 0],
        armValuesAfterReturn: ARM_IDS.map(id => m.mech.get(id)?.value),
        liveCars: CAR_IDS.map(id => ({id, value: m.mech.get(id)?.value, actor: yard().actors[id]})),
      },
      bay: {equipmentTicks, leaves: BAY_JAMBS.map(id => m.mech.get(id)), actors: BAY_ACTORS.map(id => openBay[id])},
      bridge: {raiseAngleDeg: 90, returnTicks: bridgeReturnTicks, returnedAngleDeg: yard().bridge.angleDeg},
    }, null, 2));
  } finally {
    game.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
