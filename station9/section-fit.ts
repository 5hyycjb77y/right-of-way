// Metres on foot, integer millimetres for the swept vehicle. Positions in
// solid-sections.json are local east, north, up, low corner then high.
import catalog from "./solid-sections.json";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
export function fit(parts:number[][],x:number,y:number,z:number,yaw=0){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return {
  touches(e:number,n:number,lo:number,hi:number,r:number){
   const a=1000*((e-x)*c+(n-y)*s),b=1000*((n-y)*c-(e-x)*s);
   return parts.some(([l,d,h,u,t,k])=>lo<z+k/1000&&hi>z+h/1000&&
    Math.max(0,l-a,a-u)**2+Math.max(0,d-b,b-t)**2<=(1000*r)**2);
  },
  trucks(id:string):PathObstacle[]{
   return parts.map(([l,d,h,u,t,k],i)=>{
    const a=(l+u)/2,b=(d+t)/2,dx=x*1000+a*c-b*s-a,dy=y*1000+a*s+b*c-b;
    return {kind:"box",id:id+" / "+i,rotDeg:yaw*180/Math.PI,
     x:[Math.floor(dx+l),Math.ceil(dx+u)],y:[Math.floor(dy+d),Math.ceil(dy+t)],
     z:[Math.floor(z*1000+h),Math.ceil(z*1000+k)]};
   });
  }
 };
}
export function section(art:string,x:number,y:number,z:number,yaw=0){
 const parts=catalog[art as keyof typeof catalog];
 return parts?fit(parts,x,y,z,yaw):undefined;
}
