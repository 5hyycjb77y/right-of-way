import {checkSweptPath,type PathObstacle,type VehicleLayer} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {courseObstacles} from "../works-drive";
import {worksSite} from "../works-site";
import {prefilterSweptObstacles} from "../spatial";
import {drive,stand} from "../spine/referee";
import {crewBoxes,posedVehicle} from "../mech/bodies";
import {digest} from "../spine/history";
import type {CrewState,Match} from "../spine/contract";
import {tuning} from "./spec";
import {isResponseRig,type FreeRig} from "./free-fleet";
import {X,Y,stowedRig,chassis} from "./chassis";
import {pickup} from "./pickup";
import {vehicle,type Joints,tools,labels,isDoor,bays} from "./rig";
import {requireLink} from "./links";
import {yardTools,yardLayers,mastTop,toolName} from "./yard-tools";
import {boosted,wheel,type Boost} from "./boost";

export {origin,X,Y} from "./chassis";
export function solid(id:string,x:number,y:number,w:number,d:number,h:number,bottom=0):PathObstacle{
  return {kind:"box",id,x:[X(x-w/2),X(x+w/2)],y:[Y(y-d/2),Y(y+d/2)],z:[bottom*1000,h*1000]};
}
// Local practice gates. Ranked apertures are too small even for a nested mast.
export const low=[solid("Low Bay",18,7,.45,7,4.65,4.2),...[-1,1].map(s=>solid("Bay leg "+s,18,7+s*3.3,.45,.4,4.2))];
export const gunBay=[solid("Gun Bay",18,0,.45,5.6,3.75,3.3),...[-1,1].map(s=>solid("Gun leg "+s,18,s*2.65,.45,.3,3.3))];
export const needle=[-1,1].map(s=>solid("Needle "+s,18,-7+s*1.975,5,.45,3.6));
export const backdrop=[solid("Workshop",-19,-12,12,24,8),solid("Store",1,34,38,8,7),solid("Dispatch",29,12,11,25,11)];
export const fixtures:PathObstacle[]=[...backdrop,...gunBay,...low,...needle,solid("First aid",-9.5,4,4,7,3.7),
  ...[-1,1].map(s=>solid("Bollard "+s,-6.4,4+s*2.35,.23,.23,1.35))];
export const lightPoles=[[-19,11],[29,-15],[27,12],[-12,-20],[9,31]];
// Decorative fronts, door guards and pole heads extend beyond the main shells.
const trim=[solid("Workshop guards",-12.86,-12,.30,24,8.13),solid("Store guards",1,29.86,38,.30,7.13),
  solid("Dispatch guards",23.36,12,.30,25,11.13),solid("Front step",-7.42,4,.16,7,3.7),
  ...lightPoles.flatMap(([x,y],i)=>[solid("Pole "+i,x,y,.16,.16,14.8),solid("Floodlight "+i,x,y,3.2,.38,14.8,14.17)])];
export function testGate(def:CrewState["def"],gate:PathObstacle[]){
  const start={x:X(4),y:Y(gate===low?7:gate===gunBay?0:-7),headingDeg:0};
  return checkSweptPath({vehicle:def,start,segments:[{kind:"straight",length:23000}],obstacles:gate}).state;
}
export type Command={throttle?:number;steer?:number;use?:string[];set?:number};
export type Unit={t:FreeRig;c:CrewState;q:Joints;targets:Joints;metres:number;notice:string;until:number;boost?:Boost};
export type Frame=Command[];
export const practiceTools=(t:FreeRig):readonly string[]=>t==="pickup"?[]:isResponseRig(t)?tools[t]:yardTools[t];
export function createUnit(t:FreeRig,i:number):Unit{
  if(isResponseRig(t))for(const k of [...tools[t],"steerL","steerR"])requireLink(t,k);
  const c=chassis(t==="pickup"?pickup:isResponseRig(t)?vehicle(t,{}):stowedRig(t),i);
  return {t,c,q:{},targets:{},metres:0,notice:"",until:0};
}
function range(a:readonly number[],b:readonly number[],gap:number){
  return [Math.min(a[0],b[0])-gap,Math.max(a[1],b[1])+gap] as const;
}
// Only one DOF advances per check. Enclose the entire interval, including
// between ticks. A moving corner travels at most radius × angle. 9 m per
// unit stroke covers the 1.2 m × 270° rear leaf, tilt, four-bars, carriage,
// both ends of each telescoping ram and the nozzle. Slides and winding are
// monotone in every component. The longer mast also has monotone extrema.
export function sweepJoint(u:Unit,id:string,next:number,obstacles:readonly PathObstacle[]){
  if(!isResponseRig(u.t))return sweepYard(u,id,next,obstacles);
  const before=u.c.def,after=vehicle(u.t,{...u.q,[id]:next});
  const linear=/^(mast|lamp|shutter|slide)/.test(id);
  const gap=linear?0:Math.ceil(9000*Math.abs(next-(u.q[id]||0))/2)+2;
  const layers:VehicleLayer[]=[];
  for(const [i,b] of after.layers.entries()){
    const a=before.layers[i];
    if(a.id!==b.id)throw Error("Changed layer order");
    if(affected(id,a.id))layers.push({id:a.id,x:range(a.x,b.x,gap),y:range(a.y,b.y,gap),z:range(a.z,b.z,gap)});
  }
  if(!layers.length)throw Error("Unbound control "+id);
  const v={...before,layers},start=stand(u.c),segments=[{kind:"straight" as const,length:0}];
  const near=prefilterSweptObstacles(v,start,segments,obstacles,60);
  const result=checkSweptPath({vehicle:v,start,segments,obstacles:near});
  const clash=result.clearance.find(a=>a.lower<60);
  return {after,layers,state:result.state,ok:result.state==="clear"&&!clash,obstacle:result.firstContact?.obstacle??clash?.obstacle??result.touchPossible[0]?.obstacle};
}
/** A boom or a set of wings on its way out needs the room of both ends of the move. Everything else moves inside the outline. */
function sweepYard(u:Unit,id:string,next:number,obstacles:readonly PathObstacle[]){
  if(isResponseRig(u.t)||u.t==="pickup")throw Error("Not a yard rig");
  const q={...u.q,[id]:next},c=u.c,layers=yardLayers(u.t,q,createUnit(u.t,0).c.def.layers);
  const after=layers===c.def.layers?c.def:{...c.def,layers};
  if(id!=="lift"&&id!=="wide"||next<=(u.q[id]||0))return {after,layers,state:"clear" as const,ok:true,obstacle:undefined};
  const v=posedVehicle({...c,def:after},mastTop(c,q)),start=stand(c),segments=[{kind:"straight" as const,length:0}];
  const result=checkSweptPath({vehicle:v,start,segments,obstacles:prefilterSweptObstacles(v,start,segments,obstacles,60)});
  return {after,layers:v.layers,state:result.state,ok:result.state==="clear",obstacle:result.firstContact?.obstacle??result.touchPossible[0]?.obstacle};
}
function affected(k:string,id:string){
  if(k===id)return true;
  if(k.startsWith("shutter"))return id===k.replace("shutter","coil")||id===k.replace("shutter","pull");
  if(k==="tilt")return /^(cab|mirror|ram|front|back)/.test(id);
  if(k==="entry")return id==="strut";
  if(k==="cot")return /^(loader|link)/.test(id);
  if(k==="ladder")return /^(arm|follow|jack)/.test(id);
  if(k==="elevation"||k==="depress"||k==="slew")return id==="turret"||id==="nozzle";
  return k==="mast"&&(id==="camera"||id.startsWith("mast"))||k==="lamp"&&id==="post";
}
const moving=(u:Unit,id:string)=>!!(u.q[id]||u.targets[id]);
function driveBlocker(u:Unit){
  return Object.keys(u.targets)[0]??practiceTools(u.t).find(k=>(isDoor(k)||["cot","tilt","mast","lamp"].includes(k))&&moving(u,k));
}
export function locked(u:Unit){return driveBlocker(u)!==undefined}
export function stowPrompt(u:Unit){
  const part=driveBlocker(u);
  if(!part)return "";
  const name=isResponseRig(u.t)?labels[part]+(isDoor(part)&&part!=="entry"?" door":""):toolName(u.t,part);
  return name+" · Stow all to drive";
}
// Preserve obstacle IDs in simulation and replay logs.
export function displayNotice(notice:string){
  return notice.replace(/\b(Bay leg|Gun leg|Needle|Bollard) (-?1)\b/g,(_,id,side)=>
    ({"Bay leg":"Low Bay post","Gun leg":"Gun Bay post","Needle":"Needle barrier","Bollard":"Bollard"} as Record<string,string>)[id]+(side==="1"?" (north)":" (south)"));
}
function request(u:Unit,k:string,set:number|undefined){
  if(!practiceTools(u.t).includes(k))throw Error("Unknown tool");
  if(u.c.v)return "Stop to operate";
  const value=u.q[k]||0;
  if(k==="cot"&&(!["doorR","doorL"].every(id=>u.q[id]>=1/3&&u.targets[id]===undefined)))return "Open both rear doors first";
  if(k.startsWith("door")&&moving(u,"cot"))return "Stow the cot first";
  if(k==="tilt"&&tools.pumper.some(id=>isDoor(id)&&moving(u,id)))return "Shut all cab doors first";
  if(isDoor(k)&&moving(u,"tilt"))return "Lower the cab first";
  if(k==="depress"&&moving(u,"elevation")||k==="elevation"&&moving(u,"depress"))return "Level the gun first";
  if(isResponseRig(u.t))requireLink(u.t,k);
  const target=u.targets[k]??value;
  const next=set??(k.startsWith("door")&&isResponseRig(u.t)?(target===0?1/3:target===1/3?1:0):
    k==="slew"?(target>=1?0:Math.min(1,target+.25)):target>0?0:1);
  if(!Number.isFinite(next)||next<0||next>1)throw Error("Invalid joint target");
  u.targets[k]=next;
}
function duration(k:string){
  return k==="lift"?240:k==="wide"?120:k==="spin"||k==="fan"||k==="drum"?1:k.startsWith("door")?90:k==="slew"?200:k==="cot"||k==="tilt"?90:k==="ladder"?100:k==="mast"?180:60;
}
export function advance(u:Unit,command:Command,obstacles:readonly PathObstacle[],tick:number){
  function say(s:string){u.notice=s;u.until=tick+100}
  for(const id of command.use??[]){
    const refusal=request(u,id,command.set);
    if(refusal)say(refusal);
  }
  for(const [id,target] of Object.entries(u.targets)){
    const old=u.q[id]||0;
    let next=old+Math.sign(target-old)/duration(id);
    if(Math.abs(target-old)<=1/duration(id)+1e-10)next=target;
    const r=sweepJoint(u,id,next,obstacles);
    if(!r.ok){
      say(toolName(u.t,id)+" held · "+(r.obstacle??r.state));delete u.targets[id];continue;
    }
    u.c.def=boosted(r.after,u.boost);u.q[id]=next;
    if(id==="lift")u.c.mast=mastTop(u.c,u.q);
    if(next===target){
      delete u.targets[id];
      say(toolName(u.t,id)+" · "+(id.startsWith("door")&&next===1/3?"90° check":next?"deployed":"stowed"));
    }
  }
}
export function site(){
  const {base}=worksSite();
  return {base,obstacles:[...courseObstacles(base),...fixtures,...trim]};
}
export type Site=ReturnType<typeof site> & { surface?: {reason?:string;secured?(u:Unit):boolean;begin(units:Unit[]):void; accept(u:Unit,from:Unit["c"]["pose"]):boolean};
  /** Doors that move by themselves. They go first each tick, then the trucks drive against where they are now. */
  doors?: import("../station9/doorkeeper").Doorkeeper };
import {handling,originalHandling,profile} from "../shared-driving/pace";
/** boost is only for the big map. Without it every rig keeps the speed it was recorded at. */
export function practice(types:FreeRig[],world:Site,pace:typeof profile=profile,boost?:Partial<Record<FreeRig,Boost>>){
  // Only legacy replays can opt out of the active build's handling.
  if(pace!=="legacy"&&pace!==profile)throw Error("Run requires a different handling profile");
  const calibration=pace==="legacy"?originalHandling:handling;
  const units=types.map((t,i)=>{
    const u=createUnit(t,i),b=boost?.[t];
    if(b){u.boost=b;u.c.def=boosted(u.c.def,b)}
    return u;
  });
  // Two rigs take turns to go first. More of them start one further along each tick.
  const near=(a:Unit,b:Unit)=>units.length<3||Math.hypot(a.c.pose.x-b.c.pose.x,a.c.pose.y-b.c.pose.y)<60000;
  const match:Match={state:{options:{map:"works"},blocked:{}},modeState:{mode:"free-drive"},tick:0,crews:units.map(u=>u.c),
    seed:1,model:world.base,log:[],mech:new Map(),scores:[],rng:1,seq:0,workerResults:[],replay:false,last:{},inputs:[],hashes:[]};
  function step(frame:Frame){
    world.surface?.begin(units);
    world.doors?.begin(units,frame);
    for(let n=0;n<units.length;n++){
      const i=(n+match.tick)%units.length;
      const u=units[i],cmd=frame[i]??{},c=u.c;
      if(world.surface?.secured?.(u)){c.v=0;c.steer=0;continue}
      if(units.length>2&&!cmd.use?.length&&!cmd.steer&&!cmd.throttle&&!c.steer&&!c.v&&!Object.keys(u.targets).length)continue;
      const obstacles=[...world.obstacles,...world.doors?.solids(u)??[],...units.flatMap(o=>o!==u&&near(o,u)?crewBoxes(o.c):[])];
      advance(u,cmd,obstacles,match.tick);
      if(locked(u)){
        c.v=0;
        if(cmd.throttle){u.notice=stowPrompt(u);u.until=match.tick+60}
        continue;
      }
      if(!cmd.steer&&!cmd.throttle&&!c.steer&&!c.v)continue;
      const count=match.log.length,from=world.surface?{...c.pose}:null;
      drive(match,c,{throttle:cmd.throttle??0,steer:(cmd.steer??0)*(u.boost?wheel(c,u.boost):1),buttons:0},c.def.mast?posedVehicle(c):c.def,obstacles,isResponseRig(u.t)?1000*(u.boost?.stop?u.boost.stop*(cmd.throttle?1:.4):tuning[u.t][2][0]):undefined,calibration);
      if(from&&!world.surface!.accept(u,from)){
        c.pose=from;c.v=0;
        if(match.state.travel)delete match.state.travel[c.id];
        u.notice=world.surface?.reason||"No support · back up or realign";u.until=match.tick+45;
      }
      if(count<match.log.length){u.notice=match.log.at(-1)?.call?.text??"Held";u.until=match.tick+75}
      u.metres+=c.v/60000;
    }
    match.tick++;
  }
  const hash=()=>digest({tick:match.tick,blocked:match.state.blocked,units:units.map(({c,q,targets,metres})=>({type:c.def.type,pose:c.pose,v:c.v,steer:c.steer,q,targets,metres})),log:match.log});
  return {units,match,step,hash};
}
export type Practice=ReturnType<typeof practice>;
// 20 s at 60 Hz. Bot commands enter exactly the same driver as the keyboard.
export function bot(t:FreeRig,time:number,i:number):Command{
  if(!isResponseRig(t))return time>=120&&time<600?{throttle:.55,steer:i?-.35:.35}:{};
  if(t==="ambulance"){
    if(time<109)return {throttle:-.7};
    if(time===158||time===199||time===468)return {use:["doorL","doorR"]};
    if(time===265||time===366)return {use:["cot"]};
    if(time===603||time===706)return {use:["entry"]};
    if(time>=840&&time<1160)return {throttle:.85,steer:i?-1:1};
  }else if(t==="pumper"){
    if(time===407||time===739)return {use:bays.map(k=>"shutter"+k)};
    if(time===465||time===728)return {use:["ladder"]};
    if(time===565||time===715)return {use:["tilt"]};
    if(time===463||time===680)return {use:["elevation","slew"],set:time===463?1:0};
    if(time>=885&&time<1160)return {throttle:.92,steer:i?-1:1};
  }else{
    if(time===6||time===364)return {use:["mast","lamp"]};
    if(time===210||time===500)return {use:["slideA","slideB","slideL"]};
    if(time>=620&&time<1120)return {throttle:.8,steer:i?-.7:.7};
  }
  return {};
}
export const botFrame=(types:FreeRig[],tick:number)=>types.map((t,i)=>bot(t,tick,i));
