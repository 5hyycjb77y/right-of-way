import {bindDrive} from "./yard-drives";
import type {DrivenStation} from "./driven-frames";
import {sweepTurn} from "../../../moves-answer/packages/bim-lint/src/geometry/turn";
import {compilePath} from "../../../moves-answer/packages/bim-lint/src/geometry/path";
import {CHAIR_LAYERS} from "../avatar/chair-layers";
import {p3,prismConvex,slideContactInterval} from "../../../moves-answer/packages/bim-lint/src/geometry/convex";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {crewBoxes} from "../mech/bodies";
import type {Unit} from "../machines/free";
import type {Box,Machine,Rect} from "../works-xl/machine";
import {railFrame} from "../works-xl/core";
import {parts} from "../works-xl/core-parts";
import {blocksFoot} from "./machine-contacts";

type Block=Extract<PathObstacle,{kind:"box"}>;
type Person={x:number;y:number;chairHeading?:number};
type Shape=Parameters<Box>;
type Body={id:string;x:number;y:number;width:number;depth:number;bottom:number;top:number;yaw:number};
const range=(c:number,w:number):[number,number]=>[Math.floor((c-w/2)*1000),Math.ceil((c+w/2)*1000)];
const obstacle=(b:Body):Block=>({id:b.id,kind:"box",x:range(b.x,b.width),y:range(b.y,b.depth),
 z:[Math.floor(b.bottom*1000),Math.ceil(b.top*1000)],rotDeg:b.yaw*180/Math.PI});
const fromBlock=(b:Block):Body=>({id:b.id,x:(b.x[0]+b.x[1])/2000,y:(b.y[0]+b.y[1])/2000,
 width:(b.x[1]-b.x[0])/1000,depth:(b.y[1]-b.y[0])/1000,bottom:b.z[0]/1000,top:b.z[1]/1000,yaw:(b.rotDeg??0)*Math.PI/180});
const guard=(id:string,[l,b,r,t]:Rect):Body=>({id,x:(l+r)/2,y:(b+t)/2,width:r-l,depth:t-b,bottom:0,top:9,yaw:0});
function prism(b:Body,pad=0){
 const c=Math.cos(b.yaw),s=Math.sin(b.yaw),u=b.width/2+pad,v=b.depth/2+pad;
 return prismConvex([[-u,-v],[u,-v],[u,v],[-u,v]].map(([x,y])=>({x:(b.x+c*x-s*y)*1000,y:(b.y+s*x+c*y)*1000})),(b.bottom-pad)*1000,(b.top+pad)*1000);
}
// One authored slot is an indivisible move. Mutiny clips the stroke against
// every nearby actor. No credit for a refused slot, no catch-up on release.
// In a rotating slot sweep the centre chord with a widened section covering
// the yaw change. Pitch is bounded in the vertical plane, cylinders boxed.
export function strokeHits(a:Body,b:Body,actor:Body){
 const dx=b.x-a.x,dy=b.y-a.y,dz=(b.top+b.bottom-a.top-a.bottom)/2;
 const r=Math.hypot(Math.max(a.width,b.width),Math.max(a.depth,b.depth))/2;
 const pad=r*Math.min(2,Math.abs(Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw)))),reach=r+pad+.063+(actor.width+actor.depth)/2;
 if(actor.x<Math.min(a.x,b.x)-reach||actor.x>Math.max(a.x,b.x)+reach||
    actor.y<Math.min(a.y,b.y)-reach||actor.y>Math.max(a.y,b.y)+reach)return false;
 const h=Math.max(a.top-a.bottom,b.top-b.bottom)/2,z=(a.top+a.bottom)/2;
 if(actor.top+.063<z+Math.min(0,dz)-h||actor.bottom-.063>z+Math.max(0,dz)+h)return false;
 const start={...a,width:Math.max(a.width,b.width)+2*pad,depth:Math.max(a.depth,b.depth)+2*pad,bottom:z-h,top:z+h};
 // Resolve the rigid carrier and belt turns about their actual vertical
 // pins. Never admit an inconclusive angular sweep as a free stroke.
 if(a.yaw!==b.yaw){
  const pin=/^T02\/live\/[012]$/.test(b.id)?p3(pivot*1000,-135000,0):
   /^T09\/live\/[0123]$/.test(b.id)?p3(parts.pedestal[0]*1000,parts.pedestal[1]*1000,0):null;
  if(pin)return sweepTurn(prism(a),prism(actor,.063),pin,p3(0,0,1),0,(b.yaw-a.yaw)*180/Math.PI).state!=="clear";
 }
 const length=Math.hypot(dx,dy,dz);
 // A stationary admission guard is still a contact query. The native
 // interval contract takes a unit vector even for a stroke of length zero.
 const unit=length?p3(dx/length,dy/length,dz/length):p3(1,0,0);
 return slideContactInterval(prism(start),prism(actor,.063),unit,length*1000)!==null;
}
// Place the truck chute on its measured drum-side pivot, not at the
// centre of the old stand-in. Follow the baked turn, then the keeper slide.
const pivot=222.36+.85*2.675,radius=parts.chute[3]*500;
const carrier=compilePath([{kind:"arc",center:[pivot*1000,-135000],radius,startDeg:0,sweepDeg:180}])!;
const track=compilePath([{kind:"line",from:[parts.train[0][0]*1000,-164000],to:[(parts.train[0][0]+parts.travel)*1000,-164000]}])!;
function sample(m:Machine,t:number,drive?:DrivenStation){
 const shapes:Shape[]=drive?drive.sample(t):[],bodies:Body[]=[];
 if(!drive)m.move!((...p)=>{shapes.push(p)},t);
 let offset=0;
 if(m.id==="T02"){
  const a=shapes[0][7]??0;
  const slide=parts.chute[0]-parts.chute[3]/2+Math.cos(a)*radius/1000-shapes[0][0];
  const [x,y]=carrier.atF(a*radius),dx=x/1000-slide-shapes[0][0],dy=y/1000-shapes[0][1];
  for(let i=0;i<3;i++){shapes[i][0]+=dx;shapes[i][1]+=dy}
  if(shapes.length===8)shapes[6][0]+=dx;
  // Mount the charge indicator on the head frame above the operator side.
  const lamp=shapes[shapes.length-1];
  shapes[shapes.length-1]=[221.8,-138.6,4.535,.214,.214,.27,lamp[6],0,0,"cylinder"];
 }
 if(m.id==="T05"){
  const [x]=track.atF(railFrame(t).offset*1000);
  offset=x/1000-parts.train[0][0];
  const deck=shapes.findIndex(p=>p[2]===1&&p[3]===parts.train[0][3]);
  if(deck<0)throw Error("Missing train deck");
  // The swivel gates are appended to the consist. Move only car steel.
  const dx=x/1000-shapes[deck][0];
  for(let i=deck;i<shapes.length&&Math.abs(shapes[i][1]-parts.train[0][1])<1.5;i++)shapes[i][0]+=dx;
 }
 for(let i=0;i<shapes.length;i++){
  const [x,y,z,w,d,h,,yaw=0,pitch=0]=shapes[i];
  const c=Math.abs(Math.cos(pitch)),s=Math.abs(Math.sin(pitch)),width=w*c+h*s,height=h*c+w*s;
  if(z+height/2<=.30||width<=0||d<=0||height<=0)continue;
  bodies.push({id:m.id+"/live/"+i,x,y,width,depth:d,bottom:z-height/2,top:z+height/2,yaw});
 }
 // Freight art carries steel and pipe above the plain race car decks.
 if(m.id==="T05")for(const [i,[x,y,,w,d]] of parts.train.entries()){
  bodies.push({id:"T05/car/"+i,x:x+offset,y,width:w,depth:d,bottom:0,top:i?3.2:4.3,yaw:0});
 }
 if(m.barrier&&m.phase?.(t)==="closed")bodies.push(guard(m.id+"/closed",m.barrier));
 return {t,shapes,bodies,offset};
}
type Sample=ReturnType<typeof sample>;
function refuse(now:Sample,next:Sample,actors:Body[]){
 if(!actors.length)return false;
 const old=new Map(now.bodies.map(b=>[b.id,b]));
 for(const b of next.bodies){
  const a=old.get(b.id);
  // Optional signals, bulk material and guards can appear in one slot.
  // A changed drawing list does not imply a stroke between unrelated pieces.
  const ordinal=Number(b.id.split("/")[2]);
  const stable=now.shapes.length===next.shapes.length||
   (b.id.startsWith("T02/live/")&&ordinal<6)||(b.id.startsWith("T09/live/")&&ordinal<7);
  if(actors.some(actor=>strokeHits(a&&stable?a:b,b,actor)))return true;
 }
 return false;
}
export class LiveYard {
 readonly stations:{m:Machine;drive?:DrivenStation;now:Sample;next?:Sample;held:boolean}[];
 private moving:Body[]=[];
 private registered:Block[]=[];
 private world?:PathObstacle[];
 private fixed:Body[]=[];
 constructor(machines:readonly Machine[]){
  this.stations=machines.filter(m=>/^T\d\d$/.test(m.id)&&m.move).sort((a,b)=>a.id.localeCompare(b.id))
   .map(m=>{const drive=bindDrive(m);return {m,drive,now:sample(m,0,drive),held:false}});
  if(this.stations.length!==24||this.stations.some(({m},i)=>+m.id.slice(1)!==i+1))throw Error("Incomplete yard drive");
 }
 connect(world:PathObstacle[],fixed:Body[]){
  this.world=world;
  const parked=(id:string)=>/^T\d\d\/parked\//.test(id);
  this.fixed=fixed.filter(b=>!parked(b.id));
  for(let i=world.length-1;i>=0;i--){
   const b=world[i];
   if(parked(b.id)||b.id==="T05"&&b.kind==="box"&&b.x[1]-b.x[0]>50000)world.splice(i,1);
  }
  this.publish();
 }
 private publish(){
  const world=this.world;
  this.moving=this.stations.flatMap(s=>s.now.bodies).filter(b=>b.bottom<9);
  if(!world)return;
  const at=this.registered.length?world.indexOf(this.registered[0]):world.length;
  if(at<0||this.registered.some((b,i)=>world[at+i]!==b))throw Error("Yard contacts displaced");
  const next=this.moving.map(obstacle);
  world.splice(at,this.registered.length,...next);this.registered=next;
 }
 blocks(x:number,y:number,r:number,bowl:boolean){
  return blocksFoot(this.moving,x,y,r)||blocksFoot(bowl?this.fixed.filter(b=>!b.id.startsWith("Astrodome / ")):this.fixed,x,y,r);
 }
 step(units:readonly Unit[],person?:Person){
  const actors=units.flatMap(u=>crewBoxes(u.c)).filter((b):b is Block=>b.kind==="box").map(fromBlock);
  if(person){
   const h=person.chairHeading;
   if(h===undefined)actors.push({id:"walker",x:person.x,y:person.y,width:.5,depth:.5,bottom:0,top:1.9,yaw:0});
   else for(const {id,x:[l,r],y:[b,t],z} of CHAIR_LAYERS){
    const u=(l+r)/2000,v=(b+t)/2000,c=Math.cos(h),s=Math.sin(h);
    actors.push({id,x:person.x+c*u-s*v,y:person.y+s*u+c*v,width:(r-l)/1000,depth:(t-b)/1000,bottom:z[0]/1000,top:z[1]/1000,yaw:h});
   }
  }
  for(const s of this.stations){
   const [l,b,r,t]=s.m.area;
   const near=actors.filter(a=>{const d=(a.width+a.depth)/2+3;return a.x>=l-d&&a.x<=r+d&&a.y>=b-d&&a.y<=t+d});
   s.next??=sample(s.m,s.now.t+1,s.drive);
   s.held=refuse(s.now,s.next,near);
  }
  const chute=this.stations[1],belt=this.stations[8];
  chute.held=belt.held=chute.held||belt.held;
  for(const s of this.stations)if(!s.held){s.now=s.next!;s.next=undefined}
  this.publish();
 }
 save(){return this.stations.map(s=>s.now.t)}
 load(raw:unknown){
  const clocks=raw===undefined?this.stations.map(()=>0):raw;
  if(!Array.isArray(clocks)||clocks.length!==24||clocks.some(t=>!Number.isSafeInteger(t)||t<0||t>0xffffffff)||clocks[1]!==clocks[8])throw Error("Invalid yard drive");
  const poses=this.stations.map((s,i)=>sample(s.m,clocks[i],s.drive));
  this.stations.forEach((s,i)=>{s.now=poses[i];s.held=false;s.next=undefined});
  this.publish();
 }
 report(){return this.stations.map(s=>({id:s.m.id,t:s.now.t,held:s.held,phase:s.m.phase?.(s.now.t),pieces:s.now.shapes.length,joints:s.drive?.fixture.joints.length}))}
}
