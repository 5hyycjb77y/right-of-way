import {isMainThread,parentPort,Worker} from "node:worker_threads";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, executeCommand, withUpgradePolicy, type ModelState, type Command } from "../../../moves-answer/packages/bim-kernel/src/index";
import { PackSet,withPackSet } from "../../../moves-answer/packages/bim-kernel/src/packs";
import { CIVIL_PACK } from "../../../moves-answer/packages/bim-pack-civil/src/pack";
import { PLUMBING_GAS_PACK } from "../../../moves-answer/packages/bim-pack-plumbing/src/pack";
import { biteFootprint,excavatorParts,excavatorSpec,toyUtility } from "../mech/excavator";
import { flatPad,planBite,gradeOf,pitBarricades,earthwork,submitGrade,previewGrade,localGradePlanner,gradeWorkerPlanner,gradeWorkerReply,type GradeWorkerPort,type GradeWorkerReply,type GradeWorkerRequest } from "../mech/dig";
import type { Match } from "../spine/contract";

const pk=PackSet.create([CIVIL_PACK,PLUMBING_GAS_PACK]);
const scope=<T>(f:()=>T)=>withPackSet(pk,f);
const empty:ModelState={modelId:"dig-turn",revision:0 as ModelState["revision"],elements:{},connections:[],settings:DEFAULT_SETTINGS};
const run=(m:ModelState,c:Command)=>{
 const r=scope(()=>withUpgradePolicy(()=>true,()=>executeCommand(m,c))); assert(r.ok,r.ok?"":r.error.message); return r.model;
};
async function main(){
const xy=[10,-105,-10], env=[[9.9,10.1],[-105.1,-104.9],[-10.1,-9.9]] as const;
const spec=excavatorSpec(env,xy,0,0,32), fp=biteFootprint(xy,0,0);
const lev=run(empty,{type:"create_level",levelId:"yard",name:"Dig Yard",elevationMm:0});
const pad=flatPad("yard",fp.x,0,3200,3600);
const start=run(excavatorParts("yard",0,0,xy).reduce(run,lev),pad as unknown as Command);
const game:Match={model:start,seed:1,tick:0,crews:[],mech:new Map(),log:[],hashes:[]};
const peer={...game,log:[] as Match["log"]}; const log:Command[]=[];
const spine={async apply(cs:readonly Command[]){for(const c of cs){log.push(c);game.model=run(game.model,c)}}};
// The real host must enter pack scope for the sync part of the planner. Avoid holding that scope across await.
const plan=(m:ModelState, cap?:{bucketM3:number;bedM3:number})=>{
 let pending!:ReturnType<typeof planBite>;
 scope(()=>{pending=planBite(start,m,"yard",spec,xy,350,[],localGradePlanner,cap);});
 return pending;
};
const rejected=await plan(start,{bucketM3:0.001,bedM3:0.001});
assert(!rejected.ok); assert.match(rejected.call.text,/Spoil cap/); assert.equal(log.length,0);
const utility=run(start,toyUtility("yard",fp.x,fp.y,-fp.maxDepth+250));
const declined=await plan(utility);
assert(!declined.ok); assert.match(declined.call.text,/not proven|contact/); assert.equal(log.length,0);
const planned=await plan(start);
assert(planned.ok,planned.call.text);
await planned.apply(spine,game,"crew-1");
peer.model=run(peer.model,log[0]!);
assert.deepEqual(gradeOf(peer.model),gradeOf(game.model)); assert(pitBarricades(game.model).length);
await assert.rejects(planned.apply(spine,game,"crew-1"),/Terrain changed/);
assert.equal(log.length,1);
const worker=new Worker(__filename);
try {
 const port:GradeWorkerPort={
   postMessage(request){worker.postMessage(request)},
   addEventListener(type,cb) {
     if(type==="message")worker.on("message",(data:GradeWorkerReply)=>
       (cb as (e:{data:GradeWorkerReply})=>void)({data}));
     else worker.on(type,()=> (cb as ()=>void)());
   },
 };
 const queued=gradeWorkerPlanner(port);
 const [fill,other]=await Promise.all([queued(game.model,pad),queued(start,pad)]);
 assert.deepEqual(fill.volume,previewGrade(game.model,pad).volume);
 assert.equal(Number(other.volume.fill),0);
 await assert.rejects(queued(game.model,{...pad,compositeBaseSurfaceId:"missing"}),/does not exist|missing/);
 console.log("Worker thread: concurrent correlated requests, cold no-op control, failed request withheld");
} finally { await worker.terminate(); }
const fill=previewGrade(game.model,pad);
const cut=Number(planned.prepared.volume.cut);
await submitGrade(spine,game,game.model,pad,"crew-1");
assert(Math.abs(cut-Number(fill.volume.fill))<1e-8);
assert.equal(Number(earthwork(start,game.model).net),0); assert.equal(pitBarricades(game.model).length,0);
console.log(JSON.stringify({ready:planned.call.text,rejected:rejected.call.text,utility:declined.call.text,utilityDetail:declined.call.detail,cut,fill:fill.volume.fill,commands:log.length,timing:planned.prepared.ms}));
}
if(isMainThread) main().catch(e=>{console.error(e);process.exitCode=1});
else parentPort!.on("message",(request:GradeWorkerRequest)=>parentPort!.postMessage(gradeWorkerReply(request)));
