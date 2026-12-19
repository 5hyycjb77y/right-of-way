import {sin,cos} from "../../../spine/deterministic-math";
import {clamp} from "../numeric";
import type {BuildingId,Member} from "./layouts";

// Animation is sampled at 30 Hz. The referee only needs the support events
// and the final decoded footprints, never these visual trajectories.
export const frames=58;
export function motion(id:BuildingId,p:Member,part:number,frame:number,v:number,outward:boolean){
 const dir=(part+v)%2?1:-1;
 const start=p.y/1000,px=p.x/1000,pz=p.z/1000;
 let x=px,y=start,z=pz,ax=p.axis==="x"?p.angle:0,az=p.axis==="z"?p.angle:0;
 const progress=(delay:number,duration:number)=>clamp((frame-delay)/(duration+v),0,1);
 const fixed=p.kind==="foundation"||p.kind==="anchor";
 if(!fixed&&id==="silo"&&part>=12){
  // The frame buckles to the east, then the shell rolls clear of the row.
  // Rotate the whole drum about one common hinge so the bands stay attached.
  const lean=progress(0,23),fall=progress(14,37);
  az=-.15*lean*lean*(1-fall);
  ax=(Math.PI/2)*fall*fall;
  const rise=4.54-(4.54-2.21)*fall*fall;
  const h=start-4.54;
  x=px*cos(az)-h*sin(az)+(.84+.12*v)*lean*lean;
  y=rise+(px*sin(az)+h*cos(az))*cos(ax)-pz*sin(ax);
  z=(px*sin(az)+h*cos(az))*sin(ax)+pz*cos(ax)+fall*(.6+.22*v);
 }else if(!fixed&&id==="portal"&&p.kind==="wall"){
  const u=progress(2,43);
  az=(outward?1:-1)*Math.PI/2*u*u;
  x=px-start*sin(az);
  y=start*cos(az)+(.13+.03*v)*Math.abs(sin(az));
 }else if(!fixed){
  const leg=p.kind==="column",brace=p.kind==="brace",tier=id==="deck"?Math.floor((p.y+500)/3000):0;
  const delay=leg||brace?0:id==="deck"?tier*4:5;
  const duration=(leg||brace?32:36)-(id==="deck"?7:0);
  const u=progress(delay,duration),drop=u*u;
  const deck=id==="deck"&&tier>0;
  const flat=p.kind==="floor"||p.kind==="slab"||p.kind==="parapet";
  const rest=leg?.21:brace?.32:deck?.60+(tier-1)*.69+(flat?.31:0):.54+(part%4)*.13;
  // The long columns hinge at their feet. Horizontal beams and plates land
  // in storey order with a short, damped kick at the end of each drop.
  if(leg){
   az=(px<0?-1:1)*Math.PI/2*drop;
   x=px-start*sin(az);
   y=start*cos(az)+rest*Math.abs(sin(az));
  }else{
   ax*=1-drop;
   az=az*(1-drop)+(flat?0:dir*.012*v)*drop;
   const kick=progress(delay+duration+v,5);
   y=start*(1-drop)+rest*drop+.09*4*kick*(1-kick);
   x+=dir*(.11+v*.065)*drop;
  }
  z+=dir*(.05+.06*v)*drop;
 }
 // Quaternion product Rx * Rz, including the small initial sideways lean.
 const a=sin(ax/2),b=cos(ax/2),c=sin(az/2),d=cos(az/2);
 return {x,y,z,q:[a*d,-a*c,b*c,b*d]};
}
