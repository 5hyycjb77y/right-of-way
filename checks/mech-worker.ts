import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { workerDispatch } from "../mech/trap-worker";
import {roster} from "../spine/bots";
import {closed,start} from "./mech-trap";
import {proveTrap} from "../mech/trap";
import type { TrapResult } from "../mech/trap";

// Use the actual browser bundle. Only translate the message interface for this Node thread.
const fromBasis = createRequire(resolve("../../moves-answer/package.json"));
const build: typeof import("../../../moves-answer/node_modules/esbuild") = fromBasis("esbuild");
const bundle = build.buildSync({ entryPoints: ["mech/trap-entry.ts"], bundle: true, write: false,
  platform: "browser", target: "es2022", format: "iife", minify: true, nodePaths: [resolve("../../moves-answer/node_modules")] });
const worker = new Worker(`
  const { parentPort } = require("node:worker_threads");
  globalThis.postMessage = data => parentPort.postMessage(data);
  parentPort.on("message", data => globalThis.onmessage({ data }));
  ${bundle.outputFiles[0]!.text}
`, { eval: true });
const port = new EventTarget();
worker.on("message", data => port.dispatchEvent(new MessageEvent("message", { data })));
worker.on("error", e => { throw e; });
const dispatch = workerDispatch(Object.assign(port, { postMessage: (msg: unknown) => worker.postMessage(msg) }));
const victim = roster()[0]!;
const failedPort = new EventTarget();
const lost = workerDispatch(Object.assign(failedPort, { postMessage() {} }));
let failures = 0;
const expectFailure = (r: TrapResult) => {
  assert.equal(r.status, "not-proven"); assert.equal(r.reason, "worker-unavailable"); failures++;
};
const job = { vehicle: victim.def, pose: victim.pose, obstacles: [] };
lost(job, expectFailure);
failedPort.dispatchEvent(new Event("error"));
lost(job, expectFailure);
assert.equal(failures, 2, "both in-flight and future requests fail without scoring");
console.log("Worker failure returns not-proven to in-flight and future requests.");
const run = () => new Promise<TrapResult>(done => dispatch({ vehicle: victim.def, pose: victim.pose, obstacles: [] }, done));
Promise.all([run(), run()]).then(async results => {
  const reply=await new Promise<TrapResult>(done=>dispatch({vehicle:victim.def,pose:start,obstacles:closed},done));
  assert.deepEqual(reply,proveTrap(victim.def,start,closed));console.log("closed worker",reply.status,reply.work);
  assert.equal(results.length, 2);
  assert.ok(results.every(r => r.status === "not-proven"));
  console.log("Browser worker bundle replies to two independent requests, open yard never trapped.");
}).finally(() => worker.terminate());
