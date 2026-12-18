import type {Race,Runner} from "../prix/race";
import {point,type Survey} from "../prix/course";
import {foot} from "../spine/boarding";
import {sight,worksBeam} from "../spine/referee";
import {laserReachMm} from "../balance";
import {cos,sin} from "../spine/deterministic-math";
import type {Pose,Match} from "../spine/contract";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {eligible,field,half,places,type Passage,type Site} from "./road";
import {rules} from "./rules";
const {laser:l,foam:f,keys:k,bots, pad}=rules,rad=Math.PI/180;
type End={x:number,y:number,z:number};
export type Beam={from:End,to:End,heading:number,type:string,target:number,live:PathObstacle[]};
export function readBeam(m:Match,fit:Survey,b:Beam){
 const {from,to,heading,type,live}=b,x=to.x-from.x,y=to.y-from.y,z=to.z-from.z;
 const length=Math.sqrt(x*x+y*y+z*z),plan=Math.sqrt(x*x+y*y);
 const dot=x*cos(heading*rad)+y*sin(heading*rad);
 if(!plan||length>laserReachMm(type)||dot<plan*cos(l.halfCone*rad))return;
 const transmission=sight(m,[worksBeam(fit.base,()=>live)],from,to,"laser");
 return transmission>=l.transmission?{length,cosine:dot/plan,transmission}:undefined;
}
type Lock={target:number,due:number};
type Wall={pass:Passage,until:number,by:number,id:string};
type Kit={laser:number,foam:number,lock?:Lock,immune:number,hold:number,tagged:boolean,nextLaser:number,nextFoam:number,pass?:Passage};
export type Receipt={beam?:Beam,target?:number,wall?:Site,proofId?:string,back?:boolean,brake?:number,rank?:number,pad?:number,stock?:number};
function emitter(r:Runner,p:Pose){
 const d=r.c.def;return {x:p.x+d.cabX*cos(p.h*rad),y:p.y+d.cabX*sin(p.h*rad),z:p.z+d.cab};
}
const lane=(r:Runner,s:Site)=>r.gate===s.gate&&r.route===s.lane;
const id=(p:Passage)=>p.proofs[0].id;
// Archived ITEMS-1 tapes are read-only and retain their historical rules.
export type ItemPolicy="archive-items1"|"live-rank"|"last-gate"|"flat";
export class Items{
 pads:ReturnType<typeof places>;kits:Kit[];walls:Wall[]=[];
 private readonly lastGateRanks=Array(8).fill(0);
 private readonly gateCrossings:number[]=[];
 constructor(readonly race:Race,readonly policy:ItemPolicy){
  this.pads=places(race.fit);
  this.kits=race.runners.map(r=>({laser:l.start,foam:foot(r.c)?0:f.start,immune:0,hold:0,tagged:false,nextLaser:0,nextFoam:0}));
 }
 private get protectedSpan(){return this.policy!=="archive-items1"}
 crossGate(r:Runner){
  if(this.policy!=="last-gate")return;
  const rank=(this.gateCrossings[r.gate]??0)+1;
  this.gateCrossings[r.gate]=rank;
  this.lastGateRanks[r.i]=rank;
 }
 snapshot(){
  return [...(this.policy==="last-gate"?[this.lastGateRanks,Array.from(this.gateCrossings)]:[]),this.pads.map(p=>p.ready),this.walls.map(w=>[w.id,w.until,id(w.pass)]),this.kits.map(({pass,lock,...stock})=>[stock,lock??null,pass?id(pass):null])];
 }
 pose(r:Runner){
  const a=this.kits[r.i].pass;
  if(!a||!lane(r,a.site))return;
  const dx=r.mm-a.site.mm;
  if(Math.abs(dx)<=half)return point(a.path,(dx+half)*a.path.length/(2*half));
 }
 private free(r:Runner){
  return !r.finish&&!r.service&&!r.pit&&!r.miss&&r.held<=this.race.tick&&this.race.tick>=r.start&&r.route>=0;
 }
 private canAim(r:Runner){
  return this.free(r)||(r.pit&&foot(r.c)&&!r.finish&&!this.race.pit.boarding[r.c.id]);
 }
 private live(){
  const race=this.race,obs=[...race.fit.gates.flatMap(g=>g.solids),...this.walls.map(w=>w.pass.box)];
  race.fit.switches.forEach((gate,j)=>{
   if(!race.shut(j))return;
   const g=race.fit.gates[gate],p=g.centre??{x:-6000,y:10000};
   obs.push({id:"closed/"+j,kind:"box",x:[p.x-700,p.x+700],y:[p.y-5500,p.y+5500],z:[0,5500],grade:"exact"});
  });return obs;
 }
 private beam(r:Runner,q:Runner){
  if(r===q||!this.free(q)||this.kits[q.i].immune>this.race.tick)return;
  const {race}=this;
  // Keep the entire brake and hold outside the ordinary gate-stop script
  // (service pads, gate drills and the flag can park a cab on one frame).
  if(race.fit.gates[q.gate].routes[q.route].length-q.mm<l.gateBuffer)return;
  const p=race.pose(r),end=race.pose(q);
  const b:Beam={from:emitter(r,p),to:emitter(q,end),heading:p.h,type:r.c.def.type,target:q.i,live:[]};
  const dx=b.to.x-b.from.x,dy=b.to.y-b.from.y;
  if(dx*dx+dy*dy>laserReachMm(b.type)**2||dx*cos(p.h*rad)+dy*sin(p.h*rad)<=0)return;
  b.live=this.live();const measure=readBeam(race.pitMatch,race.fit,b);
  if(measure)return {b,measure};
 }
 private fire(r:Runner,manual:boolean){
  const s=this.kits[r.i],{race}=this,t=race.tick;
  if(!s.laser||s.lock){if(manual)race.log(r,"empty",s.lock?"Survey pending":"Find a battery");return}
  const aim=race.runners.map(q=>this.beam(r,q)).filter(a=>!!a).sort((a,b)=>a.measure.length-b.measure.length)[0];
  if(!aim){if(manual)race.log(r,"empty","No clear target in cone");return}
  s.laser--;s.lock={target:aim.b.target,due:t+l.warning};s.nextLaser=t+bots.laserDelay;
  race.log(r,"dot","Survey lock · 0.5 s",{beam:aim.b,target:aim.b.target,stock:s.laser});
 }
 private resolve(r:Runner,lock:Lock){
  const {race}=this,t=race.tick,q=race.runners[lock.target],s=this.kits[q.i];
  this.kits[r.i].lock=undefined;
  const hit=this.canAim(r)&&this.beam(r,q);
  if(!hit){race.log(r,"lost","Survey line lost",{target:q.i});return}
  const use="laser/"+r.i+"/"+t;if(race.omit===use)return;
  s.immune=t+l.immune;s.tagged=true;s.hold=0;
  race.log(r,"tag","Survey hold · 20 km/h",{use,beam:hit.b,target:q.i,brake:q.c.def.accel*l.braking});
 }
 private foam(r:Runner,back:boolean,manual:boolean){
  const {race}=this,t=race.tick,s=this.kits[r.i];
  const refuse=(why:string)=>race.log(r,"refusal","Referee · "+why,{back});
  if(!s.foam||foot(r.c)){if(manual)refuse(foot(r.c)?"Laser only":"Find a canister");return}
  const site={gate:r.gate,lane:r.route,mm:Math.round((r.mm+(back?-f.throw:f.throw))/f.snap)*f.snap};
  if(this.walls.filter(w=>w.by===r.i).length>=f.perCrew)return refuse("Three walls active");
  if(this.walls.some(w=>lane(r,w.pass.site)&&Math.abs(site.mm-w.pass.site.mm)<f.spacing))return refuse("Passage reserved");
  if(race.runners.some(q=>!q.finish&&lane(q,site)&&Math.abs(q.mm-site.mm)<=half))return refuse("Crew already inside");
  const pass=field(race.fit,site,false,this.protectedSpan);
  if(!pass)return refuse("No verified way around");
  s.foam--;s.nextFoam=t+bots.foamDelay;
  const use="foam/"+r.i+"/"+t;if(race.omit===use)return;
  this.walls.push({pass,by:r.i,until:t+f.life,id:use});
  race.log(r,"wall",back?"Foam behind · pass right":"Foam ahead · pass right",{wall:site,proofId:id(pass),back,use,stock:s.foam});
 }
 begin(input:number){
  const {race}=this,t=race.tick;
  for(let j=this.walls.length-1;j>=0;j--){
   const w=this.walls[j];
   if(t>=w.until){this.walls.splice(j,1);race.log(race.runners[w.by],"wash","Foam washed out",{wall:w.pass.site})}
  }
  for(const r of race.runners){
   const s=this.kits[r.i];
   if(s.lock&&s.lock.due<=t)this.resolve(r,s.lock);
   if(foot(r.c))s.foam=0;
   if(s.pass&&(!lane(r,s.pass.site)||Math.abs(r.mm-s.pass.site.mm)>half))s.pass=undefined;
   if(!this.canAim(r))continue;
   if(r.c.human){
    if(input&k.laser)this.fire(r,true);
    if(input&(k.front|k.back))this.foam(r,!!(input&k.back),true);
   }else{
    const phase=t+17*r.i+race.config.seed;
    if(s.laser&&t>=Math.max(bots.laserFirst,s.nextLaser)&&phase%bots.scan===0)this.fire(r,false);
    if(s.foam&&t>=Math.max(bots.foamFirst,s.nextFoam)&&phase%bots.foamPeriod===0){
     const back=(phase/bots.foamPeriod)%4!==0;
     const mm=r.mm+(back?-f.throw:f.throw);
     const slot={gate:r.gate,lane:r.route,mm:Math.round(mm/f.snap)*f.snap};
     if(eligible(race.fit,slot,this.protectedSpan)&&!race.runners.some(q=>lane(q,slot)&&Math.abs(q.mm-slot.mm)<=half)&&field(race.fit,slot,false,this.protectedSpan)&&
       !this.walls.some(w=>lane(r,w.pass.site)&&Math.abs(w.pass.site.mm-mm)<f.spacing)&&(!back||race.runners.some(q=>q.gate===r.gate&&q.route===r.route&&q.mm<mm-half))){
      this.foam(r,back,false);s.nextFoam=Math.max(s.nextFoam,t+bots.foamPeriod*2);
     }
    }
   }
  }
 }
 limit(r:Runner,target:number){
  const s=this.kits[r.i],t=this.race.tick;
  for(const w of this.walls){
   const a=w.pass;if(!lane(r,a.site))continue;
   const dx=a.site.mm-r.mm;
   if(Math.abs(dx)>half)continue;
   if(r.c.def.type==="broom"){
    if(dx>f.brushFront)target=Math.min(target,f.brushSpeed);
    if(dx>=0&&dx<=f.brushFront){
     this.walls.splice(this.walls.indexOf(w),1);
     this.race.log(r,"sweep","Brush cleared foam",{wall:a.site});
    }
   }else s.pass=a;
  }
  if(s.pass)target=Math.min(target,r.c.def.maxSpeed*f.pace);
  if(s.tagged){
   if(!s.hold&&r.speed<=l.cap)s.hold=t+l.hold;
   if(!s.hold||t<s.hold)target=Math.min(target,l.cap);
   else s.tagged=false;
  }
  return target;
 }
 collect(r:Runner,old:number){
  if(r.mm<=old)return;
  const {race}=this,t=race.tick,s=this.kits[r.i];
  for(const [i,p] of this.pads.entries()){
   if(!lane(r,p)||p.ready>t||old>=p.mm||r.mm<p.mm||p.kind&&foot(r.c))continue;
   const q=race.pose(r);if((q.x-p.at.x)**2+(q.y-p.at.y)**2>pad.halfWidth**2)continue;
   const stock=p.kind?"foam":"laser",max=p.kind?f.max:l.max;
   if(s[stock]>=max)continue;
   const rank=this.policy==="last-gate"?(this.lastGateRanks[r.i]||1)
    :this.policy==="flat"?1:race.standings().indexOf(r)+1;
   s[stock]=rank>=pad.fillFrom?max:Math.min(max,s[stock]+pad.one);p.ready=t+pad.respawn;
   race.log(r,"reload",(p.kind?"Canister":"Battery")+" · "+s[stock]+"/"+max,{rank,pad:i,stock:s[stock]});
  }
 }
}
