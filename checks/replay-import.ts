import assert from "node:assert/strict";
import {garage, walker} from "../garage";
import {chair} from "../chair";
import {roster} from "../spine/bots";
import {parseReplay} from "../spine/replay-bounds";
import {TRAP_RECEIPTS, WorkerReceiptNotRechecked} from "../mech/replay-worker";
import {CLASSIC_REPLAY, SURF_REPLAY, SURF_VERSION} from "../physics/surface";

const crewIds = roster().map(crew => crew.id);
const machineIds = [...garage, walker, chair].map(machine => machine.type);
const mapSha = "a".repeat(64);

/** Small wire examples only; real save and worker rechecks live in worker-save checks. */
function archive(format: string, physics?: string): Record<string, unknown> {
  const v3 = format === "right-of-way/3";
  const common = {
    seed: 5308,
    roster: crewIds.map(id => ({id, type: "walker", human: false})),
    inputs: [Object.fromEntries(crewIds.map(id => [id, {throttle: 0, steer: 0, buttons: 0}]))],
    worker: [],
    hashes: [],
    events: [],
    policy: "shape-only example",
  };
  if (v3) return {
    ...common,
    format,
    options: {mode: "capture-the-beacon", variant: "classic"},
    final: {tick: 1, sha: "b".repeat(64), continuation: "c".repeat(64)},
  };
  return {
    ...common,
    format,
    map: "crossdock",
    mapSha,
    options: {map: "crossdock", mode: "capture-the-beacon", variant: "classic", ...(physics ? {physics} : {})},
    final: {tick: 1, map: "crossdock", mapSha, sha: "b".repeat(64), continuation: "c".repeat(64)},
  };
}

const parse = (value: unknown) => parseReplay(JSON.stringify(value), crewIds, machineIds);

function run() {
  const historical = parse(archive("right-of-way/3"));
  assert.equal(historical.format, "right-of-way/3");
  assert.deepEqual(historical.worker, [], "worker-free legacy archives normalize to an empty receipt list");
  assert.equal(historical.workerSchema, undefined, "worker-free archives do not declare a receipt schema");

  const classic = parse(archive(CLASSIC_REPLAY));
  assert.equal(classic.format, CLASSIC_REPLAY);
  assert.deepEqual(classic.worker, [], "classic worker-free archives retain an empty receipt list");

  const surface = parse(archive(SURF_REPLAY, SURF_VERSION));
  assert.equal(surface.format, SURF_REPLAY);
  assert.equal(surface.options.physics, SURF_VERSION);

  const receipt = {
    tick: 0,
    crew: crewIds[0],
    key: "shape-only",
    geometryDigest: "d".repeat(64),
    result: {status: "not-proven", reason: "worker-unavailable", radiusMm: 3000, visited: 0, blocked: 0, refined: 0, work: 0},
  };
  for (const value of [archive("right-of-way/3"), archive(SURF_REPLAY, SURF_VERSION)]) {
    const withReceipt = {...value, worker: [receipt], workerSchema: TRAP_RECEIPTS};
    const imported = parse(withReceipt);
    assert.equal(imported.workerSchema, TRAP_RECEIPTS);
    assert.equal(imported.worker.length, 1);
    assert.throws(() => parse({...withReceipt, workerSchema: undefined}), WorkerReceiptNotRechecked);
  }

  assert.throws(() => parse(archive(SURF_REPLAY)), /movement rules do not match|option set/,
    "the surface archive version requires its independent physics field");
  console.log(JSON.stringify({
    passed: 5,
    checks: ["legacy v3 worker-free import", "v4 classic dispatch", "v4 SURF/1 dispatch", "receipt schema independent of archive version", "surface version requires physics"],
    simulated: false,
    workerEvidenceRechecked: false,
  }));
}

try { run(); }
catch (error) { console.error(error); process.exitCode = 1; }
