import {wreck} from "./roof-crash";
import {nextRack} from "../spine/referee";
import {handling} from "../shared-driving/pace";
import type {Practice,Site,Frame} from "../machines/free";
import {createRoofRun,type RoofRunResult} from "./roof-run";
import {elevated} from "./site";
import type {SalvageDrive} from "./salvage-drive";

// Reserved westbound Solo run. Ground driving stays authoritative up to the toe
// and resumes at the receiving apron. Only the owned truck uses the 3D solver.
export function roofDrive(game:Practice,world:Site,shed:SalvageDrive){
 const sim=createRoofRun(),[truck,...rest]=game.units;
 let state:RoofRunResult|undefined,tick=0;
 let crash:ReturnType<typeof wreck>|undefined;
 let refusal="";
 // Easing off carries on past the toe at 268 m, or the tick that crosses it comes in too fast.
 const approach=(from=268000)=>{
  const {x,y,h}=truck.c.pose;
  return x>=from&&x<=336000&&Math.abs(y-96000)<4600&&Math.cos(h*Math.PI/180)<-.95;
 };
 const reserved=()=>rest.every(clearOf);
 const clearOf=(partner:Practice["units"][number])=>{
  const p=partner.c.pose;
  // Separating axes of each oriented body layer and the reserved strip, in mm.
  const a=p.h*Math.PI/180,u=Math.cos(a),v=Math.sin(a);
  if(!partner.c.def.layers.length||![p.x,p.y,a].every(Number.isFinite))return false;
  for(const {x,y} of partner.c.def.layers){
   const l=(x[0]+x[1])/2,w=(y[0]+y[1])/2,hx=(x[1]-x[0])/2,hy=(y[1]-y[0])/2;
   const dx=p.x-229500+l*u-w*v,dy=p.y-96000+l*v+w*u;
   const c=Math.abs(u),s=Math.abs(v);
   if(Math.abs(dx)<=42500+hx*c+hy*s&&Math.abs(dy)<=2600+hx*s+hy*c&&
      Math.abs(dx*u+dy*v)<=hx+42500*c+2600*s&&Math.abs(-dx*v+dy*u)<=hy+42500*s+2600*c)return false;
  }
  return !world.obstacles.some(b=>b.kind==="box"&&b.id!=="Launch lip"&&!b.id.startsWith("Salvage 0")&&
   b.x[0]<272000&&b.x[1]>187000&&b.y[0]<98600&&b.y[1]>93400);
 };
 return {
  get wrecked(){return !!crash},
  get occupied(){return !reserved()},
  get witness(){return state?.witness},
  get nearby(){return approach()||!!state?.ownsMotion||!!refusal},
  get active(){return !!state?.ownsMotion},
  get pose(){return state?.pose},
  get hint(){
   if(crash)return "Roof gave way · Restart jump";
   if(refusal)return refusal;
   if(!state?.ownsMotion)return truck.c.pose.x>268000?"W throttle · A/D steer · Aim west between the marks":"Line up east of the ramp · Restart jump";
   switch(state.pose.phase){
    case "held":return "Run held · Restart jump";
    case "roof":return state.pose.speedMps<.01?"Parked on the roof · W to roll off":"Roof landing · Hold S to stop";
    case "air":return "Airborne · Hold S to park on the roof";
    case "fall":return "Dropping to the apron";
    default:return "W for the roof · S to brake";
   }
  },
  step(frame:Frame){
   const c=truck.c,speed=c.v,was=!!state?.ownsMotion,cmd=frame[0];
   const rack=was&&(state?.pose.phase==="ramp"||state?.pose.phase==="roof")?nextRack(c.steer,cmd?.steer??0,c.def.maxSteerDeg,speed/(c.def.maxSpeed*handling.speedScale)):c.steer;
   if(was){
    // The other rig and world clock still use the regular practice loop.
    c.v=c.steer=0;game.step([{},...frame.slice(1)]);
   }else{
    // The ramp was drawn for 32 km/h. A quicker truck is eased down to it between the marks.
    const cap=()=>{if(truck.boost&&approach(267000))c.v=Math.min(c.v,Math.hypot(8960,155*Math.sqrt(Math.max(0,c.pose.x-270000))))};
    cap();
    const {x,y}=c.pose;
    game.step(frame);
    const v=c.v;cap();
    // The jump checks speed against ground covered, so easing off also takes back the extra bit of ground.
    if(c.v<v){const k=c.v/v;c.pose.x=x+(c.pose.x-x)*k;c.pose.y=y+(c.pose.y-y)*k}
   }
   const p=c.pose,x=p.x/1000,y=p.y/1000;
   const mask=shed.bays.reduce((m,b)=>b.start<0&&!b.removed?m|(1<<b.id):m,0);
   tick++;
   state=crash?crash(tick):sim.step({tick,curvature:was?1000*Math.tan(rack*Math.PI/180)/c.def.wheelbase:0,ground:{tick,east:x,north:y,up:0,heading:p.h*Math.PI/180,
    pitch:0,roll:0,speedMps:c.v/1000,phase:"ground"},// Past the braking point, roll off rather than freezing on one axle.
    brake:(state?.pose.phase==="ramp"||state?.pose.phase==="roof"&&x>218.55+speed**2/1e7)&&(cmd?.throttle??0)<0,drive:(cmd?.throttle??0)>0,
    roofMask:mask,paused:false,minimumEntryMps:2,requireIntact:true,occupied:(was||Math.abs(x-268)<1)&&!reserved()});
   if(!crash&&state.pose.phase==="held"&&state.contactBay!==null&&/^roof:(bay-\d+|side-strike)$/.test(state.witness?.feature??"")&&reserved()&&shed.roofHit(state.contactBay,0))crash=wreck(state,shed);
   if(was||state.ownsMotion||x>268||x<236||Math.abs(y-96)>3)refusal="";
   else if(state.witness)refusal=state.witness.feature==="ramp:too-slow"?"More speed · Get a running start":
    state.witness.feature==="ramp:toe-occupied"?"Landing strip occupied · Clear the run":
    state.witness.feature==="roof:incomplete"?"Roof incomplete · Reset the yard":"Missed entry · Line up west between the marks";
   if(!was&&!state.ownsMotion)return;
   const q=state.pose;
   if(was)truck.metres+=Math.hypot(q.east-x,q.north-y);
   p.x=q.east*1000;p.y=q.north*1000;p.h=q.heading*180/Math.PI;
   c.v=q.speedMps*1000;if(was)c.steer=rack;
   if(state.ownsMotion)elevated.set(truck,q);else elevated.delete(truck);
  }
 };
}
