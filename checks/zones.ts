import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, executeCommand, withUpgradePolicy, type Command, type ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { PackSet, withPackSet } from "../../../moves-answer/packages/bim-kernel/src/packs";
import { CIVIL_PACK } from "../../../moves-answer/packages/bim-pack-civil/src/pack";
import { PLUMBING_GAS_PACK } from "../../../moves-answer/packages/bim-pack-plumbing/src/pack";
import { buildWorks } from "../works/world";
import {
  deriveRuleZones, excavationDecision, ladleClearanceDecision, mixerChuteDecision, mixerDriveDecision, utilityDigDecision, washoutDecision,
} from "../works/rules.big-w";
import { adaptWorkRegistry, activeWetZoneIds, beginDrySweep, guardPlanBite, guardPreparedCut, markWetRoute, mixerZoneTransition, wetRouteActive } from "../zone-host";
import { ladleZones, contains, daylightAction, mixerDrive, mixerZones, spoilPlacement, utilityZonesForRuns, washout, type XYZ } from "../mech/zones";
import { DIG_ENVELOPE, excavatorSpec, biteFootprint, toyUtility } from "../mech/excavator";
import { gradeBite, previewGrade } from "../mech/dig";
import type { planBite } from "../mech/dig";

const WORKS_GRADE_LEVEL = "works-yard";
function moved(model: ModelState, id: string, delta: { x?: number; y?: number; z?: number; rotationDeg?: number }): ModelState {
  const source = model.elements[id] as unknown as { position: { x: number; y: number }; offsetMm?: number; rotationDeg?: number };
  if (!source) throw new Error(`Missing test part ${id}`);
  const { x = 0, y = 0, z = 0, rotationDeg } = delta;
  return { ...model, elements: { ...model.elements, [id]: { ...source, position: { x: source.position.x + x, y: source.position.y + y }, offsetMm: (source.offsetMm ?? 0) + z, ...(rotationDeg === undefined ? {} : { rotationDeg }) } } } as ModelState;
}
function square(x: number, y: number, half: number) { return [{ x: x - half, y: y - half }, { x: x + half, y: y - half }, { x: x + half, y: y + half }, { x: x - half, y: y + half }] as const; }
function centre(points: readonly { x: number; y: number }[]) { return points.reduce((p, q) => ({ x: p.x + q.x / points.length, y: p.y + q.y / points.length }), { x: 0, y: 0 }); }
function assertAgreement(a: boolean, b: boolean, label: string) { assert.equal(a, b, `D12 and BIG-W disagree: ${label}`); }

async function main() {
  // Preserve the original BIG-W Works yard as the historical parity fixture.
  const { model: base } = buildWorks({ originalYard: true });
  const works = deriveRuleZones(base);
  const adapt = (model: ModelState, zones: typeof works) => adaptWorkRegistry(model, zones, { stormDrainPartIds: ["r14-storm-drain-1", "r14-storm-drain-2"], unsloped: true });
  const d12 = adapt(base, works);
  const utility = utilityZonesForRuns(d12.dig.locatedRuns ?? []);
  assert.equal(works.utilityLines.length, 2);
  assertAgreement(!utilityDigDecision(works, 62000, 76000, "machine").allowed, utility.some(z => contains(z, { x: 62000, y: 76000, z: 0 })), "machine at located water main");
  assertAgreement(utilityDigDecision(works, 62000, 78001, "machine").allowed, !utility.some(z => contains(z, { x: 62000, y: 78001, z: 0 })), "machine 2 m beyond the run side");

  const shallowProposal = { x: 62000, y: 72000, lengthMm: 4000, widthMm: 1000, depthMm: 1199, bottomElevationMm: -1199, spoilSetbackMm: 1000 } as const;
  const shallow = previewGrade(d12.model, gradeBite(WORKS_GRADE_LEVEL, shallowProposal.x, shallowProposal.y, shallowProposal.lengthMm, shallowProposal.widthMm, shallowProposal.depthMm));
  const shallowGuard = guardPreparedCut(d12.model, shallow, d12.dig);
  assertAgreement(excavationDecision(works, shallowProposal).allowed, shallowGuard.allowed, "1199 mm cut beside the staged box");
  assert(shallowGuard.allowed);
  const deepProposal = { ...shallowProposal, depthMm: 1200, bottomElevationMm: -1200 };
  const deep = previewGrade(d12.model, gradeBite(WORKS_GRADE_LEVEL, deepProposal.x, deepProposal.y, deepProposal.lengthMm, deepProposal.widthMm, deepProposal.depthMm));
  const deepGuard = guardPreparedCut(d12.model, deep, d12.dig);
  assertAgreement(excavationDecision(works, deepProposal).allowed, deepGuard.allowed, "1200 mm cut with the box staged away from the pad");
  assert(!deepGuard.allowed);
  assert.equal(deepGuard.stage, "unknown"); // The registered assembly is present in the model but not deployed at grade.

  const deployed = ["north", "south", "east", "west"].reduce((m, side) => moved(m, `r14-trench-box-${side}`, { x: -10000, y: -23800, z: -3600 }), base);
  const deployedRules = deriveRuleZones(deployed);
  const deployedD12 = adapt(deployed, deployedRules);
  assert.equal(deployedRules.trenchBox.complete, true);
  const placedDeep = previewGrade(deployedD12.model, gradeBite(WORKS_GRADE_LEVEL, deepProposal.x, deepProposal.y, deepProposal.lengthMm, deepProposal.widthMm, deepProposal.depthMm));
  const placedGuard = guardPreparedCut(deployedD12.model, placedDeep, deployedD12.dig);
  const parityGaps: { readonly scenario: string; readonly work: boolean; readonly d12: boolean; readonly detail: string }[] = [];
  const legacyNominal = excavationDecision(deployedRules, { ...deepProposal, trenchBoxId: deployedRules.trenchBox.id }).allowed;
  assert(legacyNominal && !placedGuard.allowed);
  assert.equal(placedGuard.stage, "cut");
  assert.equal(placedGuard.cut?.blocks.length, 8);
  parityGaps.push({ scenario: "BIG-W nominal 4000x1000 vs D12 Civil candidate rim", work: legacyNominal, d12: placedGuard.allowed, detail: "The D12 gradeBite floor is 4000x1000 mm with a 100 mm rim on every side (4200x1200 overall); it exceeds the placed box opening." });

  // Equal physical bounds must agree: D12 floor 4000x1000 has a 4200x1200 rim,
  // so BIG-W receives those actual outer bounds. Both correctly refuse the box.
  const sameFootprint = { ...deepProposal, lengthMm: 4200, widthMm: 1200, trenchBoxId: deployedRules.trenchBox.id };
  assertAgreement(excavationDecision(deployedRules, sameFootprint).allowed, placedGuard.allowed, "same 4200x1200 physical cut boundary");
  assert(!placedGuard.allowed);

  // The clear case compares equal 4000x1000 outer bounds: D12 floor 3800x800 plus its 100 mm rim.
  const clearFootprint = { ...deepProposal, lengthMm: 4000, widthMm: 1000, trenchBoxId: deployedRules.trenchBox.id };
  const clearPrepared = previewGrade(deployedD12.model, gradeBite(WORKS_GRADE_LEVEL, deepProposal.x, deepProposal.y, 3800, 800, deepProposal.depthMm));
  const clearGuard = guardPreparedCut(deployedD12.model, clearPrepared, deployedD12.dig);
  assertAgreement(excavationDecision(deployedRules, clearFootprint).allowed, clearGuard.allowed, "same 4000x1000 physical cut boundary with taper");
  assert(clearGuard.allowed);

  const lip = guardPreparedCut(d12.model, shallow, d12.dig, { spoilFootprint: square(63800, 72000, 80) });
  const safeSpoil = guardPreparedCut(d12.model, shallow, d12.dig, { spoilFootprint: square(66000, 72000, 80) });
  assert.equal(lip.allowed, false); assert.equal(lip.stage, "spoil"); assert(safeSpoil.allowed);
  assert(!excavationDecision(works, { ...shallowProposal, spoilSetbackMm: 500 }).allowed);
  assert(excavationDecision(works, { ...shallowProposal, spoilSetbackMm: 1500 }).allowed);
  assert.equal(spoilPlacement([], []).allowed, false);

  const basinPoint = centre(works.washout.floor.corners);
  const workWashout = washoutDecision(works).allowed;
  const d12Washout = (adapted: ReturnType<typeof adaptWorkRegistry>, point = basinPoint) => washout(adapted.model, point, adapted.linedZoneIds, adapted.stormDrainZoneIds).allowed;
  assertAgreement(workWashout, d12Washout(d12), "initial contained lined washout basin");
  const displacedWater = moved(base, "r14-washout-water", { x: 6000 });
  const displacedRules = deriveRuleZones(displacedWater);
  const displacedD12 = adapt(displacedWater, displacedRules);
  assertAgreement(washoutDecision(displacedRules).allowed, d12Washout(displacedD12), "washout water displaced outside the basin");

  // Native ladle radius, wet-route refusal and its timed broom/evaporation recovery.
  const hook = { partId: "r14-ladle-run", pose: { x: 54000, y: 5000, z: 6000 }, groundZ: 0, pouring: false, route: [{ x: 54000, y: 8000 }], wetZoneIds: d12.wetZoneIds };
  const travel = ladleZones(d12.model, hook)[0]!;
  assertAgreement(ladleClearanceDecision(works, 54000, 7999, false, { x: 54000, y: 5000 }).allowed, !contains(travel, { x: 54000, y: 7999, z: 0 }), "2999 mm ladle travel boundary");
  assertAgreement(ladleClearanceDecision(works, 54000, 8001, false, { x: 54000, y: 5000 }).allowed, !contains(travel, { x: 54000, y: 8001, z: 0 }), "3001 mm ladle travel boundary");
  const wetModel = moved(base, "r14-washout-water", { x: 54000 - 90000, y: 5000 + 88000 });
  const wetWorks = deriveRuleZones(wetModel);
  const wetD12 = adapt(wetModel, wetWorks);
  const wetHook = { ...hook, pose: { x: 54000, y: 5000, z: 6000 }, route: [{ x: 54000, y: 8000 }], wetZoneIds: wetD12.wetZoneIds };
  const wet = ladleZones(wetD12.model, wetHook);
  const workWet = (x: number) => ladleClearanceDecision(wetWorks, x, 5000, false, { x: 54000, y: 5000 }).allowed;
  assertAgreement(workWet(63999), !wet.some(z => contains(z, { x: 63999, y: 5000, z: 6000 })), "wet route 9999 mm from the water marker");
  assertAgreement(workWet(64001), !wet.some(z => contains(z, { x: 64001, y: 5000, z: 6000 })), "wet route 10001 mm beyond the hook zone");
  const water = markWetRoute(0), sweep = beginDrySweep(water, 10);
  assert(sweep.started); assert(wetRouteActive(sweep.timer, 249)); assert(!wetRouteActive(sweep.timer, 250));
  assert(wetRouteActive(water, 2699)); assert(!wetRouteActive(water, 2700));
  assert.deepEqual(activeWetZoneIds(["water"], { water: sweep.timer }, 250), []);
  assert.deepEqual(activeWetZoneIds(["unresolved-water"], {}, 0), ["unresolved-water"]);

  // Mixer sectors follow its registered datum. Latching/stowing is free under zones;
  // the caller still performs Moves' contact check for the physical stow sweep.
  const mixer = { partId: "r14-mixer-anchor", pose: { ...works.mixer.center, z: 0 }, headingDeg: works.mixer.headingDeg, keeperAllowed: false, slewing: false };
  const chute = mixerZones(d12.model, mixer)[0]!;
  assertAgreement(!mixerChuteDecision(works, 57001, -62000, "unlatched").allowed, contains(chute, { x: 57001, y: -62000, z: 0 }), "rear chute sector");
  assertAgreement(mixerChuteDecision(works, 66999, -62000, "unlatched").allowed, !contains(chute, { x: 66999, y: -62000, z: 0 }), "front of the mixer remains open");
  assertAgreement(mixerDriveDecision(false).allowed, mixerDrive(d12.model, mixer).allowed, "unlatched mixer drive");
  const occupied: XYZ[] = [{ x: 57001, y: -62000, z: 0 }];
  assert.equal(mixerZoneTransition(d12.model, mixer, "unlatch", occupied).allowed, false);
  const stow = mixerZoneTransition(d12.model, mixer, "latch", occupied);
  assert.equal(stow.allowed, true); assert(stow.requiresMovesContact);

  // The D12 wrapper denies before native D9 motion and leaves the native receipt untouched when clear.
  const nativePacks = PackSet.create([CIVIL_PACK, PLUMBING_GAS_PACK]);
  const localEmpty: ModelState = { modelId: "D12-native-locate", revision: 0 as ModelState["revision"], elements: {}, connections: [], settings: DEFAULT_SETTINGS };
  const applyNative = (model: ModelState, command: Command) => {
    const result = withPackSet(nativePacks, () => withUpgradePolicy(() => true, () => executeCommand(model, command)));
    assert(result.ok, result.ok ? "" : result.error.message);
    return result.model;
  };
  const nativeLevel = applyNative(localEmpty, { type: "create_level", levelId: "yard", name: "Native locate fixture", elevationMm: 0 });
  const nativeRoute = applyNative(nativeLevel, toyUtility("yard", 62000, 76000, -500));
  const modelWithNativeRun = { ...d12.model, elements: { ...d12.model.elements, ...nativeRoute.elements } } as ModelState;
  assert.equal(modelWithNativeRun.elements["d9-utility-s1"]?.kind, "run_segment");
  assert.equal(modelWithNativeRun.elements["d9-utility-s1"]?.kind, "run_segment");
  const q = [10, -105, -10], fp = biteFootprint(q, 0, 0);
  const specAtUtility = excavatorSpec(DIG_ENVELOPE, q, 62000 - fp.x, 76000 - fp.y, 32);
  let nativeCalls = 0;
  const nativeReceipt = { ok: false, call: { basis: "certified", text: "Native Not proven receipt must survive", detail: { witness: "unchanged" } } } as const;
  const native = (async () => { nativeCalls++; return nativeReceipt; }) as typeof planBite;
  const guarded = guardPlanBite(native, { ...d12.dig, locatedRunSegmentIds: ["d9-utility-s1"] });
  const planner = async () => { throw new Error("Planner should not run in this wrapper fixture."); };
  const blocked = await guarded(modelWithNativeRun, modelWithNativeRun, WORKS_GRADE_LEVEL, specAtUtility, q, 350, [], planner);
  assert(!blocked.ok && blocked.call.basis === "game-rule"); assert.equal(nativeCalls, 0);
  const specClear = excavatorSpec(DIG_ENVELOPE, q, 62000 - fp.x, 86000 - fp.y, 32);
  assert.equal(await guarded(modelWithNativeRun, modelWithNativeRun, WORKS_GRADE_LEVEL, specClear, q, 350, [], planner), nativeReceipt);
  assert.equal(nativeCalls, 1);
  assert.equal(daylightAction(9).seconds, 9);

  console.log(JSON.stringify({ status: "passed", fixture: "BIG-W buildWorks({originalYard:true}) read-only snapshot", checks: ["locate adapter and wrapper-before-native", "shared shallow/deep TIN cuts and deployed four-panel trench box", "equal-footprint trench-box parity", "spoil lip preflight", "liner/drain and displaced washout water", "ladle travel/wet route plus 4 s broom and 45 s evaporation", "free mixer latch with separate Moves contact requirement"], knownParityGaps: parityGaps, timers: { sweepTicks: 240, evaporationTicks: 2700 } }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
