// Revision 2 is an overlay, never an in-place edit of BIG-W2-B or its tape guard.
import {Heat,rig,xl,place,type Driver,type Track,type State} from "./track";
import {Contraction,type Entrant} from "./contraction";
import type {Machine,Rect,Phase} from "./machine";
import {tour} from "./tour";
import {ring} from "./ring";
import {core} from "./core";
import {landmarks} from "./landmarks";
import {traps,freight} from "./traps";

export type Actor={x:number;y:number;kind:"walker"|"chair"|"machine"};
const machines:readonly Machine[]=[...core.map(m=>m.id==="T05"?freight(m):m),...landmarks,...traps,...ring];
function tag(id:string,role:string):"hazard"|"shortcut"|"objective"{
 if(id==="T20"||role.startsWith("hazard"))return "hazard";
 if(role.startsWith("shortcut"))return "shortcut";
 return role.includes("hazard")?"hazard":"objective";
}
const byId=new Map(machines.map((m,i)=>[m.id,i]));
if(byId.size!==machines.length)throw Error("Duplicate XL machine");
export const sites=xl.toySites.filter(s=>byId.has(s.id)).map(s=>({
 ...s,revision:2,status:"live",startsEnabled:true,tag:tag(s.id,s.role)
}));
if(sites.length!==24)throw Error("Incomplete XL revision 2");
const gates=machines.filter(m=>m.barrier);
const solids=machines.flatMap(m=>m.solids??[]);
const contains=(r:Rect,x:number,y:number,pad=0)=>
 x>=r[0]-pad&&x<=r[2]+pad&&y>=r[1]-pad&&y<=r[3]+pad;

// XL has straight cardinal legs. Project the admission lines once per route,
// including the reverse direction and repeated visits to the same road.
function crossings(track?:Track){
 const lines:{id:string;at:number;stop:number;clear:number}[]=[];
 for(const p of track?.path??[])for(const {id,barrier} of gates){
  const [x,y,u,v]=barrier!;
  if(p.dx?(p.y<y||p.y>v):(p.x<x||p.x>u))continue;
  const distance=p.dx?(p.dx>0?x-p.x:p.x-u):(p.dy>0?y-p.y:p.y-v);
  if(distance>=0&&distance<=p.len){
   const at=p.start+distance;
   lines.push({id,at,stop:at-nose,clear:at+(p.dx?u-x:v-y)+nose});
  }
 }
 return lines.sort((a,b)=>a.at-b.at);
}
const batch=[byId.get("T02")!,byId.get("T09")!];
const nose=2.7;
export class Yard {
 readonly machines=machines;
 readonly sites=sites;
 readonly lines;
 private current=new Uint32Array(machines.length);
 private pending=this.current.slice();
 private readonly holds=new Uint8Array(machines.length);
 private closed:Rect[]=[];
 private people:readonly Actor[]=[];
 constructor(track?:Track){
  this.lines=crossings(track);
  this.publish();
 }
 private publish(){
  this.closed=gates.filter(m=>this.phase(m.id)==="closed").map(m=>m.barrier!);
 }
 snapshot(){return Array.from(this.current)}
 restore(clocks:number[],tick:number){
  if(clocks.length!==machines.length||clocks.some(t=>!Number.isInteger(t)||t<0||t>tick))
   throw Error("Incompatible yard clocks");
  this.current.set(clocks);this.holds.fill(0);this.people=[];this.publish();
 }
 clock(id:string){return this.current[byId.get(id)!]}
 held(id:string){return !!this.holds[byId.get(id)!]}
 phase(id:string):Phase{
  const i=byId.get(id)!;
  return machines[i]?.phase?.(this.current[i])??"open";
 }
 // No debt on a refused step. Evaluate the whole yard against one actor
 // snapshot, then publish the new clocks and obstacles before any driver moves.
 advance(actors:readonly Actor[]){
  const people=this.people=actors.filter(a=>a.kind!=="machine");
  const holds=this.holds;
  holds.fill(0);
  for(let i=0;i<machines.length;i++){
   const m=machines[i];
   if(!m.move&&!m.phase)continue;
   for(const a of people)if(contains(m.area,a.x,a.y,2)){holds[i]=1;break}
   if(m.barrier&&m.phase!(this.current[i]+1)==="closed"&&m.phase!(this.current[i])!=="closed"){
    for(const a of actors)if(contains(m.barrier,a.x,a.y,nose)){holds[i]=1;break}
   }
  }
  // Loader, chute and belt share a transfer window. Never restart just one.
  holds[batch[0]]=holds[batch[1]]=holds[batch[0]]|holds[batch[1]];
  for(let i=0;i<machines.length;i++)this.pending[i]=this.current[i]+(holds[i]?0:1);
  const old=this.current;this.current=this.pending;this.pending=old;
  this.publish();
 }
 blocked(x:number,y:number,clearance=0){
  for(const r of this.closed)if(contains(r,x,y,clearance))return true;
  for(const r of solids)if(contains(r,x,y,clearance))return true;
  return false;
 }
 drive(x:number,y:number,dx:number,dy:number,sharedLane=true){
  // The guided XL cab is 4.8 x 2.26 m. Include the leading corner and
  // conservatively reserve the lane width through a moving barrier.
  for(const r of this.closed)if(contains(r,x,y,nose))return false;
  if(sharedLane)for(const a of this.people)if((a.x-x)**2+(a.y-y)**2<=3.2**2)return false;
  const hx=dx?2.4:1.13,hy=dy?2.4:1.13;
  for(const r of solids)if(x+hx>=r[0]&&x-hx<=r[2]&&y+hy>=r[1]&&y-hy<=r[3])return false;
  return true;
 }
 walk(x:number,y:number){
  // Wait upstream of the presence sensor while a deck is missing. Once
  // inside the sensor the deck cannot move until the user has passed.
  for(const g of gates)if(this.phase(g.id)==="closed"&&contains(g.area,x,y,2.1))return false;
  return !this.blocked(x,y,.55);
 }
 cue(c:Driver){
  for(const {id,at} of this.lines){
   const distance=at-c.s-nose;
   if(distance>100)break;
   if(distance>=0)return {id,phase:this.phase(id),distance};
  }
 }
}

export class FilledHeat extends Heat {
 readonly revision=2;
 protected override route(index:number,mask:number,state:State){
  return index===4?tour(state):super.route(index,mask,state);
 }
 override drivers=Array.from({length:8},(_,i)=>rig(i));
 readonly yard=new Yard(this.track);
 override step(input=0,extra:readonly Actor[]=[]){
  if(this.done)return;
  if(this.state.d17Trench!=="off")throw Error("D17 changed · heat held");
  this.yard.advance([...this.drivers.map(c=>({...this.pos(c),kind:"machine" as const})),...extra]);
  super.step(input);
 }
 protected override admits(c:Driver,distance:number,side:number){
  const {path}=this.track;
  const p=path[c.index+1]?.start<=c.s+distance?path[c.index+1]:path[c.index];
  const {x,y}=place(p,c.s+distance-p.start,side);
  return this.yard.drive(x,y,p.dx,p.dy);
 }
}
export class FilledContraction extends Contraction {
 readonly revision=2;
 readonly yard=new Yard();
 override step(input=0){
  if(this.done)return;
  if(this.state.d17Trench!=="off")throw Error("D17 changed · heat held");
  this.yard.advance(this.crews.filter(c=>!c.ko).map(c=>({
   ...this.pos(c),kind:c.shuttle?"machine":(c.job??(c.i===0?this.role:"walker"))==="chair"?"chair":"walker"
  })));
  super.step(input);
 }
 protected override admits(c:Entrant,distance:number){
  const p=place(c.edge!,c.s+distance);
  // Shared scan nodes have a protected pedestrian platform. Their 2D
  // map coordinates coincide with the shuttle stop on the lane below.
  return c.shuttle?this.yard.drive(p.x,p.y,p.dx,p.dy,false):this.yard.walk(p.x,p.y);
 }
}
