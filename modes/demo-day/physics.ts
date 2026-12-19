import ledger from "../../sources/true-stats.json";
import {cos,sin} from "../../spine/deterministic-math";
import {clamp,dt} from "./numeric";

export const rigs=["loader","reach","flatbed","telehandler"] as const;
export type Rig=typeof rigs[number];
export type Point={x:number,z:number};
export type Box=Point & {yaw:number,l:number,w:number}; // half lengths in metres
export type Body=Box & {id:number,rig:Rig,mass:number,vx:number,vz:number,spin:number,
 trailer:number,brake:number,blame:number};
const mass=rigs.map(r=>Number(ledger.find(v=>v.type===r&&v.field==="demo_chassis_mass")!.value));
export function body(id:number,x:number,z:number,yaw=0):Body{
 const i=id%4;
 return {id,x,z,yaw,vx:0,vz:0,spin:0,trailer:yaw,rig:rigs[i],mass:mass[i],
  l:[3.1,4.18,3,1.92][i],w:[1.45,2.1,1.2,.91][i],brake:0,blame:id};
}
export const axleLimit=80*Math.PI/180;
export function hitch(b:Body):Box{
 return {x:b.x-b.l*cos(b.yaw)-3*cos(b.trailer),z:b.z-b.l*sin(b.yaw)-3*sin(b.trailer),yaw:b.trailer,l:3,w:1.18};
}
export function extent(b:Box,x:number,z:number,c=cos(b.yaw),s=sin(b.yaw)){
 return b.l*Math.abs(c*x+s*z)+b.w*Math.abs(c*z-s*x);
}
// Separating axis with stable tie order. Approximate the pressure centre by the
// midpoint of the shared tangent interval, not the centre of either vehicle.
export function contact(a:Box,b:Box){
 const dx=b.x-a.x,dz=b.z-a.z;
 if(Math.abs(dx)>a.l+a.w+b.l+b.w||Math.abs(dz)>a.l+a.w+b.l+b.w)return;
 let d=1e6,x=0,z=0;
 const ac=cos(a.yaw),as=sin(a.yaw),bc=cos(b.yaw),bs=sin(b.yaw);
 for(let axis=0;axis<2;axis++){
  let u=axis===0?ac:bc,v=axis===0?as:bs;
  for(let i=0;i<2;i++){
   const p=dx*u+dz*v,depth=extent(a,u,v,ac,as)+extent(b,u,v,bc,bs)-Math.abs(p);
   if(depth<=0)return;
   if(depth<d){d=depth;x=p<0?-u:u;z=p<0?-v:v}
   const t=u;u=-v;v=t;
  }
 }
 const ha=extent(a,-z,x,ac,as),hb=extent(b,-z,x,bc,bs),t=dz*x-dx*z;
 const side=(Math.max(-ha,t-hb)+Math.min(ha,t+hb))/2;
 const front=extent(a,x,z,ac,as)-d/2;
 return {x,z,d,px:a.x+x*front-z*side,pz:a.z+z*front+x*side};
}
export function resolve(a:Body,b:Body,aa:Box=a,bb:Box=b){
 const hit=contact(aa,bb);if(!hit)return;
 const {x,z,d,px,pz}=hit;
 const ia=1/Math.min(a.mass,16*b.mass),ib=1/Math.min(b.mass,16*a.mass);
 const ra=3*ia/(a.l*a.l+a.w*a.w),rb=3*ib/(b.l*b.l+b.w*b.w);
 const ax=px-a.x,az=pz-a.z,bx=px-b.x,bz=pz-b.z;
 function impulse(u:number,v:number,e:number,low:number,high:number){
  const ta=ax*v-az*u,tb=bx*v-bz*u;
  const speed=(b.vx-a.vx)*u+(b.vz-a.vz)*v+b.spin*tb-a.spin*ta;
  const j=clamp(-(1+e)*speed/(ia+ib+ta*ta*ra+tb*tb*rb),low,high);
  a.vx-=j*ia*u;a.vz-=j*ia*v;a.spin-=j*ra*ta;
  b.vx+=j*ib*u;b.vz+=j*ib*v;b.spin+=j*rb*tb;
  return j;
 }
 const pushA=a.vx*x+a.vz*z>-(b.vx*x+b.vz*z);
 const j=impulse(x,z,.17,0,1e7);
 impulse(-z,x,0,-.55*j,.55*j);
 if(j>1000){if(pushA)b.blame=a.blame;else a.blame=b.blame}
 const move=d/(ia+ib);
 a.x-=x*move*ia;a.z-=z*move*ia;b.x+=x*move*ib;b.z+=z*move*ib;
 return j;
}
export function drive(b:Body,key:number){
 const c=cos(b.yaw),s=sin(b.yaw),speed=c*b.vx+s*b.vz;
 const throttle=Number(!!(key&1))-Number(!!(key&2));
 const steer=Number(!!(key&8))-Number(!!(key&4));
 const target=throttle*(b.rig==="telehandler"?5.55:8);
 const f=clamp((target-speed)*3,-6,6),side=(s*b.vx-c*b.vz)*9;
 const grip=Math.min(1,6.8/Math.max(.01,Math.sqrt(f*f+side*side)));
 b.vx+=(c*f-s*side)*grip*dt;b.vz+=(s*f+c*side)*grip*dt;
 b.spin+=(steer*clamp(speed/3,-1,1)*1.25-b.spin)*.085;
 b.yaw=clamp(b.yaw+b.spin*dt,-1e5,1e5);
 b.x+=b.vx*dt;b.z+=b.vz*dt;
 if(b.rig==="flatbed"){
  const angle=b.trailer+(b.vz*cos(b.trailer)-b.vx*sin(b.trailer))*dt/5;
  b.trailer=clamp(angle,b.yaw-axleLimit,b.yaw+axleLimit);
 }
 b.brake=Math.max(0,b.brake-1);
 if(throttle)b.blame=b.id;
}
export interface DemoPhysicsBackend{
 step(bodies:Body[],keys:number[]):void;
}
export const momentum:DemoPhysicsBackend={
 step(bodies,keys){
  for(const b of bodies)drive(b,keys[b.id]);
  for(const a of bodies)for(const b of bodies)if(a.id<b.id){
   resolve(a,b);
   if(a.rig==="flatbed")resolve(a,b,hitch(a),b);
   if(b.rig==="flatbed")resolve(a,b,a,hitch(b));
   if(a.rig==="flatbed"&&b.rig==="flatbed")resolve(a,b,hitch(a),hitch(b));
  }
  for(const b of bodies){
   b.x=clamp(b.x,-34,34);b.z=clamp(b.z,-22,22);
   b.vx=clamp(b.vx,-14,14);b.vz=clamp(b.vz,-14,14);b.spin=clamp(b.spin,-4,4);
  }
 }
};
