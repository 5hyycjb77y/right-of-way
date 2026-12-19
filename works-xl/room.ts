// One fixed R2 route. The existing room clock owns the 3-tick input bundles,
// report window, silent takeover and handback. The renderer owns no state here.
import {sha256HexOf} from "../../../moves-answer/packages/bim-kernel/src/authorship/canonical";
import {digest} from "../spine/history";
import type {RoomGame} from "../net/game";
import {reportTicks,validatePlan,xlVersion,type Frame,type XLPlan} from "../net/protocol";
import {FilledHeat} from "./filled";
import {Key,type Driver} from "./track";

const valid=(k:number)=>Number.isInteger(k)&&k>=0&&k<=31;
const drive=Key.Gas|Key.Brake|Key.Left|Key.Right;
class OnlineHeat extends FilledHeat{
 readonly keys=new Int16Array(8).fill(-1);
 constructor(readonly plan:XLPlan){super(4,0,{d17Trench:"off"},true)}
 override slot(i:number){return (i+(this.plan.seed&7))%8}
 protected override automatic(i:number){return this.keys[i]<0}
 protected override controls(i:number){return this.keys[i]}
 // The result belongs to the whole grid, independent of any local view.
 get cutoff(){
  let first=this.plan.limit;
  for(const c of this.drivers)if(c.finish)first=Math.min(first,c.finish);
  return Math.min(first+3600,this.plan.limit);
 }
 override get done(){
  return this.tick>=this.cutoff||this.drivers.every(c=>c.finish>0);
 }
 order(){
  return this.drivers.slice().sort((a,b)=>(a.finish||Infinity)-(b.finish||Infinity)||b.s-a.s||a.i-b.i);
 }
}
type Snapshot={tick:number;key:string;clocks:number[];drivers:Driver[];events:(string|number)[][]};
export class XLRoom implements RoomGame{
 readonly heat:OnlineHeat;
 readonly heldMask=drive;
 readonly validKey=valid;
 private readonly key:string;
 constructor(readonly plan:XLPlan){
  validatePlan(plan);
  if(plan.version!==xlVersion)throw Error("Not an XL plan");
  this.heat=new OnlineHeat(plan);
  this.key=digest([plan,this.heat.track,this.heat.yard.sites]);
 }
 get tick(){return this.heat.tick}
 get done(){return this.heat.done}
 snapshot():Snapshot{
  const {drivers,events,yard}=this.heat;
  return {tick:this.tick,key:this.key,clocks:yard.snapshot(),drivers:drivers.map(c=>({...c,next:{...c.next}})),events:events.slice()};
 }
 restore(s:Snapshot){
  if(s.key!==this.key||!Number.isInteger(s.tick)||s.tick<0||s.tick>this.plan.limit||s.drivers.length!==8||
   s.drivers.some((c,i)=>c.i!==i||!Number.isFinite(c.s)||!this.heat.track.path[c.index]))throw Error("Wrong XL snapshot");
  this.heat.yard.restore(s.clocks,s.tick);
  this.heat.tick=s.tick;this.heat.events=s.events.slice();
  this.heat.drivers=s.drivers.map(c=>({...c,next:{...c.next}}));
 }
 // Encode the same canonical field order as digest(snapshot()) without a
 // deep clone, object-key sort and JSON parse on each of the 60 ticks/s.
 // The only variable keys are the names of visited reload pads.
 fingerprint(){
  const {yard,events}=this.heat;
  const drivers=this.heat.drivers.map(c=>{
   const {ammo,cool,finish,i,index,s,side,slow,v}=c;
   const next:Record<string,number>={};
   for(const name of Object.keys(c.next).sort())next[name]=c.next[name];
   return {ammo,cool,finish,i,index,next,s,side,slow,v};
  });
  return sha256HexOf(JSON.stringify({clocks:yard.snapshot(),drivers,events,key:this.key,tick:this.tick}));
 }
 play(frame:Frame){return this.record(frame,0)}
 record(frame:Frame,away:number){
  const first=frame.seq*3;
  const ordered=this.done?first>=this.tick&&first<Math.ceil(this.tick/reportTicks)*reportTicks:first===this.tick;
  if(!ordered||frame.keys.length!==this.plan.seats.length||
    !frame.keys.every(k=>k.length===3&&k.every(valid)))throw Error("Invalid XL frame");
  const out:string[]=[];
  for(let n=0;n<3;n++){
   for(let j=0;j<this.plan.seats.length;j++){
    const seat=this.plan.seats[j];
    // Write the takeover decision into the tape. Playback uses those same
    // controls, even before the next report boundary or after a handback.
    if(away&(1<<seat))frame.keys[j][n]=Key.Gas;
    this.heat.keys[seat]=frame.keys[j][n];
   }
   if(!this.done)this.heat.step();
   out.push(this.fingerprint());
  }
  return out;
 }
}
