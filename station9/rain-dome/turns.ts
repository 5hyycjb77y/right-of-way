import kit from "./stand-kit.json";
import {CENTRE} from "./dome-pack";
import type {Unit} from "../../machines/free";
export type Verdict={key:string;limits:number[];turns:{stand:string;deg:number}[]};
type Phase="baseball"|"open"|"football";
type Spot={x:number;y:number};
const leg=720,end=2*leg;
const basis=kit.basis.moveKey;
const radius=(p:Spot)=>Math.hypot(p.x-CENTRE.x,p.y-CENTRE.y);
export const atControls=(p?:Spot)=>!!p&&radius(p)<22;
// A conservative exclusion ring, independent of cab heading and floor height.
// The mound is removed separately, so keep the stopped rig off it too.
export function clearZone(units:Unit[],foot?:Spot,fieldChange=false){
 if(foot&&(!atControls(foot)||fieldChange&&Math.hypot(foot.x-CENTRE.x+26.65,foot.y-CENTRE.y)<3.5))return false;
 return units.every(u=>{
  const {x,y}=u.c.pose,e=x/1000-CENTRE.x,n=y/1000-CENTRE.y,d=Math.hypot(e,n);
  const reach=Math.max(...u.c.def.layers.map(l=>Math.hypot(Math.max(...l.x.map(Math.abs)),Math.max(...l.y.map(Math.abs)))/1000));
  // Slice 56 moving contacts fit in 78.589 m. The field kit reaches
  // 107.847 m west, but only 74.866 m east, clear of the parked hazmat.
  const outside=d-reach>81&&(!fieldChange||d-reach>109||e-reach>76||Math.abs(n)-reach>78);
  return outside||d+reach<34&&u.c.v===0&&(!fieldChange||Math.hypot(e+26.65,n)>reach+3);
 });
}
export class Conversion{
 phase:Phase="baseball";
 tick=0;
 direction=0;
 revision=0;
 fault="";
 held="";
 proof?:Verdict;
 accept(v:Verdict){
  if(v?.key!==basis||v.limits?.length!==2||!v.limits.every(n=>n>0&&n<.02)||
     v.turns?.length!==4||!v.turns.every((t,i)=>t.stand===["standE","standW","standW","standE"][i]&&
        t.deg===[35,-35,35,-35][i]))return this.fail("Rail check refused");
  this.proof=v;
 }
 fail(why:string){this.direction=0;this.fault=why}
 // One integer progress coordinate disallows moving both carriages at once.
 // The approved sweeps set the endpoints. The display clock sets pacing only.
 private angle(i:number){
  const t=Math.max(0,Math.min(1,(this.tick-i*leg)/leg));
  if(!t)return 0;
  return (this.proof?.turns[i].deg??(i?-35:35))*t*t*(3-2*t);
 }
 get east(){return this.angle(0)}
 get west(){return this.angle(1)}
 get moving(){return this.direction!==0}
 get reverse(){return this.phase==="open"&&!this.moving}
 get label(){
  if(this.fault)return this.fault;
  if(!this.proof)return "Checking rails…";
  if(this.moving)return "Hold · "+(this.tick<leg?"E ":"W ")+Math.round(Math.abs(this.tick<leg?this.east:this.west))+"°";
  if(this.phase==="baseball")return "Open tracks";
  if(this.phase==="football")return "Lift field covers";
  return this.tick===end?"Lay football field":this.tick<leg?"Turn E":"Turn W";
 }
 get back(){return this.tick===0?"Restore baseball":this.tick>leg?"Return W":"Return E"}
 press(back:boolean,safe:boolean){
  if(this.moving){this.stop("Held");return}
  if(this.fault||!this.proof||back&&!this.reverse)return;
  if(!safe){this.held="Clear the track zone";return}
  this.held="";
  if(this.phase!=="open")this.phase="open";
  else if(back&&this.tick===0)this.phase="baseball";
  else if(!back&&this.tick===end)this.phase="football";
  else this.direction=back?-1:1;
  this.revision++;
 }
 stop(why:string){this.held=why;this.direction=0;this.revision++}
 advance(safe:boolean){
  if(!this.moving)return;
  if(!safe||this.fault||!this.proof){this.stop("Track hold");return}
  this.tick+=this.direction;
  if(this.tick%leg===0)this.direction=0;
  this.revision++;
 }
 save(){
  return this.phase==="baseball"?undefined:{v:1,key:basis,rig:kit.rigHash,phase:this.phase,tick:this.tick};
 }
 restore(raw:unknown){
  if(raw===undefined)return true;
  const a=raw as ReturnType<Conversion["save"]>;
  if(!a||a.v!==1||a.key!==basis||a.rig!==kit.rigHash||!Number.isSafeInteger(a.tick)||a.tick<0||a.tick>end||
    !(a.phase==="open"||a.phase==="football"&&a.tick===end)||this.fault)return false;
  this.tick=a.tick;this.phase=a.phase;this.stop(a.tick%leg?"Held":"");return true;
 }
 state(){return {phase:this.phase,tick:this.tick,direction:this.direction,east:this.east,west:this.west,
  revision:this.revision,held:this.held,error:this.fault,proof:this.proof}}
}
