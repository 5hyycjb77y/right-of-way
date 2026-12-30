import {clearRig} from "../rain-dome/state";
import FC from "./core.js";
import FarEnd from "../../malahat/adapter/far-end.js";
import Malahat from "../../malahat/src/far.js";
import type {Unit} from "../../machines/free";
import {inside,hillHeight} from "../inlet";
import {wheelContacts} from "../tracks";
import {support} from "../support";

type Pose=Unit["c"]["pose"];
export const decks=new WeakMap<Unit,Berth>();
const local=(p:Pose)=>({s:-549000-p.y,l:p.x-500000,h:(p.h+90)*Math.PI/180});
const near=(p:Pose)=>p.y< -537000&&Math.abs(p.x-500000)<16000;
export function land(x:number,n:number){
 return inside(x,n,0)?hillHeight(x,n):null;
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
const alongside=rigging+leg+1, homeward=rigging+leg+dwell;
/** Someone on foot or in the chair: where each shoe or wheel touches, in world metres. The host fills in Berth.people every tick.
 *  The driver is whoever brought the truck. She does not sail without them. */
export type Party={id:string;touch:readonly (readonly [east:number,north:number])[];driver?:boolean};
const R=FC.GEO.ramp,O=FC.GEO.opening,F=FC.GEO.ferry,shoe=150;
const zone=(a:number,b:number,half:number)=>(s:number,l:number)=>s>a-shoe&&s<b+shoe&&Math.abs(l)<half+shoe;
// Plan of everything that swings: the whole ramp with the strip its toe lands on, and the floor under each pair of leaves.
// A leaf is 60 mm thick and folds to its hinge line, so its floor is a little wider than the opening. A raised handrail leans 235 mm back over the hinge.
// Someone's skin is 250 mm from their middle and their shoes 100 at the least, so shoe plus these widths keeps the steel off their shoulder.
const lean=250,thick=50;
const nearRamp=zone(0,R.length+450,R.half), quayGate=zone(O.gateS-O.leaf-30,O.gateS+30,O.half+thick), nearGate=zone(F.gateX-30,F.gateX+F.leaf+30,F.gateHalf+thick);
const farRamp=zone(Malahat.SITE.hinge-R.length-450,Malahat.SITE.hinge+lean,R.half), farGate=zone(Malahat.SITE.gateX-F.leaf-30,Malahat.SITE.gateX+30,F.gateHalf+thick);
/** Another rig near her counts with its whole body, not only its wheels: every overhang, as points close enough together that no leaf fits between. */
const bodies=new WeakMap<object,(readonly [number,number])[]>();
function outline(u:Unit){
 const def=u.c.def;let out=bodies.get(def);if(out)return out;
 out=wheelContacts(u.t).map(([f,l])=>[1000*f,1000*l] as const);
 for(const {x,y,z} of def.layers){
  if(z[0]>1300)continue; // over the top of every gate
  const a=Math.ceil((x[1]-x[0])/250),b=Math.ceil((y[1]-y[0])/250);
  for(let i=0;i<=a;i++)for(let j=0;j<=b;j++)out.push([x[0]+(x[1]-x[0])*i/a,y[0]+(y[1]-y[0])*j/b]);
 }
 bodies.set(def,out);return out;
}
// The bare strip between each gate and the edge. No steel swings there, but nobody is to be left on it.
const quayEdge=zone(O.gateS,0,O.half), nearEdge=zone(0,F.gateX,F.gateHalf), farEdge=zone(Malahat.SITE.gateX,F.loa,F.gateHalf);
const mine=["trip","parked","returned","asked","stirred","shift","speed","angle","active","anchors","people","lain","lag","crossed"] as const;
const gears=["tick","trim","angle","phase","gq","gd","released","settled","catch","above","asideAt","q","toe","aside","mode","hold"];
const pick=(o:any,keys:readonly string[])=>Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
export class Berth{
 trip=0;
 parked=0;
 returned=false;
 // The driver has asked to sail. It stands until she goes or the truck moves, so asking twice is asking once.
 asked=false;
 people:Party[]=[];
 far=new FarEnd();
 /** Home from a crossing, and not yet turned round to leave. Until then the quay's hints are not for someone arriving. */
 crossed=false;
 // Moved since it could have gone ashore. Without this a truck that never stirred would send her straight home.
 stirred=false;
 // Which way it last moved at Malahat, so stopping half way up the ramp does not turn it round. Words only.
 private boarding=false;
 private lain=0;
 // Ticks still to wait since the driver came back aboard. Ten seconds is time to walk to the cab and drive off instead.
 private lag=0;
 private others:readonly Unit[]=[];
 shift=0;
 speed=0;
 private angle=0;
 /** Lying at Malahat with the terminal open to the truck. */
 get rampSound(){
  if(!this.enabled||!this.active)return;
  const far=this.landing&&this.trip===alongside;
  const gear=far?this.far.gear:this.run;
  if(gear.phase!=="seated"||!gear.toe)return;
  const n=far?Malahat.SITE.hinge/1000-R.length/1000:this.run.toe!.toeS/1000;
  return {x:500,y:-549-n,z:-4.5,far,over:[...gear.toe.over]};
 }
 get docked(){return this.landing&&this.trip===alongside&&this.far.gear.mode==="open"}
 secured(u:Unit){return this.unit===u&&(this.trip>0&&!this.docked||(this.returned&&!this.run.released))}
 /** Whoever stands in a zone. A party that cannot say where it is counts as being in it. */
 private standing(zones:((s:number,l:number)=>boolean)[],deck=false){
  const D=this.run.B.D,out:string[]=[];
  const wheels=this.others.map(u=>{
   const {x,y,h}=u.c.pose,c=Math.cos(h*Math.PI/180),s=Math.sin(h*Math.PI/180);
   if(y>-520000)return {id:u.t,touch:[[x/1000,y/1000]] as const};
   return {id:u.t,touch:outline(u).map(([f,l])=>[(x+c*f-s*l)/1000,(y+s*f+c*l)/1000] as const)};
  });
  for(const {id,touch} of [...this.people,...wheels])if(!touch.length||touch.some(([e,n])=>{
   let s=-549000-n*1000,l=e*1000-500000;
   if(deck)[s,l]=FC.into(D,[s,l,D.o[2]]);
   return !Number.isFinite(s+l)||zones.some(z=>z(s,l));
  }))out.push(id);
  return out;
 }
 private onRamps(){return this.standing([nearRamp,farRamp])}
 /** A driver who is not on her deck between the gates. */
 private ashore(){
  const D=this.run.B.D;
  return this.people.filter(p=>p.driver&&!(p.touch.length&&p.touch.every(([e,n])=>{
   const [x,y]=FC.into(D,[-549000-n*1000,e*1000-500000,D.o[2]]);
   return x>F.gateX&&x<Malahat.SITE.gateX&&Math.abs(y)<F.half;
  }))).map(p=>p.id);
 }
 /** What the truck still has to do before it can ask. */
 private unready(){
  if(this.trip&&!this.docked)return [this.trip===alongside?"casting off":"under way"];
  const out:string[]=[],m=this.current,u=this.unit,s=u?local(u.c.pose).s-this.shift*1000:0;
  if(!u||!m||!m.solved||m.bearing!==4||!m.tyres.every((v:any)=>v.owner==="deck"))out.push("truck not all aboard");
  else if(s<21500||s>32000)out.push("truck outside the mint bay");
  if(u&&u.c.v!==0)out.push("truck still rolling");
  if(!this.trip&&(this.returned||!this.run.released))out.push("ramp not down");
  if(this.trip&&m)for(const why of this.far.gear.blocks(this.run.B.D,m.solved&&m.F,m.tyres,u!.c.v))if(!out.includes(why))out.push(why);
  return out;
 }
 /** Everything that keeps her where she is. She goes on an empty list and on nothing else. */
 blocks():string[]{
  const gate=this.trip?this.standing([farGate,farEdge],true):[...this.standing([quayGate,quayEdge]),...this.standing([nearGate,nearEdge],true)];
  const ramp=this.onRamps(),off=this.ashore().filter(id=>!ramp.includes(id)&&!gate.includes(id));
  return [...this.unready(),...ramp.map(id=>id+" on a ramp"),...gate.map(id=>id+" in the gate"),...off.map(id=>id+" ashore")];
 }
 /** Ask to sail. Returns what she is waiting for. Only a truck stopped in the bay can ask. She goes once the rest is clear. */
 depart(){
  if(!this.unready().length)this.asked=true;
  return this.blocks();
 }
 private cast(){
  const m=this.current,r=this.run;
  this.asked=false;
  if(this.trip){this.parked=0;this.far.gear.castOff(r.B.D,m.F,m.tyres,this.unit!.c.v)}
  else {this.trip=1;this.far=this.end()}
  this.anchors=FC.anchors(r.B,m);
 }
 private host(){
  const r=this.run;
  return FC.berth({...r.set,drift:{mm:this.shift*1000,tick:0,over:1}},r.tick,r.trim,r.angle,r.phase,r.gq,r.gd);
 }
 /** Steel that is swinging stops for anyone in its path, and carries on when they have gone. */
 private nearHeld(){
  const r=this.run,gate=this.trip>0||r.gq<1||r.gd<1;
  return this.standing([nearRamp]).length>0||gate&&(this.standing([quayGate]).length>0||this.standing([nearGate],true).length>0);
 }
 private lie(){
  const g=this.far.gear,m=this.current,D=this.run.B.D,top=R.raisedDeg*FC.RAD;
  this.speed=0;
  // Someone is outside a gate that is closing. Open it again, and go when they have gone.
  if(g.mode==="closing"&&this.standing([farEdge],true).length){g.mode="open";g.aside=g.q===1?g.tick:null;this.asked=true}
  const ramp=g.mode==="open"?g.phase==="up"&&g.q===1||g.phase==="lowering":g.angle<top, gate=g.q<1||g.mode==="closing"&&!ramp;
  const held=ramp&&this.standing([farRamp]).length>0||gate&&this.standing([farGate],true).length>0;
  this.run.B=held?this.far.freeze(this.host()).B:this.far.tick(this.host(),m?.solved&&m.F,m?.tyres??[],this.unit!.c.v).B;
  if(g.mode==="away"&&!this.onRamps().length)this.trip=homeward;
 }
 private sail(){
  // The crossing clock stands still while anyone is on a ramp or under moving steel, until she is clear of the berth.
  const at=this.trip-1;
  if(this.landing&&at>0&&at<=rigging&&this.standing([nearEdge],true).length){
   this.trip=0;this.asked=true;this.speed=0;this.run.asideAt=this.run.tick;this.run.B=this.dress(this.host());return;
  }
  const near=at<rigging||at>=home,off=at>=rigging&&at<rigging+60||at>=homeward&&at<homeward+60;
  const wait=at>0&&(near&&this.nearHeld()||(near&&at<rigging||off)&&this.onRamps().length>0);
  const r=this.run,t=wait?at:this.trip++,before=this.shift;
  if(t===1&&!wait){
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
  r.B=this.dress(this.host());
  if(t>=home+rigging){this.trip=0;this.returned=this.crossed=true;this.parked=0;r.asideAt=r.tick}
 }
 // Only the mechanism advances here. XL owns steering, drive, input and time.
 run=new FC.Run({trim:140});
 reason="";
 // The side of the truck that touched, in the driver's own left and right. Words only.
 side:""|"left"|"right"="";
 unit?:Unit;
 current:any;
 anchors:any;
 active=false;
 // Without the landing she is the ride she always was: out, a short wait, and home.
 // With the street the pier is open to the west and the truck may leave her for the shore.
 constructor(readonly enabled:boolean,readonly landing=false,readonly street=false){this.far=this.end();this.run.B=this.dress(this.run.B)}
 private end(){return new FarEnd({street:this.street})}
 /** Metres from the nearer berth, for the camera. */
 get voyage(){return this.landing?Math.min(this.shift,crossing-this.shift):this.shift}
 private dress(B:any){return this.landing?this.far.freeze(B).B:B}
 /** The crossing and the truck on it as one string. It travels inside the drive's save. */
 save(){
  const {run:r,far,unit:u}=this,c=u?.c;
  const body=JSON.stringify({landing:this.landing,me:pick(this,mine),run:pick(r,gears),seen:[...r.seen],gear:pick(far.gear,gears),once:[...far.gear.once],trail:far.trail,truck:c&&{pose:c.pose,v:c.v,steer:c.steer}});
  return JSON.stringify({klitsa:1,sum:FC.sha256(body),body});
 }
 /** Take a save up again. A torn or altered one is refused and changes nothing. */
 load(text:string,u:Unit){
  let k:any;
  // A crossing with the landing cannot be carried on without it, nor the other way round.
  try{const {klitsa,sum,body}=JSON.parse(text);if(klitsa!==1||typeof body!=="string"||FC.sha256(body)!==sum)return false;k=JSON.parse(body);if((k.landing??this.landing)!==this.landing)return false}catch{return false}
  if(!k.truck)return false;
  Object.assign(this,new Berth(this.enabled,this.landing,this.street),k.me,{unit:u,reason:""});
  Object.assign(this.run,k.run,{seen:new Set(k.seen)});
  Object.assign(this.far.gear,k.gear,{once:new Set(k.once)});this.far.trail=k.trail;
  Object.assign(u.c.pose,k.truck.pose);u.c.v=k.truck.v;u.c.steer=k.truck.steer;
  this.run.B=this.dress(this.host());
  this.current=near(u.c.pose)?FC.measure(this.run.B,local(u.c.pose),null):null;
  // The deck carries the truck from the first picture on, before the next tick.
  if(this.enabled)decks.set(u,this);
  return true;
 }
 begin(units:Unit[]){
  if(this.unit&&this.unit!==units[0]){
   decks.delete(this.unit);
   Object.assign(this,new Berth(this.enabled,this.landing,this.street));
   this.anchors=this.current=null;
  }
  const u=this.unit=units[0],p=u.c.pose,r=this.run;
  if(!this.enabled||u.t!=="flatbed"){this.current=this.anchors=null;return}
  decks.set(u,this);
  if(!this.active&&p.y< -402000&&Math.abs(p.x-500000)<60000)this.active=true;
  if(!this.active)return;
  r.m=this.current;
  r.tick++;
  this.others=units.slice(1);
  // Over once the truck is up the quay, faces away from her, or drives at her again.
  const south=-Math.sin(p.h*Math.PI/180);
  if(this.crossed&&!this.trip&&(p.y> -466000||p.y> -542000&&(south< -.3||south>.7&&u.c.v>500)))this.crossed=false;
  if(this.landing&&this.trip===alongside)this.lie();
  else if(this.trip)this.sail();
  else {if((r.phase==="seated"||r.phase==="hanging")||!this.nearHeld())r.mech();r.B=this.dress(r.world())}
  if(!near(p)){this.current=this.anchors=null;return}
  if(this.anchors){
   const next=FC.carry(r.B,this.anchors).p;
   p.x=500000+next.l;p.y=-549000-next.s;p.h=next.h*180/Math.PI-90;
  }
  this.current=FC.measure(r.B,local(p),null);
  if(this.current.bearing===4&&!this.anchors)this.anchors=FC.anchors(r.B,this.current);
  if(!this.trip||this.docked){
   const aboard=this.current.solved&&this.current.bearing===4&&this.current.tyres.every((v:any)=>v.owner==="deck");
   if(!this.trip&&p.y> -542000)this.returned=false;
   const s=local(p).s-this.shift*1000,g=this.far.gear;
   if(u.c.v)this.boarding=u.c.v*Math.sin(p.h*Math.PI/180)>0;
   // A minute without a green and she will take the truck home again. Her own count, since the terminal's stops with its steel.
   if(!this.trip)this.stirred=false,this.lain=0;
   // A driver who has been for a walk ashore has seen Malahat too. She takes them home once they are back.
   // Easing toward the shore and stopping to look is not asking to go home. Backing up is, and so is having been ashore.
   else if(this.lain++,!aboard||u.c.v*Math.sin(p.h*Math.PI/180)>0&&(g.released||this.lain>3600)||this.people.some(w=>w.driver&&w.touch.some(([,n])=>-549000-n*1000>Malahat.SITE.hinge+shoe)))this.stirred=true;
   const off=this.ashore().length>0;this.lag=off?600:Math.max(0,this.lag-1);
   const ready=aboard&&!this.lag&&(this.trip?this.stirred:!this.returned&&r.released)&&s>=21500&&s<=32000&&u.c.v===0;
   this.parked=ready?this.parked+1:0;
   if(!aboard||u.c.v!==0||off)this.asked=false;
   if(this.parked===150)this.asked=true;
   if(this.asked&&!this.blocks().length)this.cast();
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
  if(p.y> -450000)return clearRig(u);
  if(!this.enabled||u!==this.unit||u.t!=="flatbed"||!near(p)){
   if(p.y< -549000&&p.y> -700000&&p.x>=465000)return false;
   return support(land,p.x/1000,p.y/1000,p.h*Math.PI/180,wheelContacts(u.t)).supported;
  }
  const r=this.run, a=local(from), b=local(p), there=this.docked;
  // Keep the leading corner behind the folding leaves throughout the red phase.
  // Retreat and moves on the vessel side remain possible if release is withdrawn.
  const front=(p:typeof a)=>p.s+Math.max(6340*Math.cos(p.h),-2200*Math.cos(p.h))+1200*Math.abs(Math.sin(p.h));
  if(!r.released&&a.s<0&&Math.abs(b.l)<4800&&front(b)>-1850&&front(b)>front(a)+1e-6){
   this.reason="Klitsa · Wait behind the gate for green · "+Math.floor(Math.min(this.run.gq,this.run.gd)*100)+"% open";return false;
  }
  let prev=this.current??FC.measure(r.B,a,null);
  // Subdivide XL's accepted step for thin gates and kerbs. Never add steering.
  const turn=Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h));
  const steps=Math.max(1,Math.ceil((Math.hypot(b.s-a.s,b.l-a.l)+6500*Math.abs(turn))/40));
  for(let i=1;i<=steps;i++){
   const t=i/steps,m=FC.measure(r.B,{s:a.s+t*(b.s-a.s),l:a.l+t*(b.l-a.l),h:a.h+t*turn},null);
   if(!m.solved||m.bearing!==4)return false;
   if(there){
    const no=this.far.refuse(prev,m,u.c.steer*FC.RAD);
    if(no){
     if("pair" in no)this.side=no.pair.truck[1]>0?"left":"right";
     this.reason=no.rule==="support"?"Malahat · Edge ahead · Back up and straighten":no.rule==="release"?"Malahat · Wait for green":
      no.pair.kind==="under"?"Ramp contact · Ease back and retry":this.far.gear.q<1&&no.pair.site.startsWith("deck.fargate")?"Malahat · Back up and let the gate open":!this.far.gear.released?"Malahat · Wait for green":"Malahat · Stop at the rail · "+(Math.sin(u.c.pose.h*Math.PI/180)>0?"Drive":"Reverse")+" aboard to return";
     return false;
    }
    prev=m;continue;
   }
   if(!r.released&&m.tyres.some((v:any,j:number)=>v.s>0&&v.s>prev.tyres[j].s)){
    this.reason="Klitsa · Wait for green";return false;
   }
   const hit=m.pairs.find((v:any)=>v.gap<0&&v.gap<Math.min(0,prev.pairs.find((q:any)=>q.part===v.part&&q.site===v.site)?.gap??0)-1e-6);
   if(hit){
    this.side=hit.truck[1]>0?"left":"right";
    this.reason=!r.released?"Klitsa · Back up and wait for green":String(hit.site).startsWith("deck.fargate")?"Klitsa · Her far gate is shut · Back up":hit.kind==="under"?"Ramp contact · Ease back and retry":"Klitsa · Check your line";
    return false;
   }
   prev=m;
  }
  this.current=prev;this.anchors=FC.anchors(r.B,prev);
  return true;
 }
 /** For whoever is on foot near her: where she is, and that nobody is left behind. Empty when she is nowhere near. */
 word(id:string){
  if(!this.active||!this.enabled)return "";
  const there=this.landing&&this.trip===alongside,at=there?"Malahat":this.returned?"Home":"Klitsa",g=there?this.far.gear:this.run;
  const out=this.ashore().includes(id),path=[...this.onRamps(),...this.standing([quayGate,quayEdge]),...this.standing([nearGate,nearEdge,farGate,farEdge],true)].includes(id);
  // Leaning on the gate that has to swing open is the best place to watch her come in, so say why nothing is happening.
  const back=(there?this.standing([farGate],true):[...this.standing([quayGate]),...this.standing([nearGate],true)]).includes(id)?" · Step back so the gate can open":"";
  if(this.trip&&!there){
   if(this.trip<=rigging)return path?"Klitsa · Holding for you":"Klitsa · Ramp coming up";
   if(this.trip<=rigging+leg)return "Malahat · "+Math.ceil(crossing-this.shift)+" m";
   if(this.trip<=rigging+leg+dwell)return "Malahat";
   return this.trip<=home?"Home · "+Math.ceil(this.shift)+" m":"Home"+(back||" · Gates opening");
  }
  if(there&&this.far.gear.mode!=="open")return path?"Malahat · Holding for you":"Malahat · Ramp coming up";
  if(!this.current?.tyres.every((t:any)=>t.owner==="deck"))return g.released?at+" · She sails when your truck is aboard":at;
  if(!g.released)return at+(g.phase==="seated"?" · One moment":back||" · Ramp coming down");
  if(out)return at+(path?" · No hurry. She'll wait":this.returned?" · Your truck is still aboard":" · She won't go without you");
  if(there)return this.stirred?"Malahat · Home soon · Drive off to stay":"Malahat · Walk off whenever you like";
  return this.returned?"Home · Walk off whenever you like":"Klitsa · Sailing soon";
 }
 hint(){
  const party=(id:string)=>id[0].toUpperCase()+id.slice(1);
  // A truck may be aboard either way round. south is the way she lies to Malahat, and going is how fast the truck moves that way.
  const c=this.unit?.c,south=-Math.sin((c?.pose.h??-90)*Math.PI/180),going=(c?.v??0)*south;
  if(this.landing&&this.trip===alongside){
   const g=this.far.gear,[who]=this.blocks().filter(w=>/ (on a ramp|in the gate)$/.test(w));
   if(g.mode==="closing")return who?"Malahat · Holding · "+party(who):"Malahat · Casting off · Ramp coming up";
   if(g.mode==="away")return "Malahat · Holding · "+party(this.onRamps()[0]??"")+" on a ramp";
   if(this.asked)return "Malahat · Holding · "+party(who??"One moment");
   if(this.lag&&this.current?.tyres.every((t:any)=>t.owner==="deck"))return "Malahat · Home soon · Drive off to stay";
   if(this.parked)return "Sailing home in "+Math.ceil((150-this.parked)/60)+" · Move to cancel";
   if(this.current?.tyres.every((t:any)=>t.owner==="apron"))return "Malahat · She waits for you · "+(south<-.7?"Drive":"Reverse")+" aboard to go home";
   if(g.gateBlocked)return "Malahat · Reverse clear of the gate";
   if(g.released)return going<=0&&this.stirred&&(going||this.boarding||this.current?.tyres.every((t:any)=>t.owner==="deck"))?"Malahat · Park in the mint bay to go home":"Malahat · Green · Ease ashore"+(!this.stirred&&!going&&this.lain>1800?" · Or back up a little to go home":"");
   if(this.lain>3600)return "Malahat · No green · Move, then park in the mint bay to go home";
   return who?"Malahat · Holding · "+party(who):g.q<1?"Malahat · Gate opening "+Math.floor(g.q*100)+"%":"Malahat · Ramp coming down · Wait for green";
  }
  if(this.trip){
   if(this.trip<=rigging){
    const who=this.trip>1&&(this.nearHeld()||this.onRamps().length)?[...this.onRamps(),...this.standing([quayGate]),...this.standing([nearGate],true)][0]:"";
    return who?"Klitsa · Holding · "+party(who)+" is in the way":"Klitsa · Securing the deck";
   }
   if(this.trip<=rigging+leg)return "Malahat · "+Math.ceil(crossing-this.shift)+" m";
   if(this.trip<=rigging+leg+dwell)return "Malahat · Returning shortly";
   return this.trip<=home?"Chester · "+Math.ceil(this.shift)+" m":"Klitsa · Reopening gates · "+Math.floor(Math.min(this.run.gq,this.run.gd)*100)+"%";
  }
  if(this.returned)return this.run.released?(south<0?"Home · Drive ashore":"Home · Reverse ashore"):"Home · Wait for green · "+Math.floor(Math.min(this.run.gq,this.run.gd)*100)+"% open";
  if(this.asked)return "Klitsa · Holding · "+party(this.blocks()[0]??"One moment");
  if(this.lag&&!this.returned&&this.current?.tyres.every((t:any)=>t.owner==="deck"))return "Klitsa · Sailing soon · Move to cancel";
  if(this.parked)return "Sailing in "+Math.ceil((150-this.parked)/60)+" · Move to cancel";
  if(this.run.gateBlocked)return "Klitsa · Reverse clear of the gate";
  if(this.current?.tyres.every((t:any)=>t.owner==="deck"))return local(this.unit!.c.pose).s>32000?"Back into the mint bay to sail":"Park in the mint bay to sail";
  if(this.crossed)return "Home · Back up, then turn round on the quay";
  // Driving away from her, up the quay.
  if(south< -.3&&c!.v>0)return "Blue north to Station 9 · 519 Chester on the left";
  // Beside the ramp rather than in front of it. More than half a metre off and her sides stop the truck.
  const off=(c?.pose.x??500000)-500000;
  if(Math.abs(off)>600&&south>.7&&!this.current?.tyres.some((t:any)=>t.owner==="ramp"||t.owner==="deck"))return "Klitsa · "+(this.run.released?"Green":"Wait for green")+" · The ramp is "+(Math.abs(off)<1000?"a little":Math.round(Math.abs(off)/1000)+" m")+" to your "+(off<0?"left":"right");
  return this.run.released?"Klitsa · Green · Ease onto the ramp":"Klitsa · Wait behind the gate for green · "+Math.floor(Math.min(this.run.gq,this.run.gd)*100)+"% open";
 }
}
