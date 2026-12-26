import {machine} from "../garage";
import {MIXER} from "../works/mech/toys/pour";
import type {CrewState} from "../spine/contract";
import type {Kind} from "./yard/motion";

// Shared by the room referee and Free Drive. No renderer or response joints.
export const origin=[-347000,246000];
export const X=(m:number)=>origin[0]+m*1000,Y=(m:number)=>origin[1]+m*1000;
export function stowedRig(t:Kind):CrewState["def"]{
  return t==="mixer"?{...MIXER,type:t,name:"Transit mixer",cabX:0}:machine(t);
}
export function chassis(def:CrewState["def"],i:number):CrewState{
  return {id:i>1?"Rig "+(i+1):i?"Teal":"Amber",team:i,def,human:true,pose:{x:X(i>1?-1-9*i:i?-1:3),y:Y(i?-4:4),h:0,z:0,level:"yard"},
    v:0,steer:0,mast:def.mast?.loweredTop??0,holdUntil:0,pinnedSince:null,carrying:false,zones:["yard"]};
}
