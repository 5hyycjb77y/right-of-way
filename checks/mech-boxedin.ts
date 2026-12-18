import assert from "node:assert/strict";
import {roster} from "../spine/bots";
import {boxedIn} from "../mech/boxedin";
import {replayWorker} from "../mech/replay-worker";
import {proveTrap} from "../mech/trap";
import {closed,open,start} from "./mech-trap";
import {walker} from "../garage";
import type {Match} from "../spine/contract";
function fixture(){
 const [a,,,,b,,d]=roster();
 a.pose={...start};b.def=walker;b.pose={...start,x:start.x+2600};d.pose={...start,x:start.x+50000};
 return {tick:0,state:{},log:[],crews:[a,b,d],workerResults:[]} as unknown as Match;
}
for(const pocket of [closed,open]){
 const m=fixture(),c=m.crews[0];
 let pending:any,requests=0;
 const read=(m:Match)=>[...pocket,{kind:"box" as const,id:"far",x:[m.crews[2].pose.x,m.crews[2].pose.x+100] as const,y:[0,100] as const,z:[0,5000] as const}];
 const live=boxedIn(read,(job,reply)=>{requests++;pending=()=>reply(proveTrap(job.vehicle,job.pose,job.obstacles))});
 for(let i=0;i<=165;i++){
  m.crews[2].pose.x+=10;
  m.log.push(...live.preStep!(m));m.tick++;
 }
 assert.equal(c.pinnedSince,30);assert.equal(requests,1);assert(!m.log.some(e=>e.tagOut));
 pending();m.log.push(...live.preStep!(m));assert.equal(m.workerResults.length,1);
 const accepted=m.workerResults[0];assert.equal(accepted.tick,166);
 assert.equal(m.log.find(e=>e.work!==undefined)?.work,accepted.result.work);
 assert.equal(m.log.some(e=>e.tagOut?.victim===c.id),pocket===closed);
 const replay=fixture();replay.replay=true;const reader=replayWorker(structuredClone(m.workerResults));
 const k=boxedIn(read,()=>{throw Error("Replay must recheck in the reader")},reader);
 for(let i=0;i<=166;i++){
  replay.crews[2].pose.x+=10;replay.log.push(...k.preStep!(replay));reader.finishTick(replay.tick);replay.tick++;
 }
 assert.deepEqual(replay.log,m.log);assert.deepEqual(replay.workerResults,m.workerResults);
 console.log("worker acceptance",accepted.tick,accepted.result.status,accepted.result.work,"work. Replay log identical.");
}
