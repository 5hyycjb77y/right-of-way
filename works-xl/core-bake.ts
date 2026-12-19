// Offline only. Run at game root with zsh heavy.sh zsh -c 'export NODE_PATH=$PWD/../../moves-answer/node_modules; "$NODE_PATH/.bin/esbuild" works-xl/core-bake.ts --bundle --platform=node --outfile=checks/out/core.cjs && node checks/out/core.cjs'
// Pass --write to the bundled program to regenerate core-parts.ts after a reviewed model change.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {DEFAULT_SETTINGS,type ModelState,type Command} from "../../../moves-answer/packages/bim-kernel/src/index";
import {snapshot} from "../works/mech/toys/parts";
import {readBox} from "../works/mech/toys/solids";
import {worksToyCommands} from "../works/toys";
import {BATCH,batchParts,BatchLoader} from "../works/mech/toys/batch";
import {BatchBelt,beltParts} from "../works/mech/toys/belt";
import {LiftBridge} from "../works/mech/toys/bridge";
import {ScissorLift,scissorParts} from "../works/mech/toys/scissor";
import {elevenYardsChuteRig,chuteAtSlideEnd} from "../works/mech/toys/chute";
import {createPour,POUR_RULES,MIXER} from "../works/mech/toys/pour";
import {readRailDatum,railFit} from "../works/mech/toys/rail";
import {crossingParts,RailCrossing} from "../works/mech/toys/crossing";
import {fourLeafBay} from "../works/mech/toys/bay";
import {RAIL_TIMES} from "../works-patches/crossing-time";
import {rigPoses,DIG_ENVELOPE} from "../works/mech/excavator";
import {type ToyRig,CONTACT_HZ} from "../works/mech/toys/rig";
import {TICK_HZ,type Match} from "../works/spine/contract";
import map from "../works/works-map.v3.json";
import xl from "./works-xl.json";
import {core,railFrame} from "./core";

const level="works-yard", datum=readRailDatum(map);
const [sx,sy]=xl.toySites.find(s=>s.id==="T06")!.anchorM;
const parts=worksToyCommands().filter(c=>c.type==="place_part"&&!c.partId.startsWith("d10-scissor"));
const commands=[...parts,...scissorParts(sx*1000,sy*1000,level),...batchParts(level),...beltParts(level),
 ...crossingParts(datum,level)].filter((c,i,list)=>c.type==="place_part"&&list.findIndex(q=>q.type==="place_part"&&q.partId===c.partId)===i);
function install(selection:Command[]):Match {
 const blank:ModelState={modelId:"xl-commission",revision:0 as ModelState["revision"],connections:[],settings:DEFAULT_SETTINGS,elements:{}};
 const model=snapshot(blank,[{type:"create_level",levelId:level,name:"Yard",elevationMm:0},...selection]);
 return {model,seed:0,tick:0,crews:[],mech:new Map(),log:[],hashes:[]};
}
const m=install(commands);
const mm=(v:number)=>Math.round(v*1e4)/1e7;
const part=(id:string)=>{const b=readBox(m.model,id);return [...b.centre,...b.size].map(mm)};
const group=(prefix:string)=>commands.flatMap(c=>c.type==="place_part"&&c.partId.startsWith(prefix)?[part(c.partId)]:[]);
// Preserve the phase order and finite joint increments produced by the native Works drivers.
// These runs commission individual motions on the unoccupied model. XL occupation is a separate rule.
function run(rig:ToyRig,read:()=>number[]){
 const frames=[read()];
 while(rig.driver.ready(m)){
  const logs=rig.advance(m);m.tick++;
  const state=read();
  if(frames.length>700||JSON.stringify(state)===JSON.stringify(frames.at(-1)))
   throw Error("Unresolved "+rig.id+" "+logs[0]?.call?.text);
  frames.push(state);
 }
 return frames;
}
const crane=createPour(m,[(map.translationsM["zone-forge"][0]+41)*1000,2000]);
crane.requestTravel();crane.requestTip();
const pour=run(crane.rig,()=>[crane.x,crane.angle]);
assert.equal(crane.angle,105);
const bridge=new LiftBridge();bridge.request(m,true);
const deck=run(bridge.rig,()=>[bridge.angle()]);
assert.equal(bridge.angle(),90);
const lift=new ScissorLift();assert(lift.request(m,"mezz"));
const raised=run(lift.rig,()=>[lift.heightMm()]);
assert.equal(lift.heightMm(),3200);
const carrier="works-as6-mixer-chute/chute-carrier";
const chute=elevenYardsChuteRig(carrier,"xl-chute",[BATCH.mixerStop[0],BATCH.mixerStop[1]]);
chute.control.onModelChange(m);chute.control.requestStow();
const stow=run(chute.rig,()=>[chute.control.pose.yawDeg,chute.control.pose.slideMm]);
assert.deepEqual(stow.at(-1),[180,750]);
const belt=new BatchBelt({nextOrdinal:()=>0,emit:e=>{throw Error(JSON.stringify(e))}});
belt.request(m,"lane");
const readBelt=()=>[belt.angleDeg,belt.extensionMm];
const road=run(belt.rig,readBelt);
belt.request(m,"feed");
const feed=run(belt.rig,readBelt);
assert(belt.dischargeReady(m.model).aligned);
// Charge only after alignment and a seated chute. Read the duration from an actual receipt.
const [x,y,h]=BATCH.mixerStop,origin=[x,y] as const;
m.crews.push({id:"xl-mixer",team:0,def:MIXER,pose:{x,y,h},v:0,steer:0,mast:0,holdUntil:0,pinnedSince:null,carrying:false,human:false});
const dock={model:chuteAtSlideEnd(m.model,carrier,origin),origin,ids:{carrier,keeper:"works-as6-mixer-chute/keeper-receiver"},keeperInput:true,moving:false};
const loader=new BatchLoader(()=>dock,{nextOrdinal:()=>1,emit:()=>{}});
assert(loader.request(m,"xl-mixer"));
for(let i=0;i<1200&&loader.charging("xl-mixer");i++){m.tick++;loader.advance(m)}
const receipt=loader.receipt("xl-mixer")!;
assert.equal(receipt.totalM3,BATCH.capacityM3);
m.crews.pop();
let ordinal=2;
const crossing=new RailCrossing(datum,{nextOrdinal:()=>ordinal++,emit:()=>{},links:()=>[]});
crossing.rig.driver.onModelChange?.(m);
assert(crossing.request(m,"shuttle").accepted);
const ride=run(crossing.rig,()=>{const q=crossing.state();return [q.offsetMm,...q.angles]});
const travel=railFit(datum).maxStrokeMm, leg=ride.findIndex(q=>q[0]===travel)-2;
assert.deepEqual(ride.at(-1),ride[0]);
assert.equal(ride.length,1+2*leg+4);
const bay=fourLeafBay({id:"xl-bay",levelId:level,originMm:[map.slots.foldingBay.centerM[0]*1000,map.slots.foldingBay.centerM[1]*1000]});
const offset=bay.rigs[0].spec.start.carriage.y;
const dig=Array.from({length:21},(_,i)=>{
 const joints=DIG_ENVELOPE.map(([lo,hi])=>lo+(hi-lo)*i/20);
 const q=rigPoses(joints);
 return [q.boom,q.stick,q.bucket].flatMap(p=>[mm(p.x),mm(p.y),p.deg]);
});
const left=part("works-as6-freestanding-bay-left-jamb-leaf");
const right=part("works-as6-freestanding-bay-right-jamb-leaf");
const jamb=[left[0]-left[3]/2,left[1],right[0]+right[3]/2,right[1],...left.slice(3)];
const output={
 deck:part("d10-bridge-leaf"),deckSteps:deck.length-1,platform:part("d10-scissor-platform"),liftSteps:raised.length-1,
 lower:part("d10-scissor-gate-yard"),upper:part("d10-scissor-gate-mezz"),
 track:datum.gauge/1000,travel:travel/1000,leg,stride:ride[3][0]/1000,arm:part("d13-arm-north"),
 train:[part("d13-shunter"),...group("d13-flatcar-")],posts:group("d13-post-"),
 lights:RAIL_TIMES.lights,
 gantry:[...group("forge-bridge-"),...group("forge-trolley-"),...group("forge-hook-"),
 ...group("hoist-fall-"),part("hook-eye"),...group("bail-"),...group("trunnion-")],
 pot:part("forge-trunnion"),bed:part("casting-bed"),
 pour:[mm(crane.x-pour[0][0]),crane.angle,pour.findIndex(p=>p[1]>0)-1,pour.length-1,POUR_RULES.duration*TICK_HZ],
 chute:part(carrier),stow:[stow.findIndex(p=>p[1]>0)-1,stow.length-1,mm(stow.at(-1)![1])],
 rearLip:part("works-as6-mixer-chute/rear-lip"),mixer:BATCH.mixerStop.slice(0,2).map(mm),
 pedestal:part("d14-belt-pedestal"),sleeve:part("d14-belt-sleeve"),slide:part("d14-belt-telescope"),
 hopper:part(BATCH.hopper),gate:part(BATCH.inlet),legs:group("d14-batch-leg"),heads:group("d14-batch-crosshead"),
 charge:receipt.completedTick-receipt.startedTick,laneSteps:road.length-1,
 belt:[...road,...feed.slice(1)].map(([a,x])=>[Math.round(a*1e7)/1e7,mm(x)]),
 jamb,offset:mm(offset),dig,slot:TICK_HZ/CONTACT_HZ,
};
const source="// Generated by core-bake.ts from Works model parts and joint runs. Metres and degrees.\nexport const parts={\n"+
 Object.entries(output).map(([k,v])=>" "+k+":"+JSON.stringify(v)+",").join("\n")+"\n} as const;\n";
const path="works-xl/core-parts.ts";
if(process.argv.includes("--write"))writeFileSync(path,source);
assert.equal(readFileSync(path,"utf8"),source);
console.log("Works XL core matches",commands.length,"authored parts,",[pour,deck,raised,stow,road,feed,ride].reduce((n,a)=>n+a.length-1,0),"native steps.");

// Exercise the shipped projections, including the transition between the
// outbound and return services. A missing arm or a hidden vehicle is a failure.
if(!process.argv.includes("--write")){
 const ticks=4482;
 assert.deepEqual(core.map(o=>o.id),["T01","T02","T03","T04","T05","T06","T08","T09"]);
 for(const machine of core){
  const [l,b,r,t]=machine.area;
  for(let tick=0;tick<ticks;tick++){
   let n=0;
   const admit=machine.phase?.(tick)!=="closed";
   machine.move!((x,y,z,w,d,h,color,yaw=0,pitch=0)=>{
    assert([x,y,z,w,d,h,color,yaw,pitch].every(Number.isFinite)&&w>0&&d>0&&h>0,machine.id+" bad box");
    const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
    const len=w*Math.abs(Math.cos(pitch))+h*Math.abs(Math.sin(pitch));
    const dx=(c*len+s*d)/2,dy=(s*len+c*d)/2;
    assert(x-dx>=l&&x+dx<=r&&y-dy>=b&&y+dy<=t,machine.id+" outside sweep");
    if(admit&&machine.id==="T05")assert(x+dx<=-207.5||x-dx>=-200.5);
    if(admit&&machine.id==="T09"&&z>1)assert(x-dx>=217.5);
    n++;
   },tick);
   assert(n>0);
  }
 }
 let j=2;
 for(let tick=0;tick<ticks;tick++){
  const a=railFrame(tick),next=railFrame(tick+1);
  if(a.offset===next.offset)continue;
  assert(a.phase==="closed"&&a.angle===0);
  assert.equal(Math.round(next.offset*1000),ride[++j][0]);
 }
 assert.equal(j,ride.length-3);
 assert.deepEqual(railFrame(0),railFrame(ticks));
 console.log("XL core",ticks,"ticks across",core.length,"sites. All moving boxes contained, both rail services match.");
}
