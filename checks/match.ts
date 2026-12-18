import assert from "node:assert/strict";
import {newMatch} from "../spine/match";
import {checkpoint,encode,decode,digest} from "../spine/history";
import {isMainThread,parentPort,Worker} from "node:worker_threads";
import {answerTrap,type TrapDispatch} from "../mech/trap-worker";

function liveWorker(){
 const worker=new Worker(__filename),waiting=new Map<number,(value:any)=>void>();
 let serial=0;
 worker.on("message",reply=>{
  const finish=waiting.get(reply.serial);assert.ok(finish);
  waiting.delete(reply.serial);finish(reply.result);
 });
 const dispatch:TrapDispatch=(job,done)=>{
  waiting.set(++serial,done);worker.postMessage({...job,serial});
 };
 return {worker,dispatch,get count(){return serial}};
}
async function main(){
 const host=process.argv.includes("--live-worker")?liveWorker():undefined;
 const ticks=Number(process.argv[2]??3600),a=await newMatch(5308,undefined,host?.dispatch),m=a.m,times:number[]=[],slow:{tick:number;ms:number}[]=[];
 try{
  a.warmup();
  for(let i=0;i<ticks;i++){
   const start=performance.now();await a.step();const ms=performance.now()-start;times.push(ms);if(ms>10)slow.push({tick:i,ms});
   if(host&&i%4===3)await new Promise<void>(done=>setImmediate(done));
  }
  times.sort((a,b)=>a-b);
  assert.equal(m.tick,ticks);assert.equal(m.crews.length,8);
  assert.equal(m.hashes.length,Math.floor(ticks/300));
  assert.ok(m.log.length>0 && m.log.every((e,i)=>Number.isSafeInteger(e.ordinal) && e.ordinal!>(m.log[i-1]?.ordinal??0)));
  assert.ok(m.state.eventOrdinal>=m.log.at(-1)!.ordinal!);
  assert.equal(a.metrics.sent,Math.floor(ticks/3)*8);
  assert.equal(a.metrics.received,a.metrics.sent*7);
  assert.equal(a.metrics.referee,a.metrics.sent);
  assert.equal(a.metrics.bundles,Math.floor(ticks/3));
  assert.equal(a.metrics.bundledTicks,Math.floor(ticks/3)*3);
  if(ticks>=3)assert.equal(digest(a.lastPacket?.ticks),digest(m.inputs.slice(a.metrics.bundledTicks-3,a.metrics.bundledTicks)));
  console.log({ticks,median:times[ticks>>1],p95:times[Math.floor(.95*ticks)],max:times.at(-1),slow:slow.sort((a,b)=>b.ms-a.ms).slice(0,20),metrics:a.metrics,scores:m.scores,
    trapHost:host?"worker thread":"synchronous reference",submitted:host?.count,accepted:m.workerResults.length});
  console.log(m.crews.map(c=>[c.id,c.def.type,Math.round(c.pose.x),Math.round(c.pose.y),Math.round(c.v),c.pose.level]));
  console.log(m.log.filter(e=>e.command||/Beacon/.test(e.call?.text??"")).slice(0,20).map(e=>[e.tick,e.crew,e.command?.type??e.call?.text]));
  const record=JSON.parse(JSON.stringify({inputs:m.inputs,worker:m.workerResults,options:m.state.options},encode),decode);
  const b=await newMatch(m.seed,undefined,undefined,record.worker,record.options);
  try{
   for(const frame of record.inputs){await b.step(frame,true);if(b.m.tick%300===0)assert.deepEqual(b.m.hashes.at(-1),m.hashes[b.m.tick/300-1])}
   assert.deepEqual(checkpoint(b.m),checkpoint(m));assert.equal(digest(b.m.log),digest(m.log));
   console.log("Replay matched",m.hashes.length,"checkpoints and entire event log",checkpoint(m));
  }finally{b.close()}
 }finally{a.close();await host?.worker.terminate()}
}
if(isMainThread)main().catch(e=>{console.error(e);process.exit(1)});
else parentPort!.on("message",job=>parentPort!.postMessage(answerTrap(job)));
