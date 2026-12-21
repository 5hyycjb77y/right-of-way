import {pose as clip} from "../modes/demo-day/clip";
import {count,pieces} from "../modes/demo-day/shed";
import type {SalvageDrive} from "./salvage-drive";
import type {RoofRunResult} from "./roof-run";

// Sample the moving roof and wreckage as oriented boxes. A ray through the
// centre of each tyre only sees material under that tyre, including neighbours.
function deck(shed:SalvageDrive,east:number,north:number){
 let top=0;
 for(const b of shed.bays){
  const age=b.start<0?0:shed.sim.tick-b.start;
  for(let part=1;part<count;part++){
   if(b.removed&(1<<part))continue;
   const dim=pieces[b.id*count+part],f=clip(b.variant,age,part);
   const dx=east-216-5*b.id-f.x,dz=96-north-f.z;
   const [x,y,z,w]=f.q;
   const axes=[
    [1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),dim.w/2],
    [2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),dim.h/2],
    [2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),dim.d/2],
   ];
   let lo=-Infinity,hi=Infinity;
   for(const [u,v,t,r] of axes){
    const base=dx*u+dz*t;
    if(Math.abs(v)<1e-8){if(Math.abs(base)>r){hi=-Infinity;break}continue}
    const a=(-r-base)/v,c=(r-base)/v;
    lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));
   }
   if(lo<=hi)top=Math.max(top,f.y+hi);
  }
 }
 return top;
}

// Arcade wreck response only. Independent damped axle supports follow the
// existing demolition clip. No structural load or rigid body certification.
export function wreck(hit:RoofRunResult,shed:SalvageDrive){
 const p=hit.pose,c=Math.cos(p.heading),s=Math.sin(p.heading);
 const axles=[{z:p.up,v:0},{z:p.up+4.99*Math.sin(p.pitch),v:0}];
 let roll=p.roll,pitch=p.pitch,quiet=0;
 return (tick:number):RoofRunResult=>{
  if(quiet<45){
   let bank=0;
   for(const [i,a] of axles.entries()){
    const d=i*4.99*Math.cos(pitch),half=i?.90:.83;
    const tyre=(t:number)=>deck(shed,p.east+d*c-t*s,p.north+d*s+t*c);
    const l=tyre(half),r=tyre(-half);
    bank+=Math.atan2(l-r,2*half)/2;
    const floor=Math.max(l,r);
    a.v-=9.81/60;a.z+=a.v/60;
    if(a.z<floor){a.z=floor;a.v=a.v<-.7?-a.v*.16:0}
   }
   pitch=Math.asin(Math.max(-.93,Math.min(.93,(axles[1].z-axles[0].z)/4.99)));
   roll+=(bank-roll)*.18;
   quiet=axles.every(a=>!a.v)&&shed.bays.every(b=>b.start<0||b.settled)?quiet+1:0;
  }
  return {...hit,witness:undefined,pose:{...p,tick,pitch,roll,up:axles[0].z,phase:quiet>=45?"held":"fall"}};
 };
}
