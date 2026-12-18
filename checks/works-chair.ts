import assert from "node:assert/strict";
import {checkSweptPath, type PathObstacle, type PathSegment, type Vehicle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type {Match} from "../works/spine/contract";
import {chair, CHAIR_CLEAR_FLOOR_FOOTPRINT_MM, CHAIR_CLEAR_FLOOR_LAYERS, CHAIR_CLEAR_FLOOR_MM, CHAIR_FOOTPRINT_MM, CHAIR_GEOMETRY_SOURCES, CHAIR_LAYERS, CHAIR_OCCUPIED_95TH_MM, CHAIR_SOURCE_LAYERS, CHAIR_SOURCE_MM} from "../chair";
import {walker} from "../garage";
import {ScissorLift, scissorFit, seedScissor} from "../works/mech/toys/scissor";
import {readBox} from "../works/mech/toys/solids";
import {buildWorks} from "../works/world";
import {modelObstacleSnapshot} from "../works/drive";
import {districtTrips} from "../works/routes";
import {buildStepFreeAccess} from "../works/access";
import {CHAIR_STEP_UP_MAX_MM, CHAIR_STOP_AT_MM, evaluateChairStepUp} from "../threshold";
import {shiftMm} from "../works/layout";
import site from "../works/works-map.v3.json";

const failures: string[] = [];
const check = (ok: boolean, message: string) => { if (!ok) failures.push(message); };
const conservativeClearanceChair = {...chair, layers: CHAIR_CLEAR_FLOOR_LAYERS} as Vehicle;
const world = buildWorks();
const [forgeShiftXMm, forgeShiftYmm] = shiftMm("zone-forge");
const [craneShiftXMm, craneShiftYmm] = shiftMm("zone-crane-yard");
const snapshot = modelObstacleSnapshot(world.model);
const routeSupportSlabs = new Set([
  "forge-ramp-mid-landing", "forge-ramp-top-landing", "forge-gallery-walkway", "pulpit-floor", "shed-loft",
]);
const mechanismParts = new Set(["d10-scissor-platform", "d10-scissor-gate-yard", "d10-scissor-gate-mezz"]);
const baseObstacles = snapshot.obstacles.filter(o => {
  const sourceId = o.id.split("#")[0]!;
  return !routeSupportSlabs.has(sourceId) && !mechanismParts.has(sourceId);
});

// The same 505 mm-radius rounded route is evaluated with each mover. This is
// within the chair's steering envelope and clears its 430 mm caster centre
// plus half caster diameter, while swept-path rotates the full hull at turns.
const TURN_RADIUS_MM = CHAIR_SOURCE_MM.casterX + CHAIR_SOURCE_MM.casterDiameter / 2;
check(chair.maxSpeed === walker.maxSpeed, `chair speed ${chair.maxSpeed} must equal walker speed ${walker.maxSpeed}`);
check(chair.cab === 1280, `chair cab ${chair.cab} must use the 1,280 mm seated standard`);
check(CHAIR_LAYERS === CHAIR_SOURCE_LAYERS && CHAIR_LAYERS.length === 6,
  "live chair movement must use the supplied six exact avatar/wheelchair.ts layers");
check(CHAIR_FOOTPRINT_MM.width === 680 && CHAIR_FOOTPRINT_MM.length === 1025,
  "live chair movement must use the avatar's exact 680 × 1,025 mm occupied bounds");
check(CHAIR_FOOTPRINT_MM.x[1] - CHAIR_FOOTPRINT_MM.x[0] === CHAIR_FOOTPRINT_MM.length &&
  CHAIR_FOOTPRINT_MM.y[1] - CHAIR_FOOTPRINT_MM.y[0] === CHAIR_FOOTPRINT_MM.width,
  "live chair bounds must match the supplied avatar layers");
check(CHAIR_CLEAR_FLOOR_MM.width >= CHAIR_OCCUPIED_95TH_MM.width && CHAIR_CLEAR_FLOOR_MM.length >= CHAIR_OCCUPIED_95TH_MM.length,
  "the separate conservative clear-floor rectangle must contain the cited 95th-percentile occupied dimensions");
check(CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.width === CHAIR_CLEAR_FLOOR_MM.width &&
  CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.length === CHAIR_CLEAR_FLOOR_MM.length && CHAIR_CLEAR_FLOOR_LAYERS.length === 7,
  "the former 760 × 1,220 mm envelope must remain a separate conservative clearance test");
const threshold13 = evaluateChairStepUp(CHAIR_STEP_UP_MAX_MM);
const threshold15 = evaluateChairStepUp(CHAIR_STOP_AT_MM);
check(CHAIR_STEP_UP_MAX_MM === 13 && threshold13.action === "step", "chair must pass the 13 mm step-up boundary");
check(CHAIR_STOP_AT_MM === 15 && threshold15.action === "stop", "chair must refuse the mandatory 15 mm threshold");
function continuousPath(pathM: readonly (readonly number[])[]) {
  const legs = pathM.slice(1).map((target, i) => {
    const origin = pathM[i]!;
    const dx = target[0]! - origin[0]!;
    const dy = target[1]! - origin[1]!;
    return {dx, dy, length: Math.hypot(dx, dy) * 1000, angle: Math.atan2(dy, dx) * 180 / Math.PI};
  });
  assert(legs.length > 0, "gate route must have at least one leg");
  const turns = legs.map((leg, i) => {
    if (!i) return 0;
    const previous = legs[i - 1]!;
    assert.ok(previous.dx * leg.dx + previous.dy * leg.dy >= 0, "gate route contains an unsupported U-turn");
    return Math.sign(previous.dx * leg.dy - previous.dy * leg.dx);
  });
  const segments: PathSegment[] = [];
  for (const [i, leg] of legs.entries()) {
    if (turns[i]) segments.push({kind: "arc", side: turns[i]! > 0 ? "left" : "right", radius: TURN_RADIUS_MM, deg: 90});
    const length = leg.length - (turns[i] ? TURN_RADIUS_MM : 0) - (turns[i + 1] ? TURN_RADIUS_MM : 0);
    assert.ok(length > 0, `gate route leg ${i} is too short for the chair's rounded turn`);
    segments.push({kind: "straight", length});
  }
  return {
    start: {x: pathM[0]![0]! * 1000, y: pathM[0]![1]! * 1000, headingDeg: legs[0]!.angle},
    segments,
    turns: turns.filter(Boolean).length,
  };
}

const routeResults: Record<string, unknown>[] = [];
for (const bridgeDown of [true, false]) {
  const tripSet = districtTrips(bridgeDown);
  check(tripSet.trips.length === 21, `bridge ${bridgeDown ? "down" : "up"} must publish all 21 unordered gate pairs`);
  for (const trip of tripSet.trips) {
    for (const reverse of [false, true]) {
      const pathM = reverse ? [...trip.pathM].reverse() : trip.pathM;
      const path = continuousPath(pathM);
      const audit = (vehicle: Vehicle) => {
        const result = checkSweptPath({...path, vehicle, obstacles: snapshot.obstacles});
        return {
          state: result.state,
          firstContact: result.firstContact?.obstacle ?? null,
          contactAtMm: result.firstContact?.at ?? null,
        };
      };
      const walkerResult = audit(walker);
      const chairResult = audit(chair);
      const clearFloorResult = audit(conservativeClearanceChair);
      const from = reverse ? trip.to : trip.from;
      const to = reverse ? trip.from : trip.to;
      const record = {
        bridgeDown,
        from,
        to,
        lengthM: trip.lengthM,
        lanes: reverse ? [...trip.route].reverse() : trip.route,
        turns: path.turns,
        turnRadiusMm: TURN_RADIUS_MM,
        walker: walkerResult,
        chair: chairResult,
        conservativeClearFloor: clearFloorResult,
        equivalent: walkerResult.state === chairResult.state,
        conservativeClearanceEquivalent: walkerResult.state === clearFloorResult.state,
        chairBreakReason: walkerResult.state !== chairResult.state
          ? `The exact 680 × 1,025 mm avatar chair is ${chairResult.state} on the walker-clear route; first contact ${chairResult.firstContact ?? "none"}.`
          : walkerResult.state !== "clear" ? `The source walker route itself is ${walkerResult.state}.` : null,
      };
      routeResults.push(record);
      check(walkerResult.state === "clear", `${from} → ${to} (${bridgeDown ? "bridge down" : "bridge up"}): walker route blocked by ${walkerResult.firstContact}`);
      check(chairResult.state === walkerResult.state, `${from} → ${to} (${bridgeDown ? "bridge down" : "bridge up"}): chair ${chairResult.state} differs from walker ${walkerResult.state}; contact ${chairResult.firstContact}`);
    }
  }
}
check(routeResults.length === 84, `expected 84 directed gate routes across both bridge states, got ${routeResults.length}`);
const conservativeClearanceRouteGaps = routeResults.filter(row => !(row as {conservativeClearanceEquivalent: boolean}).conservativeClearanceEquivalent);
check(conservativeClearanceRouteGaps.length === 0,
  `separate 760 × 1,220 mm conservative clearance test found ${conservativeClearanceRouteGaps.length} route gaps`);
const expectedPairKeys = Object.keys(site.gatesM).flatMap((from, i, gates) => gates.slice(i + 1).map(to => [from, to].sort().join("|"))).sort();
for (const bridgeDown of [true, false]) {
  const actualPairRows = routeResults.filter(r => (r as {bridgeDown: boolean}).bridgeDown === bridgeDown)
    .map(r => {
      const row = r as {from: string; to: string};
      return [row.from, row.to].sort().join("|");
    });
  const actualPairKeys = [...new Set(actualPairRows)].sort();
  check(JSON.stringify(actualPairKeys) === JSON.stringify(expectedPairKeys) && actualPairRows.length === expectedPairKeys.length * 2 &&
    expectedPairKeys.every(key => actualPairRows.filter(actual => actual === key).length === 2),
    `bridge ${bridgeDown ? "down" : "up"} route set must cover every gate pair in both directions`);
}

function routeStraight(
  vehicle: Vehicle,
  xMm: number,
  startYmm: number,
  endYmm: number,
  heightAtMm: (yMm: number) => number,
  obstacles: readonly PathObstacle[],
  stepMm = 250,
) {
  let yMm = startYmm, steps = 0;
  const contacts: {step: number; state: string; obstacle: string | null; atMm: unknown}[] = [];
  while (yMm < endYmm) {
    const amount = Math.min(stepMm, endYmm - yMm);
    const footMm = heightAtMm(yMm);
    const shifted = obstacles.map(o => ({...o, z: [o.z[0] - footMm, o.z[1] - footMm] as const}));
    const result = checkSweptPath({
      vehicle,
      start: {x: xMm, y: yMm, headingDeg: 90},
      segments: [{kind: "straight", length: amount}],
      obstacles: shifted,
    });
    if (result.state !== "clear") {
      contacts.push({step: steps, state: result.state, obstacle: result.firstContact?.obstacle ?? null, atMm: result.firstContact?.at ?? null});
      break;
    }
    yMm += amount;
    steps++;
  }
  return {state: yMm === endYmm ? "clear" as const : "blocked" as const, startYmm, endYmm, finalYmm: yMm, steps, stepMm, contacts};
}

const access = buildStepFreeAccess();
const rampElement = Object.values(world.model.elements).find(e => {
  const native = e as unknown as {kind?: string; name?: string};
  return native.kind === "civil.grading_surface" && native.name === "ForgeStepFreeRamp";
});
const rampTin = (rampElement as unknown as {points?: readonly {easting: number; northing: number; elevation: number}[]})?.points ?? [];
const rows = new Map<number, number[]>();
for (const point of rampTin) {
  const y = Math.round(point.northing * 1000);
  const row = rows.get(y) ?? [];
  row.push(Math.round(point.elevation * 1000));
  rows.set(y, row);
}
const rampProfile = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([yMm, elevations]) => ({
  yMm,
  zMm: Math.round(elevations.reduce((sum, z) => sum + z, 0) / elevations.length),
  crossWidthConsistent: elevations.every(z => z === elevations[0]),
}));
const rampEastingsMm = [...new Set(rampTin.map(p => Math.round(p.easting * 1000)))].sort((a, b) => a - b);
const forgeElevationMm = (yMm: number) => {
  if (!rampProfile.length) return 0;
  if (yMm <= rampProfile[0]!.yMm) return rampProfile[0]!.zMm;
  for (let i = 1; i < rampProfile.length; i++) {
    const a = rampProfile[i - 1]!, b = rampProfile[i]!;
    if (yMm <= b.yMm) return a.zMm + (b.zMm - a.zMm) * ((yMm - a.yMm) / (b.yMm - a.yMm));
  }
  return rampProfile.at(-1)!.zMm;
};
const rampRoute = {
  walker: routeStraight(walker, 83000 + forgeShiftXMm, 4000 + forgeShiftYmm, 32000 + forgeShiftYmm, forgeElevationMm, baseObstacles),
  chair: routeStraight(chair, 83000 + forgeShiftXMm, 4000 + forgeShiftYmm, 32000 + forgeShiftYmm, forgeElevationMm, baseObstacles),
  conservativeClearFloor: routeStraight(conservativeClearanceChair, 83000 + forgeShiftXMm, 4000 + forgeShiftYmm, 32000 + forgeShiftYmm, forgeElevationMm, baseObstacles),
};
check(Boolean(rampElement), "the actual Works model must contain the ForgeStepFreeRamp TIN");
check(rampProfile.length >= 6 && rampProfile.every(p => p.crossWidthConsistent), "the Forge ramp TIN must provide a consistent sampled elevation across its width");
check(JSON.stringify(rampEastingsMm) === JSON.stringify([82250 + forgeShiftXMm, 83750 + forgeShiftXMm]), "the actual ramp TIN must use the translated 1,500 mm clear width");
check(rampRoute.walker.state === "clear", `walker cannot reach the Forge gallery over the TIN route: ${JSON.stringify(rampRoute.walker.contacts)}`);
check(rampRoute.chair.state === rampRoute.walker.state, `chair ramp route differs from walker: ${JSON.stringify(rampRoute.chair.contacts)}`);

function levelElevation(model: typeof world.model, id: string) {
  const element = model.elements[id];
  return element?.kind === "level" ? element.elevationMm : null;
}
const liftModel = seedScissor(world.model, -144000 + craneShiftXMm, 77750 + craneShiftYmm);
const liftSnapshot = modelObstacleSnapshot(liftModel);
const liftBaseObstacles = liftSnapshot.obstacles.filter(o => {
  const sourceId = o.id.split("#")[0]!;
  return !routeSupportSlabs.has(sourceId) && !mechanismParts.has(sourceId);
});
const lift = new ScissorLift();
const match = {
  seed: 1,
  model: liftModel,
  tick: 0,
  crews: [],
  mech: new Map(),
  log: [],
  hashes: [],
  state: {},
} as unknown as Match;
lift.rig.driver.onModelChange?.(match);
const liftPartIds = ["d10-scissor-platform", "d10-scissor-gate-yard", "d10-scissor-gate-mezz"];
const platformBox = readBox(liftModel, liftPartIds[0]!);
const lowerGateBox = readBox(liftModel, liftPartIds[1]!);
const upperGateBox = readBox(liftModel, liftPartIds[2]!);
const liftAxleYmm = platformBox.centre[1] + CHAIR_FOOTPRINT_MM.axleToCentreX;
const lowerLevel = levelElevation(liftModel, "works-yard") ?? 0;
const upperLevel = levelElevation(liftModel, "works-shed-mezz");
const chairFit = scissorFit(liftModel, CHAIR_FOOTPRINT_MM.width, CHAIR_FOOTPRINT_MM.length);
const conservativeClearanceFit = scissorFit(liftModel, CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.width, CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.length);
const walkerFit = scissorFit(liftModel, 500, 500);
const closedGateIds = () => lift.rig.driver.obstaclesFor(match, {} as never).filter(o => o.id.includes("gate-")).map(o => o.id).sort();
const gatesInitiallyClosed = closedGateIds();
const openLower = lift.gate(match, "yard", true);
const gatesAfterLowerOpen = closedGateIds();
const liveLiftObstacles = () => [...liftBaseObstacles, ...lift.rig.driver.obstaclesFor(match, {} as never)];
const approachObstacles = () => liveLiftObstacles().filter(o => o.id !== liftPartIds[0]);
const lowerApproach = {
  walker: routeStraight(walker, platformBox.centre[0], Math.round(lowerGateBox.centre[1] - lowerGateBox.size[1] / 2 - 6300), liftAxleYmm, () => lowerLevel, approachObstacles()),
  chair: routeStraight(chair, platformBox.centre[0], Math.round(lowerGateBox.centre[1] - lowerGateBox.size[1] / 2 - 6300), liftAxleYmm, () => lowerLevel, approachObstacles()),
};
const seatAt = () => lift.riderPose(match, 0, CHAIR_FOOTPRINT_MM.axleToCentreX, CHAIR_FOOTPRINT_MM.width, CHAIR_FOOTPRINT_MM.length);
const lowSeat = seatAt();
const closeLower = lift.gate(match, "yard", false);
const requestUp = lift.request(match, "mezz");
const expectedSteps = upperLevel === null ? 0 : Math.ceil(Math.abs(upperLevel - lowerLevel) / 200);
const upwardTravel: {tick: number; fromMm: number; toMm: number; basis: string | null; state: string | null}[] = [];
for (let i = 0; i < expectedSteps + 1 && requestUp && lift.heightMm() !== upperLevel; i++) {
  match.tick++;
  const before = lift.heightMm();
  const logs = lift.rig.advance(match);
  const call = logs.find(row => row.call)?.call;
  const answer = call?.detail as {state?: string} | undefined;
  upwardTravel.push({tick: match.tick, fromMm: before, toMm: lift.heightMm(), basis: call?.basis ?? null, state: answer?.state ?? null});
}
const openUpper = lift.gate(match, "mezz", true);
const gatesAfterUpperOpen = closedGateIds();
const highSeat = seatAt();
const upperApproachEndY = Math.round(upperGateBox.centre[1] + upperGateBox.size[1] / 2 + 3300);
const upperApproach = {
  walker: routeStraight(walker, platformBox.centre[0], liftAxleYmm, upperApproachEndY, () => upperLevel ?? 0, approachObstacles()),
  chair: routeStraight(chair, platformBox.centre[0], liftAxleYmm, upperApproachEndY, () => upperLevel ?? 0, approachObstacles()),
};
const closeUpper = lift.gate(match, "mezz", false);
const requestDown = lift.request(match, "yard");
const downwardTravel: {tick: number; fromMm: number; toMm: number; basis: string | null; state: string | null}[] = [];
for (let i = 0; i < expectedSteps + 1 && requestDown && lift.heightMm() !== lowerLevel; i++) {
  match.tick++;
  const before = lift.heightMm();
  const logs = lift.rig.advance(match);
  const call = logs.find(row => row.call)?.call;
  const answer = call?.detail as {state?: string} | undefined;
  downwardTravel.push({tick: match.tick, fromMm: before, toMm: lift.heightMm(), basis: call?.basis ?? null, state: answer?.state ?? null});
}
const reopenLower = lift.gate(match, "yard", true);
const lowSeatAfterReturn = seatAt();
const expectedGateSets = JSON.stringify({initial: ["d10-scissor-gate-mezz", "d10-scissor-gate-yard"], lowerOpen: ["d10-scissor-gate-mezz"], upperOpen: ["d10-scissor-gate-yard"]});
const observedGateSets = JSON.stringify({initial: gatesInitiallyClosed, lowerOpen: gatesAfterLowerOpen, upperOpen: gatesAfterUpperOpen});
const liftPassed = expectedGateSets === observedGateSets && chairFit.fit && conservativeClearanceFit.fit && walkerFit.fit &&
  openLower && closeLower && requestUp && openUpper && closeUpper && requestDown && reopenLower &&
  lowerApproach.walker.state === "clear" && lowerApproach.chair.state === "clear" &&
  upperApproach.walker.state === "clear" && upperApproach.chair.state === "clear" &&
  upperLevel === 3200 && lift.heightMm() === lowerLevel &&
  lowSeat !== null && highSeat !== null && lowSeatAfterReturn !== null &&
  upwardTravel.length === expectedSteps && upwardTravel.every(s => s.toMm - s.fromMm === 200 && s.state === "clear" && s.basis === "certified") &&
  downwardTravel.length === expectedSteps && downwardTravel.every(s => s.fromMm - s.toMm === 200 && s.state === "clear" && s.basis === "certified");
const liftRoute = {
  state: liftPassed ? "clear" : "blocked",
  mechanism: "ScissorLift.rig.advance → checked 200 mm steps; approaches use the actual static model obstacles and active gates",
  platformCenterMm: platformBox.centre,
  platformSizeMm: platformBox.size,
  chairAxleYmm: liftAxleYmm,
  upperLandingElevationMm: upperLevel,
  gatesInitiallyClosed,
  gatesAfterLowerOpen,
  gatesAfterUpperOpen,
  fit: {walker: walkerFit, exactAvatarChair: chairFit, conservativeClearFloorClearance: conservativeClearanceFit},
  lowerApproach,
  lowerGateOpened: openLower,
  lowerRiderPose: lowSeat,
  lowerGateClosed: closeLower,
  upwardTravel,
  upperGateOpened: openUpper,
  upperRiderPose: highSeat,
  upperApproach,
  upperGateClosed: closeUpper,
  downwardTravel,
  lowerGateReopened: reopenLower,
  lowerRiderPoseAfterReturn: lowSeatAfterReturn,
};
check(expectedGateSets === observedGateSets, `lift gate obstacle states differ: ${observedGateSets}`);
check(liftPassed, "the actual Works lift route, rider fit, gates, approaches and round trip must clear");
check(chairFit.fit && walkerFit.fit, "both the walker and exact avatar-chair bounds must fit the actual lift platform");
check(conservativeClearanceFit.fit, "the separate conservative 760 × 1,220 mm clear-floor envelope must fit the lift platform");
check(openLower && closeLower && requestUp && openUpper && closeUpper && requestDown && reopenLower, "lift gates and travel requests must accept the full round trip");
check(lowerApproach.walker.state === "clear" && lowerApproach.chair.state === lowerApproach.walker.state, "walker and chair must reach the lower lift landing through the open gate");
check(upperApproach.walker.state === "clear" && upperApproach.chair.state === upperApproach.walker.state, "walker and chair must leave the upper lift landing through the open gate");
check(upperLevel === 3200 && lift.heightMm() === lowerLevel, "lift must return from the actual +3200 mm mezzanine stop");
check(lowSeat !== null && highSeat !== null && lowSeatAfterReturn !== null, "chair must have valid rider poses at both stops and after return");
check(upwardTravel.length === expectedSteps && upwardTravel.every(s => s.toMm - s.fromMm === 200 && s.state === "clear" && s.basis === "certified"), "upward lift travel must consist of certified 200 mm steps");
check(downwardTravel.length === expectedSteps && downwardTravel.every(s => s.fromMm - s.toMm === 200 && s.state === "clear" && s.basis === "certified"), "downward lift travel must consist of certified 200 mm steps");

const chairRoutesNotEquivalent = routeResults.filter(r => {
  const row = r as {walker: {state: string}; chair: {state: string}; equivalent: boolean};
  return !row.equivalent || row.walker.state !== "clear";
});
const evidence = {
  status: failures.length === 0 ? "passed" : "failed",
  basis: "independent static audit: W2B buildWorks() and modelObstacleSnapshot(); swept-path checked every walker/chair route against the returned model solids",
  chair: {
    footprintMm: {width: CHAIR_FOOTPRINT_MM.width, length: CHAIR_FOOTPRINT_MM.length, xBounds: CHAIR_FOOTPRINT_MM.x, yBounds: CHAIR_FOOTPRINT_MM.y},
    footprintRole: "exact occupied movement bounds from the supplied avatar/wheelchair.ts six layers",
    clearanceSensitivityMm: {width: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.width, length: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.length,
      xBounds: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.x, yBounds: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.y},
    geometryBasis: "supplied avatar layers for movement; ADA clear-floor dimensions retained only for separate conservative clearance checks",
    cabMm: chair.cab,
    occupied95thMm: CHAIR_OCCUPIED_95TH_MM,
    occupied95thSource: CHAIR_GEOMETRY_SOURCES.occupied,
    occupied95thGapMm: {width: Math.max(0, CHAIR_OCCUPIED_95TH_MM.width - CHAIR_FOOTPRINT_MM.width),
      length: Math.max(0, CHAIR_OCCUPIED_95TH_MM.length - CHAIR_FOOTPRINT_MM.length),
      note: "the exact supplied avatar body is smaller than the cited 95th-percentile occupied dimensions; the larger 760 × 1,220 mm envelope is retained as a separate clearance sensitivity test"},
    adaClearFloorMm: CHAIR_CLEAR_FLOOR_MM,
    adaClearFloorSource: CHAIR_GEOMETRY_SOURCES.clearFloor,
    speedMmPerSecond: chair.maxSpeed,
    walkerSpeedMmPerSecond: walker.maxSpeed,
    sourceLayers: CHAIR_LAYERS.map(layer => layer.id),
    routeTurnRadiusMm: TURN_RADIUS_MM,
  },
  map: {modelId: world.model.modelId, gates: Object.keys(site.gatesM), districts: site.partitioning.zoneCount},
  staticModel: {
    obstacleCount: snapshot.obstacles.length,
    excludedGround: snapshot.excludedGround,
    nonSolidReferences: snapshot.nonSolidReferences,
    unrecognizedUnknownSolidCount: snapshot.unrecognizedUnknownSolidCount,
  },
  gateRoutes: {
    unorderedGatePairsPerBridgeState: 21,
    directedTrips: routeResults.length,
    bridgeDownPairs: routeResults.filter(r => (r as {bridgeDown: boolean}).bridgeDown).length,
    bridgeUpPairs: routeResults.filter(r => !(r as {bridgeDown: boolean}).bridgeDown).length,
    chairRoutesNotEquivalent,
    conservativeClearance: {
      footprintMm: {width: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.width, length: CHAIR_CLEAR_FLOOR_FOOTPRINT_MM.length},
      layerIds: CHAIR_CLEAR_FLOOR_LAYERS.map(layer => layer.id),
      routesNotEquivalent: conservativeClearanceRouteGaps,
      interpretation: "sensitivity only; the live chair route verdicts use the exact six avatar layers above",
    },
    trips: routeResults,
  },
  ramp: {
    source: access.report,
    districtOffsetsMm: {forge: [forgeShiftXMm, forgeShiftYmm]},
    actualTinProfile: rampProfile,
    actualTinEastingsMm: rampEastingsMm,
    route: rampRoute,
    conservativeClearanceRoute: rampRoute.conservativeClearFloor,
    limitation: "The 1:12 grade remains pending Muse R15; the TIN is sampled every 250 mm for the plan swept-path audit, which does not simulate traction, braking, cross-slope or dynamic stability.",
  },
  chairThresholdRule: {
    passAtMm: CHAIR_STEP_UP_MAX_MM,
    passAction: threshold13.action,
    refuseAtMm: CHAIR_STOP_AT_MM,
    refuseAction: threshold15.action,
    passBasis: threshold13.basis,
    source: "13 mm limit read from ADA 404.2.5; 15 mm stop is the explicit chair game-rule boundary",
  },
  lift: liftRoute,
  limitations: [
    "The 84 gate-route checks are the 21 W2B districtTrips shortest gate pairs in both directions for each bridge state. They use a shared 505 mm horizontal turn radius and the full static obstacle snapshot; they do not execute dynamic drive inputs or enumerate alternate lane paths.",
    "The Forge ramp uses its actual TIN at 250 mm plan steps. Ramp traction, braking, cross-slope and dynamic stability remain outside this audit, and its 1:12 grade remains pending Muse R15.",
    "The lift's riderPose is a game-rule UI attachment. The check certifies the lift's 200 mm movement steps and static endpoint approaches, not a coupled rider/contact proof while the platform moves.",
  ],
  failures,
};
process.stdout.write(JSON.stringify(evidence, null, 2) + "\n");
assert.deepEqual(failures, []);
