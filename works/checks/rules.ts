import assert from "node:assert/strict";
import type { ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { buildWorks } from "../world";
import {
  deriveRuleZones,
  excavationCycleSeconds,
  excavationDecision,
  ladleClearanceDecision,
  measuredTinCutDepthMm,
  mixerChuteDecision,
  mixerDriveDecision,
  trenchDecision,
  utilityDigDecision,
  washoutDecision,
} from "../rules";
import { shiftMm } from "../layout";

function sitePoint(zoneId: string, compactX: number, compactY: number): [number, number] {
  const [dx, dy] = shiftMm(zoneId);
  return [compactX + dx, compactY + dy];
}

function moved(model: ModelState, id: string, delta: { x?: number; y?: number; z?: number; rotationDeg?: number }): ModelState {
  const source = model.elements[id] as unknown as { position: { x: number; y: number }; offsetMm?: number; rotationDeg?: number };
  if (!source) throw new Error(`Missing test fixture ${id}`);
  const { x = 0, y = 0, z = 0, rotationDeg } = delta;
  return { ...model, elements: { ...model.elements, [id]: {
    ...source,
    position: { x: source.position.x + x, y: source.position.y + y },
    offsetMm: (source.offsetMm ?? 0) + z,
    ...(rotationDeg === undefined ? {} : { rotationDeg }),
  } } } as ModelState;
}
function assertAllowed(result: { allowed: boolean; reason: string }, why: string): void {
  assert.equal(result.allowed, true, `${why}: ${result.reason}`);
}
function assertBlocked(result: { allowed: boolean; reason: string }, why: string): void {
  assert.equal(result.allowed, false, `${why}: ${result.reason}`);
}

const { model: base, map } = buildWorks();
const zones = deriveRuleZones(base);
assert.equal(zones.digPad.id, "gs-worksdig");
assert.equal(zones.digPad.triangles.length, 2);
assert.equal(zones.utilityLines.length, 2);
assertAllowed(washoutDecision(zones), "initial lined basin has its 15 m drain setback");
assert(zones.washout.stormDrainClearanceMm >= 15000);

// The actual utility model geometry locates two perpendicular service runs.
assertBlocked(utilityDigDecision(zones, ...sitePoint("zone-dig", 62000, 76000), "machine"), "water-line corridor bars machinery");
assertAllowed(utilityDigDecision(zones, ...sitePoint("zone-dig", 62000, 76000), "hand-daylight"), "hand daylighting is permitted");
assertAllowed(utilityDigDecision(zones, ...sitePoint("zone-dig", 62000, 78001), "machine"), "outside the 1 m corridor, machine work is allowed");
assertBlocked(utilityDigDecision(zones, ...sitePoint("zone-dig", 83000, 75000), "machine"), "second, perpendicular utility is read from the model");
const shiftedWater = deriveRuleZones(moved(base, "r14-utility-water", { y: 5000 }));
assertBlocked(utilityDigDecision(shiftedWater, ...sitePoint("zone-dig", 62000, 81000), "machine"), "moving the utility moves its corridor");
assertAllowed(utilityDigDecision(shiftedWater, ...sitePoint("zone-dig", 62000, 76000), "machine"), "the old utility location clears after the move");
const shiftedPower = deriveRuleZones(moved(base, "r14-utility-power", { x: 2500 }));
assertAllowed(utilityDigDecision(shiftedPower, ...sitePoint("zone-dig", 83000, 75000), "machine"), "moving the second utility also moves its corridor");

const [cutX, cutY] = sitePoint("zone-dig", 62000, 72000);
const shallowCut = { x: cutX, y: cutY, lengthMm: 4000, widthMm: 1000, depthMm: 1199, bottomElevationMm: -1199, spoilSetbackMm: 1001 } as const;
assertBlocked(excavationDecision(zones,{...shallowCut,spoilSetbackMm:1000}),"Dot's closed lip band includes 1 m");
assertAllowed(excavationDecision(zones, shallowCut), "a shallow cut inside the actual TIN and away from services is allowed");
assertBlocked(excavationDecision(zones, { ...shallowCut, x: sitePoint("zone-dig", 90000, 72000)[0] }), "digging outside the TIN is refused");
assertBlocked(excavationDecision(zones, { ...shallowCut, y: sitePoint("zone-dig", 62000, 76000)[1] }), "a trench footprint crossing a utility is refused");
assertBlocked(excavationDecision(zones, { ...shallowCut, spoilSetbackMm: 999 }), "spoil within 1 m of the lip is refused");

const deepStagedCut = { ...shallowCut, depthMm: 1200, bottomElevationMm: -1200, trenchBoxId: "r14-trench-box" } as const;
assertBlocked(excavationDecision(zones, deepStagedCut), "a box staged above grade does not count as placed around the cut");
function deployTrenchBox(model: ModelState): ModelState {
  let deployed = model;
  const dx = 62000 - 72000, dy = 72000 - 95800;
  for (const side of ["north", "south", "east", "west"]) {
    deployed = moved(deployed, `r14-trench-box-${side}`, { x: dx, y: dy, z: -3600 });
  }
  return deployed;
}
const deployedModel = deployTrenchBox(base);
const deployedZones = deriveRuleZones(deployedModel);
assert.equal(deployedZones.trenchBox.complete, true);
assert.equal(deployedZones.trenchBox.topZMm, 0);
assertAllowed(excavationDecision(deployedZones, deepStagedCut), "box deployed around the cut permits a 1.2 m trench");
assertBlocked(trenchDecision(deployedZones, { ...deepStagedCut, rotationDeg: 1 }), "a rotated corner must still fit inside the box clearance");
assertBlocked(trenchDecision(deployedZones, { ...deepStagedCut, depthMm: 2401, barricadeHeightMm: NaN }), "an invalid height cannot satisfy the barricade rule");
assertAllowed(trenchDecision(deployedZones, { ...deepStagedCut, depthMm: 2400, bottomElevationMm: undefined }), "2.4 m is the stated barricade boundary");
assertBlocked(trenchDecision(deployedZones, { ...deepStagedCut, depthMm: 2401, bottomElevationMm: undefined }), "deeper than 2.4 m needs a barricade");
assertBlocked(trenchDecision(deployedZones, { ...deepStagedCut, depthMm: 2401, bottomElevationMm: undefined, barricadeHeightMm: 1099 }), "a low barricade does not meet 1.1 m");
assertAllowed(trenchDecision(deployedZones, { ...deepStagedCut, depthMm: 2401, bottomElevationMm: undefined, barricadeHeightMm: 1100 }), "a 1.1 m barricade meets the game rule");
const missingTrenchWall = { ...deployedModel, elements: { ...deployedModel.elements } } as ModelState;
delete (missingTrenchWall.elements as Record<string, unknown>)["r14-trench-box-east"];
assertBlocked(trenchDecision(deriveRuleZones(missingTrenchWall), deepStagedCut), "three pieces cannot stand in for a closed trench box");
const shiftedTrenchWall = deriveRuleZones(moved(deployedModel, "r14-trench-box-north", { y: -300 }));
assert.equal(shiftedTrenchWall.trenchBox.complete, false);
assertBlocked(trenchDecision(shiftedTrenchWall, deepStagedCut), "a displaced wall leaves the trench box open");

const initialCut = measuredTinCutDepthMm(zones, cutX, cutY, -1200);
assert.equal(initialCut, 1200);
const tin = base.elements[zones.digPad.id] as unknown as { points: readonly Record<string, unknown>[] };
const raisedTinModel = { ...base, elements: { ...base.elements, [zones.digPad.id]: {
  ...tin, points: tin.points.map((p) => ({ ...p, elevation: Number(p.elevation) + 0.25 })),
} } } as unknown as ModelState;
const raisedTinZones = deriveRuleZones(raisedTinModel);
assert.equal(measuredTinCutDepthMm(raisedTinZones, cutX, cutY, -1200), 1450);
const raisedDeployed = { ...deployedModel, elements: { ...deployedModel.elements, [zones.digPad.id]: raisedTinModel.elements[zones.digPad.id]! } } as unknown as ModelState;
assertAllowed(excavationDecision(deriveRuleZones(raisedDeployed), {
  ...shallowCut, depthMm: 1450, bottomElevationMm: -1200, trenchBoxId: "r14-trench-box",
}), "cut depth is measured from the current edited TIN");
const pace = excavationCycleSeconds(4.8);
assert(Math.abs(pace.seconds - 86.4) < 1e-9);
assert.match(pace.basis, /18 s\/m³ source pace.*game tuning/);
assert(Math.abs(excavationCycleSeconds(4.8, 2).seconds - 43.2) < 1e-9);

// Ladle clearance is measured from the current hook when supplied, or from
// the entire model route as a conservative fallback.
const [ladleX, ladleY] = sitePoint("zone-forge", 54000, 5000);
const [routeStartX, routeStartY] = sitePoint("zone-forge", 36000, 5000);
const [routeEndX, routeEndY] = sitePoint("zone-forge", 72000, 5000);
assertBlocked(ladleClearanceDecision(zones, ladleX, ladleY, false), "full route fallback reserves travel clearance");
assert.deepEqual(zones.ladleRoute,{a:{x:routeStartX,y:routeStartY},b:{x:routeEndX,y:routeEndY}});
assertBlocked(ladleClearanceDecision(zones, ladleX, ladleY + 3000, false), "3 m travel boundary belongs to the exclusion");
assertAllowed(ladleClearanceDecision(zones, ladleX, ladleY + 3001, false), "1 mm outside the travel boundary clears");
assertBlocked(ladleClearanceDecision(zones, ladleX, ladleY + 3000, true), "the pour exclusion extends to 6 m");
assertBlocked(ladleClearanceDecision(zones, ladleX, ladleY + 6000, true), "6 m pour boundary belongs to the exclusion");
assertAllowed(ladleClearanceDecision(zones, ladleX, ladleY + 6001, true), "1 mm outside the pour boundary clears");
assertAllowed(ladleClearanceDecision(zones, ladleX - 13000, ladleY, false, { x: ladleX + 15000, y: ladleY }), "posed hook localizes the active 3 m cylinder");
assertBlocked(ladleClearanceDecision(zones, ladleX + 15000, ladleY, false, { x: ladleX + 21000, y: ladleY }), "hook outside authored route is refused");
const washoutWater = zones.washout.water!;
const wetModel = moved(base, "r14-washout-water", { x: ladleX - washoutWater.center.x, y: ladleY - washoutWater.center.y });
const wetZones = deriveRuleZones(wetModel);
assertBlocked(washoutDecision(wetZones), "water outside the modeled liner is refused");
assertBlocked(ladleClearanceDecision(wetZones, ladleX, ladleY + 9999, false), "wet-route steam lockout reaches 10 m");
assertAllowed(ladleClearanceDecision(wetZones, ladleX, ladleY + 10001, false), "wet-route lockout ends beyond 10 m");

// The 15 m setback checks every placed drain, rather than a fixed drain list.
const drain2 = base.elements["r14-storm-drain-2"] as unknown as Record<string, unknown>;
const [extraDrainX, extraDrainY] = sitePoint("zone-batch", 88000, -88000);
const extraDrain = { ...drain2, id: "r14-storm-drain-3", position: { x: extraDrainX, y: extraDrainY } };
const extraDrainModel = { ...base, elements: { ...base.elements, "r14-storm-drain-3": extraDrain } } as unknown as ModelState;
assertBlocked(washoutDecision(deriveRuleZones(extraDrainModel)), "a newly modeled nearby drain changes the setback");
const shiftedCurb = deriveRuleZones(moved(base, "r14-washout-east", { x: 250 }));
assertBlocked(washoutDecision(shiftedCurb), "a shifted curb breaks the basin liner");
const missingCurbModel = { ...base, elements: { ...base.elements } } as ModelState;
delete (missingCurbModel.elements as Record<string, unknown>)["r14-washout-west"];
assertBlocked(washoutDecision(deriveRuleZones(missingCurbModel)), "a missing curb breaks the basin liner");
const displacedWashoutWater = deriveRuleZones(moved(base, "r14-washout-water", { x: 6000 }));
assertBlocked(washoutDecision(displacedWashoutWater), "water outside the lined floor is refused");

// The R14 mixer keeps a rear-facing semicircle clear and cannot drive until latched.
const mixerX = zones.mixer.center.x, mixerY = zones.mixer.center.y;
assertBlocked(mixerChuteDecision(zones, mixerX - 4999, mixerY, "unlatched"), "unlatched rear sweep within 5 m is blocked");
assertBlocked(mixerChuteDecision(zones, mixerX - 4999, mixerY, "slewing"), "slewing rear sweep is blocked");
assertAllowed(mixerChuteDecision(zones, mixerX - 4999, mixerY, "latched"), "latched chute removes the sweep zone");
assertAllowed(mixerChuteDecision(zones, mixerX + 4999, mixerY, "unlatched"), "the 180 degree front half remains clear");
assertAllowed(mixerChuteDecision(zones, mixerX - 5001, mixerY, "unlatched"), "outside the 5 m rear radius is clear");
const turnedMixer = deriveRuleZones(moved(base, "r14-mixer-anchor", { rotationDeg: 90 }));
assertBlocked(mixerChuteDecision(turnedMixer, turnedMixer.mixer.center.x, turnedMixer.mixer.center.y - 4999, "unlatched"), "the sector follows the modeled mixer heading");
assertBlocked(mixerDriveDecision(false), "the truck drive interlock refuses an unlatched chute");
assertAllowed(mixerDriveDecision(true), "the truck can move with a latched chute");

console.log(JSON.stringify({
  status: "passed",
  checks: {
    utilities: zones.utilityLines.map((u) => ({ id: u.id, lengthMm: Math.round(Math.hypot(u.segment.b.x - u.segment.a.x, u.segment.b.y - u.segment.a.y)), halfWidthMm: u.halfWidthMm })),
    digTin: { id: zones.digPad.id, faces: zones.digPad.triangles.length, measuredCutDepthMm: initialCut, raisedTinDepthMm: 1450 },
    trenchBox: { parts: deployedZones.trenchBox.ids.length, lengthMm: deployedZones.trenchBox.lengthMm, widthMm: deployedZones.trenchBox.widthMm, buriedTopZMm: deployedZones.trenchBox.topZMm },
    washout: { drainClearanceMm: Math.round(zones.washout.stormDrainClearanceMm), linerWalls: zones.washout.walls.length },
    ladle: { halfWidthMm: zones.ladleTrackHalfWidthMm, routeLengthMm: Math.round(Math.hypot(zones.ladleRoute.b.x - zones.ladleRoute.a.x, zones.ladleRoute.b.y - zones.ladleRoute.a.y)) },
    excavator: { cycle4_8M3Seconds: Number(pace.seconds.toFixed(2)), basis: pace.basis },
    mixer: { headingDeg: zones.mixer.headingDeg, driveInterlock: "latched required" },
    mapDistricts: map.districts.length,
  },
}, null, 2));
