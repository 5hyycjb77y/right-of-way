import type {Practice,Site,Unit} from "../machines/free";
import {createSalvage,type SalvageCut} from "./salvage";
import {Cleanup} from "./cleanup";
import {salvageSite as s} from "./salvage-site";

// South approach uses the swept-path referee. Stop on the painted toe strip
// so the 450 mm rubble allowance never grows under the striking cab.
const name=(i:number)=>"Salvage 0"+(i+1);
export class SalvageDrive {
 sim=createSalvage(5308);
 cleanup?:Cleanup;
 enableLoader(loader:Unit){this.cleanup=new Cleanup(loader);return this.cleanup}
 get visibleBays(){
  const claims=this.cleanup?.state.claims;
  return claims?.length?this.bays.map(b=>claims.some(c=>c.bay===b.id)?{...b,removed:511}:b):this.bays;
 }
 bays=this.sim.bays;
 private bounds=this.sim.bounds();
 private boxes=this.bounds.map(({bay})=>({
  kind:"box" as const,id:name(bay),x:[0,0] as [number,number],
  y:[0,0] as [number,number],z:[0,7000] as [number,number]
 }));
 private strike?:{bay:number;owner:number};
 roofHit(bay:number,owner:number){
  if(this.strike||this.bays[bay]?.start!==-1)return false;
  this.strike={bay,owner};this.owner=owner;return true;
 }
 owner=-1;
 last=-1000;
 get age(){return this.sim.tick-this.last}
 get down(){return this.bays.filter(b=>b.start>=0).length}
 constructor(world:Site){this.sync();world.obstacles.push(...this.boxes)}
 reset(){
  this.sim=createSalvage(5308);this.bays=this.sim.bays;
  this.strike=undefined;this.owner=-1;this.last=-1000;
  this.cleanup?.reset();this.sync();
 }
 save(){return {tick:this.sim.tick,bays:this.bays,owner:this.owner,last:this.last}}
 load(a:ReturnType<SalvageDrive["save"]>){
  this.sim=createSalvage(5308);this.sim.load(a.tick,a.bays);this.bays=this.sim.bays;
  this.strike=undefined;this.owner=a.owner;this.last=a.last;this.sync();
 }
 private sync(){
  this.bounds=this.cleanup?.state.bounds.length?this.cleanup.state.bounds:this.sim.bounds();
  for(const b of this.bounds){
   const box=this.boxes[b.bay];
   box.x=[Math.floor((s.east+b.minX)*1000),Math.ceil((s.east+b.maxX)*1000)];
   const cleared=this.cleanup?.state.claims.some(c=>c.bay===b.bay);
   box.y=[Math.floor((s.north-(cleared?b.maxZ:Math.max(3.46,b.maxZ)))*1000),Math.ceil((s.north-b.minZ)*1000)];
  }
 }
 blocked(x:number,y:number){
  return this.bounds.some(b=>x>s.east+b.minX-.24&&x<s.east+b.maxX+.24&&y>s.north-b.maxZ-.24&&y<s.north-b.minZ+.24);
 }
 advance(cuts:SalvageCut[]=[]){
  const result=this.sim.step(cuts,this.strike);this.strike=undefined;
  const changed=result.accepted.length||result.started.length||result.settled.length;
  if(changed)this.bays=this.sim.bays;
  const collected=this.cleanup?.advance(this);
  if(changed||collected)this.sync();
  if(result.started.length&&this.age>180)this.last=this.sim.tick;
 }
 step(game:Practice,start:number,speeds:number[]){
  const cuts:SalvageCut[]=[];
  for(let j=start;j<game.match.log.length;j++){
   const e=game.match.log[j],d=e.call?.detail as {id?:string;obstacle?:string}|undefined;
   const i=this.boxes.findIndex(b=>b.id===(d?.id??d?.obstacle));
   if(i<0||this.bays[i].start>=0)continue;
   const id=game.units.findIndex(u=>u.c.id===e.crew);
   if(id<0)continue;
   if(this.cleanup?.loader===game.units[id])continue;
   const u=game.units[id],p=u.c.pose,forward=Math.sin(p.h*Math.PI/180);
   if(forward<.8||p.y>=this.boxes[i].y[0]||speeds[id]<=0)continue;
   if(speeds[id]*forward<7500){u.notice="Back up and hit at 30+ km/h";continue}
   if(game.units.some(other=>other!==u&&nearDrop(other))){
    u.notice="Move the other rig clear of the shed";continue;
   }
   const first=p.x/1000<s.east+i*5?1:2;
   const part=this.bays[i].removed&(1<<first)?3-first:first;
   cuts.push({bay:i,part,owner:id});this.owner=id;
   u.until=0;
  }
  this.advance(cuts);
 }
 prompt(u:Unit,run:boolean){
  if(this.cleanup?.loader===u)return this.cleanup.prompt(this);
  const x=u.c.pose.x/1000,y=u.c.pose.y/1000;
  if(x>=197&&x<=252&&y>=46&&y<=128){
   if(this.cleanup&&this.down>this.cleanup.delivered&&this.age>120)return u.c.v?"Stop clear of the rubble to exit":"E  ·  Exit and walk to the loader at Bay 02";
   if(this.down===4)return "All four bays down  ·  Reverse clear";
   if(this.down&& (this.age<180||y>82))return this.down+" / 4 bays down  ·  Reverse to line up again";
   if(this.bays.some(b=>b.start<0&&b.removed))return "Tied bay  ·  Hit the remaining post";
   return "Hit a striped bay from the south  ·  30+ km/h";
  }
  if(!run)return;
  if(x<124)return "East Salvage  ·  Follow the mint arrows east";
  if(x<165&&y<16)return "Slow down  ·  Left after the crossing";
  if(x<179&&y<43)return "Keep left of the stacks  ·  Right turn ahead";
  if(x<199&&y>=43&&y<=67)return "Turn right into East Salvage";
  return "Salvage  ·  "+Math.round(Math.hypot(x-s.east,y-s.north))+" m  ·  M for map";
 }
}
function nearDrop(u:Unit){
 const p=u.c.pose,[l,b,r,t]=s.drop;
 const reach=Math.max(...u.c.def.layers.map(layer=>Math.hypot(Math.max(...layer.x.map(Math.abs)),Math.max(...layer.y.map(Math.abs)))))/1000;
 return p.x/1000>=l-reach&&p.x/1000<=r+reach&&p.y/1000>=b-reach&&p.y/1000<=t+reach;
}
