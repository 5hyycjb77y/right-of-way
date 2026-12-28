import bands from "./rain-bands.json";
import {roads} from "./creek-grade";
import {makeSite,advance} from "./flood-engine/water.mjs";
import {sha256Text} from "./flood-engine/hash.mjs";
import type {Plan} from "./ternwater";

// Game translation in metres per model second. The North Road station
// controls the existing creek clock and plant. Every gauge gets 600 s.
export const speed=10,anchor=10,stations=[...bands.map(b=>b.north),...roads,-460];
// Round distance first so half-second ties have the same magnitude on
// either side of the reference. Math.round(-23.5) alone gives -23.
export const lag=(north:number)=>Math.sign(anchor-north)*Math.round(Math.abs(anchor-north)/speed);
const offsets=stations.map(lag);
const model=sha256Text(JSON.stringify([1,bands,stations,offsets,600]));
export const startSecond=({start,duration}:ReturnType<Plan>)=>Math.floor(start*1800/(7200-duration)+1e-8);
export const isWet=(age:number,north:number)=>age>=lag(north)&&age<600+lag(north);
export function position(tick:number,plan:Plan){
 const cycle=Math.floor(tick/7200),local=tick%7200,p=plan(cycle);
 // Interpolate between the same integer-second endpoints as waterSlice.
 const at=(t:number)=>{
  const w=Math.min(p.duration,Math.max(0,t-p.start));
  return Math.floor(w*(600/p.duration)+1e-8)+Math.floor((t-w)*(1800/(7200-p.duration))+1e-8);
 };
 const a=local-local%6,sec=at(a)+(at(a+6)-at(a))*(local-a)/6;
 return sec>1500?sec-2400-startSecond(plan(cycle+1)):sec-startSecond(p);
}
export function rainField(from=0,fraction=0){
 const sites=stations.map((_,i)=>{
  const s=makeSite({terrainId:"Rain "+i,nx:1,ny:1,dx:1,zM:[0],stepMs:1000});
  s.carry.rain=fraction;return s;
 });
 const save=()=>({model,from,carry:sites.map(s=>s.carry.rain)});
 function resume(a:ReturnType<typeof save>,tick:number){
  if(!a||a.model!==model||!Number.isSafeInteger(a.from)||a.from<0||a.from%7200||a.from>Math.ceil(tick/7200)*7200||
   !Array.isArray(a.carry)||a.carry.length!==sites.length||!a.carry.every(v=>Number.isFinite(v)&&v>=0&&v<1))return false;
  from=a.from;sites.forEach((s,i)=>s.carry.rain=a.carry[i]);return true;
 }
 function sample(age:number,rate:number,road:number){
  const values=sites.map((s,i)=>{
   const t=age-offsets[i];
   if(t<0||t>=600)return 0;
   s.rainUmS=rate;
   const b=advance(s,1000);
   if(b.residual)throw Error("Front gauge imbalance");
   return b.in.rain;
  });
  if(values[bands.length+3]!==road)throw Error("North Road gauge out of phase");
  return {hills:values.slice(0,bands.length),town:values.slice(bands.length)};
 }
 return {save,resume,sample,active:(tick:number)=>tick>=from,
  sync:(carry:number)=>{for(const s of sites)s.carry.rain=carry}};
}
export function bindFront(state:ReturnType<ReturnType<typeof rainField>["save"]>,hillSeal:string){
 return sha256Text(JSON.stringify([hillSeal,state]));
}
