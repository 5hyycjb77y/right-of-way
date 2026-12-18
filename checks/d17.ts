import assert from "node:assert/strict";
import { withModelPacks } from "../../../moves-answer/packages/bim-kernel/src/packs";
import type { Command } from "../../../moves-answer/packages/bim-kernel/src/index";
import { Button, type Input } from "../spine/contract";
import { idle, newMatch } from "../spine/match";
import { startingGrid } from "../seats";
import { buildWorks, laneStrip } from "../works/world";
import { districtTrips } from "../works/routes";
import { spoilPlacementDecision, d12TrenchDecision, planWorksBite } from "../works/rules";
import { snapshot } from "../works/mech/toys/parts";
import { gradeBite, gradeOf } from "../works/mech/dig";
import { nativeDig, biteFootprint } from "../works/mech/excavator";
import {
  D17_CENTER, D17_CUT, D17_DEPTH_MM, D17_ROAD_CLOSURE, D17_SAFETY, D17_SOIL, D17_SPEC,
  D17_SPOIL_BOUNDS_MM, D17_STOCK_SOIL, D17_TAIL_SWING, D17_TARGET, D17_PLANT_IDS, D17_PARK_X_MM,
  D17_WORK_X_MM, commitD17Swap, prepareD17Swap,
} from "../works-patches/d17-host";
import { d17Routes } from "../works-patches/d17-routes";

const overlaps = (a: readonly number[], b: readonly number[]) =>
  Math.min(a[2]!, b[2]!) > Math.max(a[0]!, b[0]!) && Math.min(a[3]!, b[3]!) > Math.max(a[1]!, b[1]!);
const corners = ([x0, y0, x1, y1]: readonly [number, number, number, number]) => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];

async function main() {
  const stock = buildWorks({ modelId: "d17-stock" });
  const stockLaneIntersections = stock.map.lanes.flatMap((lane) => lane.polylineM.slice(1).map((b, i) => ({
    id: lane.id, strip: laneStrip(lane.polylineM[i]!, b, lane.widthM),
  }))).filter((lane) => overlaps(lane.strip, D17_STOCK_SOIL));
  assert.deepEqual(stockLaneIntersections, [], "stock Works has no road crossing the Dig soil");

  for (const bridgeDown of [true, false]) {
    const baseline = districtTrips(bridgeDown), adapted = d17Routes(bridgeDown);
    assert.equal(adapted.medianM, baseline.medianM);
    assert.equal(adapted.longestM, baseline.longestM);
    assert.deepEqual(adapted.trips.map((trip) => trip.lengthM), baseline.trips.map((trip) => trip.lengthM));
  }
  const open = d17Routes(true), closed = d17Routes(true, D17_CUT), bridgeUp = d17Routes(false, D17_CUT);
  assert.deepEqual([open.medianM, open.longestM], [380, 680]);
  assert.equal(closed.blocked.length, 1);
  assert.equal(closed.blocked[0]?.lane, "lane-ring");
  assert.equal(closed.disconnected, 0);
  assert.ok(closed.trips.some((trip, i) => trip.lengthM! > open.trips[i]!.lengthM!));
  assert.ok(closed.trips.every((trip, i) => trip.lengthM! >= open.trips[i]!.lengthM!));
  assert.equal(bridgeUp.disconnected, 0);

  const { crews, ids } = startingGrid(["flatbed", "flatbed"], "works");
  const game = await newMatch(5308, crews, undefined, undefined, { map: "works" });
  try {
    game.warmup();
    const { m } = game;
    const operatorId = ids[0]!;
    const operator = m.crews.find((crew) => crew.id === operatorId)!;
    const baseline = m.model;
    const plantPose = (model: typeof baseline) => D17_PLANT_IDS.map((id) => {
      const part = model.elements[id] as unknown as { kind?: string; position?: { x?: number; y?: number } } | undefined;
      return { id, kind: part?.kind, x: part?.position?.x, y: part?.position?.y };
    });
    const assertPlantPose = (model: typeof baseline, expectedX: number) => {
      const poses = plantPose(model);
      assert.equal(poses.length, D17_PLANT_IDS.length);
      assert.ok(poses.every((pose) => pose.kind === "part" && Math.abs(Number(pose.x) - expectedX) <= 1 &&
        Math.abs(Number(pose.y) - D17_CENTER[1]) <= 1), JSON.stringify(poses));
    };
    assertPlantPose(baseline, D17_PARK_X_MM);
    const occupiedAtWork = await prepareD17Swap({ model: baseline, baseline, stage: "open", action: "cut", bridgeDown: true,
      crews: [{ ...operator, pose: { ...operator.pose, x: D17_WORK_X_MM, y: D17_CENTER[1] } }],
      prepareScene: async () => ({ prepared: true }) });
    if (occupiedAtWork.ok) throw new Error("D17 accepted an occupied working pose");
    assert.match(occupiedAtWork.call.text, /crew occupies/);
    const occupiedAtPark = await prepareD17Swap({ model: baseline, baseline, stage: "open", action: "cut", bridgeDown: true,
      crews: [{ ...operator, pose: { ...operator.pose, x: D17_PARK_X_MM, y: D17_CENTER[1] } }],
      prepareScene: async () => ({ prepared: true }) });
    if (occupiedAtPark.ok) throw new Error("D17 accepted an occupied parking pose");
    assert.match(occupiedAtPark.call.text, /crew occupies/);
    const utilityId = "r14-utility-water", utility = baseline.elements[utilityId];
    if (utility?.kind !== "part") throw new Error("Located D17 water fixture is unavailable");

    const footprint = biteFootprint(D17_TARGET, D17_SPEC.frame.originMm[0], D17_SPEC.frame.originMm[1]);
    const workingFixture = withModelPacks(baseline.modelId, () => snapshot(baseline, [{
      type: "move_elements", ids: [...D17_PLANT_IDS], delta: { x: -20000, y: 0 },
    }]));
    const shallowMotion = nativeDig(workingFixture, D17_SPEC, []);
    assert.equal(shallowMotion.state, "clear", JSON.stringify(shallowMotion));
    assert.ok(shallowMotion.everyPoseClear, JSON.stringify(shallowMotion));

    // Put a registered service through the proposed machine bite. The same host planner must refuse it.
    const utilityFixture = withModelPacks(baseline.modelId, () => snapshot(baseline, [{
      type: "move_elements", ids: [utilityId], delta: { x: D17_CENTER[0] - utility.position.x, y: D17_CENTER[1] - utility.position.y },
    }]));
    const utilityRefusal = await planWorksBite(utilityFixture, utilityFixture, "works-yard", D17_SPEC, D17_TARGET, D17_DEPTH_MM, []);
    assert.equal(utilityRefusal.ok, false);
    assert.match(JSON.stringify(utilityRefusal), /located utility corridor|utility preflight/i);
    assert.strictEqual(m.model, baseline, "negative utility probe cannot mutate the live match");

    // The real rule checks the full one-metre buffer around the actual bite polygon.
    const cut = { x: D17_CENTER[0], y: D17_CENTER[1], lengthMm: (D17_CUT[2] - D17_CUT[0]) * 1000 - 200,
      widthMm: (D17_CUT[3] - D17_CUT[1]) * 1000 - 200, depthMm: D17_DEPTH_MM, spoilSetbackMm: 1001 };
    const top = cut.y + cut.widthMm / 2;
    const tooClose = corners([cut.x - 500, top + 400, cut.x + 500, top + 600]);
    const safePile = corners(D17_SPOIL_BOUNDS_MM);
    assert.equal(spoilPlacementDecision(cut, tooClose).allowed, false);
    assert.equal(spoilPlacementDecision(cut, safePile).allowed, true);
    assert.equal(D17_SAFETY.spoil.setbackMm, 1000);
    assert.equal(D17_SAFETY.locate.toleranceMm, 1000);
    assert.equal(D17_SAFETY.support.thresholdMm, 1200);
    assert.equal(D17_TAIL_SWING.radius, 2830);

    // A >1.2 m cut without box coverage is refused by the same R22 registry used by Works.
    const deepCommand = gradeBite("works-yard", footprint.x, footprint.y, footprint.length, footprint.width,
      D17_SAFETY.support.thresholdMm + 1) as unknown as Command;
    const deepModel = withModelPacks(baseline.modelId, () => snapshot(baseline, [deepCommand]));
    const deepProtection = d12TrenchDecision(baseline, deepModel);
    assert.equal(deepProtection.allowed, false);
    assert.match(JSON.stringify(deepProtection), /protection|trench.box/i);

    const staleCandidate = await prepareD17Swap({ model: baseline, baseline, stage: "open", action: "cut",
      bridgeDown: true, crews: [], prepareScene: async () => ({ prepared: true }) });
    assert.equal(staleCandidate.ok, true, JSON.stringify(staleCandidate));
    if (!staleCandidate.ok) throw new Error(staleCandidate.call.text);
    const stale = commitD17Swap(staleCandidate.plan, { model: { ...baseline }, baseline, stage: "open", bridgeDown: true, crews: [] });
    assert.equal(stale.ok, false);
    assert.match(stale.call.text, /changed after off-tick preparation/);

    async function runCycle(targetGame: Awaited<ReturnType<typeof newMatch>>, targetOperatorId: string) {
      const targetMatch = targetGame.m;
      const timing: { tick: number; stage: string; prepMs: number; stepMs: number; requested?: string }[] = [];
      async function tick(input: Input = idle) {
        const frame: Record<string, Input> = { [targetOperatorId]: input };
        const before = targetMatch.tick;
        const prepStart = performance.now();
        await targetGame.prepareFrame(frame);
        const prepMs = performance.now() - prepStart;
        const stepStart = performance.now();
        await targetGame.step(frame);
        const stepMs = performance.now() - stepStart;
        timing.push({ tick: before, stage: targetMatch.state.worksTrench?.stage ?? "open", prepMs, stepMs,
          ...(input.buttons & Button.Use ? { requested: input.action?.elementId } : {}) });
      }
      async function useTrench() {
        const readyTick = targetMatch.state.ready[targetOperatorId + "/" + Button.Use] ?? 0;
        while (targetMatch.tick < readyTick) await tick();
        await tick({ ...idle, buttons: Button.Use, action: { elementId: "works-trench" } });
      }

      for (const stage of ["cut", "boxed", "open"] as const) {
        await useTrench();
        assert.equal(targetMatch.state.worksTrench?.stage, stage, `D17 action did not publish ${stage}`);
        assertPlantPose(targetMatch.model, stage === "open" ? D17_PARK_X_MM : D17_WORK_X_MM);
        const active = targetMatch.state.worksTrench.driveObstacles as readonly { id: string; radius?: number }[];
        if (stage === "open") {
          assert.deepEqual(active, []);
          const surface = gradeOf(targetMatch.model);
          assert.ok(surface?.points.every((point) => Number(point.elevation) === 0));
        } else {
          assert.ok(active.some((obstacle) => obstacle.id === D17_ROAD_CLOSURE.id));
          assert.equal(active.find((obstacle) => obstacle.id === D17_TAIL_SWING.id)?.radius, D17_SAFETY.tailSwing.radiusMm);
          assert.ok(active.some((obstacle) => obstacle.id === "d17-spoil-pile"));
        }
      }
      const editCalls = targetMatch.log.filter((row) => row.call?.text.includes("trench."));
      assert.equal(editCalls.length, 3);
      const eventDetails = editCalls.map((row) => row.call?.detail as {
        safety?: unknown; kind?: string; equipmentPose?: string; plantIds?: readonly string[];
        roadClosure?: { lane: string; obstacleId: string; active: boolean };
      });
      assert.deepEqual(eventDetails.map((event) => event.kind), ["trench.closed", "trench.boxed", "trench.reopened"]);
      assert.ok(eventDetails.every((event) => event.safety));
      assert.ok(eventDetails[0]!.safety && (eventDetails[0]!.safety as any).support.status === "not-triggered");
      assert.deepEqual(eventDetails.map((event) => event.equipmentPose), ["working", "working", "parked"]);
      assert.ok(eventDetails.every((event) => event.plantIds?.length === D17_PLANT_IDS.length));
      assert.deepEqual(eventDetails.map((event) => event.roadClosure?.active), [true, true, false]);
      assert.ok(timing.length > 60, "measured every fixed game step including cooldown frames");
      const prepTimes = timing.filter((sample) => sample.requested).map((sample) => sample.prepMs);
      return { timing, eventDetails, finalModel: targetMatch.model,
        maxTickMs: Math.max(...timing.map((sample) => sample.stepMs)),
        misses: timing.filter((sample) => sample.stepMs > 4), maxPrepMs: Math.max(...prepTimes) };
    }

    // Run a complete separate match first to warm the engine/JIT. Preserve its
    // trace; the strict 4 ms gate applies to the independently-created match below.
    const warmupCycle = await runCycle(game, operatorId);
    const measuredSeats = startingGrid(["flatbed", "flatbed"], "works");
    const measuredGame = await newMatch(5308, measuredSeats.crews, undefined, undefined, { map: "works" });
    let measuredCycle!: Awaited<ReturnType<typeof runCycle>>;
    try {
      measuredGame.warmup();
      measuredCycle = await runCycle(measuredGame, measuredSeats.ids[0]!);
    } finally {
      measuredGame.close();
    }
    assert.equal(measuredCycle.misses.length, 0, JSON.stringify(measuredCycle.misses));

    const eventDetails = measuredCycle.eventDetails;
    const timing = measuredCycle.timing;
    const warmupTiming = warmupCycle.timing;
    const earth = JSON.parse(JSON.stringify(gradeOf(measuredCycle.finalModel))) as { points: { easting: number; northing: number; elevation: number }[] };
    console.log(JSON.stringify({
      status: "passed",
      fixture: "newMatch(5308, crews, undefined, undefined, {map: works}) · warmup · actual works-trench Use actions",
      variant: { stockSoilM: D17_STOCK_SOIL, d17SoilM: D17_SOIL, stockLaneIntersections: stockLaneIntersections.length },
      route: { open: { medianM: open.medianM, longestM: open.longestM }, closed: { medianM: closed.medianM, longestM: closed.longestM,
        blocked: closed.blocked, disconnected: closed.disconnected }, bridgeUpDisconnected: bridgeUp.disconnected },
      controls: { nativeMotion: { state: shallowMotion.state, allCellsClear: shallowMotion.everyPoseClear, cells: shallowMotion.count },
        utilityRefusal, deepProtection, spoilNearLipRefused: true, spoilSetbackAccepted: D17_SAFETY.spoil.setbackMm,
        staleCommitRefused: !stale.ok },
      safety: { sources: D17_SAFETY, tailSwingObstacle: D17_TAIL_SWING, spoilBoundsMm: D17_SPOIL_BOUNDS_MM },
      stages: eventDetails.map((event) => event.kind),
      bodyPoses: { plantIds: D17_PLANT_IDS, commissionedX: D17_PARK_X_MM, workingX: D17_WORK_X_MM,
        eventPoses: eventDetails.map((event) => event.equipmentPose), occupiedParkRefused: true, occupiedWorkRefused: true },
      laneClosure: eventDetails.map((event) => event.roadClosure),
      finalTin: { pointCount: earth.points.length, faceCount: 2, flat: earth.points.every((point) => point.elevation === 0) },
      timing: {
        warmupMatch: { ticks: warmupTiming.length, maxStepMs: warmupCycle.maxTickMs, over4Ms: warmupCycle.misses.length,
          maxOffTickPrepareMs: warmupCycle.maxPrepMs, samples: warmupTiming },
        measuredMatch: { ticks: timing.length, maxStepMs: measuredCycle.maxTickMs, over4Ms: measuredCycle.misses.length,
          maxOffTickPrepareMs: measuredCycle.maxPrepMs, samples: timing },
      },
      notes: { basis: "game-rule for the D17 route and stage; sourced limits are named in safety details; native checks remain independently reported",
        support: "D17 demo cut is 250 mm, so Ontario 1.2 m support threshold is not triggered; deeper unsupported cuts are refused.",
        tailSwing: "2.83 m Cat 320 reference circle is enforced as a live movement obstacle during cut/box stages.",
        spoil: "A 2 m × 2 m illustrative pile footprint is model-checked 1,001 mm beyond the D17 cut envelope; pile dimensions are game-rule." },
    }, null, 2));
    assert.equal(operator.human, true);
  } finally {
    game.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
