import {sin,cos} from "../../spine/deterministic-math";
import {body,contact,resolve,type Box} from "./physics";
import {critical,road,type Obstacle} from "./stack";
import {clamp,dt} from "./numeric";
import {deflect,type Person} from "./safety";

// Long axes face the water. Each pitch leaves room for the previous tiers
// lying flat, with the next pivot just inside the falling top tier's reach.
export const lane=-1.2;
export function row(alternate=false){
 return (alternate?[4,2,3,3,4]:[4,3,2,3,4]).map((height,id)=>{
  const x=alternate&&id===2?-10.2:[-26,-15.5,-7.6,-2.3,5.6][id];
  return {id,x,z:lane,owner:-1,start:-1,age:0,drift:false,unsafe:false,chain:0,impulse:0,struck:0,
   phase:"up" as "up"|"tip"|"settled"|"clear",
   tiers:Array.from({length:height},(_,i)=>({id:i,x,z:lane,y:1.2955+i*2.591,
    l:1.219,w:3.029,yaw:0,roll:0,vx:0,vz:0,quiet:0,diverted:false}))};
 });
}
export type Pile=ReturnType<typeof row>[number];
export function apron(p:Pile):Box{
 const reach=2.595*p.tiers.length;
 return {x:p.x+reach/2,z:lane+(p.drift?2:0),l:reach/2,w:p.drift?5.1:3.1,yaw:0};
}
export function publish(revision:number,piles:Pile[],bays:Obstacle[]){
 const boxes:Obstacle[]=[];
 for(const p of piles){
  if(p.phase==="clear")continue;
  if(p.phase!=="settled")boxes.push({id:p.id,x:p.x,z:lane,l:1.219,w:3.029,yaw:0});
  else for(const {id,x,z,l,w,yaw} of p.tiers)boxes.push({id:100+p.id*4+id,x,z,l,w,yaw});
 }
 for(const b of bays)boxes.push({...b,id:200+b.id});
 return {revision:revision+1,boxes,blocked:boxes.some(o=>!!contact(o,road))};
}
export function topple(p:Pile,tick:number,owner:number,impulse:number,lever:number,drift=false,chain=1){
 if(p.phase!=="up"||impulse*lever<40500)return false;
 Object.assign(p,{phase:"tip",start:tick,owner,impulse,drift,chain});return true;
}
export function fall(p:Pile,people:Person[],fault:()=>void){
 const age=++p.age,r=critical*Math.min(age/19,1);
 for(const t of p.tiers){
  if(t.diverted){t.quiet++;continue}
  const old={x:t.x,z:t.z},h=1.2955+t.id*2.591;
  const u=clamp((age-19)/(48+t.id*7),0,1),ease=u*u*(3-2*u);
  const pivot=1.219*(1-cos(r))+h*sin(r);
  t.roll=r+(Math.PI/2-r)*ease;
  t.x=p.x+pivot+(1.3+2.595*t.id-pivot)*ease;
  t.z=lane+(p.drift?4.5*ease:0);
  t.y=(h*cos(r)+1.219*sin(r))*(1-ease)+1.219*ease;
  t.l=1.219*cos(t.roll)+1.2955*sin(t.roll);
  t.vx=clamp((t.x-old.x)/dt,-20,20);t.vz=clamp((t.z-old.z)/dt,-20,20);
  if(deflect(t,old,people)){
   fault();t.diverted=true;t.vx=t.vz=t.roll=0;t.y=1.2955;t.l=1.219;
  }
  t.quiet=u===1&&Math.abs(t.vx)+Math.abs(t.vz)<.01?t.quiet+1:0;
 }
 if(p.tiers.every(t=>t.quiet>=15)){p.phase="settled";return true}
 return false;
}
// Only the pressure impulse from the shared rigid-body solver can start
// another stack. The falling clip supplies velocity, the footing takes recoil.
export function transfer(p:Pile,q:Pile,tick:number){
 if(q.phase!=="up"||p.phase!=="tip"||q.id!==p.id+1)return false;
 for(const t of p.tiers){
  if((p.struck&(1<<t.id))||t.diverted||t.vx<=0||t.y-t.l>q.tiers.length*2.591)continue;
  const striker={...body(0,t.x,t.z),...t,mass:2250};
  const target={...body(0,q.x,q.z),l:1.219,w:3.029,mass:2250*q.tiers.length};
  const j=resolve(striker,target);
  if(j)p.struck|=1<<t.id;
  // Compare impact moments with the loader's 0.55 m push point.
  if(j&&topple(q,tick,p.owner,j,t.y/.55,false,p.chain+1))return true;
 }
 return false;
}
