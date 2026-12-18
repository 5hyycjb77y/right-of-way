import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { roster } from "../spine/bots";
import { decode, digest, checkpoint } from "../spine/history";
import { newMatch } from "../spine/match";
import { saveRecord } from "../spine/record";
import { machine, walker } from "../garage";
import { LEGACY_REPLAY, SURF_REPLAY, SURF_VERSION, replayPhysics } from "../physics/surface";

async function main() {
  const old = JSON.parse(gunzipSync(readFileSync(process.argv[2]!)).toString("utf8"), decode);
  assert.equal(old.format, LEGACY_REPLAY);
  assert.equal(old.options?.physics, undefined);
  assert.equal(old.inputs.length, 18_000);
  assert.equal(replayPhysics(old.format, old.options?.physics), undefined);

  const crews = roster();
  assert.equal(crews.length, old.roster.length);
  for (const [index, crew] of crews.entries()) {
    const saved = old.roster[index];
    assert.equal(crew.id, saved.id);
    crew.human = saved.human;
    crew.def = saved.type === "walker" ? walker : machine(saved.type);
    crew.mast = crew.def.mast?.loweredTop ?? 0;
  }
  assert.equal(old.worker.length, 0, "a different movement model cannot reuse old trap receipts");

  const game = await newMatch(old.seed, crews, undefined, [], { ...old.options, physics: SURF_VERSION });
  try {
    game.warmup();
    for (const frame of old.inputs) await game.step(frame, true);
    const out = saveRecord(game.m);
    assert.equal(out.format, SURF_REPLAY);
    assert.equal(out.options.physics, SURF_VERSION);
    assert.equal(replayPhysics(out.format, out.options.physics), SURF_VERSION);
    assert.equal(digest(out.inputs), digest(old.inputs));
    assert.equal(out.hashes.length, old.hashes.length);
    const changes = out.hashes.filter((hash, index) => hash.sha !== old.hashes[index].sha ||
      hash.continuation !== old.hashes[index].continuation);
    console.log(JSON.stringify({ scope: "same recorded inputs; not a separately generated bot match",
      source: { hash: old.final, checkpoints: old.hashes.length, events: old.events.length },
      candidate: { hash: checkpoint(game.m), archiveDigest: digest(out), checkpoints: out.hashes.length,
        events: out.events.length, scores: game.m.scores, initialDifferentCheckpoint: changes[0]?.tick ?? null,
        differentCheckpoints: changes.length } }, null, 2));
  } finally {
    game.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
