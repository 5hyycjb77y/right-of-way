import assert from "node:assert/strict";
import { createSalvage } from "../station9/salvage";
import { createReclaim, RECLAIM_RULES, type ReclaimFrame, type ReclaimRig } from "../station9/reclaim";
import {
  createYardReset,
  rectsConflict,
  YARD_RESET_RULES,
  YARD_RESPAWN_VOLUMES,
  type WorldRect,
  type YardOccupant,
  type YardResetFrame,
} from "../station9/yard-reset";

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === "object") {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function rectAround(east: number, north: number, halfE = 1.2, halfN = 3.0): WorldRect {
  return {
    minEast: east - halfE,
    maxEast: east + halfE,
    minNorth: north - halfN,
    maxNorth: north + halfN,
  };
}

// Clear apron positions: on the paved yards, outside all 9 respawn volumes
const CLEAR_RESTORING: YardOccupant = {
  id: "rig-flatbed",
  role: "restoring-rig",
  rect: rectAround(216, 70, 1.2, 3.0), // South East Salvage apron
};
const CLEAR_PARTNER: YardOccupant = {
  id: "rig-loader",
  role: "partner-rig",
  rect: rectAround(175, 52, 1.45, 3.1), // South Freight apron
};
const CLEAR_WALKER: YardOccupant = {
  id: "walker-0",
  role: "walker",
  rect: rectAround(203, 76, 0.35, 0.35), // At depot ring, outside bays
};

function makeFrame(overrides: Partial<YardResetFrame> = {}): YardResetFrame {
  return deepFreeze({
    tick: 1,
    pressed: false,
    paused: false,
    falling: false,
    carriedLoad: false,
    pendingScoop: false,
    currentGeneration: 0,
    occupants: [CLEAR_RESTORING, CLEAR_PARTNER],
    ...overrides,
  });
}

function main(): void {
  const trace: { label: string; tick: number; accepted: boolean; generation: number; reason: string }[] = [];
  const logStep = (label: string, r: ReturnType<ReturnType<typeof createYardReset>["step"]>) => {
    trace.push({ label, tick: r.tick, accepted: r.accepted, generation: r.generation, reason: r.reason });
    return r;
  };

  // --- D83: Verify exact respawn volume count & coordinates ---
  assert.equal(YARD_RESPAWN_VOLUMES.length, 9, "5 Freight stacks + 4 Salvage bays");
  const freightVols = YARD_RESPAWN_VOLUMES.filter((v) => v.zone === "freight");
  const salvageVols = YARD_RESPAWN_VOLUMES.filter((v) => v.zone === "salvage");
  assert.equal(freightVols.length, 5);
  assert.equal(salvageVols.length, 4);

  // Freight 01: east [171.971, 178.029], north [68.781, 71.219]
  assert.ok(Math.abs(freightVols[0].rect.minEast - 171.971) < 1e-6);
  assert.ok(Math.abs(freightVols[0].rect.maxEast - 178.029) < 1e-6);
  assert.ok(Math.abs(freightVols[0].rect.minNorth - 68.781) < 1e-6);
  assert.ok(Math.abs(freightVols[0].rect.maxNorth - 71.219) < 1e-6);

  // Salvage 01 with south toe strip (local maxZ = 3.46 -> world minNorth = 96 - 3.46 = 92.54)
  assert.ok(Math.abs(salvageVols[0].rect.minEast - 213.5) < 1e-6);
  assert.ok(Math.abs(salvageVols[0].rect.maxEast - 218.5) < 1e-6);
  assert.ok(Math.abs(salvageVols[0].rect.minNorth - 92.54) < 1e-6);
  assert.ok(Math.abs(salvageVols[0].rect.maxNorth - 99.0) < 1e-6);

  // 60 mm edge clearance boundary check on Salvage 01 south toe strip (minNorth = 92.54)
  const toeEdge = salvageVols[0].rect.minNorth; // 92.54
  const edgeInside = { minEast: 215, maxEast: 217, minNorth: 89.0, maxNorth: toeEdge - 0.059 };
  const edgeExact = { minEast: 215, maxEast: 217, minNorth: 89.0, maxNorth: toeEdge - 0.06 };
  const edgeClear = { minEast: 215, maxEast: 217, minNorth: 89.0, maxNorth: toeEdge - 0.061 };
  assert.equal(rectsConflict(edgeInside, salvageVols[0].rect), true, "59 mm from toe must conflict");
  assert.equal(rectsConflict(edgeExact, salvageVols[0].rect), true, "exact 60 mm edge is conservative conflict");
  assert.equal(rectsConflict(edgeClear, salvageVols[0].rect), false, "61 mm from toe is clear");

  // --- D84: Malformed, stale, incomplete, pause, held-key semantics ---
  const gate = createYardReset(0);
  assert.equal(gate.step(makeFrame({ tick: -1 })).reason, "invalid");
  assert.equal(gate.step(makeFrame({ tick: 1.5 })).reason, "invalid");
  assert.equal(gate.step(makeFrame({ occupants: [CLEAR_RESTORING] })).reason, "incomplete");
  assert.equal(gate.step(makeFrame({ occupants: [CLEAR_PARTNER] })).reason, "incomplete");
  assert.equal(
    gate.step(makeFrame({ occupants: [CLEAR_RESTORING, { ...CLEAR_PARTNER, id: CLEAR_RESTORING.id }] })).reason,
    "invalid",
    "duplicate occupant id"
  );
  assert.equal(
    gate.step(
      makeFrame({
        occupants: [CLEAR_RESTORING, { ...CLEAR_PARTNER, rect: { minEast: 10, maxEast: 5, minNorth: 0, maxNorth: 1 } }],
      })
    ).reason,
    "invalid",
    "inverted rect"
  );
  assert.equal(gate.snapshot().tick, -1, "invalid/incomplete frames must not advance clock");

  // Advance to tick 10 idle, then verify stale tick refusal
  assert.equal(gate.step(makeFrame({ tick: 10, pressed: false })).reason, "idle");
  assert.equal(gate.step(makeFrame({ tick: 10, pressed: true })).reason, "stale");
  assert.equal(gate.step(makeFrame({ tick: 9, pressed: true })).reason, "stale");
  assert.equal(gate.snapshot().held, false, "stale frame must not latch key state");

  // Pause semantics: pressing while paused must NOT auto-fire when unpaused while held
  assert.equal(logStep("press-while-paused", gate.step(makeFrame({ tick: 11, paused: true, pressed: true }))).reason, "paused");
  assert.equal(logStep("unpause-still-held", gate.step(makeFrame({ tick: 12, paused: false, pressed: true }))).reason, "held");
  // Release while paused clears held; subsequent press when unpaused fires cleanly
  assert.equal(gate.step(makeFrame({ tick: 13, paused: true, pressed: false })).reason, "paused");
  assert.equal(gate.snapshot().held, false);

  // Active fall rejects, and keeping key held after fall finishes must NOT auto-fire
  assert.equal(logStep("denied-falling", gate.step(makeFrame({ tick: 14, pressed: true, falling: true }))).reason, "falling");
  assert.equal(logStep("held-after-fall", gate.step(makeFrame({ tick: 15, pressed: true, falling: false }))).reason, "held");
  assert.equal(gate.step(makeFrame({ tick: 16, pressed: false })).reason, "idle");

  // Active carried load & pending scoop holds
  assert.equal(gate.step(makeFrame({ tick: 17, pressed: true, carriedLoad: true })).reason, "active-load");
  assert.equal(gate.step(makeFrame({ tick: 18, pressed: false })).reason, "idle");
  assert.equal(gate.step(makeFrame({ tick: 19, pressed: true, pendingScoop: true })).reason, "active-load");
  assert.equal(gate.step(makeFrame({ tick: 20, pressed: false })).reason, "idle");

  // --- D85: Occupant order independence, walker through reset volume, apron clear ---
  const intrudingWalker: YardOccupant = {
    id: "walker-0",
    role: "walker",
    rect: rectAround(221, 92.5, 0.35, 0.35), // inside Salvage 02 toe strip (minNorth 92.54)
  };
  const intrudingPartner: YardOccupant = {
    id: "rig-loader",
    role: "partner-rig",
    rect: rectAround(175, 70, 1.45, 3.1), // inside Freight 01
  };
  const orderA = createYardReset(0);
  const orderB = createYardReset(0);
  const resA = orderA.step(makeFrame({ tick: 1, pressed: true, occupants: [CLEAR_RESTORING, intrudingPartner, intrudingWalker] }));
  const resB = orderB.step(makeFrame({ tick: 1, pressed: true, occupants: [intrudingWalker, CLEAR_RESTORING, intrudingPartner] }));
  assert.deepEqual(resA, resB, "occupant order must not change rejection or conflict identity");
  assert.equal(resA.reason, "occupied");
  assert.equal(resA.conflict?.occupantId, "rig-loader");

  // Walk through reset volume: rejected while inside, accepted after walking >60 mm clear
  assert.equal(
    logStep("walker-in-toe", gate.step(makeFrame({ tick: 21, pressed: true, occupants: [CLEAR_RESTORING, CLEAR_PARTNER, intrudingWalker] }))).reason,
    "occupied"
  );
  assert.equal(gate.step(makeFrame({ tick: 22, pressed: false, occupants: [CLEAR_RESTORING, CLEAR_PARTNER, CLEAR_WALKER] })).reason, "idle");

  // --- D85: Two back-to-back resets, double press, repeated generation ---
  const r1 = logStep(
    "reset-gen-1",
    gate.step(
      makeFrame({
        tick: 23,
        pressed: true,
        currentGeneration: 0,
        occupants: [CLEAR_RESTORING, CLEAR_PARTNER, CLEAR_WALKER],
        scoreSummary: { freightDown: 3, salvageDown: 2, delivered: 1, score: 450 },
      })
    )
  );
  assert.equal(r1.accepted, true);
  assert.equal(r1.generation, 1);
  assert.ok(typeof r1.propSeed === "number");
  assert.deepEqual(r1.preservedSummary, { freightDown: 3, salvageDown: 2, delivered: 1, score: 450 });

  // Double press (held on next tick) rejected as held
  assert.equal(gate.step(makeFrame({ tick: 24, pressed: true, currentGeneration: 1 })).reason, "held");
  // Stale generation (repeating generation 0) rejected without consuming key release
  assert.equal(gate.step(makeFrame({ tick: 25, pressed: false, currentGeneration: 0 })).reason, "generation-mismatch");
  assert.equal(gate.step(makeFrame({ tick: 26, pressed: false, currentGeneration: 1 })).reason, "idle");

  // Second back-to-back reset (gen 1 -> gen 2)
  const r2 = logStep(
    "reset-gen-2",
    gate.step(
      makeFrame({
        tick: 27,
        pressed: true,
        currentGeneration: 1,
        scoreSummary: { freightDown: 5, salvageDown: 4, delivered: 2, score: 900 },
      })
    )
  );
  assert.equal(r2.accepted, true);
  assert.equal(r2.generation, 2);
  assert.notEqual(r2.propSeed, r1.propSeed, "each reset generation reseeds soft props");
  assert.deepEqual(gate.snapshot().lastSummary, { freightDown: 5, salvageDown: 4, delivered: 2, score: 900 });

  // --- D86: Full clean second round with real createSalvage(5308) + createReclaim() ---
  const SEED = 5308;
  const hostState = {
    worldTick: 0,
    generation: 0,
    camera: { east: 216, north: 62, yaw: 0 },
    rigPoses: {
      flatbed: { east: 216, north: 70, heading: 90 },
      loader: { east: 221, north: 71.5, heading: 90 },
    },
    scatterSeed: SEED,
    lastRoundSummary: null as { freightDown: number; salvageDown: number; delivered: number; score: number } | null,
    roundScore: 0,
  };
  const hostReset = createYardReset(0);
  let sim = createSalvage(SEED);
  let reclaim = createReclaim();
  const initialRound1Bays = sim.bays;

  const stepReclaim = (rigs: readonly ReclaimRig[]) => {
    const f: ReclaimFrame = {
      tick: sim.tick,
      salvage: { tick: sim.tick, bays: sim.bays, bounds: sim.bounds() },
      rigs,
    };
    const out = reclaim.step(f);
    assert.equal(out.ok, true, "reclaim step must succeed");
    return out;
  };

  // Run Round 1: knock bay 0 at tick 60, let it settle, scoop & deliver bay 0 (partially cleared!)
  stepReclaim([]);
  for (let t = 1; t <= 160; t++) {
    sim.step(t === 60 ? [{ bay: 0, part: 1, owner: 0 }] : []);
    stepReclaim([]);
    hostState.worldTick++;
  }
  assert.equal(sim.bays[0].settled, true, "bay 0 settled in round 1");

  // Scoop bay 0 (24 ticks dwell) -> test active pendingScoop & carriedLoad holds
  for (let d = 0; d < RECLAIM_RULES.dwellTicks; d++) {
    sim.step([]);
    const out = stepReclaim([{ id: 1, east: 216, north: 92, speedMps: 0, use: true }]);
    hostState.worldTick++;
    if (d === 5) {
      const pending = hostReset.step(
        makeFrame({
          tick: hostState.worldTick,
          pressed: true,
          pendingScoop: true,
          currentGeneration: hostState.generation,
        })
      );
      assert.equal(pending.accepted, false);
      assert.equal(pending.reason, "active-load");
      hostReset.step(makeFrame({ tick: ++hostState.worldTick, pressed: false, currentGeneration: hostState.generation }));
    }
    if (d === RECLAIM_RULES.dwellTicks - 1) {
      assert.equal(out.events[0]?.kind, "collected");
    }
  }
  assert.equal(reclaim.snapshot().rigs[0].carry, 0, "loader carrying bay 0");

  // Try reset while carrying -> must reject
  const whileCarrying = hostReset.step(
    makeFrame({
      tick: ++hostState.worldTick,
      pressed: true,
      carriedLoad: true,
      currentGeneration: hostState.generation,
    })
  );
  assert.equal(whileCarrying.reason, "active-load");
  hostReset.step(makeFrame({ tick: ++hostState.worldTick, pressed: false, currentGeneration: hostState.generation }));

  // Deliver bay 0 to depot (203, 76) -> bay 0 now cleared (partially cleared foundations!)
  sim.step([]);
  stepReclaim([{ id: 1, east: 203, north: 76, speedMps: 0, use: false }]);
  sim.step([]);
  const deliv = stepReclaim([{ id: 1, east: 203, north: 76, speedMps: 0, use: true }]);
  assert.equal(deliv.events[0]?.kind, "delivered");
  hostState.roundScore = 300;
  assert.equal(reclaim.snapshot().claims.length, 1);

  // Even though bay 0 is cleared to foundation, a rig inside bay 0's toe strip still blocks reset!
  const blockedOnCleared = hostReset.step(
    makeFrame({
      tick: ++hostState.worldTick,
      pressed: true,
      currentGeneration: hostState.generation,
      occupants: [
        { id: "rig-flatbed", role: "restoring-rig", rect: rectAround(216, 93.0, 1.2, 0.5) },
        CLEAR_PARTNER,
      ],
    })
  );
  assert.equal(blockedOnCleared.reason, "occupied");
  assert.equal(blockedOnCleared.conflict?.volumeId, "Salvage 01");
  hostReset.step(makeFrame({ tick: ++hostState.worldTick, pressed: false, currentGeneration: hostState.generation }));

  // Move clear and press reset -> accepted! Recreate shed & reclaim, reseed scatter, preserve unrelated state
  const preResetPoses = structuredClone(hostState.rigPoses);
  const preResetCamera = structuredClone(hostState.camera);
  const preResetWorldTick = ++hostState.worldTick;

  const accepted = logStep(
    "round1-to-round2-reset",
    hostReset.step(
      makeFrame({
        tick: preResetWorldTick,
        pressed: true,
        currentGeneration: hostState.generation,
        scoreSummary: { freightDown: 2, salvageDown: 2, delivered: 1, score: hostState.roundScore },
      })
    )
  );
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.generation, 1);

  // Host applies accepted reset on tick boundary
  hostState.generation = accepted.generation;
  hostState.lastRoundSummary = accepted.preservedSummary ?? null;
  hostState.roundScore = 0;
  hostState.scatterSeed = accepted.propSeed!;
  sim = createSalvage(SEED);
  reclaim = createReclaim();
  stepReclaim([]);

  // Verify clean Round 2 state & preservation of unrelated state
  assert.deepEqual(sim.bays, initialRound1Bays, "round 2 starts from exact initial seed 5308");
  assert.equal(sim.tick, 0, "fresh salvage clock");
  assert.deepEqual(reclaim.snapshot().claims, [], "no stale claims");
  assert.deepEqual(reclaim.snapshot().rigs, [], "no carried rubble or active scoop");
  assert.equal(hostState.roundScore, 0, "no orphan score");
  assert.deepEqual(hostState.lastRoundSummary, { freightDown: 2, salvageDown: 2, delivered: 1, score: 300 });
  assert.deepEqual(hostState.rigPoses, preResetPoses, "rig poses preserved");
  assert.deepEqual(hostState.camera, preResetCamera, "camera preserved");
  assert.equal(hostState.worldTick, preResetWorldTick, "world time preserved");
  assert.notEqual(hostState.scatterSeed, SEED, "soft props reseeded");

  console.log(
    JSON.stringify(
      {
        status: "PASS",
        volumesChecked: YARD_RESPAWN_VOLUMES.length,
        edgeClearanceMm: YARD_RESET_RULES.edgeClearanceM * 1000,
        round2Seed: SEED,
        round2ScatterSeed: hostState.scatterSeed,
        trace,
      },
      null,
      2
    )
  );
}

main();
