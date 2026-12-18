import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import type { ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import {buildWorks} from "../works/world";
import {seedWorksToys} from "../works/toys";
import { buildWorld } from "../world";
import { checkIfcRoundTrip, type ModelBootLine, type ModelBootReply } from "../boot/model-worker";

const engineRequire = createRequire(resolve(process.cwd(), "../../moves-answer/package.json"));
const esbuild = engineRequire("esbuild") as {
  build(options: Record<string, unknown>): Promise<{ outputFiles?: readonly { text: string }[] }>;
};

async function bundleWorker(): Promise<string> {
  const result = await esbuild.build({
    entryPoints: [resolve(process.cwd(), "boot/model-worker.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    write: false,
    logLevel: "silent",
  });
  const bundle = result.outputFiles?.[0]?.text;
  assert.ok(bundle, "esbuild returned the bundled worker source");
  return bundle;
}

async function runRealNodeWorker(bundle: string, model: ModelState): Promise<ModelBootLine[]> {
  const adapter = [
    "const { parentPort, workerData } = require('node:worker_threads');",
    "globalThis.postMessage = value => parentPort.postMessage(value);",
    "const module = { exports: {} };",
    "const exports = module.exports;",
    "eval(workerData.bundle);",
    "parentPort.on('message', data => {",
    "  const receive = globalThis.onmessage;",
    "  if (typeof receive !== 'function') parentPort.postMessage({ failure: 'worker entry did not install onmessage' });",
    "  else receive({ data });",
    "});",
  ].join("\n");
  const worker = new Worker(adapter, { eval: true, workerData: { bundle } });
  try {
    const snapshot = JSON.parse(JSON.stringify(model)) as ModelState;
    return await new Promise<ModelBootLine[]>((resolveLines, reject) => {
      let settled = false;
      const lines: ModelBootLine[] = [];
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      };
      const timer = setTimeout(() => fail(new Error("Node IFC worker timed out")), 60_000);
      worker.on("message", (reply: ModelBootReply) => {
        if (settled) return;
        if ("line" in reply) {
          lines.push(reply.line);
          return;
        }
        if ("done" in reply && reply.done) {
          settled = true;
          clearTimeout(timer);
          resolveLines(lines);
        } else {
          fail(new Error("failure" in reply ? reply.failure : "invalid Node IFC worker reply"));
        }
      });
      worker.once("error", fail);
      worker.once("exit", code => {
        if (!settled) fail(new Error("Node IFC worker exited before completion with code " + String(code)));
      });
      worker.postMessage({ model: snapshot });
    });
  } finally {
    await worker.terminate();
  }
}

function cloneModel(model: ModelState): ModelState {
  return JSON.parse(JSON.stringify(model)) as ModelState;
}

async function main() {
  const model = buildWorld();
  const snapshot = cloneModel(model);
  const bundle = await bundleWorker();
  const lines = await runRealNodeWorker(bundle, snapshot);
  const works=await runRealNodeWorker(bundle,seedWorksToys(buildWorks().model));
  assert.deepEqual(works.map(l=>l.label),["IFC export","IFC round trip","Sight lines"]);
  console.log("Works",JSON.stringify(works));
  assert(works[0].ok,works[0].value);
  assert(works[1].ok&&works[2].ok,JSON.stringify(works));
  assert.match(works[1].value,/52\/52 matching wall/);
  assert.match(works[2].value,/10\/10 match/);
  assert.deepEqual(lines.map(line => line.label), ["IFC export", "IFC round trip", "Sight lines"]);
  assert.ok(lines.every(line => Number.isFinite(line.ms) && line.ms >= 0));
  assert.equal(lines[0]!.ok, true, lines[0]!.value);
  // The pinned importer now round-trips this Crossdock snapshot.
  // Require full parity and retain the old level mismatch as a negative control.
  assert.equal(lines[1]!.ok, true, lines[1]!.value);
  assert.match(lines[1]!.value, /62\/62 matching wall geometries.*levels match.*openings match/);
  assert.match(lines[1]!.value, /native levels .*Yard@0/);
  assert.match(lines[1]!.value, /returned levels .*Yard@0/);
  const levelMutation = cloneModel(snapshot) as ModelState & { elements: Record<string, any> };
  const yard = Object.values(snapshot.elements).find(e => e.kind === "level" && e.name === "Yard");
  assert.ok(yard);
  levelMutation.elements[yard.id] = {...yard, name:"Shed floor"};
  assert.equal(checkIfcRoundTrip(snapshot,levelMutation).ok,false,"renaming Yard@0 must fail level parity");
  assert.equal(lines[2]!.ok, true, lines[2]!.value);
  assert.match(lines[0]!.value, /exported elements/);
  assert.match(lines[0]!.value, /IfcWall/);
  assert.match(lines[1]!.value, /matching wall geometries/);
  assert.match(lines[2]!.value, /10\/10 match/);

  const originalWalls = Object.values(snapshot.elements).filter(element => element.kind === "wall");
  assert.ok(originalWalls.length > 0);
  const wallMutation = cloneModel(snapshot) as ModelState & { elements: Record<string, any> };
  delete wallMutation.elements[originalWalls[0]!.id];
  const missingWall = checkIfcRoundTrip(snapshot, wallMutation);
  assert.equal(missingWall.ok, false, "a missing IFC wall must fail parity");

  const originalOpenings = Object.values(snapshot.elements).filter(element => element.kind === "opening");
  assert.ok(originalOpenings.length > 0);
  const openingMutation = cloneModel(snapshot) as ModelState & { elements: Record<string, any> };
  delete openingMutation.elements[originalOpenings[0]!.id];
  const missingOpening = checkIfcRoundTrip(snapshot, openingMutation);
  assert.equal(missingOpening.ok, false, "a missing IFC opening must fail parity");

  const geometryMutation = cloneModel(snapshot) as ModelState & { elements: Record<string, any> };
  geometryMutation.elements[originalWalls[0]!.id] = {
    ...originalWalls[0],
    height: originalWalls[0]!.height + 50,
  };
  const changedWallGeometry = checkIfcRoundTrip(snapshot, geometryMutation);
  assert.equal(changedWallGeometry.ok, false, "changed wall geometry must fail parity");

  console.log(lines.map(line =>
    line.label + " | " + (line.ok ? "pass" : "fail") + " | " + line.basis + " | " +
    line.ms.toFixed(2) + " ms | " + line.value,
  ).join("\n"));
  console.log("Node worker delivered all diagnostics and detected level, wall and opening mutations");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
