import {centreOf} from "./crawler";
import {Matrix4} from "three";
import type {Group} from "three";
import type {Bowl} from "./bowl";
import {createExcavator,createTipper} from "./earth/index";
// Joint-space keys adapted from EARTH-01. Only the host Bowl owns phase, time and soil.
import { EXCAVATOR as X, rot, smooth } from "./earth/linkage";
const D=Math.PI/180;
export interface Arm { boom: number; stick: number; bucket: number }
/** Joint angles that put the bucket pivot at (r, y) in the arm plane with an absolute bucket angle. Null when out of reach or out of range. */
export function reach(r: number, y: number, bucketAbs: number): Arm | null {
  const [a, b] = [X.stickPivot[0], X.bucketPivot[0]], dx = r - X.boomPivot[0], dy = y - X.boomPivot[1], d = Math.hypot(dx, dy), R = X.range; if (d > a + b || d < a - b) return null;
  const inner = Math.acos((a * a + b * b - d * d) / (2 * a * b)), boom = Math.atan2(dy, dx) + Math.acos((a * a + d * d - b * b) / (2 * a * d)), stick = inner - Math.PI, bucket = bucketAbs - boom - stick;
  return boom >= R.boom[0] && boom <= R.boom[1] && stick >= R.stick[0] && stick <= R.stick[1] && bucket >= R.bucket[0] && bucket <= R.bucket[1] ? { boom, stick, bucket } : null;
}
/** Same, for the tooth tip, trying bucket attitudes from steep to flat. */
export const dig = (r: number, y: number) => { for (let q = -80; q >= -130; q -= 5) { const t = rot(X.tooth, q * D), p = reach(r - t[0], y - t[1], q * D); if (p) return p; } return null; };
/** Bucket angle, world frame, that levels the struck line. */
export const LEVEL = -199.4 * D;
export const carry: Arm = { boom: 45 * D, stick: LEVEL - X.range.bucket[0] - 45 * D, bucket: X.range.bucket[0] };

type Key=Arm & {yaw:number};
function cut(i:number,dn:number,z:number):Key{
 const e=(i%4-1.5)*.9,n=4.5+Math.floor(i/4)*4/3+dn;
 const p=dig(Math.hypot(e,n),z);
 if(!p)throw Error("Unreachable dig cell "+i);
 return {...p,yaw:Math.atan2(n,e)};
}
const keys=Array.from({length:12},(_,i)=>[
 cut(i,2/3,0),cut(i,0,-.5),cut(i,-2/3,-.5)
]);
const stow=(i:number)=>({...carry,yaw:i<0?Math.PI/2:keys[i][2].yaw});
function mix(a:Key,b:Key,k:number):Key{
 const f=(x:number,y:number)=>x+(y-x)*k;
 return {yaw:f(a.yaw,b.yaw),boom:f(a.boom,b.boom),stick:f(a.stick,b.stick),bucket:f(a.bucket,b.bucket)};
}
export function armPose(job:Bowl):Key{
 const m=job.crawler;
 if(m&&(!job.busy||job.phase==="Tipping"))return {...carry,yaw:0};
 if(job.tooth&&job.phase==="Cutting")return job.tooth.pose(job.time);
 if(m&&job.phase==="Cutting"){
  const i=job.bite,k=job.time/job.duration,{x,y}=centreOf(i);
  const r=Math.hypot(x-m.x,y-m.y),z=job.surface(x,y)-m.z-.3*job.startLayer;
  const yaw=Math.atan2(Math.sin(Math.atan2(y-m.y,x-m.x)-m.heading),Math.cos(Math.atan2(y-m.y,x-m.x)-m.heading));
  const key=(dr:number,dz:number)=>{const p=dig(r+dr,z+dz);if(!p)throw Error("Crawler reach "+[r+dr,z+dz]);return {...p,yaw}};
  const far=key(.47,0),mid=key(0,-.3),near=key(-.47,-.3),home={...carry,yaw:0};
  return k<.32?mix(home,far,smooth(0,.32,k)):k<.47?mix(far,mid,smooth(.32,.47,k)):k<.61?mix(mid,near,smooth(.47,.61,k)):mix(near,home,smooth(.61,1,k));
 }
 const k=job.busy?job.time/job.duration:0,park=m?{...carry,yaw:0}:stow(job.bite);
 if(job.phase==="Cutting"){
  const i=job.bite;
  const [far,mid,near]=job.historic?[2/3,0,-2/3].map((dn,j)=>cut(i,dn,
    job.surface((i%4-1.5)*.9,10.5+Math.floor(i/4)*4/3+dn)-.25*(job.startLayer+(j?1:0)))):keys[i];
  if(k<.32)return mix(stow(job.previousBite),far,smooth(0,.32,k));
  if(k<.47)return mix(far,mid,smooth(.32,.47,k));
  if(k<.61)return mix(mid,near,smooth(.47,.61,k));
  return mix(near,park,smooth(.61,1,k));
 }
 if(job.phase!=="Loading")return park;
 const x=job.target.x-(m?.x??0),y=job.target.y-(m?.y??6)+6;
 const a=Math.atan2(y-6,x)-(m?.heading??0),yaw=Math.atan2(Math.sin(a),Math.cos(a));
 const radius=Math.hypot(x,y-6);
 // Tuck for the swing. Reach over the actual parked tray before uncurling.
 const r=Math.min(7.6,Math.max(4.35,radius));
 const pin=(dist:number,z:number,absolute:number)=>{
  const p=reach(dist,z,absolute*D);
  if(p)return {...p,yaw};
  const fallback=reach(dist,z,-80*D);
  if(!fallback)throw Error("Unreachable transfer");
  return {...fallback,bucket:Math.max(-100*D,Math.min(70*D,absolute*D-fallback.boom-fallback.stick)),yaw};
 };
 const swing={...carry,yaw},hold=pin(r,4,-148),pour=pin(Math.max(4.35,r-1.18),3.9,12);
 if(k<.31)return mix(park,swing,smooth(0,.31,k));
 if(k<.41)return mix(swing,hold,smooth(.31,.41,k));
 if(k<.53)return mix(hold,pour,smooth(.41,.53,k));
 if(k<.68)return mix(pour,swing,smooth(.55,.68,k));
 return mix(swing,park,smooth(.68,1,k));
}
export function machines(base:Group,deck:Group,job:Bowl){
 const ex=createExcavator({lod:1}),bed=createTipper({lod:1});
 ex.root.position.z=-6;base.add(ex.root);deck.add(bed.root);
 let last="",lip:[number,number,number]=[0,0,0],disposed=false;
 return {
  house:ex.joints.house,
  draw(){
   // The yard rig loads asynchronously after the first render.
   deck.traverse(o=>{if(o.name==="load"||o.name==="stakes"||o.name==="jacks")o.visible=false});
   const m=job.crawler;if(m){ex.root.position.set(m.x,m.z,-m.y);ex.root.rotation.y=m.heading}
   if(job.phase==="Cutting"&&job.tooth?.base){
    const {p,r}=job.tooth.base;ex.root.position.set(...p);
    ex.root.quaternion.setFromRotationMatrix(new Matrix4().fromArray([...r.slice(0,3),0,...r.slice(3,6),0,...r.slice(6),0,0,0,0,1]));
   }
   const key=[job.bite,job.phase,job.time,job.bucket,job.bed,job.tip].join("/");
   if(key!==last){
    lip=ex.update({...armPose(job),litres:job.bucket*job.swell}).lip.centre;
    if(m){const [x,y,z]=lip,c=Math.cos(m.heading),s=Math.sin(m.heading);lip=[m.x+x*c+z*s,y+m.z,6-m.y-x*s+z*c]}
    bed.update({tip:job.tip,litres:job.bed*job.swell});last=key;
   }
   return lip;
  },
  dispose(){if(disposed)return;disposed=true;ex.dispose();bed.dispose()}
 };
}
