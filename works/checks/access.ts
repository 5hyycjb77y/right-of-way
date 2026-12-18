import assert from "node:assert/strict";
import * as THREE from "three";
import type {Match} from "../spine/contract";
import type {PathObstacle, Vehicle} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {chairStep} from "../avatar/wheelchair";
import {chairSlide} from "../avatar/walk";
import {WORKS_CHAIR, worksChairBinding, worksChairVehicle} from "../avatar/access";
import {ScissorLift, scissorFit, seedScissor} from "../mech/toys/scissor";
import {readBox} from "../mech/toys/solids";
import {modelObstacleSnapshot} from "../drive";
import {buildWorks} from "../world";
import {buildStepFreeAccess} from "../access";
import {shiftMm} from "../layout";

const SOURCE = {
  wheelchairTsSha256: "f905c5422ee3ca6b180cf7081eb157a31da0158df7563d7a9514a9f86d0afb11",
  walkTsSha256: "0661031cf1df67da246b7eb4cae0489e0f741bc46e1383c10bbd9037a5456c43",
  wheelchairJsonSha256: "a0ffa4ef411a5025e2161db3da92fe0c30076347305db589ec017488c586e986",
  policy: "The used source logic is vendored in avatar/ so the Works zip imports nothing from outside the Works folder.",
};

const world = buildWorks();
const design = buildStepFreeAccess();
const [forgeShiftXMm, forgeShiftYmm] = shiftMm("zone-forge");
const [craneShiftXMm, craneShiftYmm] = shiftMm("zone-crane-yard");
// Add the lift only to this isolated referee model. The static Works build is
// left untouched so the mechanism is exercised as game-time state.
const model = seedScissor(world.model, -144000 + craneShiftXMm, 77750 + craneShiftYmm);
const level = model.elements[design.report.route.galleryLevelId];
const snapshot = modelObstacleSnapshot(model);
const routeSupportSlabs = new Set(["forge-ramp-mid-landing", "forge-ramp-top-landing", "forge-gallery-walkway", "pulpit-floor", "shed-loft"]);
const mechanismParts = new Set(["d10-scissor-platform", "d10-scissor-gate-yard", "d10-scissor-gate-mezz"]);
const baseObstacles = snapshot.obstacles.filter(o => {
  const sourceId = o.id.split("#")[0]!;
  return !routeSupportSlabs.has(sourceId) && !mechanismParts.has(sourceId);
});
const chairVehicle = worksChairVehicle();
const binding = worksChairBinding();
const failures: string[] = [];
const check = (ok: boolean, message: string) => {if (!ok) failures.push(message);};
const sourceFootprintLayer = chairVehicle.layers.find(layer => layer.id === "chair · Works 680 × 1025 mm source footprint envelope");
check(WORKS_CHAIR.widthMm === 680 && WORKS_CHAIR.lengthMm === 1025 &&
  JSON.stringify(WORKS_CHAIR.footprintXBoundsMm) === JSON.stringify([-305, 720]) &&
  JSON.stringify(WORKS_CHAIR.footprintYBoundsMm) === JSON.stringify([-340, 340]) &&
  WORKS_CHAIR.rearOffsetMm === 305 && WORKS_CHAIR.frontOffsetMm === 720 && WORKS_CHAIR.centeredAxleOffsetMm === -207.5 &&
  JSON.stringify(sourceFootprintLayer?.x) === JSON.stringify([-305, 720]) &&
  JSON.stringify(sourceFootprintLayer?.y) === JSON.stringify([-340, 340]),
"all avatar and control geometry must use the 680 × 1,025 mm source footprint about its drive axle");

const rampTinElement = Object.values(model.elements).find(e => {
  const native = e as unknown as {kind?: string; name?: string};
  return native.kind === "civil.grading_surface" && native.name === "ForgeStepFreeRamp";
});
const rampTinPoints = (rampTinElement as unknown as {points?: readonly {easting: number; northing: number; elevation: number}[]})?.points ?? [];
const profileByNorthing = new Map<number, number[]>();
for (const p of rampTinPoints) {
  const yMm = Math.round(p.northing * 1000);
  const row = profileByNorthing.get(yMm) ?? [];
  row.push(Math.round(p.elevation * 1000));
  profileByNorthing.set(yMm, row);
}
const rampProfile = [...profileByNorthing.entries()].sort((a, b) => a[0] - b[0]).map(([yMm, elevations]) => ({
  yMm,
  zMm: Math.round(elevations.reduce((sum, z) => sum + z, 0) / elevations.length),
  crossWidthConsistent: elevations.every(z => z === elevations[0]),
}));
check(rampProfile.length >= 6 && rampProfile.every(p => p.crossWidthConsistent), "the actual Forge TIN must provide one height per northing row across its width");
const rampEastingsMm = [...new Set(rampTinPoints.map(p => Math.round(p.easting * 1000)))].sort((a, b) => a - b);
check(JSON.stringify(rampEastingsMm) === JSON.stringify([82250 + forgeShiftXMm, 83750 + forgeShiftXMm]), "the actual Forge TIN must be translated with the Forge clear width");
check(rampProfile[0]?.yMm === design.report.ramp.startYmm && rampProfile.at(-1)?.yMm === design.report.ramp.endYmm, "the ramp report endpoints must use translated TIN northings");

function meshes(obstacles: readonly PathObstacle[]): THREE.Object3D[] {
  const material = new THREE.MeshBasicMaterial({color: 0x444444});
  return obstacles.map(o => {
    if (o.kind === "post") {
      const height = (o.z[1] - o.z[0]) / 1000;
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(o.radius / 1000, o.radius / 1000, height, 12), material);
      mesh.position.set(o.at[0] / 1000, (o.z[0] + o.z[1]) / 2000, o.at[1] / 1000);
      mesh.name = o.id;
      mesh.updateMatrixWorld(true);
      return mesh;
    }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry((o.x[1] - o.x[0]) / 1000, (o.z[1] - o.z[0]) / 1000, (o.y[1] - o.y[0]) / 1000), material);
    mesh.position.set((o.x[0] + o.x[1]) / 2000, (o.z[0] + o.z[1]) / 2000, (o.y[0] + o.y[1]) / 2000);
    mesh.rotation.y = -(o.rotDeg ?? 0) * Math.PI / 180;
    mesh.name = o.id;
    mesh.updateMatrixWorld(true);
    return mesh;
  });
}

function slideRoute(
  xMm: number,
  startYmm: number,
  endYmm: number,
  heightAtMm: (yMm: number) => number,
  colliders: readonly THREE.Object3D[],
  stepMm = 250,
) {
  let yMm = startYmm, steps = 0;
  const contacts: {step: number; kerb?: {part: string; surfaceM: number}; deltaMm: number}[] = [];
  while (yMm < endYmm) {
    const amount = Math.min(stepMm, endYmm - yMm);
    const footY = heightAtMm(yMm) / 1000;
    const result = chairSlide(
      new THREE.Vector3(xMm / 1000, footY + binding.config.eyeHeightM, yMm / 1000),
      footY,
      new THREE.Vector3(0, 0, amount / 1000),
      colliders,
      binding,
    );
    const travelled = result.delta.z * 1000;
    if (result.kerb || travelled < amount - 0.05 || Math.abs(result.delta.x) > 0.05 || Math.abs(result.delta.y) > 0.05) {
      contacts.push({step: steps, ...(result.kerb ? {kerb: result.kerb} : {}), deltaMm: Math.round(travelled)});
      break;
    }
    yMm += amount;
    steps++;
  }
  return {state: yMm === endYmm ? "clear" as const : "blocked" as const, startYmm, endYmm, finalYmm: yMm, steps, stepMm, contacts};
}

function certifyRoute(xMm: number, startYmm: number, endYmm: number, heightAtMm: (yMm: number) => number, obstacles: readonly PathObstacle[], stepMm = 250) {
  let yMm = startYmm, steps = 0;
  const contacts: {step: number; obstacle?: string; state: string}[] = [];
  while (yMm < endYmm) {
    const amount = Math.min(stepMm, endYmm - yMm);
    const footMm = heightAtMm(yMm);
    const shifted = obstacles.map(o => ({...o, z: [o.z[0] - footMm, o.z[1] - footMm] as const}));
    const result = chairStep(
      {x: xMm, y: yMm, headingDeg: 90},
      {kind: "straight", length: amount},
      shifted,
      chairVehicle,
    );
    if (result.state !== "clear") {
      contacts.push({step: steps, obstacle: result.firstContact?.obstacle, state: result.state});
      break;
    }
    yMm += amount;
    steps++;
  }
  return {state: yMm === endYmm ? "clear" as const : "blocked" as const, startYmm, endYmm, finalYmm: yMm, steps, stepMm, contacts};
}

function forgeElevationMm(yMm: number): number {
  if (!rampProfile.length) return 0;
  if (yMm <= rampProfile[0]!.yMm) return rampProfile[0]!.zMm;
  for (let i = 1; i < rampProfile.length; i++) {
    const a = rampProfile[i - 1]!, b = rampProfile[i]!;
    if (yMm <= b.yMm) return a.zMm + (b.zMm - a.zMm) * ((yMm - a.yMm) / (b.yMm - a.yMm));
  }
  return rampProfile.at(-1)!.zMm;
}

const landingEvidence = design.report.ramp.landings.map((landing, index) => {
  const completedFlights = design.report.ramp.flights.slice(0, index + 1);
  const traversedLandings = design.report.ramp.landings.slice(0, index + 1);
  const yMm = design.report.ramp.startYmm +
    completedFlights.reduce((sum, flight) => sum + flight.runMm, 0) +
    traversedLandings.reduce((sum, row) => sum + row.lengthMm, 0) + landing.lengthMm / 2;
  return {
    id: index === 0 ? "mid-landing" : "top-landing",
    yMm: Math.round(yMm),
    designElevationMm: landing.elevationMm,
    tinElevationMm: Math.round(forgeElevationMm(yMm)),
  };
});

function thresholdControl(heightMm: number) {
  // Place the curb beneath the source avatar's kerb probe sample points.
  const obstacle: PathObstacle = {id: `threshold-${heightMm}mm`, kind: "box", x: [1200, 1300], y: [-1000, 1000], z: [0, heightMm], grade: "exact"};
  const result = chairSlide(new THREE.Vector3(0, binding.config.eyeHeightM, 0), 0,
    new THREE.Vector3(2, 0, 0), meshes([obstacle]), binding);
  return {heightMm, movedMm: Math.round(result.delta.x * 1000), kerb: result.kerb ?? null};
}

function levelFrom(modelState: typeof model, id: string) {
  const e = modelState.elements[id];
  return e?.kind === "level" ? e : undefined;
}

const rampRoute = {
  chairSlide: slideRoute(83000 + forgeShiftXMm, 4000 + forgeShiftYmm, 32000 + forgeShiftYmm, forgeElevationMm, meshes(baseObstacles)),
  sweptPath: certifyRoute(83000 + forgeShiftXMm, 4000 + forgeShiftYmm, 32000 + forgeShiftYmm, forgeElevationMm, baseObstacles),
};
const pulpitSouthWalls = Object.values(model.elements)
  .flatMap(e => {
    if (e.kind !== "wall" || !e.id.startsWith("control-pulpit-")) return [];
    const wall = e as unknown as {start: {x: number; y: number}; end: {x: number; y: number}};
    if (wall.start.y !== 28000 + forgeShiftYmm || wall.end.y !== 28000 + forgeShiftYmm) return [];
    return [[Math.min(wall.start.x, wall.end.x), Math.max(wall.start.x, wall.end.x)] as const];
  })
  .sort((a, b) => a[0] - b[0]);
const wallControl = chairStep({x: 80000 + forgeShiftXMm, y: 26000 + forgeShiftYmm, headingDeg: 90}, {kind: "straight", length: 3000}, baseObstacles, chairVehicle);
const wallSlideControl = slideRoute(80000 + forgeShiftXMm, 26000 + forgeShiftYmm, 29000 + forgeShiftYmm, () => 0, meshes(baseObstacles), 3000);
const thresholdEvidence = [10, 13, 14, 15].map(thresholdControl);
const threshold13 = thresholdEvidence.find(e => e.heightMm === 13)!;
const threshold14 = thresholdEvidence.find(e => e.heightMm === 14)!;
const threshold15 = thresholdEvidence.find(e => e.heightMm === 15)!;

const evidence: Record<string, unknown> = {
  source: SOURCE,
  avatarHull: {
    widthMm: WORKS_CHAIR.widthMm,
    lengthMm: WORKS_CHAIR.lengthMm,
    eyeHeightMm: WORKS_CHAIR.eyeHeightMm,
    xEnvelopeMm: [...WORKS_CHAIR.footprintXBoundsMm],
    yEnvelopeMm: [...WORKS_CHAIR.footprintYBoundsMm],
    rearOffsetFromDriveAxleMm: WORKS_CHAIR.rearOffsetMm,
    frontOffsetFromDriveAxleMm: WORKS_CHAIR.frontOffsetMm,
    centeredAxleOffsetMm: WORKS_CHAIR.centeredAxleOffsetMm,
    casterSwingIncluded: true,
    basis: WORKS_CHAIR.basis,
  },
  accessDesign: design.report,
  districtOffsetsMm: {forge: [forgeShiftXMm, forgeShiftYmm], craneYard: [craneShiftXMm, craneShiftYmm]},
  model: {
    galleryLevelId: level?.id ?? null,
    galleryElevationMm: level?.kind === "level" ? level.elevationMm : null,
    actualObstructionCount: baseObstacles.length,
    excludedGround: snapshot.excludedGround,
    nonSolidReferences: snapshot.nonSolidReferences,
    unrecognizedUnknownSolidCount: snapshot.unrecognizedUnknownSolidCount,
    rampTinProfile: rampProfile,
    excludedRouteSupportSlabs: [...routeSupportSlabs].filter(id => model.elements[id]?.kind === "slab"),
    pulpitSouthWallSegmentsMm: pulpitSouthWalls,
    openingClearWidthMm: pulpitSouthWalls.length === 2 ? pulpitSouthWalls[1]![0] - pulpitSouthWalls[0]![1] : null,
  },
  rampRoute,
  modelContactControl: {
    sweptPath: {state: wallControl.state, obstacle: wallControl.firstContact?.obstacle ?? null, atMm: wallControl.firstContact?.at ?? null},
    chairSlide: wallSlideControl,
  },
  thresholds: {
    basis: "Mission ruling 32; upstream chairSlide kerb probe, exact 340 mm collision radius (half the specified 680 mm width).",
    cases: thresholdEvidence,
  },
  landingEvidence,
  lift: null,
  limitations: [
    "The 1:12 grade and landings remain pending Muse R15. The TIN profile supplies sampled floor elevation to the route check; chair traction, braking, cross-slope and dynamic stability are not simulated.",
    "chairSlide is the upstream game controller's horizontal slide plus kerb probe. Its route is checked in 250 mm moves against actual model solids; the supplementary swept-path check uses the source avatar layers plus the 680 × 1,025 mm source footprint envelope.",
    "The pulpit entrance is a real 2,000 mm void between the modelled wall segments, with no hosted door leaf; this test proves passage through that wall opening only.",
    "The lift's riderPose is a game-rule UI attachment. The checker verifies the actual scissor mechanism's model-checked vertical steps and endpoint chair fit, not a coupled rider/contact proof while the platform is moving.",
  ],
};

check(level?.kind === "level" && level.elevationMm === 1220, "Forge Gallery must be a real +1220 mm model level");
check(landingEvidence.length === 2 && landingEvidence.every(landing => landing.tinElevationMm === landing.designElevationMm), "both landings must match their elevations in the actual Forge TIN");
check(JSON.stringify(pulpitSouthWalls) === JSON.stringify([[75000 + forgeShiftXMm, 82000 + forgeShiftXMm], [84000 + forgeShiftXMm, 91000 + forgeShiftXMm]]), "the route must use the translated actual 2,000 mm pulpit wall void");
check(rampRoute.chairSlide.state === "clear", "upstream chairSlide route across ramp and pulpit opening must clear");
check(rampRoute.sweptPath.state === "clear", "680 × 1,025 mm swept chair route across ramp and pulpit opening must clear");
check(wallControl.state !== "clear" && /control-pulpit/.test(wallControl.firstContact?.obstacle ?? ""), "swept chair control must contact the actual pulpit wall");
check(wallSlideControl.state === "blocked", "upstream chairSlide control must stop at the actual pulpit wall");
check(threshold13.movedMm === 2000 && threshold13.kerb === null, "13 mm threshold must roll through");
check(threshold14.movedMm === 0 && Math.abs((threshold14.kerb?.surfaceM ?? 0) - 0.014) < 1e-9, "14 mm threshold must stop the chair at the modelled top surface");
check(threshold15.movedMm === 0 && Math.abs((threshold15.kerb?.surfaceM ?? 0) - 0.015) < 1e-9, "15 mm threshold must stop the chair at the modelled top surface");

function liftEvidence(): Record<string, unknown> {
  const ids = ["d10-scissor-platform", "d10-scissor-gate-yard", "d10-scissor-gate-mezz"];
  if (!ids.every(id => model.elements[id]?.kind === "part")) return {state: "blocked", missingParts: ids.filter(id => model.elements[id]?.kind !== "part")};
  const lift = new ScissorLift();
  const match: Match = {seed: 1, model, tick: 0, crews: [], mech: new Map(), log: [], hashes: []};
  lift.rig.driver.onModelChange?.(match);
  const platformBox = readBox(model, ids[0]!);
  const lowerGateBox = readBox(model, ids[1]!);
  const upperGateBox = readBox(model, ids[2]!);
  const platform = snapshot.obstacles.find(o => o.id === "d10-scissor-platform");
  const platformPart = model.elements[ids[0]!];
  const lowerLevel = levelFrom(model, "works-yard");
  const upperLevel = levelFrom(model, "works-shed-mezz");
  const upperHeightMm = upperLevel?.elevationMm ?? 3200;
  const upperLandingIsCorrect = upperLevel?.kind === "level" && upperLevel.elevationMm === 3200;
  const liftAxleYmm = platformBox.centre[1] + WORKS_CHAIR.centeredAxleOffsetMm;
  const closedGateIds = () => lift.rig.driver.obstaclesFor(match, {} as never).filter(o => o.id.includes("gate-")).map(o => o.id).sort();
  const gatesClosedInitially = closedGateIds();
  const fit = scissorFit(model, WORKS_CHAIR.widthMm, WORKS_CHAIR.lengthMm);
  const first = lift.gate(match, "yard", true);
  const gatesAfterLowerOpen = closedGateIds();
  const dynamic = () => [...baseObstacles, ...lift.rig.driver.obstaclesFor(match, {} as never)];
  // At either stopped landing the platform is route support, like the slabs
  // omitted above; the lift gates remain active collision solids.
  const approachObstacles = () => dynamic().filter(o => o.id !== ids[0]);
  const lowerApproachStartY = Math.round(lowerGateBox.centre[1] - lowerGateBox.size[1] / 2 - 6300);
  const lowerApproach = {
    chairSlide: slideRoute(platformBox.centre[0], lowerApproachStartY, liftAxleYmm, () => lowerLevel?.elevationMm ?? 0, meshes(approachObstacles())),
    sweptPath: certifyRoute(platformBox.centre[0], lowerApproachStartY, liftAxleYmm, () => lowerLevel?.elevationMm ?? 0, approachObstacles()),
  };
  const seatAtCenteredFootprint = () => lift.riderPose(match, 0, WORKS_CHAIR.centeredAxleOffsetMm, WORKS_CHAIR.widthMm, WORKS_CHAIR.lengthMm);
  const lowSeat = seatAtCenteredFootprint();
  const lowerClose = lift.gate(match, "yard", false);
  const requestUp = lift.request(match, "mezz");
  const travel: {tick: number; fromMm: number; toMm: number; verdict: string | null; basis: string | null; state: string | null}[] = [];
  const expectedSteps = Math.ceil(Math.abs(upperHeightMm - (lowerLevel?.elevationMm ?? 0)) / 200);
  for (let i = 0; i < expectedSteps + 1 && requestUp && lift.heightMm() !== upperHeightMm; i++) {
    match.tick++;
    const before = lift.heightMm();
    const logs = lift.rig.advance(match);
    const call = logs.find(row => row.call)?.call;
    const answer = call?.detail as {state?: string} | undefined;
    travel.push({tick: match.tick, fromMm: before, toMm: lift.heightMm(), verdict: call?.text ?? null, basis: call?.basis ?? null, state: answer?.state ?? null});
  }
  const gateTop = lift.gate(match, "mezz", true);
  const gatesAfterUpperOpen = closedGateIds();
  const highSeat = seatAtCenteredFootprint();
  const upperApproachEndY = Math.round(upperGateBox.centre[1] + upperGateBox.size[1] / 2 + 3300);
  const upperApproach = {
    surfaceElevationMm: upperHeightMm,
    chairSlide: slideRoute(platformBox.centre[0], liftAxleYmm, upperApproachEndY, () => upperHeightMm, meshes(approachObstacles())),
    sweptPath: certifyRoute(platformBox.centre[0], liftAxleYmm, upperApproachEndY, () => upperHeightMm, approachObstacles()),
  };
  const closeTop = lift.gate(match, "mezz", false);
  const requestDown = lift.request(match, "yard");
  const returnTravel: {tick: number; fromMm: number; toMm: number; verdict: string | null; basis: string | null; state: string | null}[] = [];
  for (let i = 0; i < expectedSteps + 1 && requestDown && lift.heightMm() !== (lowerLevel?.elevationMm ?? 0); i++) {
    match.tick++;
    const before = lift.heightMm();
    const logs = lift.rig.advance(match);
    const call = logs.find(row => row.call)?.call;
    const answer = call?.detail as {state?: string} | undefined;
    returnTravel.push({tick: match.tick, fromMm: before, toMm: lift.heightMm(), verdict: call?.text ?? null, basis: call?.basis ?? null, state: answer?.state ?? null});
  }
  const gateBottom = lift.gate(match, "yard", true);
  const lowSeatReturn = seatAtCenteredFootprint();
  const ok = first && fit.fit && lowerClose && requestUp && gateTop && closeTop && requestDown && gateBottom && upperLandingIsCorrect &&
    JSON.stringify(gatesClosedInitially) === JSON.stringify(["d10-scissor-gate-mezz", "d10-scissor-gate-yard"]) &&
    JSON.stringify(gatesAfterLowerOpen) === JSON.stringify(["d10-scissor-gate-mezz"]) &&
    JSON.stringify(gatesAfterUpperOpen) === JSON.stringify(["d10-scissor-gate-yard"]) &&
    lowSeat !== null && highSeat !== null && lowSeatReturn !== null &&
    lowSeat.position[1] === liftAxleYmm && highSeat.position[1] === liftAxleYmm && lowSeatReturn.position[1] === liftAxleYmm && lift.heightMm() === 0 &&
    lowerApproach.chairSlide.state === "clear" && lowerApproach.sweptPath.state === "clear" &&
    upperApproach.chairSlide.state === "clear" && upperApproach.sweptPath.state === "clear" &&
    travel.length === expectedSteps && returnTravel.length === expectedSteps &&
    travel.every(s => s.toMm - s.fromMm === 200 && s.state === "clear" && s.basis === "certified") &&
    returnTravel.every(s => s.fromMm - s.toMm === 200 && s.state === "clear" && s.basis === "certified");
  return {
    state: ok ? "clear" : "blocked",
    mechanism: "ScissorLift.rig.advance → checkStraightMove; 200 mm accepted steps",
    slot: {centerMm: platformBox.centre, platformSizeMm: platformBox.size, longAxis: "Y", lowerGateCenterMm: lowerGateBox.centre, lowerGate: "south", upperGateCenterMm: upperGateBox.centre, upperGate: "north", upperStopMm: upperHeightMm, upperLandingElevationMm: upperLevel?.elevationMm ?? null, chairAxleOffsetFromCenterMm: WORKS_CHAIR.centeredAxleOffsetMm, centeredFootprintAxleYmm: liftAxleYmm},
    initialClosedGateObstacles: gatesClosedInitially,
    closedGatesAfterLowerOpen: gatesAfterLowerOpen,
    closedGatesAfterUpperOpen: gatesAfterUpperOpen,
    platformKind: platformPart?.kind ?? null,
    staticPlatformObstacleFound: Boolean(platform),
    fit,
    lowerGateOpen: first,
    lowerRiderPose: lowSeat,
    lowerApproach,
    upwardTravel: travel,
    upperGateOpen: gateTop,
    upperRiderPose: highSeat,
    upperApproach,
    downwardTravel: returnTravel,
    lowerRiderPoseAfterReturn: lowSeatReturn,
    failures: [
      ...(!first ? ["yard gate would not open at the lower stop"] : []),
      ...(!fit.fit ? ["680 × 1,025 mm chair does not fit the D10 platform"] : []),
      ...(!upperLandingIsCorrect ? ["D10 upper landing is not the real +3200 mm model level"] : []),
      ...(travel.length !== expectedSteps || !travel.every(s => s.toMm - s.fromMm === 200 && s.state === "clear" && s.basis === "certified") ? [`up travel did not complete as ${expectedSteps} certified 200 mm steps`] : []),
      ...(returnTravel.length !== expectedSteps || !returnTravel.every(s => s.fromMm - s.toMm === 200 && s.state === "clear" && s.basis === "certified") ? [`return travel did not complete as ${expectedSteps} certified 200 mm steps`] : []),
      ...(lowerApproach.chairSlide.state !== "clear" || lowerApproach.sweptPath.state !== "clear" ? ["lower yard approach did not clear"] : []),
      ...(upperApproach.chairSlide.state !== "clear" || upperApproach.sweptPath.state !== "clear" ? ["upper gallery approach did not clear"] : []),
    ],
  };
}

(evidence as {lift: unknown}).lift = liftEvidence();
const liftResult = evidence.lift as {state: string; failures?: string[]};
check(liftResult.state === "clear", "the actual D10 lift, both rider fits, and both level approaches must clear: " + (liftResult.failures ?? []).join("; "));
(evidence as {failures: string[]}).failures = failures;
process.stdout.write(JSON.stringify(evidence, null, 2) + "\n");
assert.deepEqual(failures, []);
