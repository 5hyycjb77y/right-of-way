import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { decodeGradingRecord } from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import { to } from "../../../moves-answer/packages/bim-units/src/index";
import { buildWorks } from "../works/world";
import { seedWorksToys } from "../works/toys";
import { MIXER } from "../works/mech/toys/pour";
import { garage, machine } from "../garage";
import { MACHINE_SPECS, toVehicle } from "../machines/spec";
import { createWorksDrive, worksElevation } from "../works-drive";
import { posedVehicle } from "../mech/bodies";
import type { CrewState, MachineDef, Match } from "../spine/contract";
import { HAUL_RAMP, haulRampElevationMm, seedHaul } from "../works-patches/haul-ramp";

const MM = 1000;
const [start, end] = HAUL_RAMP.centerlineMm;
const base = buildWorks().model;
const seeded = seedHaul(base);
assert.equal(seeded.elements[HAUL_RAMP.surfaceId]?.kind, "civil.grading_surface");
assert.equal((seeded.elements[HAUL_RAMP.surfaceId] as unknown as { role?: string }).role, "proposed");
assert.equal(Object.keys(seeded.elements).length, Object.keys(base.elements).length + 1);
assert.equal(base.elements[HAUL_RAMP.surfaceId], undefined, "seeding must not mutate the W2B input");
assert.throws(() => seedHaul(seeded), /already seeded/);

const rawSurface = seeded.elements[HAUL_RAMP.surfaceId]!;
const decoded = decodeGradingRecord(rawSurface);
assert(decoded.ok, decoded.ok ? "" : decoded.reason);
const surface = decoded.surface;
const points = surface.points.map((p) => ({
  x: to(p.easting, "mm"), y: to(p.northing, "mm"), z: to(p.elevation, "mm"),
}));
function at(x: number, y: number) {
  const p = points.find((point) => Math.abs(point.x - x) < 1e-6 && Math.abs(point.y - y) < 1e-6);
  assert(p, `missing haul TIN point (${x}, ${y})`);
  return p.z;
}

const westEdge = HAUL_RAMP.deckBoundsMm.minX;
const eastEdge = HAUL_RAMP.deckBoundsMm.maxX;
const crestY = 34_000;
assert.equal(at(HAUL_RAMP.centerXmm, crestY), 1_600);
assert.equal(at(HAUL_RAMP.centerXmm, start![1]), 0);
assert.equal(at(HAUL_RAMP.centerXmm, end![1]), 0);
assert(Math.abs((at(westEdge, crestY) - at(eastEdge, crestY)) -
  Math.round(HAUL_RAMP.roadWidthMm * HAUL_RAMP.crossfallPct / 100)) < 1e-6,
  "the lane has the authored 2% east-falling crossfall");
assert(Math.abs((at(westEdge - 1_500, crestY) - at(westEdge, crestY)) - HAUL_RAMP.bermHeightMm) < 1e-6,
  "the west trapezoid berm meets 50% of the largest game-geometry tyre diameter");
assert(Math.abs((at(eastEdge + 1_500, crestY) - at(eastEdge, crestY)) - HAUL_RAMP.bermHeightMm) < 1e-6,
  "the east trapezoid berm meets 50% of the largest game-geometry tyre diameter");
const maxSampledGradePct = Math.max(...Array.from({ length: 120 }, (_, i) =>
  Math.abs(haulRampElevationMm(i + 1) - haulRampElevationMm(i)) / 10));
assert(maxSampledGradePct <= HAUL_RAMP.maxGradePct, `sampled longitudinal grade ${maxSampledGradePct}% exceeds ${HAUL_RAMP.maxGradePct}%`);
const centerlineTin = points.filter((point) => point.x === HAUL_RAMP.centerXmm).sort((a, b) => a.y - b.y);
const tinGradeSamples = centerlineTin.slice(1).map((point, index) => {
  const previous = centerlineTin[index]!;
  return { fromYmm: previous.y, toYmm: point.y,
    gradePct: Math.abs(point.z - previous.z) / Math.abs(point.y - previous.y) * 100 };
});
const maxTinGradePct = Math.max(...tinGradeSamples.map((sample) => sample.gradePct));
assert(Math.abs(maxTinGradePct - HAUL_RAMP.maxGradePct) < 1e-9,
  "the native TIN itself must contain the authored 10% tangent");
assert(HAUL_RAMP.surfaceBoundsMm.minY <= start![1] - 25_000 && HAUL_RAMP.surfaceBoundsMm.maxY >= end![1] + 25_000,
  "the terrain contains 25 m beyond both route endpoints");

// The 40 ft reach spreader is the governing Works operating width. Its actual
// v4 vehicle layer is checked below, alongside the standard 20 ft option.
const reachSpec = MACHINE_SPECS.reach!;
assert(reachSpec.attachments.some((slot) => slot.id === "spreader"), "v4 reach must expose the sourced spreader choices");
const reachBase = machine("reach");
const reach20 = { ...reachBase, layers: toVehicle(reachSpec, { mast: "lowered", spreader: "20ft" }).layers };
const reach40 = { ...reachBase, layers: toVehicle(reachSpec, { mast: "lowered", spreader: "40ft" }).layers };
const flatbed = machine("flatbed");
const loadedCrate = MACHINE_SPECS.flatbed!.parts.find((part) => part.id === "loaded crate");
assert(loadedCrate, "flatbed source geometry retains its loaded crate");
const loadedFlatbed: MachineDef = { ...flatbed, layers: [...flatbed.layers, {
  id: "loaded crate", x: loadedCrate.bounds.x, y: loadedCrate.bounds.y, z: loadedCrate.bounds.z,
}] };
const broomWide: MachineDef = { ...machine("broom"), layers: toVehicle(MACHINE_SPECS.broom!, { brush: "wide" }).layers };
const mixerLoaded: MachineDef = { ...MIXER, layers: [...MIXER.layers, {
  id: "8 m3 batch", x: [-2_700, -700], y: [-1_000, 1_000], z: [1_400, 3_400],
}] };

const rigs: readonly { id: string; def: MachineDef }[] = [
  { id: "flatbed-loaded", def: loadedFlatbed },
  { id: "tender", def: machine("tender") },
  { id: "broom-typical", def: machine("broom") },
  { id: "broom-wide", def: broomWide },
  { id: "reach-20ft", def: reach20 },
  { id: "reach-40ft", def: reach40 },
  { id: "telehandler", def: machine("telehandler") },
  { id: "transit-mixer-loaded", def: mixerLoaded },
];
assert(garage.length >= 5, "the check must use the actual v4 Works garage");
const maxRigWidthMm = Math.max(...rigs.map(({ def }) => Math.max(...def.layers.map((layer) => layer.y[1] - layer.y[0]))));
assert.equal(maxRigWidthMm, 12_200, "40 ft spreader must govern the full operating envelope");
assert(HAUL_RAMP.roadWidthMm >= Math.ceil(1.5 * maxRigWidthMm), "single lane is at least 1.5× the widest operating rig");

const toyModel = seedWorksToys(seeded);
const roads = createWorksDrive(seeded);
const match = { model: toyModel, mech: new Map(), state: {} } as unknown as Match;
const directions = [
  { id: "south-to-north", startYmm: start![1], endYmm: end![1], headingDeg: 90 },
  { id: "north-to-south", startYmm: end![1], endYmm: start![1], headingDeg: 270 },
] as const;
const driveResults = directions.flatMap((direction) => rigs.map(({ id, def }) => {
  const crew = {
    id, team: 0, zones: ["yard"], def,
    pose: { x: start![0], y: direction.startYmm, z: 0, h: direction.headingDeg, level: "yard" },
    v: 0, steer: 0, mast: def.mast?.loweredTop ?? 0, holdUntil: 0, pinnedSince: null,
    carrying: false, human: true,
  } as CrewState;
  const answer = checkSweptPath({ vehicle: def,
    start: { x: crew.pose.x, y: crew.pose.y, headingDeg: crew.pose.h },
    segments: [{ kind: "straight", length: Math.abs(direction.endYmm - direction.startYmm) }],
    obstacles: roads.obstaclesFor(match, crew, []),
  });
  assert.equal(answer.state, "clear", `${id} is blocked ${direction.id} on the haul-ramp centerline: ${answer.firstContact?.obstacleId ?? answer.state}`);
  return { id, direction: direction.id, widthMm: Math.max(...def.layers.map((layer) => layer.y[1] - layer.y[0])),
    state: answer.state, validToMm: answer.validTo };
}));

// These are the two Works configurations with explicit carried material in
// their source geometry: the flatbed crate and the transit mixer's full 8 m³
// batch. Exercise each from both yard approaches while using the production
// post-step TIN height adapter and the actual posed cargo envelope.
const loadedCases = [
  { id: "flatbed-loaded-crate", def: loadedFlatbed, cargo: "loaded crate" },
  { id: "transit-mixer-loaded-8m3", def: mixerLoaded, cargo: "8 m3 batch" },
] as const;
const loadedGradeResults = directions.flatMap((direction) => loadedCases.map(({ id, def, cargo }) => {
  const directionSign = Math.sign(direction.endYmm - direction.startYmm);
  const crew = {
    id: `${id}-${direction.id}`, team: 0, zones: ["yard"], def,
    pose: { x: start![0], y: direction.startYmm, z: 0, h: direction.headingDeg, level: "yard" },
    v: 0, steer: 0, mast: def.mast?.loweredTop ?? 0, holdUntil: 0, pinnedSince: null,
    carrying: true, human: true,
  } as CrewState;
  const heightSamples: { yMm: number; zMm: number }[] = [{ yMm: crew.pose.y, zMm: crew.pose.z }];
  const grades: { fromYmm: number; toYmm: number; gradePct: number; trend: "uphill" | "downhill" | "level" }[] = [];
  while (crew.pose.y !== direction.endYmm) {
    const previousY = crew.pose.y;
    const previousZ = crew.pose.z;
    const distance = Math.min(MM, Math.abs(direction.endYmm - previousY));
    roads.obstaclesFor(match, crew, []); // Bind the model-derived TIN profile before Works elevation.
    const step = checkSweptPath({ vehicle: posedVehicle(crew),
      start: { x: crew.pose.x, y: previousY, headingDeg: crew.pose.h },
      segments: [{ kind: "straight", length: distance }], obstacles: roads.obstaclesFor(match, crew, []),
    });
    assert.equal(step.state, "clear", `${id} ${direction.id} stopped at y=${previousY}: ${step.firstContact?.obstacleId ?? step.state}`);
    crew.pose.y += directionSign * distance;
    worksElevation(crew);
    const expectedZ = haulRampElevationMm(crew.pose.y / MM);
    assert.equal(crew.pose.z, expectedZ, `${id} height must follow the native TIN at y=${crew.pose.y}`);
    const deltaZ = crew.pose.z - previousZ;
    const gradePct = Math.abs(deltaZ) / distance * 100;
    assert(gradePct <= HAUL_RAMP.maxGradePct, `${id} ${direction.id} sampled ${gradePct}% at y=${crew.pose.y}`);
    grades.push({ fromYmm: previousY, toYmm: crew.pose.y, gradePct,
      trend: deltaZ > 0 ? "uphill" : deltaZ < 0 ? "downhill" : "level" });
    heightSamples.push({ yMm: crew.pose.y, zMm: crew.pose.z });
  }
  assert.equal(crew.pose.y, direction.endYmm);
  assert.equal(crew.pose.z, 0, `${id} returns to yard grade at the route tie-in`);
  assert.equal(Math.max(...heightSamples.map((point) => point.zMm)), 1_600);
  const uphill = grades.filter((sample) => sample.trend === "uphill");
  const downhill = grades.filter((sample) => sample.trend === "downhill");
  const maxUphillGradePct = Math.max(...uphill.map((sample) => sample.gradePct));
  const maxDownhillGradePct = Math.max(...downhill.map((sample) => sample.gradePct));
  assert.equal(maxUphillGradePct, HAUL_RAMP.maxGradePct, `${id} ${direction.id} exercises the full uphill 10% approach`);
  assert.equal(maxDownhillGradePct, HAUL_RAMP.maxGradePct, `${id} ${direction.id} exercises the full downhill 10% approach`);
  return { id, cargo, direction: direction.id, steps: grades.length, carrying: crew.carrying,
    maxUphillGradePct, maxDownhillGradePct,
    elevationMm: { start: heightSamples[0]!.zMm, peak: Math.max(...heightSamples.map((point) => point.zMm)), end: heightSamples.at(-1)!.zMm },
    maxGradeSegments: grades.filter((sample) => sample.gradePct === HAUL_RAMP.maxGradePct),
  };
}));

const serialized = {
  model: seeded,
  surfaceId: HAUL_RAMP.surfaceId,
  centrelineMm: HAUL_RAMP.centerlineMm,
  centerlineEndpointsMm: HAUL_RAMP.centerlineEndpointsMm,
  surfaceBoundsMm: HAUL_RAMP.surfaceBoundsMm,
  roadWidthMm: HAUL_RAMP.roadWidthMm,
  crossfallPct: HAUL_RAMP.crossfallPct,
  maxGradePct: HAUL_RAMP.maxGradePct,
};
mkdirSync("checks/out", { recursive: true });
writeFileSync("checks/out/haul-model.json", JSON.stringify(serialized));

console.log(JSON.stringify({
  seededElements: Object.keys(seeded.elements).length,
  surface: { id: HAUL_RAMP.surfaceId, points: surface.points.length, faces: surface.faces.length,
    boundsMm: HAUL_RAMP.surfaceBoundsMm, deckBoundsMm: HAUL_RAMP.deckBoundsMm },
  profile: { formulaMaxSampledGradePct: maxSampledGradePct, maxTinGradePct, maxGradePct: HAUL_RAMP.maxGradePct,
    peakMm: 1_600, endpointMm: [start, end], endpointZmm: [0, 0], maxTinGradeSegments: tinGradeSamples.filter((sample) => sample.gradePct === maxTinGradePct) },
  road: { selectedOperatingWidthMm: maxRigWidthMm, laneWidthMm: HAUL_RAMP.roadWidthMm,
    crossfallPct: HAUL_RAMP.crossfallPct, crossfallMm: at(westEdge, crestY) - at(eastEdge, crestY),
    bermHeightMm: HAUL_RAMP.bermHeightMm, bermShape: HAUL_RAMP.bermShape, sources: HAUL_RAMP.sources },
  rigPaths: driveResults,
  loadedGradeRuns: loadedGradeResults,
  limitations: ["Moves checks the plan envelope and obstacle geometry; it does not model tyre contact, traction, braking or stability.",
    "The loaded Works runs sample the post-step TIN height at 1 m intervals; they do not establish loaded gradeability, tyre contact, traction, braking or stability.",
    "Civil terrain checks against the five supported presets are reported separately; they are not Works rig substitutions."],
}, null, 2));
