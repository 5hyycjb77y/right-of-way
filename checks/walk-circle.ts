import assert from "node:assert/strict";
import {WALK_CIRCLE_RULE,moveWalkerCircle} from "../avatar/walk-circle";
import {chairStep} from "../avatar/wheelchair";
import {drive} from "../spine/referee";
import {walker,garage} from "../garage";
import {chair} from "../chair";
import {newMatch,idle} from "../spine/match";
import {parseReplay} from "../spine/replay-bounds";
import {roster} from "../spine/bots";
import {checkpoint,encode} from "../spine/history";
import {saveRecord} from "../spine/record";
import type {Match} from "../spine/contract";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
const box=(id:string,x:[number,number],y:[number,number],z:[number,number]=[0,1800],rotDeg?:number):PathObstacle=>({id,kind:"box",x,y,z,rotDeg});
const side=box("side wall",[-1000,1000],[275,375]);
const p={x:0,y:0,headingDeg:0},body={radius:250,z:[0,1800] as const},opts={margin:10,assist:true,stopShort:true};
const spin={kind:"spin",deg:90} as const;
const turn=moveWalkerCircle(p,spin,body,[side],opts);
assert.deepEqual(turn.end,{...p,headingDeg:90});
assert.equal(turn.travelled,1);
assert.equal(chairStep(p,spin,[side],{vehicle:walker,margin:10,stopShort:true}).state,"blocked","original corner catches");
assert.equal(moveWalkerCircle(p,spin,body,[box("overlap",[-1000,1000],[240,375])],opts).state,"blocked");
assert.equal(moveWalkerCircle(p,spin,body,[box("above head",[-1000,1000],[240,375],[1800,2000])],opts).state,"clear");
const oblique=box("oblique wall",[-1000,1000],[280,380],[0,1800],-8);
const guidance=moveWalkerCircle(p,{kind:"roll",length:180},body,[oblique],opts);
assert(guidance.assisted);
assert.equal(guidance.touch?.obstacle,"oblique wall");
assert(guidance.end.x>0&&guidance.end.y<0,"safe oblique progress");
assert.deepEqual(guidance,moveWalkerCircle(p,{kind:"roll",length:180},body,[oblique],opts));
const headOn=box("cannot cross", [350,450],[-1000,1000]);
const hard=moveWalkerCircle(p,{kind:"roll",length:180},body,[headOn],opts);
assert.equal(hard.assisted,false);
assert.equal(hard.touch?.obstacle,"cannot cross");
assert(hard.travelled<1&&hard.end.x<100);
const post:PathObstacle={id:"hidden mid-arc",kind:"post",at:[500,134],radius:20,z:[0,1800]};
const arc=moveWalkerCircle(p,{kind:"arc",side:"left",radius:1000,deg:60},body,[post],opts);
assert.equal(arc.state,"blocked");
assert.equal(arc.touch?.obstacle,post.id);

const make=()=>({...roster()[3]!,def:walker,pose:{x:0,y:0,z:0,h:0,level:"yard" as const},v:0,steer:0,holdUntil:0});
const stub=(on:boolean)=>({state:{options:on?{walkRule:WALK_CIRCLE_RULE}:{},blocked:{}},tick:0,log:[]} as unknown as Match);
const ra=make(),rb=make(),old=make(),ma=stub(true),mb=stub(true),legacy=stub(false);
const matchSide=box("adjacent",[-1000,1000],[320,420]);
drive(ma,ra,{...idle,steer:1},walker,[matchSide]);drive(mb,rb,{...idle,steer:1},walker,[matchSide]);
drive(legacy,old,{...idle,steer:1},walker,[matchSide]);
assert.deepEqual(ra.pose,rb.pose);
assert.equal(ra.pose.x,0);assert.equal(ra.pose.y,0);assert.equal(ra.pose.h,2.8);
assert.equal(old.pose.h,0,"old rule remains square and refuses this turn");

function crews(){const r=roster();r[0]!.def=walker;r[1]!.def=garage[0]!;
 for(const c of r)c.human=true;
 return r;}
async function natives(){
 const base=await newMatch(5308,crews(),undefined,undefined,{walkRule:WALK_CIRCLE_RULE});
 try{
  for(let t=0;t<360;t++){
   const by=Object.fromEntries(base.m.crews.map(c=>[c.id,{...idle,...(c.id===base.m.crews[0]!.id?{steer:.85,throttle:t<45?0:.25}:{})}]));
   await base.step(by);
  }
  const data=parseReplay(JSON.stringify(saveRecord(base.m),encode),base.m.crews.map(c=>c.id),[...garage,walker,chair].map(x=>x.type));
  assert.equal(data.options.walkRule,WALK_CIRCLE_RULE);
  const parsed=JSON.parse(JSON.stringify(saveRecord(base.m),encode));
  assert.throws(()=>parseReplay(JSON.stringify({...parsed,options:{...parsed.options,walkRule:"walk-circle/99"}}),base.m.crews.map(c=>c.id),[...garage,walker,chair].map(x=>x.type)),/option set|option/i);
  const replay=await newMatch(data.seed,crews(),undefined,data.worker,data.options);
  try {for(const prior of data.inputs)await replay.step(prior);assert.deepEqual(checkpoint(base.m),checkpoint(replay.m));assert.deepEqual(base.m.hashes,replay.m.hashes);assert.deepEqual(JSON.stringify(base.m.log,encode),JSON.stringify(replay.m.log,encode))}
  finally{replay.close()}
 }finally{base.close()}
 console.log("circle: stationary turn, overlap, overhang, oblique assist, true wall and hidden mid-arc controls; indexed match flag records and replays 360 ticks exactly");
}
natives().catch(err=>{console.error(err);process.exitCode=1});
