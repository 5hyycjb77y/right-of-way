import assert from "node:assert/strict";
import {newMatch} from "../spine/match";
import {saveRecord} from "../spine/record";
import {encode} from "../spine/history";
import {MAX_BYTES, parseReplay, readReplayBlob, serializeReplay} from "../spine/replay-bounds";
import {garage, walker} from "../garage";
import {chair} from "../chair";
import {roster} from "../spine/bots";

/** Keep bounded save decoding and save preflight covered independently of the worker replay gate. */
async function runWorkerSaveBounds() {
  const crews = roster();
  const crewIds = crews.map(crew => crew.id);
  const machineIds = [...garage, walker, chair].map(machine => machine.type);
  const match = await newMatch(5308, crews);
  try {
    match.warmup();
    await match.step();
    const record = saveRecord(match.m);
    assert.deepEqual(record.worker, [], "a worker-free save stays worker-free");
    assert.ok(!Object.hasOwn(record, "workerSchema"), "empty worker history has no receipt schema");

    const text = serializeReplay(record);
    const bytes = await readReplayBlob(new Blob([text], {type: "application/json"}));
    assert.equal(new TextDecoder("utf-8", {fatal: true}).decode(bytes), text,
      "bounded Blob read preserves the serialized save bytes");
    const archive = parseReplay(bytes, crewIds, machineIds);
    assert.equal(archive.inputs.length, 1);
    assert.deepEqual(archive.worker, []);

    // JSON punctuation and escaped quotes inside strings must not count as structure.
    const district = "[]{}:,\"\\".repeat(12);
    const escaped = JSON.stringify({...record, options: {...record.options, district}}, encode);
    const escapedArchive = parseReplay(escaped, crewIds, machineIds);
    assert.equal(escapedArchive.options.district, district);

    assert.throws(() => parseReplay(" ".repeat(MAX_BYTES + 1), crewIds, machineIds), /size limit/);
    const expandedUtf8 = JSON.stringify("あ".repeat(Math.floor(MAX_BYTES / 3) + 1));
    assert.ok(expandedUtf8.length < MAX_BYTES, "UTF-8 expansion case fits the string-length limit");
    assert.throws(() => parseReplay(expandedUtf8, crewIds, machineIds), /size limit/);
    assert.throws(() => parseReplay("[".repeat(49) + "0" + "]".repeat(49), crewIds, machineIds), /too deep/);
    assert.throws(() => parseReplay("[" + "0,".repeat(2_500_000) + "0]", crewIds, machineIds), /item budget/);

    const invalidUtf8 = await readReplayBlob(new Blob([Uint8Array.of(0xc0, 0xaf)]));
    assert.throws(() => parseReplay(invalidUtf8, crewIds, machineIds), /UTF-8/);

    // A hostile stream can lie about Blob.size; enforce the limit while reading too.
    const chunk = new Uint8Array(1024 * 1024);
    let emitted = 0;
    const oversized = {
      size: 0,
      stream: () => new ReadableStream<Uint8Array>({
        pull(controller) {
          if (emitted++ < 25) controller.enqueue(chunk);
          else controller.close();
        },
      }),
    } as Blob;
    await assert.rejects(readReplayBlob(oversized), /size limit/);

    console.log("Bounded worker-free save round-trip and decode limits passed.");
  } finally {
    match.close();
  }
}

runWorkerSaveBounds().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
