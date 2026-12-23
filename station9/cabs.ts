import type {Unit} from "../machines/free";
export type XY={x:number;y:number};
const angle=(u:Unit)=>u.c.pose.h*Math.PI/180;
function world(u:Unit,f:number,l:number):XY{
 const {x,y}=u.c.pose,h=angle(u),c=Math.cos(h),s=Math.sin(h);
 return {x:x/1000+c*f-s*l,y:y/1000+s*f+c*l};
}
// Use the solid layers at body height, including deployed joints, in the
// vehicle's own frame. The source rear axle and layer bounds are millimetres.
export function blocksRig(units:readonly Unit[],p:XY,radius=.25){
 return units.some(u=>{
  const dx=p.x*1000-u.c.pose.x,dy=p.y*1000-u.c.pose.y,h=angle(u),c=Math.cos(h),s=Math.sin(h);
  const f=dx*c+dy*s,l=dy*c-dx*s;
  return u.c.def.layers.some(({x,y,z})=>z[0]<1880&&z[1]>50&&
   Math.hypot(Math.max(0,x[0]-f,f-x[1]),Math.max(0,y[0]-l,l-y[1]))<=radius*1000);
 });
}
function station(u:Unit){
 const layers=u.c.def.layers;
 const cab=layers.find(l=>l.id==="frontL")??layers.find(l=>l.id==="cab");
 const f=cab?(cab.x[0]+cab.x[1])/2000:u.c.def.cabX/1000;
 const width=Math.max(...layers.filter(l=>l.z[0]<1880&&l.z[1]>50&&l.x[0]<=f*1000+250&&l.x[1]>=f*1000-250)
  .map(l=>Math.max(-l.y[0],l.y[1])/1000),u.c.def.track/2000);
 return {f,width};
}
/** How much of the way from a to b is clear of every truck, 0 to 1. For the camera behind someone's shoulder. */
export function clearRig(units:readonly Unit[],a:XY&{z:number},b:XY&{z:number},floor:number,skin=.12){
 let best=1;
 for(const u of units){
  const {x:X,y:Y}=u.c.pose,h=angle(u),c=Math.cos(h),s=Math.sin(h);
  if(Math.hypot(a.x-X/1000,a.y-Y/1000)>20)continue;
  const at=(p:XY&{z:number})=>{const x=p.x-X/1000,y=p.y-Y/1000;return [x*c+y*s,y*c-x*s,p.z-floor]},p=at(a),q=at(b);
  for(const {x,y,z} of u.c.def.layers){
   let t0=-Infinity,t1=Infinity;
   for(const [i,[lo,hi]] of [x,y,z].entries()){
    const v=q[i]-p[i]||1e-9,m=(lo/1000-skin-p[i])/v,n=(hi/1000+skin-p[i])/v;t0=Math.max(t0,Math.min(m,n));t1=Math.min(t1,Math.max(m,n));
   }
   if(t0<t1&&t0>0&&t0<best)best=t0;
  }
 }
 return best;
}
export function cabCenter(u:Unit){return world(u,station(u).f,0)}
function portals(u:Unit){
 const {f,width}=station(u);
 return [1,-1].flatMap(side=>[0,-.45,.45].map(delta=>{
  const forward=f+delta;
  return {edge:world(u,forward,side*width),p:world(u,forward,side*(width+.52))};
 }));
}
function clearLine(a:XY,b:XY,clear:(p:XY)=>boolean){
 const n=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/.09);
 for(let i=1;i<=n;i++)if(!clear({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n}))return false;
 return true;
}
export function exitPoint(units:readonly Unit[],i:number,clear:(p:XY)=>boolean):XY|null{
 const u=units[i];if(!u||u.c.v!==0)return null;
 const others=units.filter(v=>v!==u);
 for(const {edge,p} of portals(u)){
  if(!blocksRig(units,p)&&clearLine(edge,p,q=>clear(q)&&!blocksRig(others,q)))return p;
 }
 return null;
}
export function nearCab(units:readonly Unit[],p:XY,clear:(p:XY)=>boolean=()=>true){
 let best=-1,distance=1.25;
 units.forEach((u,i)=>{
  if(u.c.v!==0)return;
  for(const {p:door} of portals(u)){
   const d=Math.hypot(p.x-door.x,p.y-door.y);
   if(d<distance&&clearLine(p,door,q=>clear(q)&&!blocksRig(units,q,.16))){distance=d;best=i}
  }
 });
 return best;
}
