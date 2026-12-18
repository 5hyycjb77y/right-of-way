import assert from "node:assert/strict";
import { workerDispatch } from "../mech/trap-worker";
import { roster } from "../spine/bots";
import type { TrapResult } from "../mech/trap";

// Fixed, legitimate open-yard jobs on a local test port. No live networking.
const crews = roster();
const port = new EventTarget();
const messages: { serial: number }[] = [];
const submit = workerDispatch(Object.assign(port, { postMessage: (message: { serial: number }) => messages.push(message) }));
const controls = crews.map(c => ({ vehicle: c.def, pose: c.pose, obstacles: [] }));
const outcome: string[] = [];
const normal: TrapResult = {
  status: "not-proven", reason: "roomy-escape", radiusMm: 3000,
  visited: 2, blocked: 0, refined: 0, work: 2,
};
const tell = (serial: number) => port.dispatchEvent(new MessageEvent("message", { data: { serial, result: normal } }));
for (const job of controls) submit(job, result => outcome.push(result.reason));
assert.equal(messages.length, 8);
assert.equal(outcome.length, 0);
tell(messages[0].serial);
assert.deepEqual(outcome, ["roomy-escape"]);
submit(controls[0], result => outcome.push(result.reason));
assert.equal(messages.length, 9, "one taken slot may be reused on the next sample");
submit(controls[0], result => outcome.push(result.reason));
assert.equal(messages.length, 9, "the ninth simultaneous normal request is not enqueued");
assert.deepEqual(outcome, ["roomy-escape", "worker-unavailable"]);
for (const request of messages.slice(1)) tell(request.serial);
assert.equal(outcome.filter(reason => reason === "roomy-escape").length, 9);
submit(controls[0], result => outcome.push(result.reason));
submit.close();
assert.equal(outcome.at(-1), "worker-unavailable");
const before = outcome.length;
tell(messages.at(-1)!.serial);
submit.close();
assert.equal(outcome.length, before, "normal page disposal detaches completion");
console.log("A normal eight-request cohort drains, admission stays bounded, and page disposal settles pending work once.");

const perCrew=workerDispatch(Object.assign(new EventTarget(),{postMessage:()=>{}}));
const one={...controls[0],crew:crews[0].id};
const calls:string[]=[];
perCrew(one,r=>calls.push(r.reason));
perCrew(one,r=>calls.push(r.reason));
assert.deepEqual(calls,["worker-unavailable"]);
perCrew.close();
assert.deepEqual(calls,["worker-unavailable","worker-unavailable"]);
console.log("A crew holds at most one outstanding worker slot.");

// Advance only the worker host deadline. Keep real event delivery, respond
// after timeout, and verify that the released callback cannot score twice.
const nativeTimeout=globalThis.setTimeout;
let expire:(()=>void)|undefined,deadline:number|undefined,terminated=0;
const silent=Object.assign(new EventTarget(),{postMessage:()=>{},terminate:()=>{terminated++}});
const timeoutResults:TrapResult[]=[];
const timed=workerDispatch(silent);
try{
 globalThis.setTimeout=((f:()=>void,ms:number)=>{expire=f;deadline=ms;return 1}) as unknown as typeof setTimeout;
 timed(one,r=>timeoutResults.push(r));
}finally{globalThis.setTimeout=nativeTimeout}
assert.equal(deadline,30000);assert(expire);expire();
silent.dispatchEvent(new MessageEvent("message",{data:{serial:1,result:normal}}));
assert.equal(terminated,1);
assert.deepEqual(timeoutResults.map(r=>[r.status,r.reason]),[["not-proven","worker-unavailable"]]);
console.log("30-second deadline settles once as Not proven and discards a late reply.");
