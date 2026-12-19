import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {createGame} from "../net/game";
import {Grid} from "../net/race";
import {rollingLimit} from "../net/rolling";
import {roomPlan,type Plan,type Frame,type Tape} from "../net/protocol";
import {Input} from "../royale/driven";
import {Key} from "../prix/race";
import {caption,type Cue} from "../highlights/captions";
import {pick,type ReplayLog,type Observation,type Moment} from "../highlights/pick";
import {observe,roomLog,replayRoomLog} from "../highlights/room";

function validate(m:Moment,log:ReplayLog){
 for(const s of m.fact.sources)assert.deepEqual(s.row,log[s.stream]?.[s.ordinal]);
 const sources=m.fact.sources;
 assert(sources.length);
 if(m.cue==="photo-finish"){
  const times=sources.map(s=>Number(/^Flag · (\d+\.\d{2}) s$/.exec((s.row as {text:string}).text)?.[1]));
  assert.equal(m.fact.value,Math.round((times[1]!-times[0]!)*100)/100);
 }else if(m.cue==="comeback"){
  assert.equal((sources[0]!.row as Observation).value,log.rigs.length);
  assert.equal(m.fact.value,sources.slice(1).findIndex(s=>(s.row as {i:number}).i===m.seat)+1);
 }else{
  const field=sources[0]!.field.split(".").reduce<unknown>((v,k)=>(v as Record<string,unknown>)?.[k],sources[0]!.row);
  assert.equal(m.fact.value,m.cue==="foam"?Math.round(Number(field)/60*100)/100:field);
 }
 assert.equal(m.caption,caption(m.cue,log.rigs[m.seat]!,m.fact.value));
 assert(!/https?:\/\//i.test(m.shareLine));
 assert(0<=m.startTick&&m.startTick<=m.tick&&m.tick<=m.endTick&&m.endTick<=log.endTick);
 assert(600<=m.endTick-m.startTick&&m.endTick-m.startTick<=900);
}
function controls(){
 const base:ReplayLog={mode:"gp",seed:7600,endTick:3000,rigs:["tender","flatbed","reach"],gp:[
  {tick:1200,i:0,gate:1,kind:"contact",text:"Blocked",proof:{state:"blocked",id:"a".repeat(64),contact:"gate",
   witness:{obstacle:"gate",grade:"exact",at:1024}}},
  {tick:2800,i:1,gate:10,kind:"finish",text:"Flag · 46.70 s"},{tick:2810,i:2,gate:10,kind:"finish",text:"Flag · 46.80 s"}],
  observations:[{tick:120,seat:0,value:3,kind:"crew-group"}]};
 const a=pick(base);assert.equal(a[0]?.cue,"certified-block");
 assert.equal(a.find(m=>m.cue==="photo-finish")?.fact.value,.1);
 assert(!a.some(m=>m.cue==="crew-group"),"Routine spawn scrum is not a clip");
 assert.equal(pick(base,{recent:["certified-block","certified-block"]})[0]?.cue,"photo-finish");
 a.forEach(m=>validate(m,base));
 const bad=structuredClone(base);(bad.gp![0]!.proof!.witness as {grade:string}).grade="outer";
 assert(!pick(bad).some(m=>m.cue==="certified-block"));
 const clear={...base,gp:[{...base.gp![0]!,kind:"gate",proof:{state:"clear",id:"b".repeat(64)}}]};
 assert(!pick(clear).length,"Bare Clear has no numerical squeeze");
 assert(!pick({...base,endTick:599}).length);
 console.log(JSON.stringify({control:"exact witness, source units, launch-scrum exclusion and repeat penalty passed"}));
}
function run(plan:Plan,recent:Cue[],inside:boolean){
 const instance=createGame(plan),frames:Frame[]=[],hashes:string[]=[],samples:Observation[]=[],prior:number[]=[];
 while(!instance.done&&instance.tick<plan.limit){
  const gas=instance instanceof Grid?Key.Gas:Input.Gas;
  const frame:Frame={seq:frames.length,keys:plan.seats.map((_,i)=>{const k=inside&&i===0?gas|Key.Inside:gas;return [k,k,k];}),idle:0};
  hashes.push(...instance.record(frame,1<<plan.seats[1]!));frames.push(frame);
  observe(instance,samples,prior);
 }
 assert(instance.done,"Expected a native end");
 const tape:Tape={plan,log:[],frames,hashes},live=roomLog(instance,samples);
 const moments=pick(live,{recent});
 let windowTicks=0;
 const verified=replayRoomLog(tape,t=>{if(moments.some(m=>m.startTick<t&&t<=m.endTick))windowTicks++;});
 assert(verified.done);assert.deepEqual(verified.log,live);
 assert.deepEqual(pick(verified.log,{recent}),moments);
 assert.deepEqual(pick(live,{recent}),moments);
 assert.equal(windowTicks,moments.reduce((n,m)=>n+m.endTick-m.startTick,0));
 assert.equal(new Set(moments.map(m=>m.cue)).size,moments.length);
 for(const m of moments)validate(m,verified.log);
 if(inside)assert(moments.some(m=>m.cue==="certified-block"),"Native forced inside control lacked an exact Blocked witness");
 if(process.env.CLIP_TAPE_OUT)writeFileSync(process.env.CLIP_TAPE_OUT,
  gzipSync(JSON.stringify({format:"row/clip-demo/1",tape,events:live.gp??live.rolling,observations:samples,moments})),{flag:"wx"});
 recent.push(...moments.map(m=>m.cue));if(recent.length>6)recent.splice(0,recent.length-6);
 return {mode:live.mode,seed:plan.seed,version:plan.version,ticks:live.endTick,frames:frames.length,verified:verified.verified,
  windowTicks,events:(live.gp??live.rolling??[]).length,observations:samples.length,picks:moments};
}
controls();
const [mode="gp",lo="7600",hi=lo]=process.argv.slice(2),first=Number(lo),last=Number(hi);
assert(["gp","rolling","gp-contact"].includes(mode));
assert([first,last].every(Number.isSafeInteger)&&first>=7600&&last<=7799&&first<=last);
if(process.env.CLIP_TAPE_OUT)assert.equal(first,last,"Export only one verified demonstration tape per invocation");
const recent=(process.env.CLIP_RECENT??"").split(",").filter(Boolean).slice(-6) as Cue[];
for(let seed=first;seed<=last;seed++){
 const rolling=mode==="rolling",plan=roomPlan(rolling,{seed,seats:[0,1],limit:rolling?rollingLimit:36000},"fast",rolling?"toybox-2":"toybox-1");
 console.log(JSON.stringify(run(plan,recent,mode==="gp-contact")));
 global.gc?.();
}
