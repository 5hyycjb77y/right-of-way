import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {statSync,readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {newMatch} from "../spine/match";
import {MAX_BYTES,parseReplay} from "../spine/replay-bounds";
import {encode,digest,checkpoint,continuation} from "../spine/history";
import {roster} from "../spine/bots";
import {seatDef} from "../seats";
import {garage,walker} from "../garage";
import {chair} from "../chair";
import {WorkerReceiptNotRechecked} from "../mech/replay-worker";
import {validateArena} from "../spine/record";
async function run(){
 const path=process.argv[2];
 assert(statSync(path).size<=MAX_BYTES,"Replay file exceeds 24 MiB.");
 const file=readFileSync(path);
 const bytes=file[0]===31&&file[1]===139?gunzipSync(file,{maxOutputLength:MAX_BYTES}):file;
 const crews=roster();
 const machineIds=[...garage,walker,chair].map(machine=>machine.type);
 const record=parseReplay(bytes,crews.map(crew=>crew.id),machineIds);
 if(record.format==="right-of-way/3"){
  // Preserve the entire old game (geometry, dispatcher, state hash and
  // diagnostic spellings). No old tag is evidence for the v4 referee.
  if(record.worker.length)throw new WorkerReceiptNotRechecked("the historical v3 dispatcher cannot recheck worker receipts");
  console.log("Archive v3 · historical scoring labels only. Laser tags used game sight rules.");
  execFileSync(process.execPath,[resolve("checks/reference/replay-v3.cjs"),...process.argv.slice(2)],{stdio:"inherit"});
  return;
 }
 assert.ok(record.format==="right-of-way/4"||record.format==="right-of-way/4-surface-1");
 if(process.argv[3])assert.equal(record.inputs.length,Number(process.argv[3]));
 assert.equal(record.hashes.length,Math.floor(record.inputs.length/300));
 assert.equal(crews.length,record.roster.length);
 for(const [i,c] of crews.entries()){
  const r=record.roster[i];assert.equal(c.id,r.id);c.human=r.human;
  c.def=seatDef(r.type,record.map);c.mast=c.def.mast?.loweredTop??0;
 }
 const g=await newMatch(record.seed,crews,undefined,record.worker,record.options);
 try{
  validateArena(record,g.m);
  assert.equal(g.m.state.policy,record.policy);g.warmup();
  const trace=process.argv[4]?JSON.parse(gunzipSync(readFileSync(process.argv[4])).toString()):null;
  if(trace)assert.equal(trace.length,record.inputs.length);
  for(const input of record.inputs){
   if(record.map==="works")await g.prepareFrame(input);
   await g.step(input,true);
   if(trace)assert.equal(checkpoint(g.m).continuation,trace[g.m.tick-1],"tick "+g.m.tick);
   if(g.m.tick%300===0){
    const result=g.m.hashes.at(-1),saved=record.hashes[g.m.tick/300-1];
    if(result?.continuation!==saved?.continuation)writeFileSync("checks/out/node-state-"+g.m.tick+".json",JSON.stringify(continuation(g.m),encode));
    assert.deepEqual(result,saved);
   }
  }
  if(digest(g.m.log)!==digest(record.events)){
   const i=g.m.log.findIndex((e,i)=>digest(e)!==digest(record.events[i]));
   console.error("First differing event",i,JSON.stringify(g.m.log[i])?.slice(0,660),JSON.stringify(record.events[i])?.slice(0,660),checkpoint(g.m),record.final);
  }
  assert.deepEqual(g.m.hashes,record.hashes);assert.equal(digest(g.m.log),digest(record.events));
  if(record.final)assert.deepEqual(checkpoint(g.m),record.final);
  if(trace)console.log(trace.length,"tick-by-tick continuation hashes matched");
  console.log("Saved replay verified",record.roster.length,"crews",record.hashes.length,"checkpoints",record.events.length,"events",checkpoint(g.m));
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
