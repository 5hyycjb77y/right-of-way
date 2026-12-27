import assert from 'node:assert/strict';
import {site,eyeClear,plain} from '../station9/site';
import {quay} from '../station9/inlet';
import {floorAt,tread} from '../station9/footing';
const map=site(true,true,undefined,true,true,true);
const boxes=map.obstacles.filter(o=>o.kind==="box");
let n=0;
const families=new Set<string>();
// Sweep across both faces and past the corners of every actual wall, rail,
// trunk and divider. An independent midpoint probe catches skipped boxes.
for(const o of boxes){
 if(o.kind!=="box")continue;
 const angle=(o.rotDeg||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const x=(o.x[0]+o.x[1])/2000,y=(o.y[0]+o.y[1])/2000;
 const z=/^Chester (rail|wing)/.test(o.id)?quay(y)+.65:(o.z[0]+o.z[1])/2000;
 const w=(o.x[1]-o.x[0])/2000,d=(o.y[1]-o.y[0])/2000;
 if(w<=0||d<=0)continue;
 const pt=(f:number,l:number)=>({x:x+c*f-s*l,y:y+s*f+c*l,z});
 for(const side of [-1,1])for(const off of [-.98,0,.98]){
  const a=pt((w+1)*side,d*off),b=pt(-(w+1)*side,d*off);
  if(/^Chester (rail|wing)/.test(o.id))a.z=b.z=quay(a.y)+.65;
  const k=eyeClear([o],a,b);
  assert(k>0&&k<.5,o.id+" hidden");
  assert((w+1)*(1-2*k)>w,o.id+" camera inside");n++;
 }
 families.add(o.id.split(/[ /-]/)[0]);
}
assert(n>100);console.log(n,"sightlines,",families.size,"name groups");
let p={x:197,y:10,z:floorAt(197,10)!};
for(let i=0;i<720;i++)p=tread(p,.05,0,null,()=>false)??p;
assert(p.x>232);console.log("walked the apron to",p);
assert(boxes.some(o=>o.id.startsWith("T01/fixed/")));
assert(!boxes.some(o=>o.id==="T01"));
for(const o of boxes)assert(!plain("Blocked · "+o.id).includes("to something"));
console.log("Gantry supports retained, all obstacle prompts named");
