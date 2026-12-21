import type {Unit} from "../machines/free";
import {createReclaim,RECLAIM_RULES as rules} from "./reclaim";
import {salvageSite as site} from "./salvage-site";
import type {SalvageDrive} from "./salvage-drive";

export function bucketTip(loader:Unit){
 const {x,y,h}=loader.c.pose,a=h*Math.PI/180;
 const lip=loader.c.def.layers.find(l=>l.id==="bucket")!.x[1]/1000;
 return {east:x/1000+Math.cos(a)*lip,north:y/1000+Math.sin(a)*lip};
}

export class Cleanup {
 reclaim=createReclaim();
 state=this.reclaim.snapshot();
 use=false;
 lastEvent?:{kind:"scoop"|"dump";tick:number;east:number;north:number};
 lift=0;
 dump=0;
 constructor(readonly loader:Unit){
  Object.assign(loader.c.pose,{x:221000,y:71500,h:90});
 }
 reset(){
  this.reclaim=createReclaim();this.state=this.reclaim.snapshot();
  this.lastEvent=undefined;this.dump=this.lift=0;this.use=false;
 }
 get carry(){return this.state.rigs[0]?.carry??null}
 get delivered(){return this.state.claims.filter(c=>c.delivered).length}
 get progress(){return (this.state.rigs[0]?.work?.ticks??0)/rules.dwellTicks}
 get ready(){
  const {east,north}=bucketTip(this.loader),x=east-site.east,z=site.north-north;
  if(this.carry!==null)return Math.hypot(east-rules.depot.east,north-rules.depot.north)<=rules.depot.radiusM;
  return this.state.bounds.some(b=>b.state==="settled"&&!this.state.claims.some(c=>c.bay===b.bay)&&
   Math.hypot(Math.max(0,b.minX-x,x-b.maxX),Math.max(0,b.minZ-z,z-b.maxZ))<=rules.reachM);
 }
 advance(shed:SalvageDrive){
  const tick=shed.sim.tick;
  const result=this.reclaim.step({tick,salvage:{tick,bays:shed.bays,bounds:shed.sim.bounds()},
   rigs:[{id:1,...bucketTip(this.loader),speedMps:this.loader.c.v/1000,use:this.use}]});
  if(!result.ok)throw Error("Reclaim tick rejected · "+result.reason);
  this.state=this.reclaim.snapshot();
  if(result.events.length)this.lastEvent={...bucketTip(this.loader),tick,kind:result.events[0].kind==="delivered"?"dump":"scoop"};
  if(result.events.some(e=>e.kind==="delivered"))this.dump=30;
  else if(this.dump>0)this.dump--;
  this.lift=Math.max(0,Math.min(1,this.lift+(this.carry!==null||this.dump>12?1:-1)/24));
  return result.events.length>0;
 }
 prompt(shed:SalvageDrive){
  const stopped=Math.abs(this.loader.c.v)<=rules.stoppedMps;
  if(this.carry!==null){
   const {east,north}=bucketTip(this.loader),x=rules.depot.east-east,y=rules.depot.north-north;
   if(this.ready)return stopped?"Space  ·  Dump load":"Stop in the mint ring";
   const a=Math.atan2(y,x)-this.loader.c.pose.h*Math.PI/180;
   return "Loaded  ·  Mint ring "+Math.round(Math.hypot(x,y))+" m  "+["↑","↖","←","↙","↓","↘","→","↗"][(Math.round(a*4/Math.PI)+8)%8];
  }
  if(this.progress)return "Scooping  ·  "+Math.round(this.progress*100)+"%";
  if(this.dump)return "Delivered  ·  "+this.delivered+" loads cleared";
  if(!shed.down)return "Use the flatbed to drop a bay first";
  if(this.delivered===shed.down)return "Yard clear  ·  "+this.delivered+" loads delivered";
  if(this.ready)return stopped?"Hold Space  ·  Scoop rubble":"Stop the bucket beside the rubble";
  return "Drive the bucket up to a fallen bay";
 }
}
