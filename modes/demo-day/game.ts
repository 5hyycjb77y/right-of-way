import {building} from "./buildings";
import {markedCut,register,rebind,structure,type Site} from "./sites";
import {snapshotHash} from "./snapshot-hash";
import type {Frame,DemoPlan,Plan,Tape} from "../../net/protocol";
import type {RoomGame} from "../../net/game";
import {body,contact,extent,hitch,momentum,type Box,type DemoPhysicsBackend} from "./physics";
import {sweep,road} from "./stack";
import {row,lane,apron,fall,publish,topple,transfer,type Pile} from "./quay";
import {buildingId} from "./catalog";
import {DemoGame as Archive} from "./legacy";
import {shed,fail,remove,rubble,bayBox} from "./shed";
import {braking,repel,stop} from "./safety";

import {bank,slot,variant,verdict,rivalBot,cutKey,type Pair,type Quay,type RivalPlan} from "./rivals";

export type Call={tick:number,seat:number,kind:"collapse"|"drop"|"fault"|"brake"|"clear"|"cut"|"tip",text:string,points:number,x:number,z:number};
export const planFor=(seed=5308,seats=[0]):DemoPlan=>({version:"row-demo/1",limit:10800,seats,seed});
export function yard(seed:number,racing=false){
 const piles=row(racing&&!!(seed&1)),bays=shed(seed);
 const people=[{x:-17,z:-10,chair:false},{x:24,z:10,chair:true}];
 const machines=[body(0,-34,lane),body(1,19,5,Math.PI),body(2,-24,13),body(3,6,-16,Math.PI/2),
  body(4,16,-17,Math.PI/2),body(5,29,-6,Math.PI),body(6,24,18,Math.PI),body(7,-14,15,-Math.PI/2)];
 if(racing)machines.length=4;
 return {course:"quay-2",buildingId,tick:0,piles,bays,machines,people,map:publish(0,piles,rubble(bays)),
  scores:machines.map(()=>0),calls:[] as Call[],major:machines.map(()=>0),order:true,
  shot:{tick:-200,x:0,z:0},crew:0,faults:0,bonus:0,stacks:0,shed:0,finished:0};
}
export type Yard=ReturnType<typeof yard>;
export const total=(s:Yard)=>s.crew+s.bonus-s.faults;
export const nextBay=(s:Yard)=>s.bays.find(b=>b.start<0&&!(b.removed&256))??s.bays.find(b=>b.start<0);
export const nextStack=(s:Yard)=>s.piles.find(p=>p.phase==="up");
export function bot(s:Yard,id:number):number{
 const t=s.tick,b=s.machines[id];
 if(id===0)return s.piles[0].phase==="up"?1:0;
 if(id===1&&s.shed&&!s.finished&&t%90===0)return 128;
 if(id===2&&s.shed&&!s.map.blocked&&b.x<15)return 1;
 if(id===3&&s.stacks&&t%60===0&&nextBay(s))return 16;
 if(id===3&&!s.stacks&&t>390&&t%120===0&&!s.piles.some(p=>p.phase==="tip"))return 16;
 return 0;
}
function occupied(s:Yard,box:Box){
 return s.people.some(p=>Math.abs(p.x-box.x)<box.l+1.25&&Math.abs(p.z-box.z)<box.w+1.25)||
  s.machines.some(b=>contact(b,box)||b.rig==="flatbed"&&contact(hitch(b),box));
}
export function step(s:Yard,keys:number[],backend:DemoPhysicsBackend=momentum){
 if(keys.length!==s.machines.length||!keys.every(valid))throw Error("Invalid Demo Day controls");
 const tick=++s.tick;
 if(s.finished)return;
 const old=s.machines.map(b=>({...b}));
 let dirty=false;
 function call(seat:number,kind:Call["kind"],text:string,points:number,at:{x:number,z:number}){
  if(seat<0)return;
  s.scores[seat]+=points;
  if(points<0){
   s.faults-=points;
   if("penalty" in s){const q=s as Quay;q.incidents++;q.penalty+=180}
  }else s.crew+=points;
  // Reserve the reel cue for the highest-scoring verified collapse. Keep
  // every other drop in the crew log, even if an earlier one was the leader.
  if(kind==="collapse"){
   const best=s.calls.find(c=>c.kind==="collapse");
   if(best&&best.points>=points)kind="drop";else if(best)best.kind="drop";
  }
  s.calls.push({tick,seat,kind,text,points,x:at.x,z:at.z});
  if(s.calls.length>64)s.calls.splice(s.calls[0].kind==="collapse"?1:0,1);
 }
 function cue(p:Pile){
  s.shot={tick,x:apron(p).x,z:p.z};
  call(p.owner,"tip",p.drift?"Side pull • Watch the road":p.chain>1?"Domino ×"+p.chain+" • Stack 0"+(p.id+1):"Stack tipping • Stand clear",0,p);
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
  // A body already at rest cannot impart an impulse or change pose on
  // rollback. Still run the refuge guard and explicit pull/cut actions.
  if(b.vx||b.vz||b.spin||b.x!==prev.x||b.z!==prev.z||b.yaw!==prev.yaw||b.trailer!==prev.trailer){
   const rx=extent(b,1,0),rz=extent(b,0,1),trailer=b.rig==="flatbed"?hitch(b):undefined;
   for(const o of s.map.boxes){
   if(!sweep(prev,b,o,rx,rz)&&!contact(b,o)&&!(trailer&&contact(trailer,o)))continue;
   const p=s.piles[o.id];
   if(p&&p.phase==="up"&&b.x<p.x&&b.vx>.4){
    if(topple(p,tick,b.id,b.mass*b.vx,k&64?3:1,!!(k&256)))cue(p);
    else if(tick%30===0)call(b.id,"tip","Too light • Raise the boom",0,p);
   }
   b.x=prev.x;b.z=prev.z;b.yaw=prev.yaw;b.trailer=prev.trailer;b.vx=b.vz=b.spin=0;break;
   }
  }
  const id=repel(b,prev,s.people);if(id>=0)fault(id,b);
  if(!s.stacks){
   const p=nextStack(s);
   if(p&&(k&(16|256))&&!s.piles.some(q=>q.phase==="tip")&&topple(p,tick,b.id,45000,1,!!(k&256)))cue(p);
   continue;
  }
  if(s.shed){
   if(k&128){
    const waiting=s.piles.filter(p=>p.phase==="settled");
    const p=waiting.find(p=>p.tiers.some(t=>contact(t,road)))??waiting[0];
    if(p){p.phase="clear";dirty=true;call(b.id,"clear","Recovery • Stack 0"+(p.id+1)+" loaded",40,p)}
   }
   continue;
  }
  if(s.buildingId!=="shed"){
   if(!(k&(16|256)))continue;
   const cut=markedCut(s),site=structure(s)!;
   if(!cut)continue;
   const {box,part,i,key,name}=cut;
   if(occupied(s,{...box,l:box.l+.5,w:box.w+.5})){
    call(b.id,"fault","Hold • Clear the drop zone",-20,box);continue;
   }
   if((k&(16|256))!==key){call(b.id,"fault","Wrong latch • 3 s penalty",-80,box);continue}
   if(site.bays.remove(i,part,b.id))call(b.id,"cut",name+" • Load redistributed",20,box);
   continue;
  }
  const bay=nextBay(s);
  if(!bay||!(k&(16|256)))continue;
  const box=bayBox(bay.id),unsafe=occupied(s,{...box,l:box.l+.5,w:box.w+.5});
  if(unsafe){call(b.id,"fault","Hold • Clear the shed drop zone",-20,box);continue}
  const racing="penalty" in s;
  if(racing&&(k&(16|256))!==cutKey(s as Quay)){
   call(b.id,"fault","Wrong latch • 3 s penalty",-80,box);continue;
  }
  const roof=!(bay.removed&256),wrong=!racing&&!!(k&256)&&roof;
  const part=roof&&!wrong?8:[1,2,3,4].find(n=>!(bay.removed&(1<<n)))!;
  if(!remove(s.bays,bay.id,part,b.id))continue;
  if(wrong){s.order=false;call(b.id,"fault","Order fault • Strip the roof first",-80,box)}
  else call(b.id,"cut",part===8?"Roof stripped • Clear overhead":"Support cut • Load redistributed",part===8?40:5,box);
 }
 for(const p of s.piles){
  if(p.phase!=="tip"||p.start===tick)continue;
  p.unsafe||=occupied(s,apron(p));
  if(fall(p,s.people,()=>fault(p.owner,p))){
   dirty=true;
   const blocked=p.tiers.some(t=>contact(t,road));
   const clean=!p.unsafe&&!blocked&&!p.tiers.some(t=>t.diverted);
   call(p.owner,"collapse",blocked?"Side pull • Haul road blocked":clean?"Clean drop • Chain ×"+p.chain:"Drop fault • Check the red zone",
    clean?25*p.tiers.length+20*(p.chain-1):-50,p.tiers[1]);
  }
  const q=s.piles[p.id+1];
  if(q&&transfer(p,q,tick))cue(q);
 }
 if(!s.stacks&&s.piles.every(p=>p.phase==="settled"))s.stacks=tick;
 if(s.stacks&&!s.shed){
  const site=structure(s);
  dirty=(site?site.bays.fail(tick):fail(s.bays,tick))||dirty;
  for(const b of s.bays)if(b.start===tick){
   if(site){
    const box=site.box(b.id),hero=b.id===site.hero,clean=!occupied(s,box);
    const at=site.id==="silo"?{x:13.5,z:box.z}:box;
    if(hero||!s.calls.some(c=>c.text===site.caption&&tick-c.tick<114))s.shot={tick,x:at.x,z:at.z};
    call(b.owner,"collapse",!clean?"Uncontrolled drop • Check the red zone":hero?site.caption:"Bay "+(b.id+1)+" folding",
     !clean?-30:hero?300:80,at);
    continue;
   }
   const box=bayBox(b.id),clean=!occupied(s,box)&&s.order;
   s.shot={tick,x:box.x,z:box.z};
   call(b.owner,"collapse",clean?"Bay "+(b.id+1)+" folding":"Uncontrolled drop • Check order and red zone",clean?80:-30,box);
  }
  if(s.bays.every(b=>b.settled))s.shed=tick;
 }
 if(dirty)s.map=publish(s.map.revision,s.piles,structure(s)?.rubble()??rubble(s.bays));
 if(s.shed&&!s.map.blocked&&s.piles.every(p=>p.phase==="clear")){
  s.finished=tick;s.bonus=Math.floor((10800-tick)/60);
 }
}
function makeQuay(seed:number,id:Site):Quay{
 const q:Quay={...yard(seed,true),seed,penalty:0,incidents:0};
 if(id!=="shed"){
  q.buildingId=id;q.bays=building(id,seed);
  if(id!=="silo")q.machines[3]=body(3,-3,-18,Math.PI/2);
  q.map=publish(0,q.piles,structure(q)!.rubble());
 }
 return q;
}
const valid=(n:number)=>Number.isInteger(n)&&n>=0&&n<=511&&!(n&32);
export class DemoGame implements RoomGame{
 readonly heldMask=79;
 readonly validKey=valid;
 readonly plan:DemoPlan;
 private single?:Yard;
 pair?:Pair;
 round=1;
 // The archive reader consumes the winning quay's best verified drop.
 get state():Yard{
  if(!this.pair)return this.single!;
  return this.pair[verdict(this.pair).winner===1?1:0];
 }
 constructor(plan:Plan){
  if(plan.version!=="row-demo/1"||!Number.isSafeInteger(plan.seed)||plan.seed<0||plan.seed>4294967295||plan.limit!==10800||
   !Array.isArray(plan.seats)||!plan.seats.length||plan.seats.length>8||new Set(plan.seats).size!==plan.seats.length||
   plan.seats.some(i=>!Number.isInteger(i)||i<0||i>7))throw Error("Incompatible Demo Day plan");
  this.plan=plan;
  if("rivals" in plan){
   const r=plan as RivalPlan;
   if(r.rivals!=="quays/1"||!Number.isSafeInteger(r.round)||r.round<1||r.round>1e6||Object.keys(r).length!==("building" in r?7:6))throw Error("Incompatible rival rules");
   this.round=r.round;
   const id="building" in r?register(r.building!):"shed";
   const a=variant(plan.seed,0),b=variant(plan.seed,1);
   // Preserve the opposite stack parity while separating the first motion variants.
   const other=id!=="shed"&&a%3===b%3?(b+2)>>>0:b;
   this.pair=[makeQuay(a,id),makeQuay(other,id)];
  }else{
   if(Object.keys(plan).length!==4)throw Error("Incompatible Demo Day plan");
   this.single=yard(plan.seed);
  }
 }
 get tick(){return this.pair?.[0].tick??this.single!.tick}
 get done(){return this.pair?verdict(this.pair).done:!!this.state.finished||this.tick>=this.plan.limit}
 private body(){return JSON.stringify(this.pair?{round:this.round,seats:this.plan.seats,quays:this.pair}:this.single)}
 snapshot(){return {tick:this.tick,version:this.plan.version,body:this.body()}}
 restore(saved:{tick:number}){
  if(!("body" in saved)||typeof saved.body!=="string"||!("version" in saved)||saved.version!==this.plan.version)throw Error("Wrong Demo Day snapshot");
  const state=JSON.parse(saved.body);
  const validYard=(q:Yard,n:number)=>q.course==="quay-2"&&q.buildingId===(this.pair?.[0].buildingId??buildingId)&&q.tick===saved.tick&&q.machines.length===n;
  if(this.pair){
   if(state.round!==this.round||JSON.stringify(state.seats)!==JSON.stringify(this.plan.seats)||state.quays?.length!==2||
    !state.quays.every((q:Quay,i:number)=>validYard(q,4)&&q.seed===this.pair![i].seed))throw Error("Bad rival snapshot");
   state.quays.forEach(rebind);
   this.pair=state.quays;
  }else{
   if(!validYard(state,8))throw Error("Bad Demo Day snapshot");
   this.single=state;
  }
 }
 fingerprint(){return snapshotHash(this.body())}
 // Run exactly one tick for local input, room frames and verified playback.
 advance(inputs:number[],mask=0){
  if(!this.pair)throw Error("Expected rivals");
  const pair=this.pair;
  const keys=pair.map(q=>q.machines.map(m=>rivalBot(q,m.id)));
  this.plan.seats.forEach((seat,j)=>{
   const side=bank(j,this.round),id=slot(j);
   if(mask&(1<<seat))inputs[j]=keys[side][id];
   keys[side][id]=inputs[j];
  });
  if(this.done){for(const q of pair)q.tick++;return}
  for(let i=0;i<2;i++){
   // Everyone acted on the same prompt. Resolve just one proposed shed
   // cut per tick so a simultaneous helper can't hit the next catch.
   if(pair[i].stacks&&!pair[i].shed){
    let cut=false;
    for(let j=0;j<4;j++)if(keys[i][j]&(16|256)){
     if(cut)keys[i][j]&=~(16|256);
     cut=true;
    }
   }
   step(pair[i],keys[i]);
  }
 }
 play(frame:Frame){return this.record(frame,0)}
 record(frame:Frame,mask:number){
  if(frame.seq*3!==this.tick||frame.keys.length!==this.plan.seats.length||
   !frame.keys.every(k=>k.length===3&&k.every(valid)))throw Error("Invalid Demo Day frame");
  const hashes:string[]=[];
  for(let n=0;n<3;n++){
   if(this.pair){
    const inputs=frame.keys.map(k=>k[n]);
    this.advance(inputs,mask);
    frame.keys.forEach((keys,j)=>{if(mask&(1<<this.plan.seats[j]))keys[n]=inputs[j]});
    hashes.push(this.fingerprint());continue;
   }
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
 if(t.frames.length*3!==t.hashes.length||t.hashes.length>t.plan.limit)throw Error("Invalid tape length");
 // The shared transport still calls both courses row-demo/1. Identify older
 // tapes by their first verified tick, then require every hash to match.
 let g:DemoGame|Archive=new DemoGame(t.plan);
 for(const [i,f] of t.frames.entries()){
  let hashes=g.play(f);
  if(i===0&&!("rivals" in t.plan)&&hashes[0]!==t.hashes[0]){g=new Archive(t.plan);hashes=g.play(f)}
  hashes.forEach((h,j)=>{if(h!==t.hashes[i*3+j])throw Error("Demo Day split at "+(i*3+j+1))});
 }
 return g;
}
