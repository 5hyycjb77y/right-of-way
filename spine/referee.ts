import {checkSweptPath,type PathObstacle,type PathSegment,type Vehicle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {prefilterSweptObstacles} from "../spatial";
import {rayIntersectsAabb} from "../../../moves-answer/packages/bim-kernel/src/spatial-occlusion";
import {crewBoxes,posedVehicle} from "../mech/bodies";
import {transmittance,foamCommand} from "../world";
import {heldAtDoor} from "../mech/door";
import {worksSight} from "../works-drive";
import {forceDrop,recordWorksTrialStep} from "../mode-host";
import {laserReachMm} from "../balance";
import {portals} from "../mech/safety";
import {NO_GROUND} from "../mech/dig";
import {SURF_VERSION} from "../physics/surface";
import {stepYardSurface} from "../physics/yard-surface";
import {firstTouch,type ChairMove} from "../avatar/wheelchair";
import {moveWalkerCircle,WALK_CIRCLE_RULE} from "../avatar/walk-circle";
import type {CrewState,Match,Input,Mechanic,Point,Shot,Call} from "./contract";

const rad=Math.PI/180,clamp=(x:number,n=1)=>Math.max(-n,Math.min(x,n));
import {replayWitness} from "./witness";
export {replayWitness} from "./witness";
const stateNumber=(x:number)=>Math.round(x*1e6)/1e6;
const storedPoint=(p:Point):Point=>({x:stateNumber(p.x),y:stateNumber(p.y),z:stateNumber(p.z)});
export const stand=(c:CrewState)=>({x:c.pose.x,y:c.pose.y,headingDeg:c.pose.h});
import {handling,originalHandling} from "../shared-driving/pace";
export function nextRack(current:number,input:number,lockDeg:number,fraction:number,pace=handling){
 const lock=(lockDeg-pace.lockMargin)*(1-pace.speedFalloff*Math.abs(fraction));
 return current+clamp(clamp(input)*lock-current,pace.rackStep);
}
export function drive(m:Match,c:CrewState,input:Input,vehicle:Vehicle,obs:readonly PathObstacle[],yardBrake?:number,freePace=m.modeState?.mode==="free-drive"?handling:originalHandling){
 const trial=m.state.options?.map==="works"&&m.modeState?.mode==="certified-time-trial"&&!!m.modeState.state.runs[c.id];
 const travel=m.state.travel??={};delete travel[c.id];
 const p=c.pose,foot=c.def.type==="walker"||c.def.type==="chair",power=clamp(input.throttle);
 const maxSpeed=c.def.maxSpeed*(foot?1:freePace.speedScale),accel=c.def.accel*(foot?1:freePace.accelScale),brake=foot?1:freePace.brakeScale;
 const v=power*maxSpeed*(power<0?freePace.reverse:1);
 if(!foot&&m.state.options?.physics===SURF_VERSION)c.v=stepYardSurface(m.model,c,power);
 else if(yardBrake!==undefined){
  const braking=c.v*power<=0&&c.v!==0;
  const target=braking?0:v;
  c.v+=clamp(target-c.v,(braking?yardBrake*brake:accel)/60);
 }else c.v+=clamp(v-c.v,(c.v*power<=0?c.def.accel*freePace.brake*brake:accel)/60);
 if(m.tick<c.holdUntil){c.v=0;if(!trial)return}
 c.steer=nextRack(c.steer,input.steer,foot?freePace.lockMargin:vehicle.maxSteerDeg,yardBrake!==undefined?0:c.v/maxSpeed,freePace);
 const len=c.v/60;
 const still=m.tick<c.holdUntil||Math.abs(len)<.01&&(!foot||!input.steer);
 if(still&&!trial)return;
 const turn=foot?clamp(input.steer)*2.8:c.steer;
 // The game authors one path for both the sweep and the next door interval.
 // Store its commanded radius at the same resolution as a pose. The checker
 // sees this exact path, and its bounds and verdict are never rounded.
 const r=foot?240:stateNumber(vehicle.wheelbase/Math.tan(Math.abs(turn)*rad));
 const seg:PathSegment=still?{kind:"straight",length:0}:Math.abs(turn)<.001?{kind:"straight",length:len}:{kind:"arc",radius:r,side:turn>0?"left":"right",deg:foot?Math.abs(turn)*(power<0?-1:1):len/r/rad};
 const reach=400+Math.max(...vehicle.layers.flatMap(l=>l.x.flatMap(x=>l.y.map(y=>Math.hypot(x,y)))));
 if(c.def.type==="walker"&&m.state.options?.walkRule===WALK_CIRCLE_RULE&&!trial){
  const move:ChairMove=Math.abs(len)<.01?{kind:"spin",deg:turn}:
   seg.kind==="arc"?seg:{kind:"roll",length:len};
  const start=stand(c),z=vehicle.layers[0]!.z;
  const walk=moveWalkerCircle(start,move,{radius:c.def.track/2,z},obs,{margin:60,assist:true});
  if(walk.travelled<1||walk.assisted){
   const last=m.state.blocked[c.id];
   m.state.blocked[c.id]=m.tick;
   if(!walk.assisted){c.v=0;(m.state.recovery??={})[c.id]=power>0?-1:1}
   if(last===undefined||m.tick-last>=10||m.tick%90===0){
    const id=walk.touch?.obstacle??"geometry";
    m.log.push({tick:m.tick,crew:c.id,call:id.startsWith("d9-trench-rim-")?NO_GROUND:{
     basis:"game-rule",text:(walk.assisted?"Blocked ahead · ":walk.touch&&walk.touch.lower>=0?"60 mm buffer · ":"Blocked · ")+id+(walk.assisted?" · guided around":""),
     detail:{id,walkRule:WALK_CIRCLE_RULE,assisted:walk.assisted}}});
   }
   if(walk.travelled<1)return;
  }
  const next={...p,x:stateNumber(walk.end.x),y:stateNumber(walk.end.y),h:stateNumber(walk.end.headingDeg%360)};
  if(m.state.options?.map!=="works"&&(p.level==="dock"&&(Math.abs(next.x)>8750||next.y<2250||next.y>13750)||
   p.level==="mezzanine"&&(next.y>6750||Math.abs(next.x)>3750))){
   c.v=0;
   if(m.tick%45===0)m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:"Deck edge · use stairs"}});
   return;
  }
  // The legacy box conservatively covers the circular body on its actual
  // accepted route when the separate photo-eye model needs a swept path.
  if(portals.some(b=>Math.hypot(b.x-p.x,b.y-p.y)<reach+3200))travel[c.id]={vehicle,start:walk.start,segments:[walk.segment]};
  c.pose=next;c.v=stateNumber(c.v);c.steer=stateNumber(c.steer);return;
 }
 const start=stand(c),nearby=prefilterSweptObstacles(vehicle,start,[seg],obs,60);
 const result=checkSweptPath({vehicle,start,segments:[seg],obstacles:nearby});
 const reportTrial=()=>recordWorksTrialStep(m,{crew:c,tickEnd:m.tick+1,fromTick:m.tick,start,segments:[seg],vehicle,result,obstacles:nearby,receipt:m.state.mapSha+"/"+c.id+"/"+(m.tick+1)});
 const gap=result.clearance.reduce<any>((a,b)=>!a||b.lower<a.lower?b:a,null);
 if(result.state!=="clear"||gap?.lower<60){
  c.v=0;const last=m.state.blocked[c.id];m.state.blocked[c.id]=m.tick;
  (m.state.recovery??={})[c.id]=power>0?-1:1;
  if(last===undefined||m.tick-last>=10||m.tick%90===0){
   // Personalized chair crews name the first pair that loses clearance, not
   // the checker's later witnessed pose. Keep the original witness path for
   // legacy replays, whose call text is already part of their receipts.
   const personalizedChair=c.def.type==="chair"&&!!m.state.options?.crewLooks;
   const touch=personalizedChair&&result.state==="blocked"?firstTouch(vehicle,start,[seg],nearby):null;
   const pair=touch?.pairs.reduce<{layer:string;obstacle:string;lower:number}|null>((best,row)=>!best||row.lower<best.lower?row:best,null);
   const source=pair&&touch?{...pair,at:touch.at}:result.firstContact??gap??result.touchPossible[0];
   const witness=replayWitness(source),id=witness?.obstacle??"geometry";
   const named=personalizedChair&&witness?.layer?`${witness.layer} on ${id}`:id;
   const call:Call=result.state==="clear"?{basis:"game-rule",text:"60 mm buffer · "+named,detail:witness}:
   {basis:result.state==="blocked"?"certified":"game-rule",text:(result.state==="blocked"?"Blocked":"Not proven")+" · "+named,detail:{id,witness,state:result.state},ref:"bim-lint/src/geometry/swept-path.ts:1040"};
   m.log.push({tick:m.tick,crew:c.id,call:id.startsWith("d9-trench-rim-")?NO_GROUND:call});const held=heldAtDoor(result);if(held)m.log.push({tick:m.tick,crew:c.id,call:held});
  }
  if(trial)reportTrial();
  return;
 }
 const before={...p};
 if(portals.some(b=>Math.hypot(b.x-p.x,b.y-p.y)<reach+3200))travel[c.id]={vehicle,start:stand(c),segments:[seg]};
 const a=p.h*rad;
 if(seg.kind==="straight"){p.x+=len*Math.cos(a);p.y+=len*Math.sin(a)}
 else {const side=seg.side==="left"?1:-1,da=seg.deg*side*rad;
  // Chord form avoids subtracting two nearly identical trigonometric results.
  const chord=2*r*side*Math.sin(da/2);
  p.x+=chord*Math.cos(a+da/2);p.y+=chord*Math.sin(a+da/2);p.h=(p.h+da/rad)%360}
 // Only canonicalize the accepted game state, in millionths of mm or degrees.
 p.x=stateNumber(p.x);p.y=stateNumber(p.y);p.h=stateNumber(p.h);c.v=stateNumber(c.v);c.steer=stateNumber(c.steer);
 if(foot&&m.state.options?.map!=="works"&&(p.level==="dock"&&(Math.abs(p.x)>8750||p.y<2250||p.y>13750)||p.level==="mezzanine"&&(p.y>6750||Math.abs(p.x)>3750))){
  c.pose=before;c.v=0;delete travel[c.id];
  if(m.tick%45===0)m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:"Deck edge · use stairs"}});
 }
 if(trial)reportTrial();
}
function origin(c:CrewState):Point{
 const h=c.pose.h*rad;return {x:c.pose.x+Math.cos(h)*c.def.cabX,y:c.pose.y+Math.sin(h)*c.def.cabX,z:c.pose.z+c.def.cab};
}
function intersect(o:PathObstacle,a:Point,b:Point){
 if(o.kind!=="box")return false;
 const h=-(o.rotDeg??0)*rad,C=Math.cos(h),S=Math.sin(h),cx=(o.x[0]+o.x[1])/2,cy=(o.y[0]+o.y[1])/2;
 const x=a.x-cx,y=a.y-cy,dx=b.x-a.x,dy=b.y-a.y;
 return rayIntersectsAabb(...o.x,...o.y,...o.z,cx+C*x-S*y,cy+S*x+C*y,a.z,C*dx-S*dy,S*dx+C*dy,b.z-a.z);
}
// Separate unseeded scene and live posed machinery. Reading the seeded
// model directly would cast a second shadow at every original joint pose.
export function worksBeam(base:Match["model"]|(()=>Match["model"]),live:()=>readonly PathObstacle[]):Mechanic{
 return {id:"works-beam",sight(_m,{from,to}){
  const transmission=worksSight(typeof base==="function"?base():base,from,to);
  return {transmission:transmission&&live().some(o=>intersect(o,from,to))?0:transmission};
 }};
}
export function sight(m:Match,mechanics:Mechanic[],from:Point,to:Point,purpose:"laser"|"work-light"){
 let t=m.state.options?.map==="works"?1:transmittance(m.model,from,to);
 for(const mech of mechanics)t*=mech.sight?.(m,{from,to},purpose).transmission??1;
 return t;
}
export function shoot(m:Match,c:CrewState,i:Input,mechanics:Mechanic[]):Shot{
 const from=origin(c),yaw=(c.pose.h+(i.aimYaw??0))*rad,pitch=(i.aimPitch??0)*rad;
 const at=(d:number)=>({x:from.x+d*Math.cos(yaw)*Math.cos(pitch),y:from.y+d*Math.sin(yaw)*Math.cos(pitch),z:from.z+d*Math.sin(pitch)});
 let range=laserReachMm(c.def.type),hit:CrewState|undefined;
 const host=m.state.fleet?.riding[c.id]?.rig;
 for(const other of m.crews)if(other!==c&&(!host||m.state.fleet.driver[other.id]!==host))for(const o of crewBoxes(other)){
  if(!intersect(o,from,at(range)))continue;
  let lo=0,hi=range;while(hi-lo>.5){const d=(lo+hi)/2;if(intersect(o,from,at(d)))hi=d;else lo=d}
  range=hi;hit=other;
 }
 const transmission=sight(m,mechanics,from,at(range),"laser");
 if(transmission===0){
  let lo=0,hi=range;while(hi-lo>1){const d=(lo+hi)/2;if(sight(m,mechanics,from,at(d),"laser"))lo=d;else hi=d}
  range=lo;hit=undefined;
 }
 const seekers:string[]|undefined=m.modeState.mode==="yard-tag"?m.modeState.state.seekers:undefined;
 const targetOK=hit&&(seekers?seekers.includes(c.id)&&!seekers.includes(hit.id)&&!m.modeState.state.swap:
  m.modeState.mode!=="commissioning"&&hit.team!==c.team);
 const tagged=!!targetOK&&transmission>=.5;
 if(tagged){hit!.holdUntil=m.tick+180;hit!.v=0;if(hit!.carrying)forceDrop(m,hit!,"survey hold")}
 const shot={tick:m.tick,team:c.team,crew:c.id,from:storedPoint(from),to:storedPoint(at(range)),hit:hit?.id,tagged,transmission};
 m.log.push({tick:m.tick,crew:c.id,shot,call:{basis:"game-rule",text:tagged?"Survey hold · "+hit!.id:hit?"Beam intercepted · "+hit.id:"Survey pulse"}});
 m.state.shots.push(shot);return shot;
}
export function foam(m:Match,c:CrewState,i:Input,mechanics:Mechanic[]){
 if(c.def.type==="walker"||c.def.type==="chair"||m.state.foam.filter((x:any)=>x.crew===c.id).length>=3)return;
 const a=origin(c),h=(c.pose.h+(i.aimYaw??0))*rad,C=Math.cos(h),S=Math.sin(h);
 const x=a.x+8300*C,y=a.y+8300*S;
 if(Math.abs(x)>35500||y>17500||y< -29500||Math.abs(x)<11500&&y>0||Math.abs(x)>25500&&Math.abs(y)<6500||
  portals.some(p=>Math.abs(x-p.x)<5600&&Math.abs(y-p.y)<3800)||sight(m,mechanics,{...a,z:1000},{x,y,z:1000},"laser")<1)return;
 const id="foam-"+c.id+"-"+m.tick;
 const o:PathObstacle={kind:"box",id,x:[x-1800,x+1800],y:[y-60,y+60],z:[0,1800],rotDeg:h/rad+90};
 for(const other of m.crews){
  const r=checkSweptPath({vehicle:posedVehicle(other),start:stand(other),segments:[{kind:"straight",length:1}],obstacles:[o]});
  if(r.state!=="clear"||r.clearance.some(x=>x.lower<600))return;
 }
 return {command:foamCommand(id,{x:stateNumber(x+1800*S),y:stateNumber(y-1800*C)},{x:stateNumber(x-1800*S),y:stateNumber(y+1800*C)}),barrier:{id,x:stateNumber(x),y:stateNumber(y),crew:c.id,until:m.tick+1800}};
}
