import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import * as original from "../rules.big-w";
import type { ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { apply, part } from "../author";
import { shiftM, shiftMm } from "../layout";
import { buildWorks } from "../world";
import {
  R14_REGISTRY,
  beginWetRouteDrySweep,
  deriveD12Registry,
  deriveRuleZones,
  d12LadleDispatchDecision,
  d12MixerDecision,
  d12MixerDriveDecision,
  d12UtilityDecision,
  d12WashoutDecision,
  matchExcavationCycleSeconds,
  mixerChuteDecision,
  mixerDriveDecision,
  mixerTransitionDecision,
  registeredLadleClearanceDecision,
  registeredLadleDispatchDecision,
  registeredTrenchDecision,
  spoilPlacementDecision,
  utilityDigDecision,
  washoutDecision,
  wetRouteTimerAt,
  type ChuteState,
  type D12RegistryInput,
  type ExcavationProposal,
} from "../rules";
import {
  contains,
  excavatorPace,
  ladleDispatch,
  ladleZones,
  mixerDrive,
  mixerZones,
  spoilPlacement,
  trenchCut,
  trenchZones,
  utilityZones,
  washout,
} from "../mech/zones";
import type { Zone as D12Zone } from "../mech/zones";
import type { Point2 } from "../rules";

type Answer = { readonly allowed: boolean; readonly reason?: string };
type Evidence = {
  readonly id: string;
  readonly bigW: unknown;
  readonly dotD12: unknown;
  readonly agree: boolean;
  readonly evidence: unknown;
};
const comparisons: Evidence[] = [];
const disagreements: Evidence[] = [];
function sitePointMm(zoneId: string, compactX: number, compactY: number): [number, number] {
  const [dx, dy] = shiftMm(zoneId);
  return [compactX + dx, compactY + dy];
}
function answer(value: { readonly allowed: boolean; readonly reason?: string; readonly refusal?: string }): Answer {
  return { allowed: value.allowed, reason: value.reason ?? value.refusal };
}
function compare(id: string, bigW: Answer, dot: Answer, evidence: unknown): void {
  const row: Evidence = { id, bigW, dotD12: dot, agree: bigW.allowed === dot.allowed, evidence };
  comparisons.push(row);
  if (!row.agree) disagreements.push(row);
}
function compareValue(id: string, bigW: unknown, dot: unknown, same: boolean, evidence: unknown): void {
  const row: Evidence = { id, bigW, dotD12: dot, agree: same, evidence };
  comparisons.push(row);
  if (!row.agree) disagreements.push(row);
}
function moved(model: ModelState, id: string, delta: { x?: number; y?: number; z?: number; rotationDeg?: number }): ModelState {
  const source = model.elements[id] as unknown as { position: Point2; offsetMm?: number; rotationDeg?: number };
  if (!source) throw new Error("Missing mutation target " + id);
  const { x = 0, y = 0, z = 0, rotationDeg } = delta;
  return {
    ...model,
    elements: {
      ...model.elements,
      [id]: {
        ...source,
        position: { x: source.position.x + x, y: source.position.y + y },
        offsetMm: (source.offsetMm ?? 0) + z,
        ...(rotationDeg === undefined ? {} : { rotationDeg }),
      },
    },
  } as ModelState;
}
function removeElement(model: ModelState, id: string): ModelState {
  const elements = { ...model.elements } as Record<string, unknown>;
  delete elements[id];
  return { ...model, elements } as unknown as ModelState;
}
function cutTin(model: ModelState, depthMm: number, translated = true): ModelState {
  const id = "gs-worksdig";
  const source = model.elements[id] as unknown as { points: readonly unknown[]; faces: readonly unknown[]; [key: string]: unknown };
  const [dx, dy] = translated ? shiftM("zone-dig") : [0, 0];
  const cx = 62 + dx, cy = 72 + dy;
  const corners = [
    [cx - 2, cy - 0.5, 0], [cx + 2, cy - 0.5, 0], [cx + 2, cy + 0.5, 0], [cx - 2, cy + 0.5, 0],
    [cx - 1.75, cy - 0.25, -depthMm / 1000], [cx + 1.75, cy - 0.25, -depthMm / 1000],
    [cx + 1.75, cy + 0.25, -depthMm / 1000], [cx - 1.75, cy + 0.25, -depthMm / 1000],
  ];
  const points = corners.map(([easting, northing, elevation], index) => ({
    id: String(index + 1), easting: easting!, northing: northing!, elevation: elevation!,
  }));
  const faces: { a: number; b: number; c: number }[] = [];
  for (let side = 0; side < 4; side++) {
    const next = (side + 1) % 4;
    faces.push({ a: side, b: next, c: 4 + next }, { a: side, b: 4 + next, c: 4 + side });
  }
  faces.push({ a: 4, b: 5, c: 6 }, { a: 4, b: 6, c: 7 });
  return { ...model, elements: { ...model.elements, [id]: { ...source, points, faces } } } as unknown as ModelState;
}
function deployProtection(model: ModelState): ModelState {
  const dx = 62000 - 72000, dy = 72000 - 95800;
  let result = model;
  for (const id of R14_REGISTRY.protection.boxPartIds) result = moved(result, id, { x: dx, y: dy, z: -3600 });
  for (const id of R14_REGISTRY.protection.railPartIds) result = moved(result, id, { x: dx, y: dy });
  return result;
}
function resizeRails(model: ModelState, heightMm: number): ModelState {
  let result = model;
  for (const id of R14_REGISTRY.protection.railPartIds) {
    const instance = result.elements[id] as unknown as { typeId: string };
    const type = result.elements[instance.typeId] as unknown as { definition: { geometry: readonly { center: readonly number[]; size: readonly number[] }[] }; [key: string]: unknown };
    const shape = type.definition.geometry[0]!;
    const geometry = [{ ...shape, center: [shape.center[0]!, shape.center[1]!, heightMm / 2], size: [shape.size[0]!, shape.size[1]!, heightMm] }];
    result = {
      ...result,
      elements: { ...result.elements, [instance.typeId]: { ...type, definition: { ...type.definition, geometry } } },
    } as unknown as ModelState;
  }
  return result;
}
function addDrain(model: ModelState, clearanceMm: number): ModelState {
  const [dx, dy] = shiftMm("zone-batch");
  const floorRight = 92500 + dx;
  const centerX = floorRight + 450 + clearanceMm;
  return apply(model, part("r14-storm-drain-extra", centerX, -88000 + dy, -300, 900, 900, 600)) as ModelState;
}
function pileAtLip(offsetMm: number, translated = true): Point2[] {
  const [x, lipY] = translated ? sitePointMm("zone-dig", 62000, 72500) : [62000, 72500];
  const half = 50;
  const centerY = lipY + offsetMm + half;
  return [{ x: x - half, y: centerY - half }, { x: x + half, y: centerY - half },
    { x: x + half, y: centerY + half }, { x: x - half, y: centerY + half }];
}
function directDotUtility(model: ModelState, x: number, y: number, action: "machine" | "hand-daylight"): Answer {
  try {
    const adapter = deriveD12Registry(model);
    const hit = utilityZones(adapter.model, adapter.locateIds).some((zone) => contains(zone, { x, y, z: 0 }));
    return { allowed: action === "hand-daylight" || !hit, reason: hit ? "located utility corridor" : "clear" };
  } catch (error) {
    return { allowed: false, reason: "unknown registry held: " + String(error) };
  }
}
function directDotWashout(model: ModelState, input: D12RegistryInput = {}): Answer {
  try {
    const zones = deriveRuleZones(model), adapter = deriveD12Registry(model, input);
    return answer(washout(adapter.model, zones.washout.floor.center, adapter.linedZoneIds, adapter.drainZoneIds));
  } catch (error) {
    return { allowed: false, reason: "unknown registry held: " + String(error) };
  }
}
function directDotTrench(start: ModelState, current: ModelState, unsloped = true): Answer {
  try {
    const input = { unsloped };
    const a = deriveD12Registry(start, input), b = deriveD12Registry(current, input);
    return answer(trenchCut(a.model, b.model, "gs-worksdig", b.protection));
  } catch (error) {
    return { allowed: false, reason: "unknown protection held: " + String(error) };
  }
}
function directDotSpoil(start: ModelState, current: ModelState, pile: readonly Point2[]): Answer {
  try {
    const a = deriveD12Registry(start), b = deriveD12Registry(current);
    const zones = trenchZones(a.model, b.model, "gs-worksdig", b.protection);
    return answer(spoilPlacement(zones, pile));
  } catch (error) {
    return { allowed: false, reason: "unknown spoil zone held: " + String(error) };
  }
}
function directDotLadle(model: ModelState, hook: { x: number; y: number; z: number }, pouring: boolean, point: { x: number; y: number; z: number }, input: D12RegistryInput = {}): Answer {
  try {
    const adapter = deriveD12Registry(model, input), zones = deriveRuleZones(model);
    const call = {
      partId: R14_REGISTRY.ladlePartId, pose: hook, groundZ: zones.ladlePourPad.zMin, pouring,
      route: [zones.ladleRoute.a, zones.ladleRoute.b], wetZoneIds: adapter.wetRouteZoneIds,
    };
    const hit = ladleZones(adapter.model, call).find((zone) => contains(zone, point));
    return { allowed: !hit, reason: hit?.refusal ?? "clear" };
  } catch (error) {
    return { allowed: false, reason: "unknown ladle route held: " + String(error) };
  }
}
function directDotMixer(model: ModelState, x: number, y: number, state: ChuteState): Answer {
  try {
    const adapter = deriveD12Registry(model), zones = deriveRuleZones(model);
    const request = {
      partId: R14_REGISTRY.mixerPartId,
      pose: { x: zones.mixer.center.x, y: zones.mixer.center.y, z: 0 },
      headingDeg: zones.mixer.headingDeg, keeperAllowed: state === "latched", slewing: state === "slewing",
    };
    const hit = mixerZones(adapter.model, request).find((zone) => contains(zone, { x, y, z: 0 }));
    return { allowed: !hit, reason: hit?.refusal ?? "clear" };
  } catch (error) {
    return { allowed: false, reason: "unknown mixer pose held: " + String(error) };
  }
}
function directDotMixerDrive(model: ModelState, state: ChuteState): Answer {
  try {
    const adapter = deriveD12Registry(model), zones = deriveRuleZones(model);
    return answer(mixerDrive(adapter.model, {
      partId: R14_REGISTRY.mixerPartId,
      pose: { x: zones.mixer.center.x, y: zones.mixer.center.y, z: 0 },
      headingDeg: zones.mixer.headingDeg, keeperAllowed: state === "latched", slewing: state === "slewing",
    }));
  } catch (error) {
    return { allowed: false, reason: "unknown mixer pose held: " + String(error) };
  }
}

const { model: base } = buildWorks();
const { model: compactBase } = buildWorks({ compactYard: true });
const originalElementIds = Object.keys(base.elements).sort();
const adapter = deriveD12Registry(base);
assert.deepEqual(Object.keys(base.elements).sort(), originalElementIds, "adapter must not persist registry geometry");
assert.notEqual(adapter.model.elements, base.elements, "D12 receives a derived immutable snapshot");

// R21: width and longitudinal boundaries, square end caps, and a moved native asset.
const baseRules = deriveRuleZones(base);
const water = baseRules.utilityLines.find((line) => line.partId === "r14-utility-water")!;
const u = water.segment;
const ux = (u.b.x - u.a.x) / Math.hypot(u.b.x - u.a.x, u.b.y - u.a.y);
const uy = (u.b.y - u.a.y) / Math.hypot(u.b.x - u.a.x, u.b.y - u.a.y);
const side = { x: -uy, y: ux };
const at = (along: number, lateral: number) => ({
  x: u.a.x + ux * along + side.x * lateral,
  y: u.a.y + uy * along + side.y * lateral,
});
const utilityPoints = [
  { id: "utility-midline", p: at(Math.hypot(u.b.x - u.a.x, u.b.y - u.a.y) / 2, 0), action: "machine" as const, allowed: false },
  { id: "utility-hand-daylight", p: at(4000, 0), action: "hand-daylight" as const, allowed: true },
  { id: "utility-width-boundary-1000", p: at(9000, 1000), action: "machine" as const, allowed: false },
  { id: "utility-width-outside-1001", p: at(9000, 1001), action: "machine" as const, allowed: true },
  { id: "utility-endcap-boundary-1000", p: at(Math.hypot(u.b.x - u.a.x, u.b.y - u.a.y) + 1000, 0), action: "machine" as const, allowed: false },
  { id: "utility-endcap-outside-1001", p: at(Math.hypot(u.b.x - u.a.x, u.b.y - u.a.y) + 1001, 0), action: "machine" as const, allowed: true },
  { id: "utility-square-endcap-corner", p: at(Math.hypot(u.b.x - u.a.x, u.b.y - u.a.y) + 800, 800), action: "machine" as const, allowed: false },
];
for (const entry of utilityPoints) {
  const bigW = utilityDigDecision(baseRules, entry.p.x, entry.p.y, entry.action);
  const dot = directDotUtility(base, entry.p.x, entry.p.y, entry.action);
  compare(entry.id, answer(bigW), dot, { point: entry.p, expectedAllowed: entry.allowed });
}
const movedWater = moved(base, "r14-utility-water", { y: 5000 });
const [utilityX, utilityY] = sitePointMm("zone-dig", 62000, 76000);
for (const [id, point] of ([
  ["utility-after-move", { x: utilityX, y: utilityY + 5000 }],
  ["utility-old-position-clears", { x: utilityX, y: utilityY }],
] as const)) {
  compare(id, answer(utilityDigDecision(deriveRuleZones(movedWater), point.x, point.y, "machine")),
    directDotUtility(movedWater, point.x, point.y, "machine"), { movedPart: "r14-utility-water", point });
}
const missingLocate = removeElement(base, "r14-utility-water");
compare("utility-missing-declared-locate-holds",
  answer(utilityDigDecision(deriveRuleZones(missingLocate), utilityX, utilityY, "machine")),
  directDotUtility(missingLocate, utilityX, utilityY, "machine"), { missingPart: "r14-utility-water" });

// R22: TIN mutations straddle both depth thresholds; box and guardrail must be placed.
const proposal = (depthMm: number, unsloped = true): ExcavationProposal => ({
  x: sitePointMm("zone-dig", 62000, 72000)[0], y: sitePointMm("zone-dig", 62000, 72000)[1], lengthMm: 4000, widthMm: 1000, depthMm,
  spoilSetbackMm: 1001, trenchBoxId: "r14-trench-box", unsloped,
});
const trenchCases = [
  { id: "trench-1199-staged", depth: 1199, deployed: false, unsloped: true },
  { id: "trench-1200-staged", depth: 1200, deployed: false, unsloped: true },
  { id: "trench-1200-protected", depth: 1200, deployed: true, unsloped: true },
  { id: "trench-2400-boundary", depth: 2400, deployed: true, unsloped: true },
  { id: "trench-2401-barricade-placed", depth: 2401, deployed: true, unsloped: true },
  { id: "trench-2401-sloped", depth: 2401, deployed: true, unsloped: false },
];
for (const test of trenchCases) {
  const current = cutTin(test.deployed ? deployProtection(base) : base, test.depth);
  const bigW = registeredTrenchDecision(current, proposal(test.depth, test.unsloped), test.unsloped);
  const dot = directDotTrench(base, current, test.unsloped);
  compare(test.id, answer(bigW), dot, { depthMm: test.depth, placedBox: test.deployed, unsloped: test.unsloped });
}
const deepNoRails = cutTin(removeElement(deployProtection(base), R14_REGISTRY.protection.railPartIds[0]!), 2401);
compare("trench-2401-one-barricade-rail-missing",
  answer(registeredTrenchDecision(deepNoRails, proposal(2401))),
  directDotTrench(base, deepNoRails), { missingRail: R14_REGISTRY.protection.railPartIds[0] });
const lowRails = cutTin(resizeRails(deployProtection(base), 1099), 2401);
compare("trench-2401-barricade-1099",
  answer(registeredTrenchDecision(lowRails, proposal(2401))),
  directDotTrench(base, lowRails), { physicalRailHeightMm: 1099 });
const exactRails = cutTin(deployProtection(base), 2401);
compare("trench-2401-barricade-1100",
  answer(registeredTrenchDecision(exactRails, proposal(2401))),
  directDotTrench(base, exactRails), { physicalRailHeightMm: 1100 });

const shallowCut = cutTin(base, 1199);
const spoilStart = deriveD12Registry(base), spoilCurrent = deriveD12Registry(shallowCut);
const spoilZones = trenchZones(spoilStart.model, spoilCurrent.model, "gs-worksdig", spoilCurrent.protection);
for (const distanceMm of [999, 1000, 1001]) {
  const pile = pileAtLip(distanceMm);
  compare("spoil-lip-" + distanceMm,
    answer(spoilPlacementDecision(proposal(1199), pile)),
    answer(spoilPlacement(spoilZones, pile)),
    { lipClearanceMm: distanceMm, d12Bands: spoilZones.filter((zone) => zone.rule === "22-spoil").length });
}

// R23/R26: source pace remains visible; ranked pace is four times faster.
const sourcePace = excavatorPace(4.8);
const matchPace = matchExcavationCycleSeconds(4.8);
const dotMatchPace = excavatorPace(4.8, 0.25);
compareValue("pace-ruling-26-4.8m3", matchPace.seconds, dotMatchPace.seconds,
  Math.abs(matchPace.seconds - dotMatchPace.seconds) < 1e-9,
  { sourcePaceSeconds: sourcePace.seconds, matchLabel: matchPace.basis, source: matchPace.source });

// R24: hook and route follow actual placed runway geometry; compare load, height and water limits.
const ladleZonesBase = deriveRuleZones(base);
const routeMid = {
  x: (ladleZonesBase.ladleRoute.a.x + ladleZonesBase.ladleRoute.b.x) / 2,
  y: (ladleZonesBase.ladleRoute.a.y + ladleZonesBase.ladleRoute.b.y) / 2,
};
const ladlePart = base.elements[R14_REGISTRY.ladlePartId] as unknown as { offsetMm?: number; typeId: string };
const ladleType = base.elements[ladlePart.typeId] as unknown as { definition: { geometry: readonly { center: readonly number[]; size: readonly number[] }[] } };
const loadGeometry = ladleType.definition.geometry[0]!;
const hook = { x: routeMid.x, y: routeMid.y, z: (ladlePart.offsetMm ?? 0) + loadGeometry.center[2]! };
for (const test of [
  { id: "ladle-travel-center", point: { x: hook.x, y: hook.y, z: 1000 }, pouring: false },
  { id: "ladle-travel-boundary-3000", point: { x: hook.x + 3000, y: hook.y, z: 1000 }, pouring: false },
  { id: "ladle-travel-outside-3001", point: { x: hook.x + 3001, y: hook.y, z: 1000 }, pouring: false },
  { id: "ladle-pour-boundary-6000", point: { x: hook.x + 6000, y: hook.y, z: 1000 }, pouring: true },
  { id: "ladle-pour-outside-6001", point: { x: hook.x + 6001, y: hook.y, z: 1000 }, pouring: true },
  { id: "ladle-above-hook", point: { x: hook.x, y: hook.y, z: hook.z + 1 }, pouring: false },
]) {
  compare(test.id,
    answer(registeredLadleClearanceDecision(base, test.point.x, test.point.y, test.point.z, test.pouring, hook)),
    directDotLadle(base, hook, test.pouring, test.point),
    { point: test.point, hook, runwayMm: [ladleZonesBase.ladleRoute.a, ladleZonesBase.ladleRoute.b] });
}
const washoutWater = ladleZonesBase.washout.water!;
const wetWater = moved(base, "r14-washout-water", { x: hook.x - washoutWater.center.x, y: hook.y - washoutWater.center.y });
for (const [id, point] of [
  ["wet-route-hook-zone", { x: hook.x + 9999, y: hook.y, z: 1000 }],
  ["wet-route-boundary-10000", { x: hook.x + 10000, y: hook.y, z: 1000 }],
  ["wet-route-outside-10001", { x: hook.x + 10001, y: hook.y, z: 1000 }],
] as const) {
  compare(id,
    answer(registeredLadleClearanceDecision(wetWater, point.x, point.y, point.z, false, hook)),
    directDotLadle(wetWater, hook, false, point),
    { waterMovedOnRoute: true, point, hook });
}
compare("wet-route-dispatch-blocks",
  answer(registeredLadleDispatchDecision(wetWater, { ...hook }, false)),
  answer(d12LadleDispatchDecision(wetWater, { ...hook }, false)),
  { waterMovedOnRoute: true, route: [ladleZonesBase.ladleRoute.a, ladleZonesBase.ladleRoute.b] });
const dryTimer = beginWetRouteDrySweep({ wetSinceSeconds: 0 }, 10);
const dryAtFour = wetRouteTimerAt(dryTimer, 14);
const evaporated = wetRouteTimerAt({ wetSinceSeconds: 0 }, 45);
const dryAdapter = deriveD12Registry(wetWater, { wetRouteActive: dryAtFour.active });
const dryHookZones = ladleZones(dryAdapter.model, {
  partId: R14_REGISTRY.ladlePartId, pose: hook, groundZ: ladleZonesBase.ladlePourPad.zMin,
  pouring: false, route: [ladleZonesBase.ladleRoute.a, ladleZonesBase.ladleRoute.b], wetZoneIds: dryAdapter.wetRouteZoneIds,
});
compareValue("wet-route-broom-clears-after-4s",
  { active: dryAtFour.active, clearedBy: dryAtFour.clearedBy },
  { activeWetZones: dryHookZones.some((zone) => zone.rule === "24-wet") },
  !dryAtFour.active && !dryHookZones.some((zone) => zone.rule === "24-wet"),
  { timer: dryAtFour, basis: dryAtFour.basis });
const evaporatedAdapter = deriveD12Registry(wetWater, { wetRouteActive: evaporated.active });
const evaporatedHookZones = ladleZones(evaporatedAdapter.model, {
  partId: R14_REGISTRY.ladlePartId, pose: hook, groundZ: ladleZonesBase.ladlePourPad.zMin,
  pouring: false, route: [ladleZonesBase.ladleRoute.a, ladleZonesBase.ladleRoute.b], wetZoneIds: evaporatedAdapter.wetRouteZoneIds,
});
compareValue("wet-route-evaporates-after-45s",
  { active: evaporated.active, clearedBy: evaporated.clearedBy },
  { activeWetZones: evaporatedHookZones.some((zone) => zone.rule === "24-wet") },
  !evaporated.active && !evaporatedHookZones.some((zone) => zone.rule === "24-wet"),
  { timer: evaporated, basis: evaporated.basis });

// R25/R27: chute footprint, keeper, and free stow rule use the same physical mixer anchor.
const mixerBase = deriveRuleZones(base);
const rear = { x: mixerBase.mixer.center.x - 5000, y: mixerBase.mixer.center.y };
for (const state of ["unlatched", "slewing", "latched"] as const) {
  compare("mixer-rear-boundary-" + state,
    answer(mixerChuteDecision(mixerBase, rear.x, rear.y, state)),
    directDotMixer(base, rear.x, rear.y, state),
    { state, point: rear, headingDeg: mixerBase.mixer.headingDeg });
}
for (const [id, point, state] of [
  ["mixer-rear-outside-5001", { x: mixerBase.mixer.center.x - 5001, y: mixerBase.mixer.center.y }, "unlatched" as const],
  ["mixer-front-plane", { x: mixerBase.mixer.center.x + 1, y: mixerBase.mixer.center.y }, "unlatched" as const],
  ["mixer-rear-plane", { x: mixerBase.mixer.center.x, y: mixerBase.mixer.center.y }, "unlatched" as const],
] as const) {
  compare(id, answer(mixerChuteDecision(mixerBase, point.x, point.y, state)), directDotMixer(base, point.x, point.y, state), { point, state });
}
const turnedMixer = moved(base, R14_REGISTRY.mixerPartId, { rotationDeg: 90 });
const turnedZones = deriveRuleZones(turnedMixer);
const rotatedRear = { x: turnedZones.mixer.center.x, y: turnedZones.mixer.center.y - 5000 };
compare("mixer-rotated-rear-boundary",
  answer(mixerChuteDecision(turnedZones, rotatedRear.x, rotatedRear.y, "unlatched")),
  directDotMixer(turnedMixer, rotatedRear.x, rotatedRear.y, "unlatched"),
  { point: rotatedRear, headingDeg: turnedZones.mixer.headingDeg });
for (const state of ["latched", "unlatched", "slewing"] as const) {
  compare("mixer-drive-" + state,
    answer(mixerDriveDecision(state === "latched")),
    directDotMixerDrive(base, state),
    { state });
}
compare("mixer-stowing-free",
  answer(mixerTransitionDecision(mixerBase, rear.x, rear.y, "latched")),
  directDotMixer(base, rear.x, rear.y, "latched"),
  { targetState: "latched", movesSweep: "separate certified contact check" });

// R21/R14 source boundaries for washout parts and registered drains.
const washoutCases: { id: string; model: ModelState; input?: D12RegistryInput }[] = [
  { id: "washout-initial", model: base },
  { id: "washout-curb-touch-1mm", model: moved(base, "r14-washout-east", { x: 1 }) },
  { id: "washout-curb-gap-2mm", model: moved(base, "r14-washout-east", { x: 2 }) },
  { id: "washout-water-contained-boundary", model: moved(base, "r14-washout-water", { x: 250 }) },
  { id: "washout-water-outside-1mm", model: moved(base, "r14-washout-water", { x: 251 }) },
  { id: "washout-curb-moved-250mm", model: moved(base, "r14-washout-east", { x: 250 }) },
  { id: "washout-curb-missing", model: removeElement(base, "r14-washout-west") },
];
for (const test of washoutCases) {
  compare(test.id, answer(washoutDecision(deriveRuleZones(test.model))),
    directDotWashout(test.model, test.input), { mutation: test.id });
}
for (const clearance of [14999, 15000, 15001]) {
  const model = addDrain(base, clearance);
  const drains = [...R14_REGISTRY.stormDrains, { partId: "r14-storm-drain-extra", zoneId: "r14-registry-drain-extra" }];
  const input = { stormDrains: drains };
  compare("washout-drain-clearance-" + clearance,
    answer(washoutDecision(deriveRuleZones(model))),
    directDotWashout(model, input),
    { nearestDrainEdgeClearanceMm: clearance, registeredDrainCount: drains.length });
}

// Exercise the actual previously delivered code against the same fixture.
// The 800/800 corner is more than 1 m from the segment endpoint, whereas
// a 700/700 probe would still be inside the old round cap.
const historicalSHA256=createHash("sha256").update(readFileSync("rules.big-w.ts")).digest("hex");
assert.equal(historicalSHA256,"5d2a21d0169911011e94cd293c8a807fdd00a6ce70c6b1f1522f10abb11f07be");

// Keep the six pre-fix disagreements pinned to the original compact W2 frame.
// The main 56-case parity matrix above runs against the translated districts.
const compactRules = deriveRuleZones(compactBase);
const [digDx, digDy] = shiftMm("zone-dig");
const compactCapPoint = utilityPoints.find(r=>r.id==="utility-square-endcap-corner")!.p;
const compactCap = { x: compactCapPoint.x - digDx, y: compactCapPoint.y - digDy };
const compactMissingLocate = removeElement(compactBase, "r14-utility-water");
const compactProposal = (depthMm: number): ExcavationProposal => {
  const translated = proposal(depthMm);
  return { ...translated, x: translated.x - digDx, y: translated.y - digDy };
};
const compactLadlePart = compactBase.elements[R14_REGISTRY.ladlePartId] as unknown as { offsetMm?: number; typeId: string };
const compactLadleType = compactBase.elements[compactLadlePart.typeId] as unknown as { definition: { geometry: readonly { center: readonly number[]; size: readonly number[] }[] } };
const compactLadleGeometry = compactLadleType.definition.geometry[0]!;
const compactRoute = deriveRuleZones(compactBase).ladleRoute;
const compactHook = {
  x: (compactRoute.a.x + compactRoute.b.x) / 2,
  y: (compactRoute.a.y + compactRoute.b.y) / 2,
  z: (compactLadlePart.offsetMm ?? 0) + compactLadleGeometry.center[2]!,
};
const compactWater = deriveRuleZones(compactBase).washout.water!;
const compactWetWater = moved(compactBase, "r14-washout-water", {
  x: compactHook.x - compactWater.center.x, y: compactHook.y - compactWater.center.y,
});
const compactShallow = cutTin(compactBase, 1199, false);
const compactPile = pileAtLip(1000, false);
const previous:Record<string,Answer>={
  "utility-square-endcap-corner":original.utilityDigDecision(original.deriveRuleZones(compactBase),compactCap.x,compactCap.y,"machine"),
  "utility-missing-declared-locate-holds":original.utilityDigDecision(original.deriveRuleZones(compactMissingLocate),62000,76000,"machine"),
  "spoil-lip-1000":original.trenchDecision(original.deriveRuleZones(compactBase),{...compactProposal(1199),spoilSetbackMm:1000}),
  "ladle-travel-boundary-3000":original.ladleClearanceDecision(original.deriveRuleZones(compactBase),compactHook.x+3000,compactHook.y,false,compactHook),
  "ladle-pour-boundary-6000":original.ladleClearanceDecision(original.deriveRuleZones(compactBase),compactHook.x+6000,compactHook.y,true,compactHook),
  "wet-route-boundary-10000":original.ladleClearanceDecision(original.deriveRuleZones(compactWetWater),compactHook.x+10000,compactHook.y,false,compactHook),
};
const compactFixed:Record<string,Answer>={
  "utility-square-endcap-corner":answer(utilityDigDecision(compactRules,compactCap.x,compactCap.y,"machine")),
  "utility-missing-declared-locate-holds":answer(utilityDigDecision(deriveRuleZones(compactMissingLocate),62000,76000,"machine")),
  "spoil-lip-1000":answer(spoilPlacementDecision(compactProposal(1199),compactPile)),
  "ladle-travel-boundary-3000":answer(registeredLadleClearanceDecision(compactBase,compactHook.x+3000,compactHook.y,1000,false,compactHook)),
  "ladle-pour-boundary-6000":answer(registeredLadleClearanceDecision(compactBase,compactHook.x+6000,compactHook.y,1000,true,compactHook)),
  "wet-route-boundary-10000":answer(registeredLadleClearanceDecision(compactWetWater,compactHook.x+10000,compactHook.y,1000,false,compactHook)),
};
const compactDot:Record<string,Answer>={
  "utility-square-endcap-corner":directDotUtility(compactBase,compactCap.x,compactCap.y,"machine"),
  "utility-missing-declared-locate-holds":directDotUtility(compactMissingLocate,62000,76000,"machine"),
  "spoil-lip-1000":directDotSpoil(compactBase,compactShallow,compactPile),
  "ladle-travel-boundary-3000":directDotLadle(compactBase,compactHook,false,{x:compactHook.x+3000,y:compactHook.y,z:1000}),
  "ladle-pour-boundary-6000":directDotLadle(compactBase,compactHook,true,{x:compactHook.x+6000,y:compactHook.y,z:1000}),
  "wet-route-boundary-10000":directDotLadle(compactWetWater,compactHook,false,{x:compactHook.x+10000,y:compactHook.y,z:1000}),
};
const observedBeforeFix=Object.entries(previous).map(([id,bigW])=>{
  const row=comparisons.find(r=>r.id===id)!;
  assert.equal(bigW.allowed,true,id+" original compact W2");
  assert.equal(compactFixed[id]!.allowed,false,id+" repaired compact W2");
  assert.equal(compactDot[id]!.allowed,false,id+" compact D12");
  assert.equal((row.dotD12 as Answer).allowed,false,id+" translated D12");
  assert.equal((row.bigW as Answer).allowed,false,id+" translated W2");
  return {id,bigW,dotD12:compactDot[id],compactAfter:compactFixed[id],after:row.bigW,evidence:row.evidence};
});
const report = {
  status: disagreements.length ? "disagreement" : "passed",
  contract: "Independent BIG-W evaluators vs canonical Dot D12 zones on the same immutable Works fixtures",
  summary: { comparisons: comparisons.length, agreements: comparisons.length - disagreements.length, disagreements: disagreements.length },
  expectedFailures: [] as { readonly id: string; readonly expected: boolean; readonly bigW: boolean; readonly dotD12: boolean }[],
  historicalSHA256,observedBeforeFix,
  comparisons,
  disagreements,
};
const expectedResults: Readonly<Record<string, boolean>> = {
  "utility-midline": false,
  "utility-hand-daylight": true,
  "utility-width-boundary-1000": false,
  "utility-width-outside-1001": true,
  "utility-endcap-boundary-1000": false,
  "utility-endcap-outside-1001": true,
  "utility-square-endcap-corner": false,
  "utility-after-move": false,
  "utility-old-position-clears": true,
  "utility-missing-declared-locate-holds": false,
  "trench-1199-staged": true,
  "trench-1200-staged": false,
  "trench-1200-protected": true,
  "trench-2400-boundary": true,
  "trench-2401-barricade-placed": true,
  "trench-2401-sloped": true,
  "trench-2401-one-barricade-rail-missing": false,
  "trench-2401-barricade-1099": false,
  "trench-2401-barricade-1100": true,
  "spoil-lip-999": false,
  "spoil-lip-1000": false,
  "spoil-lip-1001": true,
  "ladle-travel-center": false,
  "ladle-travel-boundary-3000": false,
  "ladle-travel-outside-3001": true,
  "ladle-pour-boundary-6000": false,
  "ladle-pour-outside-6001": true,
  "ladle-above-hook": true,
  "wet-route-hook-zone": false,
  "wet-route-boundary-10000": false,
  "wet-route-outside-10001": true,
  "wet-route-dispatch-blocks": false,
  "mixer-rear-boundary-unlatched": false,
  "mixer-rear-boundary-slewing": false,
  "mixer-rear-boundary-latched": true,
  "mixer-rear-outside-5001": true,
  "mixer-front-plane": true,
  "mixer-rear-plane": false,
  "mixer-rotated-rear-boundary": false,
  "mixer-drive-latched": true,
  "mixer-drive-unlatched": false,
  "mixer-drive-slewing": false,
  "mixer-stowing-free": true,
  "washout-initial": true,
  "washout-curb-touch-1mm": true,
  "washout-curb-gap-2mm": false,
  "washout-water-contained-boundary": true,
  "washout-water-outside-1mm": false,
  "washout-curb-moved-250mm": false,
  "washout-curb-missing": false,
  "washout-drain-clearance-14999": false,
  "washout-drain-clearance-15000": true,
  "washout-drain-clearance-15001": true,
};
for (const [id, expected] of Object.entries(expectedResults)) {
  const row = comparisons.find((item) => item.id === id);
  assert.ok(row, "missing parity evidence: " + id);
  const bigAllowed = (row.bigW as Answer).allowed, dotAllowed = (row.dotD12 as Answer).allowed;
  if (bigAllowed !== expected || dotAllowed !== expected) {
    report.expectedFailures.push({ id, expected, bigW: bigAllowed, dotD12: dotAllowed });
  }
}
assert.ok(Math.abs(matchExcavationCycleSeconds(4.8).seconds - 21.6) < 1e-9);
assert.equal(matchExcavationCycleSeconds(4.8).basis.includes("game rule"), true);
report.status = disagreements.length || report.expectedFailures.length ? "failed" : "passed";
console.log(JSON.stringify(report, null, 2));
assert.equal(disagreements.length, 0, "BIG-W and Dot D12 disagree: " + JSON.stringify(disagreements));
assert.equal(report.expectedFailures.length, 0, "Parity fixtures did not follow stated game rules: " + JSON.stringify(report.expectedFailures));
