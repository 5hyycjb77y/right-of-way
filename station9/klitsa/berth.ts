import FC from "./core.js";
import type {Unit} from "../../machines/free";
import {inside,quay} from "../inlet";
import {wheelContacts} from "../tracks";
import {support} from "../support";

type Pose=Unit["c"]["pose"];
export const decks=new WeakMap<Unit,Berth>();
const local=(p:Pose)=>({s:-549000-p.y,l:p.x-500000,h:(p.h+90)*Math.PI/180});
const near=(p:Pose)=>p.y< -537000&&Math.abs(p.x-500000)<16000;
export function land(x:number,n:number){
 return inside(x,n,0)?quay(n):null;
}
// Synthetic seabed only. Never use as a tyre or walking surface.
export const pocket={floor:-9,halfWidth:7.6,endNorth:-614} as const;
export function cut(x:number,n:number,z:number){
 if(n>=-549)return z;
 return Math.min(z,pocket.floor+Math.hypot(Math.max(0,Math.abs(x-500)-pocket.halfWidth),Math.max(0,pocket.endNorth-n))/1.3);
}
// Reversible voyage variant. Keep the original 65 m study and controls intact.
export const voyageEnd=77, crossing=171;
export function channel(x:number,n:number,z:number){
 if(n>=-614)return cut(x,n,z);
 return Math.min(z,pocket.floor+Math.hypot(Math.max(0,Math.abs(x-500)-pocket.halfWidth),Math.max(0,-549-voyageEnd-n))/1.3);
}
const leg=1800, dwell=360, rigging=240, home=rigging+2*leg+dwell;
export class Berth{
 trip=0;
 parked=0;
 returned=false;
 shift=0;
 speed=0;
 private angle=0;
 secured(u:Unit){return this.unit===u&&(this.trip>0||(this.returned&&!this.run.released))}
 private sail(){
  const r=this.run,t=this.trip++,before=this.shift;
  if(t===1){
   this.angle=r.angle;
   r.note("release.withdrawn",{why:"crossing"});
  }
  const progress=FC.ease((t-rigging)/leg)-FC.ease((t-rigging-leg-dwell)/leg);
  this.shift=crossing*progress;
  this.speed=(this.shift-before)*60;
  r.released=false;r.settled=0;
  r.gd=r.gq=1-FC.ease(Math.min(t,home+rigging-t)/rigging);
  r.phase="up";
  r.angle=this.angle+(FC.GEO.ramp.raisedDeg*FC.RAD-this.angle)*FC.ease(t/rigging);
  const voyage={...r.set,drift:{mm:this.shift*1000,tick:0,over:1}};
  r.B=FC.berth(voyage,r.tick,r.trim,r.angle,r.phase,r.gq,r.gd);
  if(t>=home+rigging){this.trip=0;this.returned=true;this.parked=0;r.asideAt=r.tick}
 }
 // Only the mechanism advances here. XL owns steering, drive, input and time.
 run=new FC.Run({trim:140});
 reason="";
 unit?:Unit;
 current:any;
 anchors:any;
 active=false;
 constructor(readonly enabled:boolean){}
 begin(units:Unit[]){
  if(this.unit&&this.unit!==units[0]){
   decks.delete(this.unit);
   Object.assign(this,new Berth(this.enabled));
   this.anchors=this.current=null;
  }
  const u=this.unit=units[0],p=u.c.pose,r=this.run;
  if(!this.enabled||u.t!=="flatbed"){this.current=this.anchors=null;return}
  decks.set(u,this);
  if(!this.active&&p.y< -402000&&Math.abs(p.x-500000)<60000)this.active=true;
  if(!this.active)return;
  r.m=this.current;
  r.tick++;
  if(this.trip)this.sail();
  else {r.mech();r.B=r.world()}
  if(!near(p)){this.current=this.anchors=null;return}
  if(this.anchors){
   const next=FC.carry(r.B,this.anchors).p;
   p.x=500000+next.l;p.y=-549000-next.s;p.h=next.h*180/Math.PI-90;
  }
  this.current=FC.measure(r.B,local(p),null);
  if(this.current.bearing===4&&!this.anchors)this.anchors=FC.anchors(r.B,this.current);
  if(!this.trip){
   const aboard=this.current.solved&&this.current.bearing===4&&this.current.tyres.every((v:any)=>v.owner==="deck");
   if(p.y> -542000)this.returned=false;
   const s=local(p).s;
   const ready=aboard&&!this.returned&&r.released&&s>=21500&&s<=32000&&u.c.v===0;
   this.parked=ready?this.parked+1:0;
   if(this.parked===150){this.trip=1;this.anchors=FC.anchors(r.B,this.current)}
  }
 }
 fit(u:Unit){
  if(u!==this.unit||u.t!=="flatbed"||!this.current||!near(u.c.pose))return;
  const m=this.current,k=m.fit;
  return {z:-4.5+k.z/1000,pitch:Math.atan(k.along),roll:Math.atan(k.cross),residual:k.residual/1000,supported:m.solved&&m.bearing===4};
 }
 accept(u:Unit,from:Pose){
  this.reason="";
  const p=u.c.pose;
  if(p.y> -450000)return true;
  if(!this.enabled||u!==this.unit||u.t!=="flatbed"||!near(p)){
   if(p.y< -549000)return false;
   return support(land,p.x/1000,p.y/1000,p.h*Math.PI/180,wheelContacts(u.t)).supported;
  }
  const r=this.run, a=local(from), b=local(p);
  // Keep the leading corner behind the folding leaves throughout the red phase.
  // Retreat and moves on the vessel side remain possible if release is withdrawn.
  const front=(p:typeof a)=>p.s+Math.max(6340*Math.cos(p.h),-2200*Math.cos(p.h))+1200*Math.abs(Math.sin(p.h));
  if(!r.released&&a.s<0&&Math.abs(b.l)<4800&&front(b)>-1850&&front(b)>front(a)+1e-6){
   this.reason="Klitsa · Wait behind the gate for green";return false;
  }
  let prev=this.current??FC.measure(r.B,a,null);
  // Subdivide XL's accepted step for thin gates and kerbs. Never add steering.
  const turn=Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h));
  const steps=Math.max(1,Math.ceil((Math.hypot(b.s-a.s,b.l-a.l)+6500*Math.abs(turn))/40));
  for(let i=1;i<=steps;i++){
   const t=i/steps,m=FC.measure(r.B,{s:a.s+t*(b.s-a.s),l:a.l+t*(b.l-a.l),h:a.h+t*turn},null);
   if(!m.solved||m.bearing!==4)return false;
   if(!r.released&&m.tyres.some((v:any,j:number)=>v.s>0&&v.s>prev.tyres[j].s)){
    this.reason="Klitsa · Wait for green";return false;
   }
   const hit=m.pairs.find((v:any)=>v.gap<0&&v.gap<Math.min(0,prev.pairs.find((q:any)=>q.part===v.part&&q.site===v.site)?.gap??0)-1e-6);
   if(hit){
    this.reason=!r.released?"Klitsa · Back up and wait for green":hit.kind==="under"?"Ramp contact · Ease back and retry":"Klitsa · Check your line";
    return false;
   }
   prev=m;
  }
  this.current=prev;this.anchors=FC.anchors(r.B,prev);
  return true;
 }
 hint(){
  if(this.trip){
   if(this.trip<=rigging)return "Klitsa · Securing the deck";
   if(this.trip<=rigging+leg)return "Malahat · "+Math.ceil(crossing-this.shift)+" m";
   if(this.trip<=rigging+leg+dwell)return "Malahat · Returning shortly";
   return this.trip<=home?"Brentwood · "+Math.ceil(this.shift)+" m":"Klitsa · Reopening gates";
  }
  if(this.returned)return this.run.released?"Home · Reverse ashore":"Home · Wait for green";
  if(this.parked)return "Sailing in "+Math.ceil((150-this.parked)/60)+" · Move to cancel";
  if(this.run.gateBlocked)return "Klitsa · Reverse clear of the gate";
  if(this.current?.tyres.every((t:any)=>t.owner==="deck"))return local(this.unit!.c.pose).s>32000?"Back into the mint bay to sail":"Park in the mint bay to sail";
  return this.run.released?"Klitsa · Green · Ease onto the ramp":"Klitsa · Wait behind the gate for green";
 }
}
