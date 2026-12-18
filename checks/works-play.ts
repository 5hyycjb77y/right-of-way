import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {startingGrid} from "../seats";
import {Button} from "../spine/contract";
import {machine} from "../garage";
import {modeResult} from "../mode-host";
import {modelPointToPaper} from "../mech/overwatch";
import {saveRecord} from "../spine/record";
import {digest} from "../spine/history";
function grid(){
 const {crews}=startingGrid(["flatbed","reach"],"works");
 for(const [i,c] of crews.entries()){
  // Open north apron, with one clear sight line and four opposing pairs.
  c.human=true;
  if(i===4)c.def=machine("flatbed");
  c.mast=c.def.mast?.loweredTop??0;
  c.pose={x:c.team?13000:-13000,y:232000+(i%4)*7000,z:0,h:c.team?180:0,level:"works-yard"};
  c.zones=[c.pose.level];
 }
 return crews;
}
async function tags(variant:"classic"|"infection"){
 const g=await newMatch(5308,grid(),undefined,undefined,{map:"works",mode:"yard-tag",variant,customGrid:true});
 try{
  g.warmup();const {m}=g;
  const seeker=m.crews.find(c=>c.id===m.modeState.state.seekers[0])!;
  const victim=m.crews.find(c=>c.pose.y===seeker.pose.y&&c!==seeker)!;
  assert(!m.modeState.state.seekers.includes(victim.id));
  const aimPitch=Math.atan2(1400-seeker.def.cab,26000)*180/Math.PI;
  await g.step({[seeker.id]:{...idle,buttons:Button.Laser,aimPitch}});
  const accepted=m.log.find(e=>e.modeEvent?.kind==="tag");
  assert(accepted?.modeEvent?.kind==="tag",JSON.stringify(m.log.slice(-2)).slice(0,700));
  assert.equal(accepted.modeEvent.victim,victim.id);
  assert.equal(accepted.modeEvent.basis,"game rule");assert.equal(m.log.find(e=>e.shot?.tagged)?.call?.basis,"game-rule");assert.equal(m.scores[seeker.team],1);
  if(variant==="classic"){
   for(let i=0;i<120;i++)await g.step({[seeker.id]:idle});
   assert.deepEqual(m.modeState.state.seekers,[victim.id]);
  }else assert.equal(m.modeState.state.seekers.length,3);
  console.log(variant,accepted.modeEvent,m.modeState.state.seekers,modeResult(m));
 }finally{g.close()}
}
async function equipment(){
 const g=await newMatch(5308,grid(),undefined,undefined,{map:"works",customGrid:true});
 try{
  g.warmup();
  const {m}=g,c=m.crews.find(k=>k.def.type==="reach")!;
  const paper=modelPointToPaper(m.model,m.state.plan,{x:190000,y:10000});
  await g.step({[c.id]:{...idle,buttons:Button.Ping|Button.Mast,action:{paper,raise:true}}});
  assert(m.state.pings.some((p:any)=>Math.hypot(p.x-190000,p.y-10000)<10),"Forge ping must round-trip through the native sheet");
  for(let i=0;i<125;i++)await g.step({[c.id]:idle});
  assert.equal(c.mast,c.def.mast!.raisedTop);
  const record=saveRecord(m),replay=await newMatch(m.seed,grid(),undefined,record.worker,record.options);
  try{
   for(const f of record.inputs)await replay.step(f,true);
   const repeated=saveRecord(replay.m);
   assert.deepEqual(repeated.final,record.final);
   assert.equal(digest(record.events),digest(repeated.events));
  }finally{replay.close()}
  console.log("Forge map ping, parked mast stroke, replay",c.mast,record.final);
 }finally{g.close()}
}
tags("classic").then(()=>tags("infection")).then(equipment).catch(e=>{console.error(e);process.exitCode=1});
