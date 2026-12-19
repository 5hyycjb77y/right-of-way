import {sha256HexOf} from "../../../../moves-answer/packages/bim-kernel/src/authorship/canonical";
import type {Frame,DemoPlan,Plan,Tape} from "../../net/protocol";
import type {RoomGame} from "../../net/game";
import {body,contact,extent,hitch,momentum,type Body,type Box,type DemoPhysicsBackend} from "./physics";
import {advanceStack,revision,stack,strike,sweep,zone} from "./stack";
import {shed,fail,remove,rubble,bayBox} from "./shed";
import {braking,repel,stop,deflect,near} from "./safety";

export type Call={tick:number,seat:number,kind:"collapse"|"fault"|"brake"|"clear"|"cut"|"tip",text:string,points:number,x:number,z:number};
export const planFor=(seed=5308,seats=[0]):DemoPlan=>({version:"row-demo/1",limit:10800,seats,seed});
export function yard(seed:number){
 const pile=stack(),bays=shed(seed);
 const people=[{x:-17,z:-4,chair:false},{x:24,z:10,chair:true}];
 const machines=[body(0,-5,-15,Math.PI/2),body(1,8,6,Math.PI),body(2,-22,5),body(3,6,-16,Math.PI/2),
  body(4,16,-17,Math.PI/2),body(5,28,-6,Math.PI),body(6,24,17,Math.PI),body(7,-19,15,-Math.PI/2)];
 return {tick:0,pile,bays,machines,people,map:revision(0,pile,rubble(bays)),scores:machines.map(()=>0),
  calls:[] as Call[],best:0,red:false,major:machines.map(()=>0),order:true,finished:0};
}
export type Yard=ReturnType<typeof yard>;
export const clearRoad=(s:Yard)=>s.pile.phase==="clear"&&!s.map.blocked;
export const nextBay=(s:Yard)=>s.bays.find(b=>b.start<0);
export function bot(s:Yard,id:number):number{
 const t=s.tick,b=s.machines[id];
 if(id===0)return s.pile.phase==="up"?1:0;
 if(id===1)return s.pile.phase==="settled"&&s.pile.age>90&&t%240===0?128:0;
 if(id===2){
  // Haulers take the south detour while the direct route is obstructed.
  if(s.map.blocked&&b.z<12&&b.x<0)return b.yaw<1.3?9:1;
  if(b.z>=12&&b.yaw>.05)return 5;
  return t>220&&b.x<15?1:0;
 }
 if(id===3&&t>360&&t%150===0&&nextBay(s))return 16;
 if(id===4&&t<28)return 1;
 if(id===7&&t<46)return 1;
 return 0;
}
function occupied(s:Yard,box:Box){
 return s.people.some(p=>Math.abs(p.x-box.x)<box.l+1.25&&Math.abs(p.z-box.z)<box.w+1.25)||
  s.machines.some(b=>contact(b,box)||b.rig==="flatbed"&&contact(hitch(b),box));
}
const redBox={x:-5,z:zone.drop/2,l:3.1,w:zone.drop/2,yaw:0};
export function step(s:Yard,keys:number[],backend:DemoPhysicsBackend=momentum){
 if(keys.length!==8||!keys.every(valid))throw Error("Invalid Demo Day controls");
 const old=s.machines.map(b=>({...b})),pile=s.pile;
 const tick=++s.tick;
 let dirty=false;
 function call(seat:number,kind:Call["kind"],text:string,points:number,at:{x:number,z:number}){
  if(seat<0)return;
  s.scores[seat]+=points;
  s.calls.push({tick,seat,kind,text,points,x:at.x,z:at.z});
  if(s.calls.length>64)s.calls.shift();
 }
 function fault(id:number,at:{x:number,z:number}){
  if(s.major[id]>tick)return;
  s.major[id]=tick+60;call(id,"fault","Major fault • Keep the refuge clear", -150,at);
 }
 for(const b of s.machines)if(braking(b,s.people)){
  if(!b.brake)call(b.id,"brake","Emergency stop • Person ahead",0,b);
  stop(b);
 }
 backend.step(s.machines,keys);
 for(const b of s.machines){
  const k=keys[b.id],prev=old[b.id];
  for(const o of s.map.boxes){
   const hit=sweep(prev,b,o,extent(b,1,0),extent(b,0,1));
   if(!hit&&!contact(b,o)&&!(b.rig==="flatbed"&&contact(hitch(b),o)))continue;
   if(o.id===0&&pile.phase==="up"&&b.z<0&&b.vz>.4){
    strike(pile,b,!!(k&64));
    call(b.id,"tip",pile.peak<17.4*Math.PI/180?"Too light • Try a raised boom":pile.shear?"High cut • Two tiers loose":"Stack tipping • Clear the road",0,pile.tiers[0]);
   }
   b.x=prev.x;b.z=prev.z;b.yaw=prev.yaw;b.trailer=prev.trailer;b.vx=b.vz=b.spin=0;break;
  }
  const id=repel(b,prev,s.people);if(id>=0)fault(id,b);
  if((k&128)&&pile.phase==="settled"){
   const picker=s.machines.find(m=>m.rig==="reach"&&near(m,pile.tiers[2])<225);
   if(picker){pile.phase="clear";dirty=true;call(b.id,"clear","Reach stacker • Haul road open",120,picker)}
   else if(tick%12===1)call(b.id,"cut","Bring the reach stacker within 15 m",0,b);
  }
  const bay=nextBay(s);
  if(!bay||!(k&(16|256)))continue;
  const box=bayBox(bay.id),unsafe=occupied(s,{...box,l:box.l+.5,w:box.w+.5});
  if(unsafe){call(b.id,"fault","Hold • Clear the shed drop zone",-20,box);continue}
  const roof=!(bay.removed&256),wrong=!!(k&256)&&roof;
  const part=roof&&!wrong?8:[1,2,3,4].find(n=>!(bay.removed&(1<<n)))!;
  if(!remove(s.bays,bay.id,part,b.id))continue;
  if(wrong){s.order=false;call(b.id,"fault","Order fault • Strip the roof first",-80,box)}
  else call(b.id,"cut",part===8?"Roof removed • Cut supports next":"Support cut • Load redistributed",part===8?40:5,box);
 }
 if(pile.phase==="tip")s.red||=occupied(s,redBox);
 if(advanceStack(pile,(p,old)=>{
  if(!deflect(p,old,s.people))return false;
  fault(pile.owner,p);return true;
 })){
  dirty=true;
  const inside=pile.tiers.every(p=>p.z+p.w<=zone.drop&&!p.diverted);
  const clean=inside&&!s.red;
  call(pile.owner,"collapse",s.red?"Drop fault • Crew in the red zone":inside?"On target • Three tiers down":"Debris outside the drop",clean?100:-50,pile.tiers[1]);
  if(clean)s.best=3;
 }
 dirty=fail(s.bays,tick)||dirty;
 for(const b of s.bays)if(b.start===tick){
  const box=bayBox(b.id),clean=!occupied(s,box)&&s.order;
  const size=9-Number(!!(b.removed&256));
  const bonus=clean&&size>s.best?20:0;
  if(clean)s.best=Math.max(s.best,size);
  call(b.owner,"collapse",!clean?"Uncontrolled drop • Check order and red zone":
   bonus?"Biggest clean drop • Bay "+(b.id+1):"Bay "+(b.id+1)+" folding",clean?80+bonus:-30,box);
 }
 if(dirty)s.map=revision(s.map.revision,pile,rubble(s.bays));
 if(!s.finished&&clearRoad(s)&&s.bays.every(b=>b.settled))s.finished=tick;
}
const valid=(n:number)=>Number.isInteger(n)&&n>=0&&n<=511&&!(n&32);
export class DemoGame implements RoomGame{
 readonly heldMask=79;
 readonly validKey=valid;
 readonly plan:DemoPlan;
 state:Yard;
 constructor(plan:Plan){
  if(plan.version!=="row-demo/1"||!Number.isSafeInteger(plan.seed)||plan.seed<0||plan.seed>4294967295||plan.limit!==10800||
   !Array.isArray(plan.seats)||!plan.seats.length||plan.seats.length>8||new Set(plan.seats).size!==plan.seats.length||
   plan.seats.some(i=>!Number.isInteger(i)||i<0||i>7)||Object.keys(plan).length!==4)throw Error("Incompatible Demo Day plan");
  this.plan=plan;this.state=yard(plan.seed);
 }
 get tick(){return this.state.tick}
 get done(){return !!this.state.finished||this.tick>=this.plan.limit}
 snapshot(){return {tick:this.tick,version:this.plan.version,body:JSON.stringify(this.state)}}
 restore(saved:{tick:number}){
  if(!("body" in saved)||typeof saved.body!=="string"||!("version" in saved)||saved.version!==this.plan.version)throw Error("Wrong Demo Day snapshot");
  const state=JSON.parse(saved.body);
  if(state.tick!==saved.tick||state.machines.length!==8)throw Error("Bad Demo Day snapshot");
  this.state=state;
 }
 fingerprint(){return sha256HexOf(JSON.stringify(this.state))}
 play(frame:Frame){return this.record(frame,0)}
 record(frame:Frame,mask:number){
  if(frame.seq*3!==this.tick||frame.keys.length!==this.plan.seats.length||
   !frame.keys.every(k=>k.length===3&&k.every(valid)))throw Error("Invalid Demo Day frame");
  const hashes:string[]=[];
  for(let n=0;n<3;n++){
   const keys=this.state.machines.map(b=>bot(this.state,b.id));
   this.plan.seats.forEach((seat,j)=>{
    if(mask&(1<<seat))frame.keys[j][n]=keys[seat];
    keys[seat]=frame.keys[j][n];
   });
   step(this.state,keys);hashes.push(this.fingerprint());
  }
  return hashes;
 }
}
export function replayDemo(t:Tape){
 const g=new DemoGame(t.plan);
 if(t.frames.length*3!==t.hashes.length||t.hashes.length>t.plan.limit)throw Error("Invalid tape length");
 t.frames.forEach((f,i)=>g.play(f).forEach((h,j)=>{if(h!==t.hashes[i*3+j])throw Error("Demo Day split at "+(i*3+j+1))}));
 return g;
}
