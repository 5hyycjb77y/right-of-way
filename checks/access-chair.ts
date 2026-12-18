import assert from "node:assert/strict";
import { districtTrips } from "../works/routes";
import { Button, type CrewState } from "../spine/contract";
import { chair } from "../chair";
import { walker } from "../garage";
import { modelPointToPaper } from "../mech/overwatch";
import { modeResult } from "../mode-host";
import { newMatch, idle, type MatchOptions } from "../spine/match";
import { startingGrid } from "../seats";
import { planWorksRoute } from "../spine/works-navigation";
import { crewLooks } from "../crew-state";
import { DEFAULT_SPEC } from "../avatar/spec";

type SeatKind = "walker" | "chair";
const STARTS = {
  works: [
    { x: -13000, y: 232000, z: 0, h: 0, level: "works-yard" },
    { x: 13000, y: 232000, z: 0, h: 180, level: "works-yard" },
  ],
  crossdock: [
    { x: 9000, y: 4400, z: 0, h: 0, level: "yard" },
    { x: -25000, y: -24000, z: 0, h: 180, level: "yard" },
  ],
} as const;

function pair(types: readonly [string, string], map: "works" | "crossdock") {
  const grid = startingGrid([...types], map);
  const crews = grid.ids.map(id => grid.crews.find(c => c.id === id)!);
  crews.forEach((crew, index) => {
    crew.human = true;
    crew.pose = { ...STARTS[map][index]! };
    crew.zones = [crew.pose.level];
    crew.v = 0;
    crew.steer = 0;
    crew.holdUntil = 0;
    crew.pinnedSince = null;
    crew.carrying = false;
    crew.mast = crew.def.mast?.loweredTop ?? 0;
  });
  return { crews, ids: grid.ids };
}

function rankedOptions(grid: {crews: CrewState[]; ids: string[]}, options: MatchOptions): MatchOptions {
  const selected = grid.ids[0] ?? grid.crews[0]!.id;
  return {...options, bodyMode: "ranked", crewLooks: crewLooks(grid.crews, DEFAULT_SPEC, selected)};
}

function roundedPose(crew: CrewState) {
  return { x: Number(crew.pose.x.toFixed(6)), y: Number(crew.pose.y.toFixed(6)), z: crew.pose.z,
    h: Number(crew.pose.h.toFixed(6)), level: crew.pose.level, v: Number(crew.v.toFixed(6)) };
}

async function yardTagParity(type: SeatKind) {
  const grid = pair([type, "flatbed"], "works");
  const game = await newMatch(5308, grid.crews, undefined, undefined,
    rankedOptions(grid, { map: "works", mode: "yard-tag", variant: "classic", customGrid: true }));
  try {
    game.warmup();
    const { m } = game;
    const subject = m.crews[0]!;
    const target = m.crews[1]!;
    const host = m.modeState as unknown as { mode: string; state: { seekers: string[]; points: Record<string, number> } };
    assert.equal(host.mode, "yard-tag");
    assert(host.state.seekers.includes(subject.id), `${type} seat must be the declared Yard Tag surveyor`);
    assert.equal(subject.def.cab, type === "chair" ? 1280 : 1650, `${type} must use its ranked seated/walker sightline`);
    assert.equal(subject.def.maxSpeed, walker.maxSpeed, `${type} must use the ranked walker-matched movement speed`);

    // Seed the published ten-tag boundary; the final tag below still goes
    // through a real input, sight test, host event and reducer.
    const mutableHost = m.modeState as any;
    m.modeState = { ...mutableHost, state: { ...mutableHost.state,
      points: { ...mutableHost.state.points, [String(subject.team)]: 9 } } };
    const heading = subject.pose.h * Math.PI / 180;
    const eye = { x: subject.pose.x + Math.cos(heading) * subject.def.cabX,
      y: subject.pose.y + Math.sin(heading) * subject.def.cabX };
    const dx = target.pose.x - eye.x, dy = target.pose.y - eye.y, distance = Math.hypot(dx, dy);
    const aimYaw = Math.atan2(dy, dx) * 180 / Math.PI - subject.pose.h;
    const aimPitch = Math.atan2(1400 - subject.pose.z - subject.def.cab, distance) * 180 / Math.PI;
    await game.step({ [subject.id]: { ...idle, buttons: Button.Laser, aimYaw, aimPitch } });
    const shotEntry = [...m.log].reverse().find(row => row.crew === subject.id && row.shot);
    const shot = shotEntry?.shot;
    const tag = [...m.log].reverse().find(row => row.modeEvent?.kind === "tag" && row.modeEvent.by === subject.id)?.modeEvent;
    const win = modeResult(m);
    assert(shot?.tagged, `${type} laser must hit the matched runner: ${JSON.stringify(shot)}`);
    assert.equal(shot.hit, target.id);
    assert.equal(shotEntry?.call?.basis, "game-rule");
    assert(tag && tag.kind === "tag");
    assert.equal(tag.basis, "game rule");
    assert.equal(tag.method, "laser");
    assert.equal(m.scores[subject.team], 10);
    assert.deepEqual(win, { over: true, winner: String(subject.team), reason: "ten accepted tags" });

    const paper = modelPointToPaper(m.model, m.state.plan, { x: 190000, y: 10000 });
    await game.step({ [subject.id]: { ...idle, buttons: Button.Ping, action: { paper } } });
    const ping = m.state.pings.find((item: any) => item.author === subject.id);
    assert(ping, `${type} Ping must create the same sheet-markup callout`);

    await game.step({ [subject.id]: { ...idle, buttons: Button.Use,
      action: { elementId: "works-bay", open: true } } });
    const useCall = [...m.log].reverse().find(row => row.crew === subject.id && row.call?.text === "Works bay doors requested open")?.call;
    const bayTargets = [...m.mech.entries()].filter(([id]) => id.startsWith("works-as6-freestanding-bay") && id.includes("jamb"))
      .map(([id, state]) => ({ id, target: state.target }));
    assert(useCall && bayTargets.length > 0 && bayTargets.every(row => row.target === 88),
      `${type} Use must request the same live bay action: ${JSON.stringify({ useCall, bayTargets })}`);

    await game.step({ [subject.id]: { ...idle, buttons: Button.Mast, action: { raise: true } } });
    const mastCall = [...m.log].reverse().find(row => row.crew === subject.id && row.call?.text === "No moving mast on this rig")?.call;
    await game.step({ [subject.id]: { ...idle, buttons: Button.Foam } });
    const foamCall = [...m.log].reverse().find(row => row.crew === subject.id && row.call?.text === "Foam is available at Crossdock")?.call;
    const beforeWalk = roundedPose(subject);
    const beforeWalkCalls = m.log.length;
    await game.step({ [subject.id]: { ...idle, buttons: Button.Walk } });
    const afterWalk = roundedPose(subject);
    const walkCalls = m.log.slice(beforeWalkCalls).filter(row => row.crew === subject.id && row.call);
    assert(mastCall && foamCall);
    assert.deepEqual(afterWalk, beforeWalk, "Works Walk without a Works toy target is inert for both foot seats");
    assert.equal(walkCalls.length, 0);

    // Same accepted movement inputs are run through the live v4 referee.
    const movementStart = roundedPose(subject);
    for (let i = 0; i < 60; i++) await game.step({ [subject.id]: { ...idle, throttle: 1 } });
    for (let i = 0; i < 20; i++) await game.step({ [subject.id]: { ...idle, throttle: 1, steer: 0.5 } });
    const movementEnd = roundedPose(subject);
    const movementCalls = m.log.filter(row => row.crew === subject.id && row.call &&
      /^(Blocked|Not proven|60 mm buffer)/.test(row.call.text)).map(row => row.call!.text);

    return {
      seat: type,
      crewId: subject.id,
      targetId: target.id,
      bodyMode: m.state.options.bodyMode,
      appearanceHash: m.state.options.crewLooks?.[subject.id]?.hash ?? null,
      cabMm: subject.def.cab,
      speedMmPerSecond: subject.def.maxSpeed,
      accelMmPerSecondSquared: subject.def.accel,
      layerIds: subject.def.layers.map(layer => layer.id),
      aimPitchDeg: aimPitch,
      laser: { tagged: shot.tagged, hit: shot.hit, transmission: shot.transmission,
        shotBasis: shotEntry?.call?.basis, event: tag, score: m.scores[subject.team], result: win },
      verbs: {
        drive: { inputAccepted: movementEnd.x !== movementStart.x || movementEnd.y !== movementStart.y || movementEnd.h !== movementStart.h,
          start: movementStart, end: movementEnd, blockedCalls: movementCalls },
        ping: { created: true, markupId: (ping as any).markupId },
        use: { call: useCall.text, doorTargets: bayTargets },
        mast: { call: mastCall.text },
        foam: { call: foamCall.text },
        walkOnWorks: { poseUnchanged: true, extraCalls: walkCalls.length },
      },
    };
  } finally {
    game.close();
  }
}

async function beaconCarryParity(type: SeatKind) {
  const grid = pair([type, "flatbed"], "works");
  const game = await newMatch(5308, grid.crews, undefined, undefined,
    rankedOptions(grid, { map: "works", mode: "capture-the-beacon", customGrid: true }));
  try {
    game.warmup();
    const { m } = game;
    const subject = m.crews[0]!;
    const control = m.crews[1]!;
    const board = (m.state.worksMap as any).board;
    const pickup = board.pickup as { x: number; y: number; r: number };
    const home = board.pads[String(control.team)] as { x: number; y: number; half: number };
    const info = (m.modeState as any).state.crews.find((row: any) => row.id === subject.id);
    const at = (crew: CrewState, x: number, y: number) => {
      crew.pose = { ...crew.pose, x, y, z: 0, h: 0, level: "works-yard" };
      crew.zones = [crew.pose.level]; crew.v = 0; crew.holdUntil = 0; crew.carrying = false;
    };

    at(subject, pickup.x, pickup.y);
    for (let i = 0; i < 45; i++) await game.step();
    const subjectCarrierAfterHold = (m.modeState as any).state.token.carrier;
    const subjectDwellAfterHold = (m.modeState as any).state.token.dwell[subject.id] ?? null;
    assert.notEqual(subjectCarrierAfterHold, subject.id, `${type} must not be silently recorded as carrying if its Beacon roster role is walker`);
    assert.equal(subject.carrying, false);

    // A control machine follows the same automatic pickup, pad delivery and
    // three-delivery win path in this real match. Positions are explicit
    // fixtures so this check isolates game adjudication from route travel.
    at(control, pickup.x, pickup.y);
    const pickupTicks: number[] = [];
    async function waitForControlPickup() {
      const start = m.tick;
      while ((m.modeState as any).state.token.carrier !== control.id && m.tick - start < 50) {
        await game.step();
      }
      assert.equal((m.modeState as any).state.token.carrier, control.id, "flatbed control must pick the Beacon after the 42-tick dwell");
      pickupTicks.push(m.tick - start);
    }
    await waitForControlPickup();
    const deliveryScores: number[] = [];
    for (let delivery = 1; delivery <= 3; delivery++) {
      at(control, home.x, home.y);
      await game.step();
      deliveryScores.push(m.scores[control.team]!);
      if (delivery < 3) {
        at(control, pickup.x, pickup.y);
        await waitForControlPickup();
      }
    }
    const result = modeResult(m);
    assert.deepEqual(deliveryScores, [1, 2, 3]);
    assert.deepEqual(result, { over: true, winner: String(control.team), reason: "three Beacon deliveries" });
    return {
      seat: type,
      subjectId: subject.id,
      bodyMode: m.state.options.bodyMode,
      appearanceHash: m.state.options.crewLooks?.[subject.id]?.hash ?? null,
      subjectBeaconMachine: info.machine,
      chairWasMappedToWalker: type === "chair" && info.machine === "walker",
      stationaryAtPickupTicks: 45,
      subjectCarrierAfterHold,
      subjectDwellAfterHold,
      subjectCanCarry: subjectCarrierAfterHold === subject.id,
      control: { machine: control.def.type, pickupDwellTicks: pickupTicks, deliveryScores, result },
    };
  } finally {
    game.close();
  }
}

async function liveWorksRoutes() {
  const grid = pair(["chair", "walker"], "works");
  const game = await newMatch(5308, grid.crews, undefined, undefined,
    rankedOptions(grid, { map: "works", mode: "capture-the-beacon", customGrid: true }));
  try {
    game.warmup();
    const { m } = game;
    const chairCrew = m.crews.find(c => c.def.type === chair.type)!;
    const walkerCrew = m.crews.find(c => c.def.type === walker.type)!;
    for (const [index, crew] of [chairCrew, walkerCrew].entries()) {
      crew.pose = { ...crew.pose, x: -1000000 - index * 50000, y: -1000000, z: 0, h: 0, level: "works-yard" };
      crew.zones = [crew.pose.level]; crew.v = 0;
    }
    const walkerObstacles = game.obstaclesFor(walkerCrew);
    const chairObstacles = game.obstaclesFor(chairCrew);
    const tripSet = districtTrips(true);
    const trips: Record<string, unknown>[] = [];
    for (const trip of tripSet.trips) for (const reverse of [false, true]) {
      const path = reverse ? [...trip.pathM].reverse() : trip.pathM;
      const from = reverse ? trip.to : trip.from, to = reverse ? trip.from : trip.to;
      const start = { x: path[0]![0]! * 1000, y: path[0]![1]! * 1000 };
      const dest = { x: path.at(-1)![0]! * 1000, y: path.at(-1)![1]! * 1000 };
      const walkerRoute = planWorksRoute(start, dest, walkerCrew.def, { z: 0 }, walkerObstacles);
      const chairRoute = planWorksRoute(start, dest, chairCrew.def, { z: 0 }, chairObstacles);
      trips.push({ from, to, walker: { reachable: walkerRoute.reachable, distanceMm: walkerRoute.distanceMm, lanes: walkerRoute.lanes },
        chair: { reachable: chairRoute.reachable, distanceMm: chairRoute.distanceMm, lanes: chairRoute.lanes },
        sameAvailability: walkerRoute.reachable === chairRoute.reachable,
        sameLanePlan: JSON.stringify(walkerRoute.lanes) === JSON.stringify(chairRoute.lanes),
        chairDistanceDeltaMm: chairRoute.distanceMm - walkerRoute.distanceMm,
        ...(walkerRoute.reason ? { walkerReason: walkerRoute.reason } : {}),
        ...(chairRoute.reason ? { chairReason: chairRoute.reason } : {}) });
    }
    const routeGaps = trips.filter(row => !(row as any).sameAvailability);
    const lanePlanDifferences = trips.filter(row => !(row as any).sameLanePlan);
    const chairUnreachable = trips.filter(row => !(row as any).chair.reachable);
    return {
      map: m.state.options.map,
      routeSource: "planWorksRoute for actual newMatch crews, using game.obstaclesFor snapshots; bridge begins down",
      bridge: game.yard?.state.bridge,
      gatePairs: tripSet.trips.length,
      directedRoutes: trips.length,
      walkerReachable: trips.filter(row => (row as any).walker.reachable).length,
      chairReachable: trips.filter(row => (row as any).chair.reachable).length,
      availabilityGaps: routeGaps,
      lanePlanDifferences,
      chairUnreachable,
      trips,
      priorStaticAudit: "results/works-chair.json checks the 84 directed gate sweeps in both bridge states, plus the Forge TIN ramp and live lift fit/approaches.",
    };
  } finally {
    game.close();
  }
}

async function crossdockStairs() {
  const grid = pair(["walker", "flatbed"], "crossdock");
  const game = await newMatch(5308, grid.crews, undefined, undefined,
    rankedOptions(grid, { map: "crossdock", customGrid: true }));
  let walkerResult: Record<string, unknown>;
  try {
    const walkerCrew = game.m.crews[0]!;
    const start = roundedPose(walkerCrew);
    await game.step({ [walkerCrew.id]: { ...idle, buttons: Button.Walk } });
    walkerResult = { start, end: roundedPose(walkerCrew), calls: game.m.log.filter(row => row.crew === walkerCrew.id && row.call)
      .map(row => row.call!.text) };
  } finally {
    game.close();
  }

  const chairGrid = pair(["chair", "flatbed"], "works");
  let chairRefusal: string | null = null;
  try {
    const rejected = await newMatch(5308, chairGrid.crews, undefined, undefined,
      rankedOptions(chairGrid, { map: "crossdock", customGrid: true }));
    rejected.close();
  } catch (error) {
    chairRefusal = error instanceof Error ? error.message : String(error);
  }
  return { walkerCrossdockStairs: walkerResult, chairCrossdockRefusal: chairRefusal };
}

async function main() {
  const walkerTag = await yardTagParity("walker");
  const chairTag = await yardTagParity("chair");
  const walkerBeacon = await beaconCarryParity("walker");
  const chairBeacon = await beaconCarryParity("chair");
  const routes = await liveWorksRoutes();
  const stairs = await crossdockStairs();

  const commonActions = (row: any) => ({
    drive: { inputAccepted: row.verbs.drive.inputAccepted, speedMmPerSecond: row.speedMmPerSecond,
      accelMmPerSecondSquared: row.accelMmPerSecondSquared },
    ping: row.verbs.ping.created,
    use: { call: row.verbs.use.call, doorTargets: row.verbs.use.doorTargets.map((target: any) => target.target) },
    mast: row.verbs.mast.call,
    foam: row.verbs.foam.call,
    walkOnWorks: row.verbs.walkOnWorks,
  });
  const equalWorksVerbs = JSON.stringify(commonActions(walkerTag)) === JSON.stringify(commonActions(chairTag));
  const sameYardTagAdjudication = JSON.stringify(walkerTag.laser) === JSON.stringify(chairTag.laser);
  const beaconCarry = { walker: walkerBeacon.subjectCanCarry, chair: chairBeacon.subjectCanCarry,
    sameChairAndWalker: walkerBeacon.subjectCanCarry === chairBeacon.subjectCanCarry,
    bothFootSeatsExcluded: !walkerBeacon.subjectCanCarry && !chairBeacon.subjectCanCarry,
    gapToVehicleRole: !chairBeacon.subjectCanCarry };
  const routeAvailabilityParity = (routes.availabilityGaps as unknown[]).length === 0;
  const routePlanParity = routeAvailabilityParity && (routes.lanePlanDifferences as unknown[]).length === 0;
  const sameBeaconWinConditions = JSON.stringify(walkerBeacon.control) === JSON.stringify(chairBeacon.control);

  assert.equal(walkerTag.bodyMode, "ranked", "walker parity run must use ranked body binding");
  assert.equal(chairTag.bodyMode, "ranked", "chair parity run must use ranked body binding");
  assert.match(walkerTag.appearanceHash, /^rw1-[a-f0-9]{16}$/, "walker run must bind a validated crew look");
  assert.match(chairTag.appearanceHash, /^rw1-[a-f0-9]{16}$/, "chair run must bind a validated crew look");
  assert(equalWorksVerbs, "the matched Works controls must produce identical chair/walker results: "+JSON.stringify({walker:commonActions(walkerTag),chair:commonActions(chairTag)}));
  assert(sameYardTagAdjudication, "the matched Yard Tag shot, event, score and win outcome must be identical");
  assert.equal(stairs.chairCrossdockRefusal, "Select The Works for this shift.");
  assert((stairs.walkerCrossdockStairs as any).end.level === "dock",
    "the walker must demonstrate the Crossdock stair verb before it is recorded as a chair parity gap");

  process.stdout.write(JSON.stringify({
    status: "diagnostic_complete",
    fixture: "v4 actual newMatch instances; chair/walker runs use matched roster IDs, positions, map, mode and inputs",
    rankedAppearance: {bodyMode: "ranked", walkerHash: walkerTag.appearanceHash, chairHash: chairTag.appearanceHash,
      binding: "crewLooks(DEFAULT_SPEC) is passed into newMatch and verified by bindCrew before the match starts"},
    parity: {
      worksVerbsEqual: equalWorksVerbs,
      yardTagAdjudicationEqual: sameYardTagAdjudication,
      worksRouteAvailabilityEqual: routeAvailabilityParity,
      worksRoutePlanEqual: routePlanParity,
      walkerAndChairBeaconCarryEqual: beaconCarry.sameChairAndWalker,
      bothFootSeatsExcludedFromBeacon: beaconCarry.bothFootSeatsExcluded,
      sameBeaconWinConditions: sameBeaconWinConditions,
    },
    yardTag: { walker: walkerTag, chair: chairTag },
    beaconCarryAndWin: { walker: walkerBeacon, chair: chairBeacon },
    worksRoutes: routes,
    crossdockAccess: stairs,
    assessment: [
      { point: "verbs", result: equalWorksVerbs ? "same in the tested Works input contract" : "different",
        gap: null },
      { point: "adjudication", result: sameYardTagAdjudication ? "same matched laser-to-tag adjudication and ten-tag win" : "different",
        gap: null },
      { point: "routes", result: routePlanParity ? "same availability and lane plans across the live Works gate routes" :
        routeAvailabilityParity ? "same reachability, with lane-plan differences recorded" : "one or more live Works gate routes differ in reachability",
        gap: routePlanParity ? null : "see worksRoutes.availabilityGaps, lanePlanDifferences and trips for each directed pair" },
      { point: "carry", result: beaconCarry.sameChairAndWalker ? "chair and walker have the same Beacon carry eligibility" : "different",
        gap: beaconCarry.bothFootSeatsExcluded ? "both foot seats are excluded from Beacon pickup; they match each other but neither can carry like an eligible vehicle role" : null },
      { point: "win conditions", result: sameBeaconWinConditions ? "same Yard Tag and Beacon reducer outcomes in the matched fixtures" : "different",
        gap: beaconCarry.bothFootSeatsExcluded ? "the Beacon objective is inaccessible to both the walker and chair because neither can pick up the token" : null },
      { point: "Crossdock stairs", result: (stairs.walkerCrossdockStairs as any).end.level === "dock"
        ? "walker uses Button.Walk to reach the dock stair landing; chair is rejected by the Works-only map guard" : "walker stair movement was not demonstrated",
        gap: stairs.chairCrossdockRefusal },
    ],
    limitations: [
      "The Beacon check uses real newMatch frame and delivery adjudication but teleports the control flatbed between pickup and home as an explicit fixture; it does not claim a driven chair-to-pad route.",
      "The new live route planner comparison covers all 42 directed gate trips with the bridge down. The Works-chair audit checks exact avatar-layer swept paths on all 84 directions in both bridge states and separately reports the 760 × 1,220 mm conservative-clearance sensitivity, plus the actual Forge ramp TIN and lift endpoints.",
      "The Yard Tag winning boundary starts from a seeded score of nine, then the final accepted laser comes from the actual player input and mode reducer.",
    ],
  }, null, 2) + "\n");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
