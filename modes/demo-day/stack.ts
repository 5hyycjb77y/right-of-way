import {sin,cos} from "../../spine/deterministic-math";
import {clamp,dt} from "./numeric";
import {contact,type Box,type Body,type Point} from "./physics";

export const zone={drop:7.8,debris:9.8,buffer:11.66},critical=17.4*Math.PI/180;
export const stand={x:-5,z:0,l:3.029,w:1.219,yaw:0};
export type Obstacle=Box & {id:number};
export const road={x:0,z:5,l:33,w:2.8,yaw:0};
export function stack(){
 return {owner:-1,age:0,angle:0,peak:0,phase:"up" as "up"|"rock"|"tip"|"settled"|"clear",
  shear:false,tiers:[0,1,2].map(i=>({...stand,id:i,y:1.2955+i*2.591,roll:0,v:0,quiet:0,diverted:false}))};
}
export type Stack=ReturnType<typeof stack>;
export function strike(s:Stack,b:Body,high:boolean){
 if(s.phase!=="up"||b.vz<=0)return;
 const ratio=b.mass*b.vz*(high?3:1)/40500;
 s.owner=b.id;s.age=0;s.shear=high&&ratio>=1;
 s.peak=critical*clamp(ratio,0,1.6);s.phase=ratio>=1?"tip":"rock";
 b.vz=0;
}
export function advanceStack(s:Stack,guard:(p:Box,previous:Point)=>boolean){
 if(s.phase!=="tip"&&s.phase!=="rock")return false;
 const t=++s.age;
 const rock=s.phase==="rock";
 s.angle=rock?s.peak*sin(Math.PI*Math.min(t,75)/75):critical*Math.min(t/19,1);
 for(const p of s.tiers){
  if(p.diverted){p.quiet++;continue}
  const old={x:p.x,z:p.z},i=p.id,h=1.2955+2.591*i;
  const u=clamp((t-19)/(48+i*7),0,1),ease=u*u*(3-2*u);
  const r=s.shear&&i===0?0:s.angle;
  const roll=r+(rock?0:(Math.PI/2-r)*ease);
  const fixed=s.shear&&i===0;
  p.roll=fixed?0:roll;
  const pivot=1.219*(1-cos(r))+h*sin(r);
  p.z=fixed?0:pivot+(1.3+2.595*i-pivot)*ease;
  p.y=fixed?h:(h*cos(r)+1.219*sin(r))*(1-ease)+1.219*ease;
  p.w=1.219*cos(p.roll)+1.2955*sin(p.roll);
  p.v=clamp((p.z-old.z)/dt,-20,20);
  if(guard(p,old)){p.diverted=true;p.v=0;p.y=1.2955;p.roll=0;p.w=1.219}
  p.quiet=!rock&&u===1&&Math.abs(p.v)<.01?p.quiet+1:0;
 }
 if(rock&&t>=75){Object.assign(s,stack());return false}
 if(s.tiers.every(p=>p.quiet>=15)){
  for(const p of s.tiers)p.v=0;
  s.phase="settled";return true;
 }
 return false;
}
export function footprint(s:Stack):Obstacle[]{
 return s.phase==="clear"?[]:s.phase==="settled"?s.tiers.map(({x,z,l,w,id,yaw})=>({x,z,l,w,id,yaw})):[{...stand,id:0}];
}
// Publish one complete geometry revision between steps. Readers of the old map
// never observe a partially inserted pile. Axis-aligned fixed obstacles only.
export function revision(old:number,s:Stack,bays:Obstacle[]){
 const boxes=footprint(s).concat(bays);
 return {revision:old+1,boxes,blocked:boxes.some(p=>!!contact(road,p))};
}
export function sweep(a:Point,b:Point,box:Box,rx:number,rz:number){
 let lo=0,hi=1;
 const dx=b.x-a.x,cx=box.x-a.x,hx=box.l+rx;
 if(!dx){if(Math.abs(cx)>hx)return false}
 else{
  const t=(cx-hx)/dx,u=(cx+hx)/dx;
  lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
 }
 const dz=b.z-a.z,cz=box.z-a.z,hz=box.w+rz;
 if(!dz){if(Math.abs(cz)>hz)return false}
 else{
  const t=(cz-hz)/dz,u=(cz+hz)/dz;
  lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
 }
 return hi>=lo;
}
