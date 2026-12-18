import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { newMatch, idle } from "../spine/match";
import { roster } from "../spine/bots";
import { Button, type CrewState, type Input, type MachineDef } from "../spine/contract";
import { checkpoint, digest } from "../spine/history";
import type { WorksForgeState } from "../works-patches/d16";

type Game = Awaited<ReturnType<typeof newMatch>>;
type TimedTick = { readonly scenario: string; readonly tick: number; readonly ms: number; readonly forgeScheduled: boolean };
const limitMs = 4;

function crewSet() {
  return roster().map(c => ({ ...c, human: true }));
}

function forgeState(game: Game): WorksForgeState {
  return game.m.state.worksForge as WorksForgeState;
}

function forge(game: Game) {
  assert(game.yard, "Works map must install its live yard");
  return game.yard.crane;
}

function callInput(elementId: string, action: Input["action"] = {}): Input {
  return { ...idle, buttons: Button.Use, action: { elementId, ...action } };
}

async function step(game: Game, samples: TimedTick[], scenario: string, override: Readonly<Record<string, Input>> = {}) {
  const frame: Record<string, Input> = Object.fromEntries(game.m.crews.map(c => [c.id, idle]));
  Object.assign(frame, override);
  const tick = game.m.tick;
  const start = performance.now();
  await game.step(frame);
  const ms = performance.now() - start;
  samples.push({ scenario, tick, ms, forgeScheduled: game.yard?.bank.lastScheduledRig?.id === "forge-carrier" });
  return ms;
}

async function press(game: Game, samples: TimedTick[], crew: CrewState, elementId: string, action: Input["action"], scenario: string) {
  const ready = () => Number((game.m.state.ready as Record<string, number> | undefined)?.[`${crew.id}/${Button.Use}`] ?? 0);
  while (game.m.tick < ready()) await step(game, samples, scenario);
  await step(game, samples, scenario, { [crew.id]: callInput(elementId, action) });
  await step(game, samples, scenario);
}

async function waitFor(game: Game, samples: TimedTick[], scenario: string, label: string, predicate: () => boolean, maxTicks = 1_200) {
  const start = game.m.tick;
  while (!predicate() && game.m.tick - start < maxTicks) await step(game, samples, scenario);
  assert(predicate(), `${label} did not complete: ${JSON.stringify({ tick: game.m.tick, forge: forgeState(game) })}`);
  return game.m.tick - start;
}

function timing(rows: readonly TimedTick[]) {
  const ordered = rows.map(row => row.ms).sort((a, b) => a - b);
  const misses = rows.filter(row => row.ms > limitMs).map(row => ({
    scenario: row.scenario, tick: row.tick, ms: Number(row.ms.toFixed(5)), forgeScheduled: row.forgeScheduled,
  }));
  const at = (p: number) => Number((ordered[Math.max(0, Math.ceil(ordered.length * p) - 1)] ?? 0).toFixed(5));
  return {
    n: rows.length,
    medianMs: at(.5),
    p95Ms: at(.95),
    maxMs: at(1),
    over4ms: misses.length,
    misses,
  };
}

function assertOrderedLog(game: Game) {
  assert(game.m.log.every((entry, i) => Number.isSafeInteger(entry.ordinal) &&
    entry.ordinal! > (game.m.log[i - 1]?.ordinal ?? 0)), "match log ordinals must be strictly increasing");
  assert((game.m.log.at(-1)?.ordinal ?? 0) <= game.m.state.eventOrdinal,
    "the ordered log cannot advance beyond the global event ordinal");
  assert.equal(game.m.modeState.ordinal, game.m.state.eventOrdinal,
    "unlogged mode frames and D16 receipts share the global event ordinal");
}

function makeCustomGrid(negative: "walker" | "mast") {
  const crews = crewSet();
  const operator = crews[0]!;
  const hazardCrew = crews.find(c => c.def.type === "walker")!;
  hazardCrew.id = negative === "walker" ? "negative-walker" : "negative-mast";
  const level = "works-yard";
  crews.forEach((c, i) => {
    c.pose = { x: -500_000 + i * 25_000, y: 350_000, z: 0, h: 0, level };
    c.zones = [level];
    c.v = 0;
    c.human = true;
  });
  if (negative === "mast") {
    const def: MachineDef = {
      type: "reach", name: "negative mast witness", maxSpeed: 0, accel: 0, cab: 1_400, cabX: 0,
      wheelbase: 1, track: 1, maxSteerDeg: 0,
      layers: [{ id: "body", x: [-300, 300], y: [-300, 300], z: [100, 5_200] }],
    };
    hazardCrew.def = def;
  }
  return { crews, operator, hazardCrew };
}

async function negativeRun(kind: "walker" | "mast", samples: TimedTick[], runName: string) {
  const { crews, operator, hazardCrew } = makeCustomGrid(kind);
  const startX = 204_000; // The D16 stock Forge center on the translated Works map.
  const stageY = 5_000;
  hazardCrew.pose = {
    // Keep the parked model's minimum spawn clearance at 60 mm; the first
    // proposed 250 mm move then reaches the native crew envelope.
    x: startX + (kind === "walker" ? 2_000 : 1_161), y: stageY, z: 0, h: 0, level: "works-yard",
  };
  hazardCrew.zones = ["works-yard"];
  const game = await newMatch(5308, crews, undefined, undefined, { map: "works", customGrid: true });
  try {
    game.warmup();
    const f = forge(game), start = f.x;
    assert.equal(forgeState(game).powered, true);
    const scenario = `${runName}:negative-${kind}`;
    await press(game, samples, operator, "works-ladle", { slot: 1 }, scenario);
    await waitFor(game, samples, scenario, `${kind} hold`, () => {
      const call = forgeState(game).lastCall;
      return !!call && (kind === "walker" ? /D12 exclusion/.test(call.text) : /motion held: blocked/.test(call.text));
    }, 45);
    assert.equal(f.x, start, "a rejected move must not accept a prefix");
    assert.equal(f.angle, 0);
    assert.equal(forgeState(game).receipts.length, 0);
    const held = game.m.log.findLast(entry => kind === "walker"
      ? entry.call?.text.includes("D12 exclusion")
      : entry.call?.text.includes("Forge motion held: blocked"));
    assert(held?.call);
    if (kind === "walker") {
      const detail = held.call.detail as { crew: string; rule: string; zoneBasis: string; zoneSource: string; sourceTags: { exclusion: { basis: string } } };
      assert.equal(detail.crew, hazardCrew.id);
      assert.equal(detail.rule, "24-travel");
      assert.equal(detail.zoneBasis, "game rule");
      assert.equal(detail.sourceTags.exclusion.basis, "game-rule");
      return { scenario: "D12 game-rule exclusion", tick: game.m.tick, held: held.call, xFrozenMm: f.x };
    }
    const detail = held.call.detail as { verdict: { state: string; first: number; contacts: { obstacleId: string; enterMm: number }[] } };
    assert.equal(detail.verdict.state, "blocked");
    assert(detail.verdict.contacts.some(contact => contact.obstacleId === "held/negative-mast/body"));
    assert(detail.verdict.first <= 250, "native contact must occur in the first 250 mm stroke");
    return { scenario: "native certified mast obstruction", tick: game.m.tick, held: held.call, xFrozenMm: f.x };
  } finally {
    game.close();
  }
}

async function run(runName: string) {
  const samples: TimedTick[] = [];
  const crews = crewSet();
  const game = await newMatch(5308, crews, undefined, undefined, { map: "works" });
  let primary: Record<string, unknown>;
  let final: unknown;
  let eventDigest = "";
  try {
    game.warmup();
    globalThis.gc?.();
    assert.equal(game.m.state.options.map, "works");
    assert(game.yard, "Works map installs all eight live drivers");
    assert.equal(game.yard.stats().installed, 8);
    const f = forge(game), owner = crews[0]!, initial = forgeState(game), startX = initial.x;
    const scoresBefore = [...game.m.scores];
    assert(initial.aisleChecks.allowed, "the authored gangway and pouring aisle must pass");
    assert.equal(initial.aisleChecks.gangway.basis, "sourced");
    assert.equal(initial.aisleChecks.pouringAisle.basis, "sourced");

    await press(game, samples, owner, "works-ladle", { slot: 3 }, `${runName}:controls`);
    assert.equal(f.angle, 0, "tipping at the parked stop without a charge is held");
    assert.equal(forgeState(game).receipts.length, 0);
    await press(game, samples, crews[1]!, "works-ladle", { slot: 0 }, `${runName}:controls`);
    assert.equal(forgeState(game).cargoM3, 8);
    const chargeId = forgeState(game).loaded?.id;
    assert(chargeId);
    await press(game, samples, crews[2]!, "works-ladle", { slot: 0 }, `${runName}:controls`);
    assert.equal(forgeState(game).cargoM3, 8, "a second load request cannot duplicate inventory");
    await press(game, samples, crews[3]!, "works-ladle", { slot: 3 }, `${runName}:controls`);
    assert.equal(f.angle, 0, "tipping before arrival is held");
    assert.equal(forgeState(game).receipts.length, 0);

    await press(game, samples, crews[4]!, "works-ladle", { slot: 1 }, `${runName}:travel-near`);
    await waitFor(game, samples, `${runName}:travel-near`, "first D16 travel stroke", () => f.x >= startX + 1_000, 90);
    const xAtPowerCut = f.x;
    await press(game, samples, crews[5]!, "works-forge-power", { power: false }, `${runName}:power-cut`);
    await waitFor(game, samples, `${runName}:power-cut`, "operator acknowledgement", () => forgeState(game).awaitingOperator, 45);
    const frozen = f.x, cargoAtCut = forgeState(game).cargoM3;
    assert(frozen >= xAtPowerCut);
    await (async () => { for (let i = 0; i < 24; i++) await step(game, samples, `${runName}:power-frozen`); })();
    assert.equal(f.x, frozen, "power loss freezes the accepted pose");
    assert.equal(f.angle, 0);
    assert.equal(forgeState(game).cargoM3, cargoAtCut, "power loss retains the charge");
    await press(game, samples, crews[6]!, "works-forge-power", { power: true }, `${runName}:power-restored`);
    for (let i = 0; i < 12; i++) await step(game, samples, `${runName}:power-awaiting-resume`);
    assert.equal(f.x, frozen, "restored power does not restart without a fresh command");
    assert(forgeState(game).awaitingOperator);
    await press(game, samples, crews[7]!, "works-ladle", { slot: 1 }, `${runName}:explicit-resume`);
    await waitFor(game, samples, `${runName}:explicit-resume`, "near casting bed", () => f.x === startX + 10_000, 180);
    assert.equal(f.angle, 0);
    assert.equal(forgeState(game).receipts.length, 0, "arrival alone never issues a pour receipt");
    assert.deepEqual(game.m.scores, scoresBefore, "D16 inventory must not score through the selected D11 mode");
    await press(game, samples, owner, "works-ladle", { slot: 3 }, `${runName}:pour-near`);
    await waitFor(game, samples, `${runName}:pour-near`, "near receipt", () => forgeState(game).receipts.length === 1, 90);
    const first = forgeState(game).receipts[0]!;
    assert.equal(first.crew, crews[1]!.id, "the crew that supplied the charge owns its receipt");
    assert.equal(first.basis, "certified");
    assert.equal(first.volumeM3, 8);
    assert.equal(first.seq, game.m.log.find(entry => entry.ordinal === first.seq)?.ordinal);
    const firstReceipt = JSON.parse(first.receipt) as { pourId: string; charge: string; stop: string; receiver: string; actionBasis: string; proof: { contact: string }; aisleChecks: { allowed: boolean } };
    assert.equal(firstReceipt.charge, chargeId);
    assert.equal(firstReceipt.stop, "near");
    assert.equal(firstReceipt.receiver, "d16-near-casting-bed");
    assert.equal(firstReceipt.actionBasis, "certified rigid pose");
    assert.equal(firstReceipt.proof.contact, "closed");
    assert.equal(firstReceipt.aisleChecks.allowed, true);
    assert.equal(forgeState(game).cargoM3, 0);
    assert.equal(forgeState(game).nextStop, "far");
    assert.deepEqual(game.m.scores, scoresBefore, "D16 receipt remains separate from D11 scoring");

    // A repeated pour request cannot mint inventory or a second receipt.
    await waitFor(game, samples, `${runName}:retract`, "ladle retraction", () => f.angle === 0, 120);
    await press(game, samples, crews[2]!, "works-ladle", { slot: 3 }, `${runName}:receipt-negative`);
    assert.equal(forgeState(game).receipts.length, 1);
    assert.equal(forgeState(game).cargoM3, 0);

    await press(game, samples, crews[3]!, "works-ladle", { slot: 2 }, `${runName}:travel-far`);
    await waitFor(game, samples, `${runName}:travel-far`, "far casting bed", () => f.x === startX + 20_000, 240);
    assert.equal(forgeState(game).receipts.length, 1, "far arrival also does not issue a receipt");
    await press(game, samples, crews[4]!, "works-ladle", { slot: 0 }, `${runName}:load-far`);
    const secondCharge = forgeState(game).loaded?.id;
    assert(secondCharge && secondCharge !== chargeId);
    await press(game, samples, crews[5]!, "works-ladle", { slot: 3 }, `${runName}:pour-far`);
    await waitFor(game, samples, `${runName}:pour-far`, "far receipt", () => forgeState(game).receipts.length === 2, 90);
    const state = forgeState(game), second = state.receipts[1]!;
    const secondReceipt = JSON.parse(second.receipt) as { pourId: string; charge: string; stop: string; receiver: string; actionBasis: string; proof: { contact: string } };
    assert.equal(secondReceipt.charge, secondCharge);
    assert.equal(secondReceipt.stop, "far");
    assert.equal(secondReceipt.receiver, "casting-bed");
    assert.equal(secondReceipt.actionBasis, "certified rigid pose");
    assert.equal(secondReceipt.proof.contact, "closed");
    assert.equal(second.crew, crews[4]!.id, "the crew that supplied the second charge owns its receipt");
    assert.equal(new Set(state.receipts.map(receipt => receipt.pourId)).size, 2);
    assert.deepEqual(state.tallyByTeam, { "0": 1, "1": 1 });
    assert.equal(state.cargoM3, 0);
    assert.deepEqual(game.m.scores, scoresBefore);
    assert.equal(game.m.log.filter(entry => entry.modeEvent?.kind === "pour").length, 0,
      "the Forge receipt must not be routed through D11 The Pour");
    for (const receipt of state.receipts) {
      const ledger = game.m.log.find(entry => entry.ordinal === receipt.seq);
      assert(ledger?.call?.text.includes("D16 Forge receipt accepted"));
      assert.deepEqual((ledger.call.detail as { receipt: unknown }).receipt, receipt);
    }
    assertOrderedLog(game);
    final = checkpoint(game.m);
    eventDigest = digest(game.m.log);
    primary = {
      map: game.m.state.options.map,
      installedDrivers: game.yard.stats().installed,
      initial: { xMm: startX, nearMm: startX + 10_000, farMm: startX + 20_000, aisleChecks: initial.aisleChecks },
      controls: { prematureTipHeld: true, duplicateLoadHeld: true, duplicateTipHeld: true },
      power: { cutAtMm: xAtPowerCut, frozenAtMm: frozen, restoredWithoutMotion: true, explicitResume: true, cargoRetainedM3: cargoAtCut },
      receipts: state.receipts,
      parsedReceipts: [firstReceipt, secondReceipt],
      tallyByTeam: state.tallyByTeam,
      d11ScoresUnchanged: game.m.scores,
      d11PourEvents: 0,
      eventOrdinal: game.m.state.eventOrdinal,
      final: { xMm: f.x, angleDeg: f.angle, cargoM3: f.cargoM3, nextStop: state.nextStop },
    };
  } finally {
    game.close();
  }

  const negative = [await negativeRun("mast", samples, runName), await negativeRun("walker", samples, runName)];
  const whole = timing(samples), forgeTicks = timing(samples.filter(row => row.forgeScheduled));
  return {
    engine: process.version,
    primary,
    negative,
    eventDigest,
    final,
    timing: { wholeMatch: whole, forgeScheduled: forgeTicks, samples: samples.length },
  };
}

async function main() {
  const cold = await run("cold");
  const measured = await run("measured");
  assert.deepEqual(measured.final, cold.final, "the cold and measured integrated runs must end in the same state");
  assert.equal(measured.eventDigest, cold.eventDigest, "the cold and measured receipt/event logs must match");
  const result = {
    status: measured.timing.wholeMatch.over4ms === 0 && measured.timing.forgeScheduled.over4ms === 0 ? "passed" : "timing-hold",
    capMs: limitMs,
    cold,
    measured,
  };
  writeFileSync("results/d16.json", JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({
    status: result.status,
    capMs: limitMs,
    cold: cold.timing,
    measured: measured.timing,
    eventDigest: measured.eventDigest,
  }, null, 2));
  assert.equal(measured.timing.wholeMatch.over4ms, 0,
    `measured whole-match tick exceeded the strict ${limitMs} ms gate: ${JSON.stringify(measured.timing.wholeMatch.misses)}`);
  assert.equal(measured.timing.forgeScheduled.over4ms, 0,
    `measured Forge-scheduled tick exceeded the strict ${limitMs} ms gate: ${JSON.stringify(measured.timing.forgeScheduled.misses)}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
