// zsh heavy.sh zsh checks/run.sh xl-ring
import assert from "node:assert/strict";
import type {Box,Rect} from "../works-xl/machine";
import {ring} from "../works-xl/ring";
import xl from "../works-xl/works-xl.json";
const apart=([l,b,r,t]:Rect,[x,y,X,Y]:Rect)=>l>X||b>Y||r<x||t<y;
const lots=ring.filter(m=>!m.id.startsWith("T"));
const toys=ring.filter(m=>m.id.startsWith("T"));
assert.equal(new Set(ring.map(m=>m.id)).size,ring.length);
assert.equal(toys.length,10);
const ramp:Rect=[242,6.475,244,32];
let fixed=0,moving=0;
for(const m of ring){
 const [l,b,r,t]=m.area;
 assert(apart(m.area,ramp),m.id+" obstructs the accessible ramp");
 assert.deepEqual(m.solids,[m.area]);
 for(const other of ring)if(m!==other)assert(apart(m.area,other.area),m.id+" overlaps "+other.id);
 const check:Box=(x,y,z,w,d,h,color,yaw=0,pitch=0)=>{
  assert([x,y,z,w,d,h,color,yaw,pitch].every(Number.isFinite)&&Math.min(w,d,h)>0,m.id+" invalid part");
  const u=Math.abs(w*Math.cos(pitch))+Math.abs(h*Math.sin(pitch));
  const dx=(Math.abs(u*Math.cos(yaw))+Math.abs(d*Math.sin(yaw)))/2;
  const dy=(Math.abs(u*Math.sin(yaw))+Math.abs(d*Math.cos(yaw)))/2;
  assert(x-dx>=l-1e-6&&x+dx<=r+1e-6&&y-dy>=b-1e-6&&y+dy<=t+1e-6,
   m.id+" art escaped footprint "+[x,y,z,dx,dy]);
 };
 m.build!((...a)=>{fixed++;check(...a)});
 if(toys.includes(m)){
  const pose=(tick:number)=>{
   const parts:Parameters<Box>[]=[];
   m.move!((...a)=>{parts.push(a)},tick);
   return parts;
  };
  const home=pose(0);moving+=home.length;
  assert.notDeepEqual(home,pose(107),m.id+" has stopped");
  for(let tick=0;tick<1080;tick++)m.move!(check,tick);
  assert.deepEqual(home,pose(0));
 }
}
// A sightline is a ray to a lot centre from 16.5 m behind a point on the
// road, inside ±35° of travel and 90 m range. Exclude any ray crossing a
// different ring footprint. Check each travel direction independently.
function cuts(x:number,y:number,u:number,v:number,rect:Rect){
 let lo=0,hi=1;
 for(const [p,d,l,r] of [[x,u,rect[0],rect[2]],[y,v,rect[1],rect[3]]]){
  if(d===0){if(p<l||p>r)return false;continue}
  const a=(l-p)/d,b=(r-p)/d;
  lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
 }
 return lo<=hi;
}
const covered=new Set<string>();
for(const lane of xl.lanes){
 const line=lane.polylineM,margin=lane.widthM/2+1;
 const seen=new Map<number,string>();
 for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],[c,d]=line[i];
  assert(a===c||b===d,"non-cardinal lane "+lane.id);
  const pavement:Rect=[Math.min(a,c)-margin,Math.min(b,d)-margin,Math.max(a,c)+margin,Math.max(b,d)+margin];
  for(const m of ring)assert(apart(m.area,pavement),m.id+" obstructs "+lane.id);
  if(!xl.appendOnlyLaneIds.includes(lane.id))continue;
  const len=Math.hypot(c-a,d-b);
  for(const sign of [1,-1]){
   const dx=(c-a)*sign/len,dy=(d-b)*sign/len;
   for(let p=0;p<=len&&!seen.has(sign);p+=2){
    const x=a+p*(c-a)/len-16.5*dx,y=b+p*(d-b)/len-16.5*dy;
    for(const m of lots){
     const [l,q,r,t]=m.area,u=(l+r)/2-x,v=(q+t)/2-y;
     if(Math.hypot(u,v)>90||Math.abs(u*dy-v*dx)>.7*(u*dx+v*dy))continue;
     if(ring.some(s=>m!==s&&cuts(x,y,u,v,s.area)))continue;
     seen.set(sign,m.id);break;
    }
   }
  }
 }
 if(xl.appendOnlyLaneIds.includes(lane.id)){
  assert.equal(seen.size,2,lane.id+" missing approach sightline");
  covered.add(lane.id);console.log(lane.id,...seen.values());
 }
}
assert.equal(covered.size,17);
console.log("PASS",covered.size,"outer lanes both ways,",lots.length,"lots,",toys.length,"machines,",fixed,"fixed parts,",moving,"moving parts");
