import type { CrewState, MachineDef, Pose } from "../spine/contract";
import { MACHINE_SPECS, resolveParts, toVehicle } from "../machines/spec";
import { walker } from "../garage";
import { CROSSDOCK8_LANES, type CrossdockLane } from "../crossdock-lanes";

export type Team = 0 | 1;
export interface RowPoint { x:number; y:number; level:string; z?:number }
export interface RowSpawn extends RowPoint { headingDeg:number }
export interface RowCrew { id:string; team:number|string; machine:string; attachments?:Record<string,string>; spawn:RowSpawn }
export interface RowIntent {
  crew:string;
  start:{tick?:number; after?:string};
  goal:string;
  target:RowPoint|{element:string}|{crew:string};
  via?:string[];
  param?:"open"|"close"|"on"|"off"|"raise"|"lower"|"crank"|"toggle";
}
export interface RowBeat {
  id:string;
  window?:[number,number];
  trigger?:{after:string};
  expect:any;
  basis:"certified"|"sampled"|"game rule"|"pending";
  note?:string;
}
export interface RowMatch {
  format:string;
  id?:string;
  name?:string;
  author?:string;
  seed:number;
  map:string;
  durationTicks?:number;
  crews:RowCrew[];
  intents:RowIntent[];
  beats:RowBeat[];
}

export const GOALS = ["goto","hold","chase","escort","pickup","pad","home","deliver","use","tow"] as const;
export const LEVEL_ELEVATION:Readonly<Record<string,number>> = { yard:0, dock:1200, mezzanine:5200 };
export const WORLD_MAP = "CROSSDOCK-8";

export type Lane=CrossdockLane;
/** Compatibility export for existing scripts; the canonical table lives in crossdock-lanes.ts. */
export const CROSSDOCK_LANES=CROSSDOCK8_LANES;

export function teamIndex(value:number|string):Team|null {
  if(value===0||value==="amber")return 0;
  if(value===1||value==="teal")return 1;
  return null;
}

export function machineDef(machineId:string, attachments:Record<string,string> = {}):MachineDef {
  if(machineId==="walker")return walker;
  const spec=MACHINE_SPECS[machineId];
  if(!spec)throw new Error(`unknown machine ${machineId}`);
  // The reach mast is a live axis in this game. Keep the base hull stowed and seed its current
  // height from the script's mast choice instead of baking a raised mast into every later pose.
  const base={...attachments};
  if(machineId==="reach")base.mast="lowered";
  const parts=resolveParts(spec,base);
  const v=toVehicle(spec,base);
  const cabPart=parts.find(p=>p.id==="cab"||p.id==="offset cab");
  let mast:MachineDef["mast"];
  if(machineId==="reach"){
    const lower=toVehicle(spec,{...attachments,mast:"lowered"}).layers.find(l=>l.id==="mast");
    const raised=toVehicle(spec,{...attachments,mast:"raised"}).layers.find(l=>l.id==="mast");
    if(!lower||!raised)throw new Error("reach mast geometry is incomplete");
    mast={layer:"mast",loweredTop:lower.z[1],raisedTop:raised.z[1],speed:1200};
  }
  return {
    ...v,type:machineId,name:spec.name,maxSpeed:spec.maxSpeed,accel:spec.accel,
    cab:cabPart?cabPart.bounds.z[0]+(cabPart.bounds.z[1]-cabPart.bounds.z[0])*0.65:spec.cab,
    cabX:spec.cab,...(mast?{mast}:{}),
  };
}

export function crewStates(script:RowMatch,works=false):CrewState[] {
  return script.crews.map(c=>{
    const team=teamIndex(c.team);
    if(team===null)throw new Error(`unsupported team ${String(c.team)}`);
    const elevation=LEVEL_ELEVATION[c.spawn.level];
    if(elevation===undefined)throw new Error(`unsupported level ${c.spawn.level}`);
    const def=machineDef(c.machine,c.attachments??{});
    const mast=def.mast?(c.attachments?.mast==="raised"?def.mast.raisedTop:def.mast.loweredTop):0;
    const level=works?(c.spawn.level==="gallery"?"works-gallery":c.spawn.level==="mezzanine"?"works-shed-mezz":"works-yard"):c.spawn.level;
    const pose:Pose={x:c.spawn.x,y:c.spawn.y,z:elevation,h:c.spawn.headingDeg,level};
    return {id:c.id,team,def,human:false,pose,zones:[pose.level],v:0,steer:0,mast,holdUntil:0,pinnedSince:null,carrying:false};
  });
}

export function pointToSegmentDistance(point:RowPoint,a:RowPoint,b:RowPoint):number {
  if(point.level!==a.level||a.level!==b.level)return Infinity;
  const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;
  const t=l2===0?0:Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/l2));
  return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
}

export function pointOnLane(point:RowPoint,lane:Lane,toleranceMm=0):boolean {
  return pointToSegmentDistance(point,lane.points[0],lane.points[1])<=toleranceMm;
}

export function wrapDegrees(deg:number):number {
  return Math.atan2(Math.sin(deg*Math.PI/180),Math.cos(deg*Math.PI/180))*180/Math.PI;
}

export function rowPoint(value:any):RowPoint|null {
  return value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&typeof value.level==="string"
    ?{x:value.x,y:value.y,level:value.level,...(Number.isFinite(value.z)?{z:value.z}:{})}:null;
}
