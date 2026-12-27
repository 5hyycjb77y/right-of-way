import {onFlight} from "./climb-routes";
import {solid} from "./solid";
// One rider, 60 Hz. This module owns only route motion and returns control to the
// ordinary walker on a checked floor. Pass walkMode's live stops, never a snapshot.
import {floorAt,type Foot} from "./footing";
import {spots,push} from "./roll";
import {blocks} from "./props";
import {extraContacts,yard} from "./site";
import {winterSolids} from "./winter";
import {hoist,kit,onDeck,routes,type Point,type Route} from "./climb-routes";
export {hoist,kit,onDeck,routes,type Route} from "./climb-routes";

const {min,max,abs,hypot,atan2,cos,sin,PI}=Math;
const clamp=(n:number,a:number,b:number)=>max(a,min(n,b));
const wrap=(h:number)=>atan2(sin(h),cos(h));
export type Stops=(p:Foot)=>boolean;
export type Pose={pos:Foot;heading:number};
export type Controls={grab?:boolean;travel?:number;side?:number;wing?:boolean;rest?:boolean};
export type Phase="ground"|"ladder"|"stairs"|"hoist"|"deck"|"wing";
const axis=(x=0)=>Number.isFinite(x)?clamp(x,-1,1):0;
/** Game numbers, m/s and rad/s, including the tarp's sink and turn rate. */
export const speed={ladder:2.4,stairs:2.1,hoist:4.5,gate:3,wing:12.5,sink:2,turn:1.25};
const entry=(p:Foot)=>({x:p.x,y:p.y,z:p.z});
const shift=(n:number,to:number,rate:number)=>n<to?min(to,n+rate/60):max(to,n-rate/60);
export const fitsLip=(a:number,b:number)=>abs(a-b)<=push.lip+1e-9;
/** The hoist takes a wheelchair, so its door is level. Anyone at a ladder can step a kerb, and the dig leaves one farm's ground 42 mm low. */
const meets=(r:Route,a:number,b:number)=>r.kind==="hoist"?fitsLip(a,b):abs(a-b)<=.205;

/** Gate openings in metres. The car is commanded separately from the passenger
 * so an empty car can return after a flight, through exactly the same interlock. */
export class Hoist {
 private a=0;private b=0;private z=kit["hoist-car"].floor-hoist.pit;
 get gateA(){return this.a}
 get gateB(){return this.b}
 get floor(){return this.z}
 get modelZ(){return this.z-kit["hoist-car"].floor}
 tick(command:"gateA"|"gateB"|"up"|"down"|"hold"){
  const car=kit["hoist-car"];
  const wasOpen=this.a>0||this.b>0;
  this.a=shift(this.a,command==="gateA"&&this.z===0?car.gateA:0,speed.gate);
  this.b=shift(this.b,command==="gateB"&&this.z===hoist.height?car.gateB:0,speed.gate);
  if(wasOpen||this.a||this.b)return;
  if(command==="up"||command==="down")this.z=shift(this.z,command==="up"?hoist.height:0,speed.hoist);
 }
}

/** The same six contact probes as Roll. Require a level approach for the car
 * and a flat, dry touchdown even when the outside caster is over the edge. */
function floor(x:number,y:number,h:number,wheels:boolean,stops:Stops):Foot|null{
 const z=floorAt(x,y);
 if(z===null||!Number.isFinite(z)||stops({x,y,z}))return null;
 if(wheels){
  const c=cos(h),s=sin(h);
  for(const [u,v] of spots){
   const X=x+c*u-s*v,Y=y+c*v+s*u,Z=floorAt(X,Y);
   if(Z===null||!fitsLip(z,Z)||stops({x:X,y:Y,z:Z}))return null;
  }
 }
 return {x,y,z};
}
const fixed=[...winterSolids,...yard.machines.flatMap(m=>m.solids??[])];
const wingRadius=hypot(kit.wing.size[0]/2,kit.wing.size[1]/2);
// Keep the North Road channels and both banks clear even on a dry day or
// without the weather add-on. This applies to the wing, never to walking.
const banks=[[-96,-36],[18,68],[78,132]] as const;
/** XL-only landing field. Stay in front of the shoreline and fences, outside
 * covered bays, moving equipment, the gantry, the car and raised prop floors.
 * stops includes parked and moving rigs and may include live flooded cells. */
export function landingAt(x:number,y:number,h:number,wheels:boolean,stops:Stops){
 if(![x,y,h].every(Number.isFinite)||abs(x)>647||y< -427||y>467)return null;
 const r=wingRadius;
 if(abs(y)<=4.5+r&&banks.some(([west,east])=>x>=west-r&&x<=east+r))return null;
 if(x>49-r&&x<92+r&&y>43-r&&y<73+r||abs(x-107)<1+r&&abs(y-10)<8+r||
    abs(x-hoist.x)<r+2&&abs(y-hoist.y)<r+1.2)return null;
 const p=floor(x,y,h,wheels,stops);
 if(!p||abs(p.z)>.05||solid(x,y,p.z+.1,p.z+kit.wing.size[2],r))return null;
 for(const [l,b,rgt,t] of fixed)if(x>l-r&&x<rgt+r&&y>b-r&&y<t+r)return null;
 if(blocks.some(b=>x>b.l-r&&x<b.r+r&&y>b.b-r&&y<b.t+r))return null;
 // floorAt checks body height. A tarp needs extra room under conveyors and beams.
 for(const b of extraContacts){
  if(b.bottom>p.z+kit.wing.size[2]||abs(b.x-x)+abs(b.y-y)>b.width+b.depth+2*r)continue;
  const c=cos(b.yaw),s=sin(b.yaw),dx=x-b.x,dy=y-b.y;
  if(abs(dx*c+dy*s)<b.width/2+r&&abs(dy*c-dx*s)<b.depth/2+r)return null;
 }
 // Sweep the frame in the direction it will touch down. No folding over a truck.
 const c=cos(h),s=sin(h);
 for(let i=-5;i<=5;i++){
  const u=i*kit.wing.size[0]/10;
  for(const v of [-.9,0,.9]){
   const X=x+v*c-u*s,Y=y+v*s+u*c;
   if(stops({x:X,y:Y,z:p.z}))return null;
  }
 }
 return p;
}

// Survey one ring per tick. Past 36 m an active excavation can still fill
// the entire search area, so continue beyond it out to the yard diagonal.
const radii=[0,3,6,9,12,15,18,21,24,27,30,33,36,48,60,72,96,120,144,180,225,280,350,440,550,690,860,1080,1350,1600];
export class Flight {
 bumped=false;
 private rebound=0;
 private contacts=0;
 private lift=0;
 private launch=-1;
 get folded(){return this.launch>0}
 // The handrails and crane jib surround the top decks. Leave with the
 // tarp furled, on the shortest open line out. Deploy only in free air.
 private runout(p:Foot){
  const stride=speed.wing/60;
  // A deck on a coarse LOD can already touch the rider at the edge.
  // The centre must be outside the skin on the very first outward step.
  const edge=solid(p.x,p.y,p.z+.15,p.z+1.85,.24);
  let best=28,aim=this.heading;
  for(let k=0;k<24;k++){
   const h=this.heading+(k%2?-1:1)*Math.ceil(k/2)*PI/12;
   for(let i=1;i<best;i++){
    const q={x:p.x+i*stride*cos(h),y:p.y+i*stride*sin(h),z:p.z};
    if(solid(q.x,q.y,q.z+.15,q.z+1.85,edge&&i===1?.06:.24))break;
    if(!this.blocked(q)){best=i;aim=h;break}
   }
  }
  if(best===28)return -1;
  this.heading=wrap(aim);return best;
 }
 // A tick covers 21 cm at most. Sweep the body, with the full 4.2 m
 // span above the shoulders. A gentle bank heads back into open air.
 private blocked(p:Foot){
  return solid(p.x,p.y,p.z+.06,p.z+2,.48)||solid(p.x,p.y,p.z+1.85,p.z+3.2,wingRadius);
 }
 ready(p:Foot){
  if(this.launch<0)this.launch=this.blocked(p)?this.runout(p):0;
  return this.launch>=0;
 }
 step(p:Foot,side:number,wheels:boolean,stops:Stops){
  this.bumped=false;
  if(!this.ready(p)){this.bumped=true;return {pos:p,landed:false}}
  if(this.launch>0){
   const stride=speed.wing/60;
   this.launch--;
   return {pos:{x:p.x+stride*cos(this.heading),y:p.y+stride*sin(this.heading),z:p.z},landed:false};
  }
  // A roof surrounded by a parapet can leave no descending line.
  // Catch a brief updraft after repeated contact, checking headroom
  // every tick. Keep the same speed limit as the ordinary flare.
  if(this.lift>0){
   this.lift--;
   const q={...p,z:p.z+speed.sink/60};
   if(!this.blocked(q))return {pos:q,landed:false};
   this.lift=0;
  }
  if(!this.rebound)this.contacts=0;
  const next=this.forward(p,this.rebound?0:side,wheels,stops);
  if(this.rebound)this.rebound--;
  if(!this.blocked(next.pos))return next;
  this.bumped=true;this.target=undefined;this.flare=false;this.rebound=24;
  if(++this.contacts>=40){this.lift=90;this.contacts=0}
  const d=speed.wing/60;
  for(const a of [PI/2,-PI/2,PI,PI/4,-PI/4,3*PI/4,-3*PI/4]){
   const h=wrap(this.heading+a),q={x:p.x+cos(h)*d,y:p.y+sin(h)*d,z:max(2.5,p.z-speed.sink/60)};
   if(p.z<2.5)q.z=min(p.z+speed.sink/60,2.5);
   if(this.blocked(q))continue;
   this.heading=h;return {pos:q,landed:false};
  }
  // Don't sink into a roof. Slide level until a descending line is clear.
  for(const a of [0,PI/2,-PI/2,PI]){
   const h=wrap(this.heading+a),q={x:p.x+cos(h)*d,y:p.y+sin(h)*d,z:p.z};
   if(!this.blocked(q)){this.heading=h;return {pos:q,landed:false}}
  }
  return {pos:p,landed:false};
 }
 target?:Foot;
 private ring=0;
 private flare=false;
 constructor(public heading:number){}
 private approach(p:Foot,wheels:boolean,stops:Stops){
  const reach=p.z*speed.wing/speed.sink;
  const x=p.x+reach*cos(this.heading),y=p.y+reach*sin(this.heading);
  // Try straight ahead first. If the truck has moved, flare to a clear patch
  // nearby. Never assign the new coordinates until we have actually flown there.
  const round=Math.floor(this.ring/radii.length),radius=radii[this.ring++%radii.length];
  // If a queue has cleared since our first pass, take the nearer patch.
  if(radius>36){
   const straight=landingAt(x,y,this.heading,wheels,stops);
   if(straight)return straight;
  }
  const count=radius?16:1;
  for(let j=0;j<count;j++){
   const a=this.heading+2*PI*j/count+round*2.39996323;
   const q=landingAt(x+radius*cos(a),y+radius*sin(a),this.heading,wheels,stops);
   if(q)return q;
  }
 }
 private forward(p:Foot,side:number,wheels:boolean,stops:Stops){
  if(this.flare){
   // Recover some height before redirecting from a newly occupied patch.
   const z=shift(p.z,2.5,speed.sink);this.flare=z<2.5;
   return {pos:{...p,z},landed:false};
  }
  if(p.z>2.5&&!this.target){
   // A gentle bank back towards the site near a fence.
   let turn=side;
   if(abs(p.x)>631||p.y>451||p.y< -411){
    const delta=wrap(atan2(-p.y,-p.x)-this.heading);
    turn=clamp(delta*4,-1,1);
   }
   this.heading=wrap(this.heading+turn*speed.turn/60);
   const d=speed.wing/60;
   return {pos:{x:p.x+d*cos(this.heading),y:p.y+d*sin(this.heading),z:p.z-speed.sink/60},landed:false};
  }
  // During the short final approach the bar stays level. Hold aloft and retry
  // when every candidate is blocked. Even an old target must pass again now.
  if(!this.target)this.target=this.approach(p,wheels,stops);
  const q=this.target;
  if(!q)return {pos:p,landed:false};
  const n=max(1,Math.ceil(60*max(hypot(q.x-p.x,q.y-p.y)/speed.wing,abs(q.z-p.z)/speed.sink)-1e-8));
  if(n===1||stops(q)){
   const now=landingAt(q.x,q.y,this.heading,wheels,stops);
   if(n===1&&now&&fitsLip(now.z,q.z))return {pos:now,landed:true};
   this.target=undefined;this.ring=0;this.flare=true;
   return {pos:p,landed:false};
  }
  return {pos:{x:p.x+(q.x-p.x)/n,y:p.y+(q.y-p.y)/n,z:p.z+(q.z-p.z)/n},landed:false};
 }
}

export class Climb {
 readonly car=new Hoist();
 private route?:Route;
 private flight?:Flight;
 private distance=0;
 private index=0;
 private resting=false;
 private paused=false;
 private wheels=false;
 private held=false;
 private lateral=0;
 notice="";
 constructor(private stops:Stops){}
 get current(){return this.route}
 get folded(){return this.flight?.folded??false}
 get target(){return this.flight?.target}
 get progress(){return this.route?this.distance/this.route.top.distance:0}
 get phase():Phase{
  if(this.flight)return "wing";
  if(!this.route)return "ground";
  return this.atDeck()?"deck":this.route.kind;
 }
 private atDeck(){
  const q=this.route?.path[this.index];
  return q&&q.distance===this.distance?q.deck:undefined;
 }
 private carClear(){
  // Sample the outer car and the whole entry corridor, including both edges.
  for(let i=-2;i<=2;i++)for(let j=-5;j<=3;j++){
   const x=hoist.x+i*.45,y=hoist.y+j*.4;
   if(this.stops({x,y,z:0}))return false;
  }
  return true;
 }
 // When gate A is at grade a passenger can back away from a truck that
 // clips the rear of the car. Check the exit strip, including the wheels,
 // without demanding that the entire car be safe to raise. The seated body
 // may already overlap a new obstruction. Let it move away from that edge.
 private retreat(r:Route,pos:Foot){
  const p=floor(r.foot.x,r.foot.y,PI/2,this.wheels,this.stops);
  if(!p||!fitsLip(p.z,pos.z))return false;
  for(let y=p.y;y<pos.y-.24;y+=.12){
   for(const dx of [-.1,0,.1])if(this.stops({x:p.x+dx,y,z:p.z}))return false;
  }
  return true;
 }
 private open(r:Route,leaving=false){
  const p=floor(r.foot.x,r.foot.y,PI/2,this.wheels,this.stops);
  if(!p||!meets(r,p.z,r.foot.z))return null;
  if(r.kind==="hoist"){
   if(!leaving&&!this.carClear())return null;
   // Both edges of the threshold meet the car's floor when it is down.
   const door=hoist.y-kit["hoist-car"].size[1]/2;
   for(const dx of [-.6,0,.6]){
    const z=floorAt(hoist.x+dx,door);
    if(z===null||!fitsLip(z,kit["hoist-car"].floor-hoist.pit))return null;
   }
  }
  return p;
 }
 private board(pos:Foot,h:number,wheels:boolean):Pose|null{
  const r=routes.find(t=>hypot(t.foot.x-pos.x,t.foot.y-pos.y)<.68);
  if(!r)return null;
  if(wheels&&r.kind!=="hoist"){this.notice="Take the crane hoist";return null}
  this.wheels=wheels;
  const from=floor(pos.x,pos.y,h,wheels,this.stops),p=this.open(r);
  if(!from||!p||!fitsLip(from.z,pos.z)||!meets(r,from.z,p.z)){
   this.notice="Clear the entrance";return null;
  }
  this.route=r;this.distance=this.index=this.lateral=0;this.resting=this.paused=false;
  return {pos:p,heading:r.kind==="hoist"?PI/2:h};
 }
 private slide(a:Point,b:Point){
  const t=(this.distance-a.distance)/(b.distance-a.distance);
  return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z)};
 }
 private ride(d:number,r:Route){
  const [,low,high]=r.path;
  if(this.distance<low.distance||this.distance===low.distance&&d<0){
   this.car.tick(this.car.floor===0?"gateA":"down");
   if(this.car.gateA===kit["hoist-car"].gateA)this.distance=clamp(this.distance+d*push.easy/60,0,low.distance);
  }else if(this.distance>high.distance||this.distance===high.distance&&d>0){
   this.car.tick("gateB");
   if(this.car.gateB===kit["hoist-car"].gateB)this.distance=clamp(this.distance+d*push.easy/60,high.distance,r.top.distance);
  }else{
   this.car.tick(d>0?"up":d<0?"down":"hold");
   this.distance=low.distance+this.car.floor;
  }
 }
 /** Returns null when ordinary walking/rolling owns the tick. A ground pose is
  * returned once on dismount, so walking does not also run on the landing tick. */
 step(pos:Foot,heading:number,wheels:boolean,input:Controls):Pose|null{
  this.notice="";
  const side=axis(input.side),d=axis(input.travel);
  if(this.route?.kind!=="hoist"&&(this.car.floor||this.car.gateA||this.car.gateB)){
   this.car.tick(this.car.floor<4&&!this.carClear()?"hold":"down");
  }
  if(this.flight){
   const f=this.flight,next=f.step(pos,side,this.wheels,this.stops);
   if(f.bumped)this.notice="Wing brushed · Banking away";
   if(next.landed)this.flight=undefined;
   return {pos:next.pos,heading:f.heading};
  }
  const r=this.route;
  if(!r)return input.grab?this.board(pos,heading,wheels):null;
  if(input.wing&&this.distance===r.top.distance){
   // With the bar level both crane routes reach the Build Day approach.
   const flight=new Flight(atan2(10-pos.y,100-pos.x));
   if(!flight.ready(pos)){this.notice="No room for the wing";return {pos,heading}}
   this.flight=flight;this.route=undefined;
   return {pos,heading:this.flight.heading};
  }
  if(!d)this.paused=false;
  if(this.paused)return {pos,heading};
  if(input.rest)this.resting=true;
  const deck=this.atDeck();
  if(deck&&(!d||this.lateral)){
   const u=this.lateral,delta=d?shift(u,0,1.2)-u:side*1.2/60;
   const q={x:pos.x+delta*cos(deck.yaw),y:pos.y+delta*sin(deck.yaw),z:pos.z};
   if(onDeck(deck,q,this.wheels ? .72 : .24)){this.lateral+=delta;return {pos:q,heading}}
   return {pos,heading};
  }
  const path=r.path;
  if(r.kind==="hoist"){
   // A truck arriving while the passenger is upstairs may hold the descent.
   // They may still return to the top, step off and fly.
   if(this.car.floor<=4+speed.hoist/60&&!(d>0&&this.car.floor>0)&&!this.carClear()){
    const backing=d<0&&this.car.floor===0&&this.distance<=path[1].distance&&this.retreat(r,pos);
    if(!backing){
     this.notice="Hoist entrance blocked";
     if(!this.distance&&(d<0||input.grab)&&floor(pos.x,pos.y,heading,this.wheels,this.stops))this.route=undefined;
     return {pos,heading};
    }
   }
   this.ride(d,r);
  }else if(d){
   // Clamp to each corner. Reversing at a landing follows exactly the same track.
   const i=this.index,next=path[d>0?min(i+1,path.length-1):this.distance===path[i].distance?max(0,i-1):i];
   if(d<0&&next===r.foot&&(this.stops(r.foot)||this.distance<=speed[r.kind]/60&&!this.open(r))){this.notice="Entrance blocked";return {pos,heading}}
   this.distance=shift(this.distance,next.distance,abs(d)*speed[r.kind]);
  }
  if(this.distance===0&&(d<0||input.grab)){
   const p=this.open(r,true);
   if(!p){this.notice="Entrance blocked";return {pos,heading}}
   this.route=undefined;return {pos:p,heading};
  }
  while(this.index+1<path.length&&this.distance>=path[this.index+1].distance)this.index++;
  while(this.distance<path[this.index].distance)this.index--;
  const a=path[this.index],b=path[this.index+1],q=this.distance===a.distance?entry(a):this.slide(a,b);
  if(this.resting&&this.atDeck()){this.resting=false;this.paused=true;this.notice="Rest deck"}
  if(q.x!==pos.x||q.y!==pos.y)heading=r.kind==="hoist"?PI/2:atan2(q.y-pos.y,q.x-pos.x);
  const flight=r.id==="T07"&&onFlight(q);
  if(flight)heading=flight.sign===1?0:PI;
  return {pos:q,heading};
 }
 /** Walk mode adapter. C catches the route. W/S travel, T launches, A/D steer. */
 keys(pos:Foot,heading:number,wheels:boolean,keys:ReadonlySet<string>,air=false){
  const grab=keys.has("c")&&!this.held;
  this.held=keys.has("c");
  if(!this.route&&!this.flight&&(air||!grab)&&!this.car.floor&&!this.car.gateA&&!this.car.gateB)return null;
  return this.step(pos,heading,wheels,{grab:grab&&!air,wing:keys.has("t"),
   travel:+(keys.has("w")||keys.has("arrowup"))-+(keys.has("s")||keys.has("arrowdown")),
   side:+keys.has("a")-+keys.has("d")});
 }
}
