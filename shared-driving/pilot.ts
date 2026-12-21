import type {CrewState} from "../spine/contract";
import {handling} from "./pace";
// Pure pursuit. The pilot may only request controls available to a keyboard player.
export function pursue(c:CrewState,q:{x:number,y:number},reverse=false){
 const p=c.pose,dx=q.x-p.x,dy=q.y-p.y;
 const delta=Math.atan2(dy,dx)-p.h*Math.PI/180-(reverse?Math.PI:0);
 const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
 const target=(reverse?-1:1)*Math.atan(2*c.def.wheelbase*Math.sin(angle)/Math.max(2500,Math.hypot(dx,dy)))*180/Math.PI;
 return target>c.steer+handling.rackStep/2?4:target<c.steer-handling.rackStep/2?8:0;
}
export function stoppingDistance(c:CrewState){
 return c.v**2/(2*c.def.accel*handling.brake*handling.brakeScale);
}
