import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, type ModelState, type Revision } from "../../../moves-answer/packages/bim-kernel/src/index";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { machine, walker } from "../garage";
import { crewBoxes } from "../mech/bodies";
import { baySight, fourLeafBay } from "../mech/bay";
import { bayDoor, posedDoorLeaves } from "../mech/door";
import { BAY_LEAF_MM } from "../mech/safety";
import { SCISSOR_L1, bayToyRig, liftPart, scissorToyRig, toyRigCheckpoint } from "../mech/toy-rig";
import { snapshot } from "../mech/toys/parts";
import { install } from "../spine/boarding";
import { roster } from "../spine/bots";
import type { CrewState, Match, Mechanic } from "../spine/contract";
import { checkpoint, decode, encode } from "../spine/history";
import { newMatch, idle } from "../spine/match";
import { sight } from "../spine/referee";

function synthetic(seed: number) {
 const stock: ModelState = {modelId:"l1-scissor-control",revision:0 as Revision,
   elements:{}, connections:[],settings:DEFAULT_SETTINGS};
 const model = snapshot(stock,[{type:"create_level",levelId:"yard",name:"Yard",elevationMm:0}]);
 return {seed,crews:[],model,tick:0,mech:new Map(),modeState:{},seq:0,log:[],scores:[0,0],rng:seed,last:{},inputs:[],hashes:[],
   workerResults:[],replay:false,state:{options:{}}} as unknown as Match;
}
function crossing(m:Match, mech:Mechanic, c:CrewState) {
 const obs=mech.obstaclesFor!(m,c);
 return checkSweptPath({vehicle:walker,start:{x:-3000,y:0,headingDeg:0},segments:[{kind:"straight",length:6000}],obstacles:obs});
}
const event = (m: Match, mech: Mechanic) => mech.preStep!(m);
function replay(seed:number, schedule: readonly {tick:number;mm:number}[]) {
 const m=synthetic(seed), rig=scissorToyRig({x:0,y:0},{kind:"schedule",points:schedule}), states=[];
 const probe=roster()[0]!;
 const floorBeam=[{x:-3000,y:0,z:100},{x:3000,y:0,z:100}] as const;
 assert.deepEqual(toyRigCheckpoint(m),checkpoint(m));
 assert.equal(sight(m,[rig.mechanic],...floorBeam,"laser"),0);
 assert.equal(crossing(m,rig.mechanic,probe).state,"blocked");
 for(m.tick=0;m.tick<53;m.tick++){
  const rows=event(m,rig.mechanic);
  assert.deepEqual(event(m,rig.mechanic),[]);
  if(rows.length){
   assert.equal(m.tick%3,0);
   assert.equal(rows.length,1);
   assert.equal(rows[0]?.call?.basis,"certified");
   assert.match(rows[0]?.call?.text??"",/accepted/);
  }
  states.push(toyRigCheckpoint(m,1));
 }
 assert.equal(rig.value(m),1600);
 assert.equal(sight(m,[rig.mechanic],...floorBeam,"laser"),1);
 assert.deepEqual(rig.mechanic.obstaclesFor!(m,probe)[0],{id:SCISSOR_L1,kind:"box",
   x:[-1250,1250],y:[-750,750],z:[1600,1800],rotDeg:0,grade:"exact"});
 return states;
}
function liftedMachine() {
 const c={...roster()[0]!,id:"named-machine",def:machine("flatbed"),
   pose:{x:0,y:0,z:0,h:0,level:"yard"},mast:0};
 const layers=crewBoxes(c).filter(b=>b.kind==="box"&&b.x[0]<1250&&b.x[1]>-1250&&b.y[0]<750&&b.y[1]>-750);
 assert(layers.length);
 c.pose.z=210-Math.min(...layers.map(b=>b.z[0]));
 return c;
}
function block(which:"crew"|"parked") {
 const m=synthetic(11), c=liftedMachine();
 const rig=scissorToyRig({x:0,y:0},{kind:"player",target:()=>1600});
 if(which==="crew")m.crews.push(c);
 else {install(m);m.state.fleet.parked.push(c);}
 const rows=event(m,rig.mechanic),call=rows[0]?.call;
 assert.equal(call?.basis,"certified");
 assert.match(call?.text??"",/held by held\/named-machine\//);
 assert.equal(rig.value(m),0);
 assert.equal(m.mech.get(SCISSOR_L1)?.target,1600);
 assert.deepEqual(event(m,rig.mechanic),[]);
 // Round-trip the bound on the contact slot, so a restored host cannot
 // perform another check or publish an extra movement in the same tick.
 const restored=JSON.parse(JSON.stringify(m,encode),decode) as Match;
 const restoredRig=scissorToyRig({x:0,y:0},{kind:"player",target:()=>1600});
 assert.deepEqual(event(restored,restoredRig.mechanic),[]);
 assert.deepEqual(toyRigCheckpoint(restored,1),toyRigCheckpoint(m,1));
 const a=call?.detail as {state:string;firstContactMm:number|null;contacts:{obstacleId:string}[]};
 assert.equal(a.state,"blocked");assert(a.firstContactMm!==null);assert(Math.abs(a.firstContactMm-10)<1e-6);
 c.pose.x=12000; m.tick=3;assert.match(event(m,rig.mechanic)[0]?.call?.text??"",/accepted/);
 assert.equal(rig.value(m),200);
 return {which,witness:a.contacts[0]?.obstacleId,firstContactMm:a.firstContactMm};
}
function negatives() {
 const m=synthetic(19),rig=scissorToyRig({x:0,y:0},{kind:"player",target:()=>NaN});
 assert.match(event(m,rig.mechanic)[0]?.call?.text??"",/invalid/);
 assert.equal(rig.value(m),0);
 const e=synthetic(19),missing=scissorToyRig({x:0,y:0},{kind:"player",target:()=>1600});
 // Unsupported invented physical record: native mover must not assert Clear.
 e.model={...e.model,elements:{...e.model.elements,unknown:{id:"unknown",kind:"unmodelled"}}} as unknown as ModelState;
 const a=event(e,missing.mechanic)[0]?.call;
 assert.equal(a?.basis,"game-rule");assert.match(a.text,/not proven/);assert.equal(missing.value(e),0);
 const dup=synthetic(19),one=liftedMachine();
 dup.crews.push(one,{...one});assert.match(event(dup,missing.mechanic)[0]?.call?.text??"",/duplicate/);
 const clash=synthetic(19);
 clash.model=snapshot(clash.model,[liftPart({x:0,y:0})]);
 assert.match(event(clash,missing.mechanic)[0]?.call?.text??"",/model unavailable/);
 assert.equal(missing.mechanic.obstaclesFor!(clash,one)[0]?.grade,"outer");
 assert.throws(()=>scissorToyRig({x:0,y:0},{kind:"schedule",points:[{tick:2,mm:2},{tick:2,mm:3}]}),/Invalid/);
 assert.throws(()=>toyRigCheckpoint(m,2 as never),/Unknown/);
}
async function benchmarkBay() {
 const list=roster(),g=await newMatch(5308,[list[0]!,list[4]!].map(c=>({...c,human:true}))),base=g.m;
 try{
  function setup(wrap: boolean) {
   const {rigs}=fourLeafBay({id:"bay-w-south",levelId:"yard",originMm:[-16000,-6000],leafMm:BAY_LEAF_MM});
   const options={rigs};
   const mechanic=wrap?bayToyRig(options).mechanic:bayDoor(options);
   const m:Match={...base,mech:new Map(),crews:base.crews.map(c=>({...c,pose:{...c.pose}})),tick:0};
   m.crews[0]!.pose={...m.crews[0]!.pose,x:-4000,y:-4000,h:0};
   m.crews[1]!.pose={...m.crews[1]!.pose,x:4000,y:-4000,h:180};
   for(const r of rigs)r.target=88;
   const controls:string[]=[];
   function step(){
    const logs=event(m,mechanic);
    controls.push(JSON.stringify([m.tick,rigs.map(r=>[r.angle,r.target,r.pose,r.stoppedBy]),[...m.mech],
      mechanic.obstaclesFor!(m,m.crews[0]!),logs],encode));
    m.tick++;
    return logs;
   }
   for(let i=0;i<180;i++)step();
   assert(rigs.every(r=>r.angle===88));
   m.crews[0]!.pose={...m.crews[0]!.pose,x:-16000,y:-10800,h:90};
   m.crews[1]!.pose={...m.crews[1]!.pose,x:33000,y:-10000,h:180};
   for(const s of m.mech.values())s.target=0;
   let witness=undefined;
   for(let i=0;i<180&&!witness;i++) witness=step().find(e=>e.call?.basis==="certified"&&e.call.text.includes("door stopped"));
   assert(witness,"named contact witness required");
   const r=rigs.find(x=>x.stoppedBy)!;
   const angle=r.angle;
   for(let i=0;i<30;i++){m.crews[1]!.pose.x-=50;step();assert.equal(r.angle,angle);}
   // Compare the owner's own moving-solid ray at a known blocked pose
   // against the wrapper's sight hook. Static architecture is checked by host.
   const leaf=posedDoorLeaves(rigs[0]!)[0]!;
   const {pose,local:{min,max},base:leafBase}=leaf,rad=pose.deg*Math.PI/180;
   const cx=(min.x+max.x)/2,cy=(min.y+max.y)/2,z=leafBase.z+(min.z+max.z)/2;
   const x=pose.x+cx*Math.cos(rad)-cy*Math.sin(rad),y=pose.y+cx*Math.sin(rad)+cy*Math.cos(rad);
   const dx=500*Math.sin(rad),dy=500*Math.cos(rad),from={x:x-dx,y:y+dy,z},to={x:x+dx,y:y-dy,z};
   const shot=baySight(m,rigs,from,to);
   assert.equal(shot.transmittance,0);assert.equal(shot.call?.basis,"certified");
   if(wrap) assert.equal(mechanic.sight!(m,{from,to},"laser").transmission,shot.transmittance);
   return {controls,angle,witness,halves:rigs.length};
  }
  const stock=setup(false),ported=setup(true);
  assert.deepEqual(ported,stock);
  assert.equal(stock.angle,59.9677734375);
  console.log(JSON.stringify({bayParityTicks:stock.controls.length,halves:stock.halves,angleDeg:stock.angle,call:stock.witness.call}));
 } finally {g.close();}
}
async function liveHooks() {
 const list=roster(),g=await newMatch(5308,[list[0]!,list[4]!].map(c=>({...c,human:true}))),m=g.m;
 try {
   // Deliberately isolated southern Crossdock apron patch. The host
   // receives the World Mechanic hooks without adopting these synthetic parts.
   const at={x:16000,y:-19000}, rig=scissorToyRig(at,{kind:"schedule",points:[{tick:0,mm:1600}]});
   g.mechanics.push(rig.mechanic);
   const a={x:at.x-3000,y:at.y,z:100},b={x:at.x+3000,y:at.y,z:100};
   assert.equal(sight(m,g.mechanics,a,b,"laser"),0);
   assert(g.obstaclesFor(m.crews[0]!).some(x=>x.id===SCISSOR_L1));
   for(let t=0;t<24;t++)await g.step({[m.crews[0]!.id]:idle,[m.crews[1]!.id]:idle});
   assert.equal(rig.value(m),1600);
   assert.equal(sight(m,g.mechanics,a,b,"laser"),1);
   assert(m.log.some(x=>x.call?.text.startsWith("Scissor accepted")));
   assert(!m.model.elements[SCISSOR_L1],"no duplicate installed datum box");
   console.log(JSON.stringify({hostRunTicks:m.tick,endHeightMm:rig.value(m),mechanicFeedsDriveAndSight:true}));
 } finally {g.close();}
}
function contactClock(){
 const m=synthetic(21),c=liftedMachine();m.crews.push(c);
 const rig=scissorToyRig({x:0,y:0},{kind:"player",target:()=>1600}),slots=[],costs=[];
 for(m.tick=0;m.tick<60;m.tick++){
  const start=performance.now(),r=event(m,rig.mechanic);
  if(r.length){slots.push(m.tick);costs.push(performance.now()-start);assert.match(r[0]?.call?.text??"",/held by/);}
  assert.deepEqual(event(m,rig.mechanic),[]);
 }
 assert.equal(rig.value(m),0);assert.deepEqual(slots,Array.from({length:20},(_,i)=>3*i));
 costs.sort((a,b)=>a-b);
 console.log(JSON.stringify({contactClockTicks:60,checks:costs.length,medianMs:(costs[9]!+costs[10]!)/2,p95Ms:costs[18]}));
}
async function run(){
 const c=[block("crew"),block("parked")];
 contactClock();
 negatives();
 const schedule=[{tick:3,mm:1600}], saved=JSON.parse(JSON.stringify({seed:5308,schedule},encode),decode);
 const a=replay(5308,schedule),b=replay(saved.seed,saved.schedule);
 assert.deepEqual(a,b);assert.notDeepEqual(a,replay(5308,[{tick:6,mm:1600}]));
 console.log(JSON.stringify({blocked:c,versionedReplayTicks:a.length,final:a.at(-1),unknownAndMalformedControls:true}));
 await benchmarkBay();
 await liveHooks();
}
run().catch(e=>{console.error(e);process.exitCode=1});
