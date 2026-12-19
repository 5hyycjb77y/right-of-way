import assert from "node:assert/strict";
import {newMatch,idle,type MatchOptions} from "../spine/match";
import {roster} from "../spine/bots";
import {checkpoint,digest} from "../spine/history";
import {Button,type Input} from "../spine/contract";
import {modeResult,type ModeId} from "../mode-host";
import {saveRecord,validateArena} from "../spine/record";
import {parseReplay} from "../spine/replay-bounds";
import {CLASSIC_REPLAY,SURF_REPLAY,SURF_VERSION} from "../physics/surface";
import {garage,walker} from "../garage";
import {chair} from "../chair";

const matrix=[
 ["works","capture-the-beacon",undefined],["crossdock","capture-the-beacon",undefined],
 ["crossdock","yard-tag","classic"],["crossdock","yard-tag","infection"],["works","the-pour",undefined],
 ["crossdock","commissioning",undefined],["works","certified-time-trial",undefined],
] as const satisfies ReadonlyArray<readonly [NonNullable<MatchOptions["map"]>,ModeId,MatchOptions["variant"]]>;
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function mkCrew(){return roster().map(c=>({...c,human:true}))}
async function host(seed:number,choice:typeof matrix[number],on:boolean,zero:boolean,ticks:number,
                  wire:"none"|"classic"|"surface"){
 const [map,mode,variant]=choice,options:MatchOptions={map,mode,...(variant?{variant}:{}),
  ...(on?{toys:map==="works"?"toybox-1":"toybox-2"}:{}),...(mode==="the-pour"?{pourL2:1}:{}),
  ...(wire==="surface"?{physics:SURF_VERSION}:{})};
 const first=await newMatch(seed,mkCrew(),undefined,undefined,options);
 const shape=(g:typeof first)=>({crews:g.m.crews.map(({pose,v,steer,mast,holdUntil})=>({pose,v,steer,mast,holdUntil})),
  mech:[...g.m.mech.values()].map(({value,target})=>({value,target})),scores:g.m.scores});
 function finite(x:unknown){
  if(typeof x==="number")assert(Number.isFinite(x),"nonfinite fused game state");
  else if(x&&typeof x==="object")Object.values(x).forEach(finite);
 }
 const trace=[];
 try{
  for(let i=0;i<ticks;i++){
   const keys:Record<string,Input>=Object.fromEntries(first.m.crews.map((c,j)=>[c.id,zero?idle:{
    ...idle,throttle:(i+j*3)%51<26?.7:0,steer:((seed+i*7+j*13)%19-9)/18,
    buttons:i===75?Button.Mast|Button.Use:(i+j)%81===40?Button.Mast:0,
   }]));
   await first.step(keys);
   if(i%60===0||i+1===ticks){finite(shape(first));trace.push(checkpoint(first.m))}
  }
  const cloned=wire==="none"?undefined:parseReplay(JSON.stringify(saveRecord(first.m)),mkCrew().map(c=>c.id),
   [...garage,walker,chair].map(c=>c.type));
  if(cloned)assert.equal(cloned.format,wire==="surface"?SURF_REPLAY:CLASSIC_REPLAY);
  const input=cloned?.inputs??clone(first.m.inputs),workers=cloned?.worker??clone(first.m.workerResults);
  const replay=await newMatch(seed,mkCrew(),undefined,workers,(cloned?.options??first.m.state.options) as MatchOptions);
  try{
   if(cloned)validateArena(cloned as ReturnType<typeof saveRecord>,replay.m);
   let index=0;
   for(const [i,keys] of input.entries()){
    if(map==="works")await replay.prepareFrame(keys);
    await replay.step(keys,true);
    if(i%60===0||i+1===ticks)assert.deepEqual(checkpoint(replay.m),trace[index++],"integrated checkpoint tick "+(i+1));
   }
   assert.equal(digest(replay.m.log),digest(first.m.log),"integrated ordered events");
   const result=modeResult(first.m);
   assert.deepEqual(modeResult(replay.m),result);
   console.log(JSON.stringify({seed,map,mode,variant,toys:options.toys??"off",zero,ticks,replayChecks:trace.length,format:cloned?.format,
    eventRows:first.m.log.length,finished:result.over,scope:"bounded installed game",receipt:digest(trace)}));
  }finally{replay.close()}
 }finally{first.close()}
}
async function main(){
 const [start="8000",ticks="240",only="all",toy="both",wire="none"]=process.argv.slice(2);
 assert(/^[0-9]+$/.test(start)&&+start>=8000&&+start<9999);
 assert(/^[0-9]+$/.test(ticks)&&+ticks>=1&&+ticks<=32400);
 const cases=only==="all"?matrix:matrix.filter((_,i)=>i===+only);
 assert(cases.length,"selected host case");
 assert(["off","on","both"].includes(toy),"selected toy setting");
 assert(wire==="none"||wire==="classic"||wire==="surface","selected replay wire envelope");
 const variants=toy==="both"?[false,true]:[toy==="on"];
 for(const c of cases)for(const toys of variants){
  try{await host(+start+Number(toys),c,toys,!toys,+ticks,wire)}
  catch(error){console.log(JSON.stringify({seed:+start+Number(toys),map:c[0],mode:c[1],variant:c[2],toys,failure:(error as Error).message}));process.exitCode=1;}
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});
