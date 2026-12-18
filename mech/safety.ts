import {partDefinition,type Command} from "../../../moves-answer/packages/bim-kernel/src/index";
import {rayIntersectsAabb} from "../../../moves-answer/packages/bim-kernel/src/spatial-occlusion";
import {chainMoveScene} from "../../../moves-answer/packages/bim-lint/src/moves";
import {obstacleFromBody} from "./bridge";
import {Button,type Match,type Mechanic,type CrewState,type LogEntry} from "../spine/contract";
import {fourLeafBay,bayMeshes} from "./bay";
import {bayDoor,doorBlocksBeam,posedDoorLeaves,staticEnvelope,type DoorRig} from "./door";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {crewBoxes} from "./bodies";

export const portals=[-16000,16000].flatMap(x=>[8000,-6000].map(y=>({id:"bay-"+(x<0?"w":"e")+"-"+(y<0?"south":"north"),x,y})));
// Crossdock's folding bays admit the sourced 4.2 m working brush.
// Keep trim, eyes, jambs and switches aligned when the leaf changes.
export const BAY_LEAF_MM=1300;
export const BAY_TRIM_HALF_MM=2*BAY_LEAF_MM+77;
export const BAY_EYE_X_MM=BAY_TRIM_HALF_MM;
export const BAY_SWITCH_X_MM=BAY_TRIM_HALF_MM+49;
const build=(p:typeof portals[number])=>fourLeafBay({id:p.id,levelId:"yard",originMm:[p.x,p.y],leafMm:BAY_LEAF_MM});
export function bayCommands():Command[]{
 return portals.flatMap(p=>{
  const commands=build(p).commands;
  const id=p.id+"-switch";
  commands.push({type:"place_part",partId:id,typeId:id+"-type",mark:id,position:{x:p.x+BAY_SWITCH_X_MM,y:p.y-80},offsetMm:1400,levelId:"yard",
   partType:partDefinition("Bay switch",{typeName:id,category:"generic",typeParams:[],typeValues:{},instanceParams:[],connectors:[],
    geometry:[{kind:"box",center:[0,0,0],size:[32,35,80]}],symbol:[{kind:"rect",center:[0,0],size:[32,35]}],
    positions:[{id:"open",name:"Request open",role:"open",envelopes:[]},{id:"closed",name:"Request close",role:"closed",envelopes:[]}],
    tagFields:["mark"],source:{kind:"builtin",libraryVersion:"row-v2"}})});
  for(const offset of [-1450,0,1450])for(const z of [150,1200])for(const side of [-1,1]){
   const id=p.id+"-eye-"+offset+"-"+z+"-"+side;
   commands.push({type:"place_part",partId:id,typeId:id+"-type",mark:id,position:{x:p.x+side*BAY_EYE_X_MM,y:p.y+offset},offsetMm:z,levelId:"yard",
    partType:partDefinition("Photo-eye",{typeName:id,category:"generic",typeParams:[],typeValues:{},instanceParams:[],connectors:[],
     geometry:[{kind:"box",center:[0,0,0],size:[24,24,24]}],symbol:[{kind:"rect",center:[0,0],size:[24,24]}],tagFields:["mark"],source:{kind:"builtin",libraryVersion:"row-v2"}})});
  }
  return commands;
 });
}
export function initDoors(m:Match){
 if(m.state.doors)return;
 m.state.shut=Object.fromEntries(chainMoveScene(m.model,{partId:""},[],[]).obstacleBodies.filter(([id])=>id.startsWith("bay-")&&id.endsWith("-leaf")).map(([id,b])=>{
  const part=m.model.elements[id];
  if(part?.kind!=="part")throw Error("Missing bay leaf "+id);
  // The authored box axis is already in degrees. Inverting its world corners
  // with atan2 introduces a runtime-specific last bit into the trap proof key.
  const boxes=obstacleFromBody("door:"+id,b).map(o=>{
   if(o.kind!=="box"||o.rotDeg===undefined||o.grade!=="exact")return o;
   const rotDeg=part.rotationDeg??0;
   if(Math.abs(rotDeg-o.rotDeg)>1e-8)throw Error("Unexpected closed leaf axis "+id);
   return {...o,rotDeg};
  });
  return [id,boxes];
 }));
 m.state.doors=Object.fromEntries(portals.map(p=>[p.id,{target:0,powered:true,crank:-1,reversing:false,halves:build(p).rigs.map(r=>({angle:0,pose:r.pose,lastEnvelope:staticEnvelope(r)}))}]));
}
function beamBreak(m:Match,p:typeof portals[number]){
 const spans:PathObstacle[]=[];
 for(const offset of [-1450,0,1450])for(const z of [150,1200]){
  const a=m.model.elements[p.id+"-eye-"+offset+"-"+z+"--1"],b=m.model.elements[p.id+"-eye-"+offset+"-"+z+"-1"];
  if(a?.kind!=="part"||b?.kind!=="part")return {why:"sensor fault"};
  if(a.position.y!==b.position.y||a.offsetMm!==b.offsetMm||a.position.x>=b.position.x)return {why:"sensor alignment"};
  // Sweep the optical band across the 24 mm receiver face. Centre-line hits also have a ray witness.
  spans.push({kind:"box",id:a.id,x:[a.position.x,b.position.x],y:[a.position.y-12,a.position.y+12],z:[a.offsetMm-12,a.offsetMm+12]});
  for(const c of m.crews)for(const o of crewBoxes(c)){
   if(o.kind!=="box")continue;
   const cx=(o.x[0]+o.x[1])/2,cy=(o.y[0]+o.y[1])/2,h=-(o.rotDeg??0)*Math.PI/180,C=Math.cos(h),S=Math.sin(h);
   const x=a.position.x-cx,y=a.position.y-cy,w=b.position.x-a.position.x;
   if(rayIntersectsAabb(...o.x,...o.y,...o.z,cx+x*C-y*S,cy+x*S+y*C,a.offsetMm,w*C,w*S,0))return {why:c.id,crew:c.id,ref:"bim-kernel/src/spatial-occlusion.ts:235"};
  }
 }
 for(const c of m.crews){
  const path=m.state.travel?.[c.id];if(!path)continue;
  const check=checkSweptPath({...path,obstacles:spans});
  if(check.state==="blocked")return {why:c.id,crew:c.id,ref:"bim-lint/src/geometry/swept-path.ts:1040",contact:check.firstContact};
  if(check.state!=="clear")return {why:"sensor clearance unproven"};
 }
}
export function doorViews(m:Match){
 return m.state.leaves??[];
}
const step=(mm:number)=>mm/60/1059*180/Math.PI;
export function createDoors():Mechanic{
 // Read-only rig templates and discardable geometry caches. Rehydrate the solution and targets from Match on each step.
 const list=portals.map(p=>{const rigs=build(p).rigs;return {p,rigs,drive:bayDoor({rigs})}});
 return {id:"#11 interlocked bays",
  preStep(m){
   initDoors(m);const logs:LogEntry[]=[];
   for(const {p,rigs,drive} of list){
    const q=m.state.doors[p.id];
    const closing=q.target===0&&q.halves.some((h:any)=>h.angle>0);
    const reverse=(why:string)=>{
     q.target=88;q.reversing=true;
     logs.push({tick:m.tick,call:{basis:"game-rule",text:"Safety reverse · "+p.id,detail:{why,door:p.id,source:"Muse R4"}}});
    };
    if(closing&&q.powered){
     const broken=beamBreak(m,p);
     if(broken){if(broken.crew)logs.push({tick:m.tick,crew:broken.crew,challenge:{item:"photo-eye",part:p.id},call:{basis:"certified",text:"Photo-eye interrupted",ref:broken.ref,detail:{door:p.id,...broken}}});reverse(broken.why)}
    }
    for(const [i,r] of rigs.entries()){
     Object.assign(r,q.halves[i]);
     r.target=q.powered||(q.crank>=0&&q.crank>=m.tick-1)?q.target:r.angle;
     (r as any).step=!q.powered?step(90):q.reversing?Math.max(88/115,step(600)):step(600);
     const old=m.mech.get(r.leaves[0].elementId);if(old)old.target=r.target;
    }
    const moves=drive.preStep!(m);
    logs.push(...moves);
    if(!q.powered&&q.crank===m.tick-1&&q.crankCrew&&rigs.some((r,i)=>r.angle!==q.halves[i].angle)){
     logs.push({tick:m.tick,crew:q.crankCrew,challenge:{item:"hand-crank",part:p.id},
      call:{basis:"game-rule",text:"Manual chain moved the door"}});
    }
    if(q.powered&&q.target===0&&rigs.some(r=>r.stoppedBy||r.unresolved))reverse("reversing edge");
    for(const [i,r] of rigs.entries())if(q.halves[i].angle===0 && r.angle===0 && !r.problem){
     // Closed and stationary only. The actual authored boxes are exact at this pose.
     r.lastEnvelope=r.leaves.flatMap(l=>m.state.shut[l.elementId]);
    }
    q.halves=rigs.map(({angle,pose,lastEnvelope,stoppedBy,unresolved,problem})=>({angle,pose,lastEnvelope,stoppedBy,unresolved,problem}));
    if(rigs.every(r=>r.angle===88))q.reversing=false;
   }
   m.state.leaves=list.flatMap(({rigs})=>bayMeshes(rigs).map(l=>({id:l.elementId,x:l.x,y:l.y,z:l.z,w:l.length,d:l.depth,height:l.height,h:l.angle*180/Math.PI})));
   return logs;
  },
  obstaclesFor(m){return Object.values(m.state.doors).flatMap((q:any)=>q.halves.flatMap((h:any)=>h.lastEnvelope))},
  onAction(m,c,button,input){
   if(button!==Button.Use)return {};
   const a=input.action,dist=(p:typeof portals[number])=>Math.hypot(p.x-c.pose.x,p.y-c.pose.y);
   const p=portals.filter(p=>!a?.elementId||p.id===a.elementId).sort((a,b)=>dist(a)-dist(b))[0];
   const call=(text:string)=>({calls:[{basis:"game-rule" as const,text}]});
   if(!p||dist(p)>9000)return call("Move within 9 m of a bay switch");
   const q=m.state.doors[p.id];if(q.reversing&&q.powered)return call("Safety reverse in progress");
   if(!q.powered){
    if(Math.min(...[-1,1].map(k=>Math.hypot(p.x+k*BAY_TRIM_HALF_MM-c.pose.x,p.y-c.pose.y)))>1800)return call("Motor offline · stand at the crank");
    q.crank=m.tick;q.crankCrew=c.id;q.target=a?.open===false?0:88;return call("Manual chain · 0.09 m/s");
   }
   q.target=(a?.open??!q.target)?88:0;
   return {...call(p.id+" · "+(q.target?"opening":"closing")),commands:[{type:"set_part_position",ids:[p.id+"-switch"],position:q.target?"open":"closed"}]};
  },
  sight(m,beam){
   for(const {rigs,p} of list)for(const [i,r] of rigs.entries()){
    const h=m.state.doors[p.id].halves[i];
    const {min:a,max:b}=r.sweepBound,f=beam.from,t=beam.to;
    if(h.problem?rayIntersectsAabb(a.x,b.x,a.y,b.y,a.z,b.z,f.x,f.y,f.z,t.x-f.x,t.y-f.y,t.z-f.z):doorBlocksBeam(f,t,posedDoorLeaves({...r,...h})))return {transmission:0};
   }
   return {transmission:1};
  }
 };
}
