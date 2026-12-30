import {stadium} from "./rain-dome/state";
import {CENTRE} from "./rain-dome/dome-pack";
// Test a camera segment in map coordinates against the same oriented solids as Free Drive.
// Shore barriers are drawn relative to the quay, not the race datum.
import {quay} from "./inlet";
type P={x:number;y:number;z:number};
type Box={kind:string;id:string;x:readonly number[];y:readonly number[];z:readonly number[];rotDeg?:number};
export function eyeClear(list:readonly unknown[],a:P,b:P){
 let best=1;
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 for(const o of list as Box[]){
  if(o.kind!=="box")continue;
  const x=a.x-(o.x[0]+o.x[1])/2000,y=a.y-(o.y[0]+o.y[1])/2000;
  const w=(o.x[1]-o.x[0])/2000+.16,d=(o.y[1]-o.y[0])/2000+.16;
  if(Math.abs(x)>Math.abs(dx)+w+(o.rotDeg?d:0)||Math.abs(y)>Math.abs(dy)+d+(o.rotDeg?w:0))continue;
  const r=(o.rotDeg||0)*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  const shore=/^Chester (rail|wing)/.test(o.id),base=shore?quay(a.y):o.z[0]/1000;
  let start=0,end=best;
  for(const [p,v,l,h] of [[x*c+y*s,dx*c+dy*s,-w,w],[y*c-x*s,dy*c-dx*s,-d,d],[a.z,dz,base-.12,shore?base+1.42:o.z[1]/1000+.12]]){
   if(Math.abs(v)<1e-8){if(p<l||p>h){end=-1;break}continue}
   const u=(l-p)/v,t=(h-p)/v;
   start=Math.max(start,Math.min(u,t));end=Math.min(end,Math.max(u,t));
  }
  if(start>0&&start<=end)best=start;
 }
 if(stadium&&Math.hypot(a.x-CENTRE.x,a.y-CENTRE.y)<170){
  const steps=Math.ceil(Math.hypot(dx,dy,dz)/.24);
  for(let i=1;i<steps*best;i++){
   const t=i/steps,z=a.z+t*dz;
   if(stadium.hit(a.x+t*dx-CENTRE.x,a.y+t*dy-CENTRE.y,z-.12,z+.12,.16)){best=t;break}
  }
 }
 return best;
}
