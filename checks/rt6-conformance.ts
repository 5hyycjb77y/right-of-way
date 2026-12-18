import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {garage, walker} from "../garage";
import {chair} from "../chair";
import {roster} from "../spine/bots";
import {parseReplay} from "../spine/replay-bounds";
import {checkpointMatches, nextLogPosition, preflightReadback} from "../spine/replay-conformance";
import {CLASSIC_REPLAY, SURF_REPLAY, SURF_VERSION} from "../physics/surface";
import {DEFAULT_SPEC, specHash} from "../avatar/spec";

const crewIds = roster().map(crew => crew.id);
const machineIds = [...garage, walker, chair].map(machine => machine.type);
const mapSha = "a".repeat(64);
let passed = 0;
const test = (name: string, check: () => void) => { check(); passed++; console.log("PASS", name); };

function sample(format = CLASSIC_REPLAY, physics?: string): Record<string, unknown> {
  const v3 = format === "right-of-way/3";
  const common = {
    seed: 0,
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

const accepted = (value: unknown) => preflightReadback(value, crewIds, machineIds);

test("neutral v4 controls pass the one-frame wire contract", () => {
  assert.deepEqual(accepted(sample()), {format: CLASSIC_REPLAY, ticks: 1, events: 0, checkpoints: 0, workers: 0, workerEvidence: "none"});
});
test("legacy v3 and SURF/1 versions dispatch independently", () => {
  assert.equal(accepted(sample("right-of-way/3")).format, "right-of-way/3");
  assert.equal(accepted(sample(SURF_REPLAY, SURF_VERSION)).format, SURF_REPLAY);
});
test("missing crew is rejected by the dense frame gate", () => {
  const controls = (sample().inputs as Record<string, unknown>[])[0]!;
  const missing = {...controls}; delete missing[crewIds[0]!];
  assert.throws(() => accepted({...sample(), inputs: [missing]}), /controls at tick 0/);
});
test("nonnumeric and out-of-range controls are rejected", () => {
  const frame = (sample().inputs as Record<string, unknown>[])[0]!;
  assert.throws(() => accepted({...sample(), inputs: [{...frame, [crewIds[0]!]: {throttle: "n/a", steer: 0, buttons: 0}}]}), /controls at tick 0/);
  assert.throws(() => accepted({...sample(), inputs: [{...frame, [crewIds[0]!]: {throttle: 1.01, steer: 0, buttons: 0}}]}), /controls at tick 0/);
});
test("checkpoint tick must match the replay length", () => {
  const value = sample();
  const final = value.final as Record<string, unknown>;
  assert.throws(() => accepted({...value, final: {...final, tick: 2}}), /checkpoint positions/);
});
test("checkpoint comparison checks tick, model hash and continuation hash", () => {
  const point = {tick: 1, sha: "b".repeat(64), continuation: "c".repeat(64)};
  assert.equal(checkpointMatches(point, point), true);
  assert.equal(checkpointMatches({...point, tick: 2}, point), false);
  assert.equal(checkpointMatches({...point, sha: "d".repeat(64)}, point), false);
  assert.equal(checkpointMatches({...point, continuation: "d".repeat(64)}, point), false);
});
test("log positions permit omitted ordinals but reject repeats and regressions", () => {
  assert.equal(nextLogPosition(4, 10, 4, 13, 9), true);
  assert.equal(nextLogPosition(4, 10, 5, 10, 9), false);
  assert.equal(nextLogPosition(4, 10, 5, 9, 9), false);
  assert.equal(nextLogPosition(4, 10, 3, 13, 9), false);
  assert.equal(nextLogPosition(4, 10, 10, 13, 9), false);
});
test("event chronology is checked before replay", () => {
  const value = sample();
  assert.doesNotThrow(() => accepted({...value, events: [{tick: 1, ordinal: 3}]}));
  assert.throws(() => accepted({...value, events: [{tick: 1, ordinal: 0}]}), /invalid tick or event order/);
  assert.throws(() => accepted({...value, events: [{tick: 1, ordinal: 3, modeEvent: {tick: 1, seq: 2}}]}), /log position/);
});
test("worker schema is independent from the archive version", () => {
  const row = {tick: 0, crew: crewIds[0], key: "test-only", geometryDigest: "d".repeat(64),
    result: {status: "not-proven", reason: "worker-unavailable", radiusMm: 3000, visited: 0, blocked: 0, refined: 0, work: 0}};
  assert.equal(accepted({...sample("right-of-way/3"), worker: [row], workerSchema: "trap-recheck/1"}).workerEvidence, "present");
  assert.equal(accepted({...sample(SURF_REPLAY, SURF_VERSION), worker: [row], workerSchema: "trap-recheck/1"}).workerEvidence, "present");
  assert.throws(() => accepted({...sample(SURF_REPLAY, SURF_VERSION), worker: [row]}), /older or unknown receipt format/);
});
test("malformed JSON and missing SURF/1 physics are refused", () => {
  assert.throws(() => parseReplay("[", crewIds, machineIds), /incomplete or not valid JSON/);
  assert.throws(() => accepted(sample(SURF_REPLAY)), /map or option set/);
});
test("paired ranked body options pass while partial or invalid values fail", () => {
  const base = sample();
  const options = base.options as Record<string, unknown>;
  const look = {spec: DEFAULT_SPEC, hash: specHash(DEFAULT_SPEC)};
  assert.doesNotThrow(() => accepted({...base, options: {...options, bodyMode: "ranked", crewLooks: {[crewIds[0]!]: look}}}));
  assert.throws(() => accepted({...base, options: {...options, bodyMode: "casual"}}), /option set/);
  assert.throws(() => accepted({...base, options: {...options, bodyMode: "competitive", crewLooks: {[crewIds[0]!]: look}}}), /option set/);
  assert.throws(() => accepted({...base, options: {...options, bodyMode: "casual", crewLooks: []}}), /option set/);
});

const archivePath = process.argv[2];
if (archivePath) {
  const file = readFileSync(archivePath);
  const bytes = file[0] === 31 && file[1] === 139 ? gunzipSync(file, {maxOutputLength: 24 * 1024 * 1024}) : file;
  const record = parseReplay(bytes, crewIds, machineIds);
  test("supplied historical archive passes the bounded parser", () => {
    assert.equal(record.format, "right-of-way/3");
    assert.equal(record.inputs.length, 18_000);
    assert.equal(record.hashes.length, 60);
    assert.equal(record.events.length, 2_818);
    assert.equal(record.worker.length, 0);
  });
}

console.log(JSON.stringify({passed, archive: archivePath ?? "not supplied", simulated: false, provenanceAuthenticated: false}));
