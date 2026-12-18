import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {Worker} from "node:worker_threads";
import {newMatch} from "./rt1b-fixture";
import {workerDispatch,type TrapDispatch} from "../mech/trap-worker";
import {garage,machine,walker} from "../garage";
import {roster} from "../spine/bots";
import {WorkerReceiptNotRechecked,TRAP_RECEIPTS} from "../mech/replay-worker";
import {saveRecord} from "../spine/record";
import {parseReplay,readReplayBlob,serializeReplay} from "../spine/replay-bounds";
import {checkpoint,digest,encode} from "../spine/history";
import {SURF_VERSION} from "../physics/surface";

/** Exercise the real browser worker, authored test bay, bounded save and rederiving loader. */
export async function runRt1bWorkerSave(unavailable=process.argv.includes("--unavailable"),surface=process.argv.includes("--surface")){
 // The browser-build harness emits this exact worker entry from the production source.
 const bundle=readFileSync("checks/out/rt1b-browser/trap-entry.js","utf8");
 const worker=new Worker(`
  const {parentPort}=require("node:worker_threads");
  globalThis.postMessage=data=>parentPort.postMessage(data);
  parentPort.on("message",data=>globalThis.onmessage({data}));
  ${bundle}
 `,{eval:true});
 const port=new EventTarget();
 worker.on("message",data=>port.dispatchEvent(new MessageEvent("message",{data})));
 worker.on("error",()=>port.dispatchEvent(new Event("error")));
 const send=workerDispatch(Object.assign(port,{postMessage:(data:unknown)=>worker.postMessage(data)}));
 if(unavailable)port.dispatchEvent(new Event("error"));
 let submitted=0;
 const arrivals:Promise<void>[]=[];
 const dispatch:TrapDispatch=(job,done)=>{
  submitted++;
  arrivals.push(new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error("Trap worker did not reply")),15_000);
   send(job,result=>{clearTimeout(timer);done(result);resolve()});
  }));
 };
 try{
  const options=surface?{physics:SURF_VERSION}:{};
  const live=await newMatch(5308,roster(),dispatch,undefined,options);
  let raw:string;
  try{
   live.warmup();
   for(let i=0;i<360;i++){
    await live.step();
    if(arrivals.length)await Promise.all(arrivals.splice(0));
   }
   assert.ok(submitted>0,"the production mechanic must dispatch at least one worker job");
   if(unavailable){
    assert.ok(live.m.workerResults.length>0);
    assert.ok(live.m.workerResults.every(r=>r.result.status==="not-proven"&&r.result.reason==="worker-unavailable"));
    assert.ok(!live.m.log.some(e=>e.tagOut),"an unavailable worker cannot tag out a crew");
   }else{
    assert.ok(live.m.workerResults.some(r=>r.result.status==="trapped"),"the native four-wall bay must be proven trapped");
    assert.ok(live.m.log.some(e=>e.tagOut?.victim==="amber-1"&&e.tagOut.by==="teal-4"));
    assert.ok(live.m.log.some(e=>e.call?.basis==="certified"&&e.call.text.startsWith("Proven boxed in")));
   }
   const values=saveRecord(live.m);
   assert.equal(values.workerSchema,TRAP_RECEIPTS,"worker-bearing saves declare their receipt schema");
   raw=serializeReplay(values);
   assert.equal(raw,JSON.stringify(values,encode),"bounded Save preflight must preserve the emitted bytes");
  }finally{live.close()}

  writeFileSync(`checks/out/rt1b-worker-${surface?"surface":"classic"}-${unavailable?"unavailable":"save"}.json`,raw!);
  const crews=roster(),crewIds=crews.map(c=>c.id),machineIds=[...garage,walker].map(c=>c.type);
  const bytes=await readReplayBlob(new Blob([raw!],{type:"application/json"}));
  const archive=parseReplay(bytes,crewIds,machineIds);
  assert.equal(archive.workerSchema,TRAP_RECEIPTS);
  for(const [i,c] of crews.entries()){
   const saved=archive.roster[i]!;
   c.def=saved.type==="walker"?walker:machine(saved.type);
   c.human=saved.human;c.mast=c.def.mast?.loweredTop??0;
  }
  const next=await newMatch(archive.seed,crews,()=>{throw Error("Imported worker evidence must be rechecked locally")},archive.worker,archive.options);
  try{
   next.warmup();
   if(unavailable){
    await assert.rejects(async()=>{
     for(const frame of archive.inputs)await next.step(frame,true);
    },(error:unknown)=>error instanceof WorkerReceiptNotRechecked&&error.message.includes("imported, not rechecked"));
    assert.equal(next.m.workerResults.length,0,"unavailable evidence is never accepted by the replay match");
    assert.ok(!next.m.log.some(e=>e.tagOut));
    console.log(JSON.stringify({test:"worker unavailable",tick:next.m.tick,tagOut:false,label:"imported, not rechecked"}));
    return;
   }
   for(const frame of archive.inputs){
    await next.step(frame,true);
    if(next.m.tick%300===0)assert.deepEqual(next.m.hashes.at(-1),archive.hashes[next.m.tick/300-1]);
   }
   assert.deepEqual(next.m.workerResults,archive.worker,"only fresh locally recomputed results enter replay state");
   assert.deepEqual(next.m.hashes,archive.hashes);
   assert.deepEqual(checkpoint(next.m),archive.final);
   assert.equal(digest(next.m.log),digest(archive.events));
   assert.equal(serializeReplay(saveRecord(next.m)),raw,"fresh-load re-save is byte-identical");
   console.log(JSON.stringify({test:"native QA bay with real worker entry and fresh recheck",physics:surface?SURF_VERSION:"classic",seed:archive.seed,ticks:next.m.tick,
    checkpoints:archive.hashes.length,events:archive.events.length,receipts:archive.worker.map(({tick,crew,geometryDigest,result})=>({tick,crew,geometryDigest,result})),
    final:archive.final,byteIdenticalResave:true,submitted},null,2));
  }finally{next.close()}
 }finally{await worker.terminate()}
}

if(process.argv[1]?.endsWith("rt1b-worker-save.cjs"))
 runRt1bWorkerSave().catch(error=>{console.error(error);process.exitCode=1});
