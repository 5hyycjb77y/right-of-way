import {impactSlot} from "./xl-impact";
import {WorldCues,type WorldAudio} from "./xl-world";
import {bank,lines,type FX,type Line} from "./xl-bank";
import doors from "../station9/doors.json";
import type {FreeRig} from "../machines/free-fleet";
import type {Call} from "../spine/contract";

export type Point={x:number;y:number;z:number;gain?:number};
export type Frame=Point&{
 world?:WorldAudio;ride?:FreeRig;speed:number;q?:Record<string,number>;climb?:string;chair?:boolean;radio?:boolean;station?:string;
 rain?:boolean;night?:boolean;touch?:boolean;gravel?:boolean;doors?:readonly {q:number;held:string|null}[];
 ferry?:number;earth?:number;bed?:number;siren?:boolean;pump?:boolean
};
type Output={
 fx:(name:FX,p:Point,gain:number)=>void;
 loops:(sources:Map<FX,Point>)=>void;
 speak:(id:Line,warning:boolean)=>void;
};
const parts:Record<FreeRig,Record<string,FX>>={
 pickup:{},
 ambulance:{doorL:"ambulance-door",doorR:"ambulance-door",entry:"ambulance-door",cot:"ambulance-cot"},
 pumper:{frontL:"cab-door",frontR:"cab-door",backL:"cab-door",backR:"cab-door",ladder:"pumper-ladder",tilt:"hydraulics",slew:"hydraulics",elevation:"hydraulics",depress:"hydraulics"},
 hazmat:{mast:"hazmat-mast",slideL:"hazmat-slide",slideA:"hazmat-slide",slideB:"hazmat-slide"},
 flatbed:{stake:"flatbed-stake",load:"flatbed-lift"},
 tender:{doorL:"tender-door",doorR:"tender-door",roofYaw:"tender-slew",roofAim:"tender-slew",bumperYaw:"tender-slew",bumperAim:"tender-slew"},
 broom:{spin:"broom-brush",fan:"broom-fan",lift:"hydraulics",wide:"hydraulics",yaw:"hydraulics"},
 reach:{lift:"reach-boom",extend:"reach-boom",slew:"reach-spreader",wide:"reach-spreader",lock:"reach-lock"},
 telehandler:{lift:"telehandler-extend",extend:"telehandler-extend",tilt:"telehandler-fork",wide:"telehandler-fork",level:"hydraulics"},
 mixer:{drum:"mixer-drum",swing:"mixer-chute",fold:"mixer-chute"}
};
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const attenuation=(m:number)=>1/(1+(m/14)**2);

/** No guess from the display wording. Only a swept-path detail may carry a verdict. */
export function warningFor(c:Call):Line|undefined{
 const d=c.detail as {state?:string}|undefined;
 if(c.ref==="bim-lint/src/geometry/swept-path.ts:1040"){
  if(d?.state==="blocked"&&c.basis==="certified")return "spotter.call.drive-blocked.engineer.02";
  if(d?.state==="not-proven"&&c.basis==="game-rule")return "spotter.call.drive-not-proven.engineer.01";
 }
 if(c.text.startsWith("60 mm buffer · "))return "spotter.advisory.proximity.both.01";
}

/** Model seconds come from the audio clock, including the five-minute silence after a line. */
export class Stage{
 private environment=new WorldCues();
 private biting=false;private dumping=false;
 private prior?:Frame;
 private priorParts=new Set<FX>();
 private said=new Map<Line,number>();
 private until=0;private urgent=false;private stepAt=0;
 private once=new Set<Line>();
 constructor(private out:Output){}
 reset(resume=false){this.environment.reset();this.until=0;this.urgent=false;this.biting=this.dumping=false;if(!resume)this.prior=undefined;this.priorParts.clear();this.out.loops(new Map())}
 say(id:Line,t:number,warning=false){
  if(t<(this.said.get(id)??-Infinity)+300||t<this.until&&(!warning||this.urgent))return false;
  this.said.set(id,t);this.until=t+lines[id][1]+.25;this.urgent=warning;
  this.out.speak(id,warning);return true;
 }
 call(c:Call,t:number){const line=warningFor(c);if(line)this.say(line,t,true)}
 hit(target:string,p:Point,speed:number){
  this.out.fx(impactSlot(target),p,Math.min(1,Math.abs(speed)/7));
 }
 frame(f:Frame,t:number){
  const old=this.prior,loop=new Map<FX,Point>(),moving=new Set<FX>();
  const shot=(id:FX,p:Point=f)=>this.out.fx(id,p,1);
  const tip=(id:Line)=>{if(!this.once.has(id)&&this.say(id,t))this.once.add(id)};
  if(f.ride){
   const speed=Math.abs(f.speed);
   if(old?.ride!==f.ride){if(old)shot("cab-door");shot("engine-start")}
   loop.set(speed<.3?"engine-idle":f.ride==="telehandler"?"engine-small":"engine-pull",f);
   if(f.speed<-.15){
    loop.set("reverse-beep",f);
    if(old?.ride!==f.ride||old.speed>=-.15){
     for(const id of ["spotter.advisory.reversing.both.01","spotter.advisory.reversing.both.02","spotter.advisory.reversing.both.03"] as const)
      if(this.say(id,t,true))break;
    }
   }
   if(speed>1&&(f.rain||f.gravel))loop.set(f.rain?"tyres-wet":"tyres-gravel",f);
   if(f.ride==="ambulance"&&f.siren)loop.set("ambulance-siren",f);
   if(f.ride==="pumper"&&f.pump)loop.set("pumper-pump",f);
   const same=old?.ride===f.ride;
   if(same&&Math.abs(old.speed)>.3&&speed<=.3)shot("air-brake");
   for(const [key,value] of Object.entries(f.q??{})){
    // yard-rig drives continuous rotations from these three switches. Other
    // joints sound only while the referee actually advances their position.
    const spins=key==="spin"||key==="drum"||key==="fan";
    if(spins?!value:!same||(old.q?.[key]??0)===value)continue;
    const id=parts[f.ride][key]??(f.ride==="pumper"&&key.startsWith("shutter")?"pumper-shutter":undefined);
    if(!id||moving.has(id))continue;
    moving.add(id);
    if(!bank[id][0])loop.set(id,f);else if(!this.priorParts.has(id))shot(id);
   }
   if(same&&this.priorParts.has("hydraulics")&&!moving.has("hydraulics"))shot("hydraulics-stop");
  }else{
   if(old?.ride)shot("cab-door");
   if(f.climb==="wing"){loop.set("glide-wind",f);if(old?.climb!=="wing")shot("glide-open")}
   if(old?.climb==="wing"&&f.climb==="ground")shot("land-soft");
   if(f.chair&&f.speed>.1)loop.set("chair-roll",f);
   if(f.z>35&&f.climb==="deck")loop.set("crane-top",f);
   if(f.climb==="hoist"&&old?.z!==f.z)loop.set("hoist-run",f);
   if(f.climb==="ladder"&&old?.z!==f.z&&t>=this.stepAt){shot("ladder-step");this.stepAt=t+.28}
  }
  if(old){
   if(f.ferry!==undefined&&old.ferry!==undefined&&f.ferry!==old.ferry){
    const p={x:500,y:-580-f.ferry,z:0};
    if(distance(f,p)<90){
     loop.set("ferry-engine",p);
     if(!old.ferry||old.ferry===171)shot("ferry-horn",p);
    }
   }
   if((f.earth??0)>(old.earth??0)&&!this.biting)shot("dig-bite");
   if((f.bed??0)>(old.bed??0)&&!this.dumping)shot("dig-dump");
   this.biting=(f.earth??0)>(old.earth??0);this.dumping=(f.bed??0)>(old.bed??0);
   f.doors?.forEach((door,i)=>{
    const prev=old.doors?.[i],d=doors[i];if(!prev||!d)return;
    const p={x:d.x,y:d.y,z:1};
    if(distance(f,p)>32)return;
    if(door.held&&!prev.held)this.say("spotter.call.door-stopped.both.01",t,true);
    if(door.q!==prev.q){
     if(door.q===0||door.q===1)shot("roll-door-stop",p);
     else if(!loop.has("roll-door")||distance(f,p)<distance(f,loop.get("roll-door")!))loop.set("roll-door",p);
    }
   });
  }
  if(f.radio&&(!old?.radio||old.station!==f.station)){
   if(f.station==="site-radio")this.say("dj.radio.station-id.site-radio.engineer.01",t);
   if(f.station==="chump-fm")this.say("dj.radio.station-id.chump-fm.chump.01",t);
  }
  if(f.radio)tip("narrator.tutorial.radio.both.01");
  if(!f.ride&&!f.touch&&f.climb==="ground"){
   tip("narrator.tutorial.look.both.01");tip("narrator.tutorial.board.both.01")
  }
  if(f.ride==="telehandler"||f.ride==="hazmat")tip("narrator.tutorial.park.both.01");
  if(!this.environment.tick(f,loop,shot)&&f.rain)loop.set("rain-light",f);
  loop.set(f.y< -500?"shore":f.night?"yard-night":"yard-day",f);
  this.prior={...f,q:{...f.q},doors:f.doors?.map(({q,held})=>({q,held}))};
  this.priorParts=moving;this.out.loops(loop);
 }
}
