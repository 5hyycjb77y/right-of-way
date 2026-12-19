import {dt} from "./numeric";
import {hitch,type Body,type Point,type Box} from "./physics";
export type Person=Point & {chair:boolean};
export const refuge=1.25;
export const clearance=(b:Box)=>Math.sqrt(b.l*b.l+b.w*b.w);
export const stopDistance=(speed:number)=>speed*dt+speed*speed/12+.5;
export function near(p:Point,q:Point){return (p.x-q.x)*(p.x-q.x)+(p.z-q.z)*(p.z-q.z)}
export function crosses(start:Point,end:Point,r:number,p:Point){
 const x=end.x-start.x,z=end.z-start.z;
 const t=Math.max(0,Math.min(1,((p.x-start.x)*x+(p.z-start.z)*z)/(x*x+z*z||1)));
 return near({x:start.x+t*x,z:start.z+t*z},p)<=(r+refuge)*(r+refuge);
}
export function stop(b:Body){
 b.vx=b.vz=b.spin=0;b.brake=25;
}
export function braking(b:Body,people:Person[]){
 const speed=Math.sqrt(b.vx*b.vx+b.vz*b.vz);
 if(speed===0)return false;
 const d=stopDistance(speed),end={x:b.x+b.vx*d/speed,z:b.z+b.vz*d/speed};
 return people.some(p=>(p.x-b.x)*b.vx+(p.z-b.z)*b.vz>0&&crosses(b,end,clearance(b),p));
}
// Last line of defence runs after ALL contacts and obstacle corrections. Swept
// enclosing discs bound rotation. The hitch chord includes yaw arc padding.
export function repel(b:Body,old:Body,people:Person[]){
 for(const p of people){
  if(crosses(old,b,clearance(b),p)||b.rig==="flatbed"&&
    crosses(hitch(old),hitch(b),clearance(hitch(b))+.04,p)){
   const culprit=b.blame;
   Object.assign(b,old);stop(b);return culprit;
  }
 }
 return -1;
}
export function deflect(box:Box,old:Point,people:Person[]){
 if(!people.some(p=>crosses(old,box,3.55,p)))return false;
 box.x=old.x;box.z=old.z;return true;
}
