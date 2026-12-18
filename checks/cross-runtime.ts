import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInThisContext} from "node:vm";
import {decode,digest,checkpoint} from "../spine/history";
import {replayWitness} from "../spine/referee";
import {newMatch} from "../spine/match";
import {heldAtDoor} from "../mech/door";
// The two clearance witnesses from v0.2 results/cross-runtime.txt. Both verdicts
// were a 60 mm game buffer refusal. Do not use the rounded report to decide it.
const a={lower:39.306907134169684,upper:39.30690713421884,at:95.43888888888883,required:0};
const b={...a,lower:39.306907134170594,upper:39.30690713421611};
assert.notEqual(digest(a),digest(b));
assert.deepEqual(replayWitness(a),replayWitness(b));
assert.notDeepEqual(replayWitness(a),replayWitness({...b,lower:b.lower+.001}));
// v4 full Crossdock watch, tick 9978. The additional door message must
// normalize its copy of the witness just like the main 60 mm buffer call.
const door=(upper:number)=>heldAtDoor({state:"clear",clearance:[{obstacle:"door:bay-w-south-right:bay-w-south-right-far-leaf:held",lower:54.01242853824417,upper,at:52.275,required:0}]} as Parameters<typeof heldAtDoor>[0]);
assert(door(54.012428538288326));
assert.deepEqual(door(54.012428538288326),door(54.012428538287416));
assert.notDeepEqual(door(54.012428538288326),door(54.013428538287416));
async function test(){
 const capture=runInThisContext(readFileSync("checks/out/runtime-source.js","utf8")+"\nRowSource.capture");
 const record=JSON.parse(await capture(),decode);
 assert.equal(record.inputs.length,600);assert.equal(record.hashes.length,2);
 const g=await newMatch(record.seed,undefined,undefined,record.worker,record.options);
 try{
  g.warmup();
  const shut=g.m.state.shut;
  for(const id of Object.keys(shut).filter(id=>id.endsWith("-far-leaf"))){
   const part=g.m.model.elements[id];
   assert.ok(part?.kind==="part");
   assert.equal(shut[id][0].rotDeg,part.rotationDeg,"use the authored axis, not an inverse tangent computed from corners");
  }
  assert.equal(Object.keys(shut).filter(id=>id.endsWith("-far-leaf")).length,8);
  for(const frame of record.inputs) await g.step(frame,true);
  assert.deepEqual(g.m.hashes,record.hashes);
  assert.deepEqual(checkpoint(g.m),record.final);
  assert.equal(digest(g.m.log),digest(record.events));
  console.log("Tick 82 paired witness regression and 600-tick minified-browser to Node replay passed",record.final);
 }finally{g.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
