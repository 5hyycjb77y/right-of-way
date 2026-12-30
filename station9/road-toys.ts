// Solo XL. A tick is 1/60 s. Moves uses millimetres and rear-axle poses.
// Foot contacts, model sizes and the public site card are in metres.
import type {Frame,Practice,Site,Unit} from "../machines/free";
import {locked} from "../machines/free";
import {crewBoxes,posedVehicle} from "../mech/bodies";
import type {ToyActionPrompt} from "../toybox/rules";
import {bounds,plan,toPlan,nearer} from "./bay-door";
import type {machineContacts} from "./machine-contacts";

export const roadPlan={rules:{toys:"xl-road-toys/1"}} as const;
export const roadSites={
 wash:{name:"wash-arch",lane:"lane-service-north",x:0,y:187,size:[9.4,4,6.6],opening:[7.4,5.2]},
 turn:{name:"turn-deck",lane:"lane-perimeter",x:0,y:245,size:[13,13,.6],diameter:12},
 boom:{name:"boom-gate",lane:"xl-crane-escape",x:-170,y:215,size:[8.6,1.2,1.6],hinge:[-3.9,1]}
} as const;
const {wash,turn,boom}=roadSites;
const Y=wash.y*1000,T=turn.y*1000,X=boom.x*1000,B=boom.y*1000;
const radius=turn.diameter*500,margin=60,rad=Math.PI/180;
const lower=30,hold=180,raise=30,quarter=60;
type Obstacle=Site["obstacles"][number];
type Contacts=ReturnType<typeof machineContacts>;
type Label="DROP"|"SPIN"|"WASH";
export type Order={seat:number;actionId:string};
type Prompt=ToyActionPrompt & {label:Label};
const action=(label:Label):Prompt=>({label,actionId:"xl-road/"+label.toLowerCase(),code:"KeyP"});
const drop=action("DROP"),spin=action("SPIN"),washNow=action("WASH");
function box(id:string,x:number,y:number,w:number,d:number,top:number,bottom=0):Obstacle{
 return {kind:"box",id,x:[x-w/2,x+w/2],y:[y-d/2,y+d/2],z:[bottom,top]};
}
type Station=keyof typeof roadSites;
const stations:Station[]=["wash","turn","boom"];
const fixed:Record<Station,Obstacle[]>={
 boom:[
 // The southbound approach puts the upright arm east of the lane.
 box("Boom hinge",X+3900,B,210,180,8800,1000),
 ...[-1,1].map(s=>box("Boom post "+s,X+s*3900,B,800,1200,1600))],
 wash:[box("Wash lintel",0,Y,9400,4000,6450,5200),
 ...[-1,1].map(s=>box("Wash post "+s,s*4200,Y,1000,4000,6450))],
 turn:[-1,1].flatMap(s=>[-1,1].map(t=>box("Deck corner "+s+","+t,s*6250,T+t*6250,500,500,450)))
};
// Reserve the complete sweep while moving. A player can never stop under a lowering arm.
const line=box("Boom gate",X,B,8020,500,9000);
const circle:Obstacle={kind:"post",id:"Turning deck",at:[0,T],radius,z:[0,12000]};
const near=(u:Unit,x:number,y:number)=>Math.abs(u.c.pose.x-x)<30000&&Math.abs(u.c.pose.y-y)<30000;
export function envelope(u:Unit){
 const layers=posedVehicle(u.c).layers;
 const [a,b,l,r]=bounds(layers.flatMap(({x,y})=>[[x[0],y[0]],[x[1],y[1]]] as const));
 const length=b-a,width=r-l,height=Math.max(...layers.map(o=>o.z[1]));
 return {a,b,l,r,length,width,height,centredSpin:Math.hypot(length,width)/2<=radius-margin,
  wash:Math.max(-l,r)<=3700-margin&&height<=5200-margin,boom:Math.max(-l,r)<=3500-margin};
}
function footprint(u:Unit){
 const {a,b,l,r}=envelope(u),{x,y,h}=u.c.pose;
 const c=Math.cos(h*rad),s=Math.sin(h*rad);
 return [[a,l],[a,r],[b,l],[b,r]].map(([f,d])=>[x+f*c-d*s,y+f*s+d*c] as const);
}
function fitsDeck(u:Unit){
 return footprint(u).every(([x,y])=>Math.hypot(x,y-T)<=radius-margin);
}
function onDeck(o:Obstacle){
 if(o.z[0]>=12000)return false;
 return o.kind==="post"?Math.hypot(o.at[0],o.at[1]-T)<radius+margin+o.radius:
  toPlan([0,T],plan(o))<radius+margin;
}
// Same lifetime convention as the existing brush. Only a live wall ahead on
// the North Transfer segment expires. The owner of the foam performs removal.
export type Foam={id:string;x:number;y:number;until:number};
export function purge(walls:readonly Foam[],tick:number,y:number,sign:number){
 let n=0;
 for(const w of walls)if(w.until>tick&&Math.abs(w.x)<=3500&&w.y>=150000&&w.y<=T&&(w.y-y)*sign>0){
  w.until=tick;n++;
 }
 return n;
}
const remove=<A>(a:A[],v:A)=>{const i=a.indexOf(v);if(i>=0)a.splice(i,1)};
type Turn={seat:number;age:number;x:number;y:number;h:number;start:number};
function carried(q:Turn){
 const f=q.age/quarter,a=90*f*f*(3-2*f),c=f===1?0:Math.cos(a*rad),s=f===1?1:Math.sin(a*rad);
 return {degrees:q.start+a,pose:{x:(q.x*c-q.y*s)+0,y:T+q.x*s+q.y*c,h:(q.h+a)%360}};
}
type Person=()=>{x:number;y:number}|undefined;
export const foamStops=[207000,222000];
const fresh=()=>({slow:0,washed:false,inside:false,crossed:0,arm:0,rinsed:0,strip:false});
export class RoadToys{
 private readonly rigs;
 private readonly drive;
 private readonly owned=new Map<Obstacle,Contacts[number]>();
 private readonly localFoam=new Map<Foam,Obstacle>();
 private turn?:Turn;
 private gate=0;
 private mist=0;
 tick=0;
 degrees=0;
 cleared=0;
 private pending=new Set(stations);
 constructor(private game:Practice,private world:Site,private feet:Contacts=[],private person?:Person,private trip=false){
  this.rigs=game.units.map(fresh);
  this.drive=game.step;
  this.install(true);
 }
 ready(k:Station){return !this.pending.has(k)}
 // Older trips may occupy open ground where a new post now stands. Restore
 // the trip first. After a conflict wait until the whole approach is clear.
 install(first=false){
  if(!this.pending.size)return;
  const foot=this.person?.();
  for(const k of this.pending){
   const {x,y}=roadSites[k],posts=fixed[k];
   const rigs=this.game.units.filter(u=>near(u,x*1000,y*1000));
   // A parked rig farther up the approach must not keep the site closed forever.
   if(!first&&(rigs.some(u=>Math.hypot(u.c.pose.x-x*1000,u.c.pose.y-y*1000)<15000)||
     foot&&Math.hypot(foot.x-x,foot.y-y)<15))continue;
   const skid=this.world.obstacles.find(o=>o.id==="Skid 01");
   if(posts.some(o=>{
    const poly=plan(o);
    const blocked=(a:Obstacle)=>a.z[0]<o.z[1]+margin&&o.z[0]<a.z[1]+margin&&nearer(poly,plan(a),margin);
    return (foot&&o.z[0]<2400&&toPlan([foot.x*1000,foot.y*1000],poly)<1500)||
      (skid&&blocked(skid))||rigs.some(u=>crewBoxes(u.c).some(blocked));
   }))continue;
   for(const o of posts)this.add(o);
   this.pending.delete(k);
  }
 }
 mark(){return [this.degrees,this.gate,this.turn?.age].join()}
 save(){
  if(!this.turn&&!this.degrees&&!this.gate)return;
  const q=this.turn;
  return {version:1,degrees:this.degrees,gate:this.gate,turn:q&&{...q,rig:this.game.units[q.seat].t}};
 }
 resume(raw:unknown){
  const s=raw as ReturnType<RoadToys["save"]>;
  if(!s||s.version!==1||!Number.isInteger(s.gate)||s.gate<0||s.gate>lower+hold+raise||this.turn||this.gate)return;
  const q=s.turn;
  if(q){
   const u=this.game.units[q.seat];
   if(!this.ready("turn")||!Number.isInteger(q.seat)||!u||u.t!==q.rig||u.c.v||locked(u)||
      !Number.isInteger(q.age)||q.age<1||q.age>=quarter||![0,90,180,270].includes(q.start)||
      ![q.x,q.y,q.h].every(Number.isFinite)||!fitsDeck(u)||!this.deckFree(q.seat))return;
   const {pose,degrees}=carried(q),p=u.c.pose;
   if(degrees!==s.degrees||Math.hypot(p.x-pose.x,p.y-pose.y)>.001||Math.abs(p.h-pose.h)>.000001)return;
  }else if(![0,90,180,270].includes(s.degrees))return;
  if(s.gate&&(!this.ready("boom")||!this.clearGate))return;
  this.degrees=s.degrees;
  if(q){this.turn={...q};this.add(circle)}
  if(s.gate){this.gate=s.gate;this.add(line)}
 }
 get gateClosed(){return this.gate>0}
 get armAngle(){
  const left=this.gate;
  return 90*Math.max(0,(left-hold-raise)/lower,1-left/raise);
 }
 get spinning(){return this.turn?.seat}
 get raising(){return this.gate>0&&this.gate<=raise}
 get latched(){return this.gate>raise&&this.gate<=raise+hold}
 // Never close on a truck, even if it stopped on the detector.
 get clearGate(){
  const foot=this.person?.();
  if(foot&&toPlan([foot.x*1000,foot.y*1000],plan(line))<1500)return false;
  return !this.game.units.some(v=>near(v,X,B)&&crewBoxes(v.c).some(o=>nearer(plan(o),plan(line),150)))&&
   !this.world.obstacles.some(o=>o.id==="Skid 01"&&nearer(plan(o),plan(line),150));
 }
 pull(){
  if(!this.ready("boom"))return false;
  if(this.latched){this.gate=raise;return true}
  if(this.gate||!this.clearGate)return false;
  this.gate=lower+hold+raise;this.add(line);return true;
 }
 private lastWash=0;
 get coverage(){return this.rigs[this.lastWash]?.rinsed??0}
 get jet(){
  for(const [i,u] of this.game.units.entries()){
   if(!near(u,0,Y))continue;
   const zone=this.washZone(u);
   if(zone)return {centre:Math.max(-1,Math.min(1,u.c.pose.x/2400)),
    along:Math.max(-1,Math.min(1,(u.c.pose.y-Y)/4500)),coverage:this.rigs[i].rinsed};
  }
 }
 get spraying(){return this.mist>0}
 get foam(){return [...this.localFoam.keys()]}
 drag(seat:number){return this.rigs[seat].slow}
 private add(o:Obstacle){
  const [x,y]=o.kind==="box"?[o.x,o.y]:[o.at[0],o.at[1]].map(n=>[n-o.radius,n+o.radius]);
  const c={id:o.id,x:(x[0]+x[1])/2000,y:(y[0]+y[1])/2000,width:(x[1]-x[0])/1000,depth:(y[1]-y[0])/1000,
    bottom:o.z[0]/1000,top:o.z[1]/1000,yaw:0};
  this.owned.set(o,c);this.world.obstacles.push(o);
  if(c.bottom<1.85)this.feet.push(c);
 }
 private release(o:Obstacle){
  const c=this.owned.get(o);if(!c)return;
  remove(this.world.obstacles,o);remove(this.feet,c);this.owned.delete(o);
 }
 dispose(){for(const o of this.owned.keys())this.release(o);this.localFoam.clear()}
 // Optional practice obstacles for a fresh demo. Solo XL has no foam item spawner.
 seedFoam(){
  if(this.localFoam.size)return;
  for(const y of foamStops){
   const f={id:"Foam "+y,x:-1650,y,until:this.game.match.tick+1800},o=box(f.id,f.x,y,3600,120,1800);
   if(this.game.units.some(u=>near(u,0,y)&&crewBoxes(u.c).some(b=>nearer(plan(b),plan(o),margin))))continue;
   this.localFoam.set(f,o);this.add(o);
  }
 }
 canRefill(i:number){
  const u=this.game.units[i];
  return !!u&&!locked(u)&&!this.localFoam.size&&Math.abs(u.c.v)<500&&Math.abs(u.c.pose.x)<3400&&Math.abs(u.c.pose.y-163000)<5500;
 }
 private washZone(u:Unit){
  if(!this.ready("wash")||!near(u,0,Y))return;
  const [left,right,back,front]=bounds(footprint(u)),v=Math.sin(u.c.pose.h*rad)*(u.c.v<0?-1:1);
  if(Math.abs(v)<.94||left< -3640||right>3640||envelope(u).height>5140)return;
  const gap=v>0?Y-2000-front:back-Y-2000;
  if(gap>10000||gap< -4000-(front-back))return;
  return {gap,sign:Math.sign(v)};
 }
 private deckFree(seat:number){
  const p=this.person?.();
  if(!this.ready("turn")||p&&Math.hypot(p.x,p.y-turn.y)<7.5)return false;
  return !this.game.units.some((u,i)=>i!==seat&&near(u,0,T)&&crewBoxes(u.c).some(onDeck))&&
   !this.world.obstacles.some(o=>o!==circle&&onDeck(o));
 }
 prompt(i:number):Prompt|undefined{
  const u=this.game.units[i],r=this.rigs[i];
  if(!u||locked(u)||this.turn?.seat===i)return;
  if(!r.washed&&!r.inside&&this.washZone(u))return washNow;
  if(this.ready("turn")&&!this.turn&&!r.arm&&near(u,0,T)&&envelope(u).centredSpin){
   const [l,h,b,t]=bounds(footprint(u)),x=(l+h)/2,y=(b+t)/2-T,a=u.c.pose.h*rad;
   const ahead=-(x*Math.cos(a)+y*Math.sin(a))*Math.sign(u.c.v);
   if(fitsDeck(u)||(ahead>0&&ahead<=10000&&Math.abs(x*Math.sin(a)-y*Math.cos(a))<1200))return spin;
  }
  if(this.ready("boom")&&!this.gate&&r.crossed&&near(u,X,B)){
   const [l,h,b,t]=bounds(footprint(u)),tail=r.crossed>0?b-B:B-t;
   if(l>=X-3500&&h<=X+3500&&tail>=450&&tail<11000)return drop;
  }
 }
 hint(i:number){
  const u=this.game.units[i],r=this.rigs[i];
  if(!u)return "";
  if(this.turn?.seat===i)return this.trip?"":"Turning · Wait for the arrow";
  if(r.arm)return "Keep straight onto the centre";
  if(r.slow)return "Foam · Speed reduced 15%";
  if(r.washed)return this.cleared?"Clean lane · "+this.cleared+" cleared":this.mist?"Clean lane":"";
  if(this.ready("turn")&&near(u,0,T)&&!envelope(u).centredSpin)return "Long rig · Drive through";
  if(!this.ready("boom"))return "";
  if(!this.trip&&near(u,X,B)&&!this.gate&&Math.abs(u.c.pose.x-X)<10500)return "Boom gate · Cross, then P to drop";
  if(near(u,X,B)&&this.gate)return "Gate · Clears in "+Math.ceil(this.gate/60)+" s";
  return "";
 }
 private beginTurn(u:Unit,i:number){
  if(!fitsDeck(u)||!this.deckFree(i))return;
  const {x,y,h}=u.c.pose;
  this.turn={seat:i,x,y:y-T,h,age:0,start:this.degrees};
  this.add(circle);
 }
 private carry(){
  const q=this.turn;if(!q)return;
  // Every point turns about the deck centre at a fixed radius. Use the
  // original pose on every tick, with exact endpoints even after four rides.
  q.age++;
  const u=this.game.units[q.seat],{pose,degrees}=carried(q);
  this.degrees=degrees;
  Object.assign(u.c.pose,pose);
  u.c.v=u.c.steer=0;
  if(q.age===quarter){this.turn=undefined;this.release(circle);this.degrees%=360}
 }
 private clock(){
  this.tick++;
  if(this.gate>0&&--this.gate===0)this.release(line);
  if(this.mist)this.mist--;
  for(const [f,o] of this.localFoam)if(f.until<=this.game.match.tick){this.localFoam.delete(f);this.release(o)}
 }
 // Walking freezes the vehicles. The deck remains reserved until the driver returns.
 foot(){this.clock()}
 step(frame:Frame,order?:Order){
  const next=frame.slice();
  for(const [i,u] of this.game.units.entries()){
   const r=this.rigs[i],p=order?.seat===i?this.prompt(i):undefined;
   const use=p&&order?.actionId===p.actionId?p:undefined;
   const z=this.washZone(u);
   if(z){
    if(use===washNow){
     const t=this.game.match.tick;
     this.cleared=purge(this.foam,t,u.c.pose.y,z.sign)+purge(this.game.match.state.foam??[],t,u.c.pose.y,z.sign);
     r.washed=true;this.mist=90;
    }
    if(z.gap<=0&&!r.inside){
     r.inside=true;this.mist=90;
     // Through traffic in the saved trip has no practice foam to brake for.
     if(!r.washed&&!this.trip){u.c.v*=.85;r.slow=90}
    }
   }else r.inside=r.washed=false;
   // Track the length actually rinsed, independent of which way the driver rolls.
   if(z&&z.gap<=0){
    this.mist=90;this.lastWash=i;
    r.rinsed=Math.min(1,r.rinsed+Math.abs(u.c.v)/60/7000);
   }
   // Two short mud pads let drivers start a fresh wash from either direction.
   const strip=Math.abs(Math.abs(u.c.pose.y-Y)-13000)<950&&Math.abs(u.c.pose.x)<3600;
   if(strip&&!r.strip)r.rinsed=0;
   r.strip=strip;
   if(r.slow){
    next[i]={...next[i],throttle:(next[i]?.throttle??0)*.85};r.slow--;
   }
  if(this.ready("boom")&&near(u,X,B)){
    const [l,h,b,t]=bounds(footprint(u));
    if(l>=X-3500&&h<=X+3500&&b<=B&&t>=B)r.crossed=Math.sign(Math.sin(u.c.pose.h*rad)*u.c.v);
    if(use===drop&&r.crossed&&!this.gate&&this.pull())r.crossed=0;
   }else r.crossed=0;
   if(use===spin)r.arm=119;
   if(r.arm){
    const [l,h,b,t]=bounds(footprint(u)),a=u.c.pose.h*rad;
    const centre=Math.abs((l+h)/2*Math.cos(a)+((b+t)/2-T)*Math.sin(a));
    r.arm--;
    if(!near(u,0,T)||locked(u)||this.turn)r.arm=0;
    else if((centre<=300||!u.c.v)&&fitsDeck(u)){
     r.arm=0;this.beginTurn(u,i);
    }
   }
   if(this.turn?.seat===i){next[i]={};u.c.v=u.c.steer=0}
  }
  this.clock();this.carry();this.drive(next);
 }
}
