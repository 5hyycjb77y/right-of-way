// SPDX-License-Identifier: Apache-2.0
// Skid 01. Rear axle datum, metres, radians, positive left. The donor rig
// uses +Z right. Only the Mutiny swept-path boundary is in millimetres.
import {checkSweptPath,type PathObstacle,type VehicleLayer} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {prefilterSweptObstacles} from "../../spatial";
import {support,type TerrainHeight} from "../support";
import type {Unit} from "../../machines/free";

export const bank={x:91,y:-3,w:4.5,half:2.65};
export const home={x:82,y:-3,h:0};
const wheel=[[0,.73],[0,-.73],[1.12,.73],[1.12,-.73]] as const;
export const newSkid=()=>({...home,v:0,curl:0,lift:0,load:0,left:0,right:0});
export type Pose=ReturnType<typeof newSkid>;
export type Input={drive:number;turn:number;curl:number;lift:number};
const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
export function valid(p:unknown):p is Pose{
 if(!p||typeof p!=="object")return false;
 const q=p as Pose;
 return Object.keys(newSkid()).every(k=>Number.isFinite(q[k as keyof Pose]))&&
  Math.abs(q.x)<1500&&Math.abs(q.y)<1800&&Math.abs(q.h)<=Math.PI+.001&&Math.abs(q.v)<=5&&
  [q.curl,q.lift,q.load].every(v=>v>=0&&v<=1)&&Math.max(Math.abs(q.left),Math.abs(q.right))<1e8;
}
export function point(p:Pose,f:number,l:number){
 const c=Math.cos(p.h),s=Math.sin(p.h);
 return {x:p.x+f*c-l*s,y:p.y+f*s+l*c};
}
// The mesh and the bucket both read this local stockpile profile.
export function halfWidth(x:number){
 return x<=1.65?1.3+1.35*clamp(x/1.65):bank.half*Math.sqrt(clamp((bank.w-x)/2.85));
}
export function profile(x:number,z:number){
 if(x<=0||x>=bank.w)return 0;
 const ramp=Math.min(.65*x,1.1325,(bank.w-x)*1.1325/1.8);
 const across=Math.max(0,1-(z/halfWidth(x))**2);
 const wave=.014*Math.sin(x*6.7+z*3.1)*Math.cos(z*7.2-x*1.8);
 return (ramp+wave*Math.min(1,ramp*2.5))*across;
}
export function bed(x:number,y:number){return profile(x-bank.x,bank.y-y)}
export function fit(p:Pose,height:TerrainHeight){return support(height,p.x,p.y,p.h,wheel)}
// Donor lift linkage and 100 x 24 mm cutting bar, including its -0.08 rad rake.
// Include both full-width cheek plates. The forward probe inherited from the
// old yard kit ends well behind these points.
export function edge(p:Pose){
 const a=p.lift*1.1,b=p.curl*.76,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 const x=-.32+2.18*ca+1.24*sa,z=1.48+2.18*sa-1.24*ca;
 const vertices=[[0,-.235],[.785,-.235],[.72,-.231],[-.05,-.14]];
 for(const s of [-1,1])vertices.push([.75+s*.05*Math.cos(.08)-.012*Math.sin(.08),-.22-s*.05*Math.sin(.08)-.012*Math.cos(.08)]);
 return vertices.map(([u,v])=>({f:x+u*cb-v*sb,z:z+u*sb+v*cb}));
}
export function soil(p:Pose,height:TerrainHeight){
 const b=fit(p,height);
 let gap=Infinity,earth=Infinity,dig=0;
 const pitch=Math.tan(b.pitch),roll=Math.tan(b.roll);
 for(const {f,z} of edge(p))for(const l of [-.89,-.445,0,.445,.89]){
  const {x,y}=point(p,f,l),floor=height(x,y);
  if(floor===null)return {gap:-Infinity,earth:-Infinity,dig:0,resistance:Infinity};
  const room=b.z+pitch*f+roll*l+z-floor;
  const depth=bed(x,y);
  if(depth>0)dig=Math.max(dig,depth-Math.max(room,0));
  earth=Math.min(earth,room);gap=Math.min(gap,room-depth);
 }
 // Authored breakout model, not a rated machine or a granular solver.
 // Soil resistance follows depth across the 1.78 m mouth. Traction = 8.4 kN.
 const resistance=1.78*dig*(22000+7500*p.load);
 return {gap,earth,dig,resistance};
}
export const traction=8400;
export function still(p:Pose,height:TerrainHeight){
 const b=fit(p,height);
 return b.supported&&b.residual<=.115&&Math.max(Math.abs(b.pitch),Math.abs(b.roll))<.52;
}
// Level-frame envelope in mm. The elbow rises above the cab, behind the
// bucket layer. Bound it separately from the attachment, whose extrema
// fit within .92 m of the hinge across curl. Both bounds grow through lift.
function top(p:Pose){
 const a=p.lift*1.1,s=Math.sin(a);
 return Math.ceil(1000*Math.max(2.32,1.6+2.02*s,1.48+2.18*s-1.24*Math.cos(a)+.92));
}
export function obstacle(p:Pose):PathObstacle{
 const c=point(p,1.21,0);
 return {kind:"box",id:"Skid 01",x:[c.x*1000-2010,c.x*1000+2010],y:[c.y*1000-995,c.y*1000+995],z:[0,top(p)],rotDeg:p.h*180/Math.PI};
}
export function nearSkid(p:Pose,x:number,y:number,r=.42){
 const dx=x-p.x,dy=y-p.y,c=Math.cos(p.h),s=Math.sin(p.h);
 return Math.abs(dx*c+dy*s-1.21)<2.01+r&&Math.abs(dy*c-dx*s)<.995+r;
}
export function trucks(units:readonly Unit[]):PathObstacle[]{
 const boxes:PathObstacle[]=[];
 for(const {c} of units){
  const a=c.pose.h*Math.PI/180;
  for(const {x,y,z} of c.def.layers){
   const f=(x[0]+x[1])*.5,l=(y[0]+y[1])*.5;
   const e=c.pose.x+f*Math.cos(a)-l*Math.sin(a),n=c.pose.y+f*Math.sin(a)+l*Math.cos(a);
   const w=(x[1]-x[0])*.5,d=(y[1]-y[0])*.5;
   boxes.push({id:c.id,kind:"box",x:[e-w,e+w],y:[n-d,n+d],z,rotDeg:c.pose.h});
  }
 }
 return boxes;
}
// Split a frame into an in-place turn followed by translation. Pad every
// rotated silhouette by an upper bound on its swept arc. Mutiny decides both
// sweeps, including the leading corners and the trucks parked by the player.
export function sweep(p:Pose,ds:number,da:number,objects:readonly PathObstacle[],bankOn=true){
 const pad=Math.ceil(3700*Math.abs(da));
 const layer=(id:string,x0:number,x1:number,w:number,z:number):VehicleLayer=>({
  id,x:[x0-pad,x1+pad],y:[-w-pad,w+pad],z:[0,z]
 });
 const body=layer("skid body",-800,1570,995,top(p));
 const tool=layer("lift and bucket",1360,3220,920,top(p));
 const vehicle={wheelbase:1120,track:1460,maxSteerDeg:85,layers:[body,tool]};
 const start={x:p.x*1000,y:p.y*1000,headingDeg:(p.h+da)*180/Math.PI};
 const segments=[{kind:"straight" as const,length:ds*1000}];
 const obstacles=prefilterSweptObstacles(vehicle,start,segments,objects,60);
 const result=checkSweptPath({vehicle,start,segments,obstacles});
 if(result.state!=="clear"||result.clearance.some(g=>g.lower<60))return false;
 // Only the cutting tool may enter the windrow. Wheels and chassis stay out.
 if(bankOn&&Math.abs(p.x-bank.x)<10&&Math.abs(p.y-bank.y)<7){
  const pile:PathObstacle={id:"stockpile",kind:"box",x:[bank.x*1000,(bank.x+bank.w)*1000],
   y:[(bank.y-bank.half)*1000,(bank.y+bank.half)*1000],z:[0,1140]};
  if(checkSweptPath({vehicle:{...vehicle,layers:[body]},start,segments,obstacles:[pile]}).state!=="clear")return false;
 }
 return true;
}
export function move(p:Pose,k:Input,height:TerrainHeight,objects:readonly PathObstacle[]){
 const dt=1/60;
 const before=soil(p,height);
 const q={...p,curl:clamp(p.curl+k.curl*dt*.85),lift:clamp(p.lift+k.lift*dt*.49)};
 let contact=soil(q,height);
 if(contact.earth<Math.min(-.004,before.earth)||contact.gap<Math.min(-.19,before.gap)){
  q.curl=p.curl;q.lift=p.lift;contact=before;
 }
 let checked=false,blocked=false;
 // A parked lift is a movement too. Test the taller envelope at the old
 // footprint before translating. Lowering can always shrink the envelope.
 if(top(q)>top(p)){
  checked=true;
  if(!sweep(q,0,0,objects)){
   blocked=true;q.lift=p.lift;q.curl=p.curl;contact=before;
  }
 }
 const stuck=contact.resistance>=traction;
 const limit=k.drive<0?-2.8:4.4;
 const target=stuck?0:k.drive?limit*(1-.80*contact.resistance/traction)*(1-.52*q.lift):0;
 const v=stuck?0:p.v+clamp(target-p.v,-dt*(k.drive?4:7),dt*(k.drive?4:7));
 const ds=v*dt,da=stuck?0:k.turn*1.32*dt/(1+.16*Math.abs(v));
 if(ds||da){
  const dest={...q,h:Math.atan2(Math.sin(p.h+da),Math.cos(p.h+da))};
  Object.assign(dest,point(dest,ds,0));
  const next=soil(dest,height);
  checked=true;
  if(!still(dest,height)||next.earth<Math.min(-.012,contact.earth-1e-6)||!sweep(q,ds,da,objects)){
   blocked=true;q.v=0;
  }else{
   Object.assign(q,dest);q.v=v;q.left+=ds-.73*da;q.right+=ds+.73*da;
   contact=next;
  }
 }else q.v=0;
 if(contact.dig>0)q.load=Math.max(p.load,clamp(contact.dig/.13));
 if(q.lift>.22&&q.curl<.08&&k.curl<0)q.load=Math.max(0,p.load-dt);
 const final=soil(q,height);
 if(final.resistance>=traction)q.v=0;
 Object.assign(p,q);
 return {checked,blocked,stuck:final.resistance>=traction,...final};
}
