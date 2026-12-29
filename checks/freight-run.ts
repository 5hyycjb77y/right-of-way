import assert from "node:assert/strict";
import * as T from "three";
import type {Unit} from "../machines/free";
import {freightSurface,rows} from "../station9/freight-road";
import {freightView} from "../station9/freight-view";
import {paved} from "../station9/paving";
import {FreightRun,routes,type Line} from "../station9/freight-run";

// Every drawn triangle, including the graded margins, sampled at its rendered centroid.
const scene=new T.Scene();
freightView(scene);
const mesh=scene.getObjectByName("South · Freight Run") as T.Mesh;
const pos=mesh.geometry.getAttribute("position");
assert.equal(pos.count,3960*3);
let worst=0;
for(let i=0;i<pos.count;i+=3){
 const a=new T.Vector3().fromBufferAttribute(pos,i);
 const b=new T.Vector3().fromBufferAttribute(pos,i+1);
 const c=new T.Vector3().fromBufferAttribute(pos,i+2);
 const p=a.add(b).add(c).multiplyScalar(1/3);
 worst=Math.max(worst,Math.abs(p.y-paved(p.x,-p.z)));
}
assert.ok(worst<.0001,String(worst));
for(const i of [0,90,180]){
 const [x,y,z,bank]=rows[i];
 assert.deepEqual([y,z,bank],[-420,.026,0]);
 for(const k of [-.01,0,.01])assert.ok(Math.abs(paved(x+k,y)-.026)<.0001);
}
assert.equal(freightSurface.faces.length,3960);
function fixture(line:Line){
 const lap=new FreightRun();lap.select(line);
 const unit={c:{v:1,pose:{h:0,x:0,y:0}},t:"pickup"} as unknown as Unit;
 let tick=0;
 function sample(x:number,n=-420,u=unit){
  u.c.pose.x=x*1000;u.c.pose.y=n*1000;lap.observe(u,tick++);
 }
 sample(23.85);sample(24);
 assert.equal(lap.began,1);
 return {lap,sample,unit};
}
for(const line of ["Belt","Bridge"] as const){
 const {lap,sample}=fixture(line);
 const [x,y]=line==="Belt"?[214,-100]:[64,-68];
 assert.match(lap.cue(x,y,"warning"),/^Wait/);
 assert.match(lap.cue(x,y,"closed"),/^Wait/);
 assert.match(lap.cue(x,y,"open"),/Open now/);
 for(const p of routes[line].path){
  const count=Math.ceil(p.length/.32);
  for(let j=1;j<=count;j++)sample(p.x+p.dx*p.length*j/count,p.n+p.dn*p.length*j/count);
 }
 assert.ok(lap.finish>0,lap.status);
 const finished=lap.finish;
 sample(24.25);assert.equal(lap.finish,finished);
 lap.select(line);assert.equal(lap.finish,0);
 for(const fault of ["change","jump","reverse","leave","walk"]){
  const f=fixture(line);
  if(fault==="change")f.sample(24.1,-420,{...f.unit});
  if(fault==="jump")f.sample(150);
  if(fault==="reverse")for(let j=1;j<=34;j++)f.sample(24-.25*j);
  if(fault==="leave")for(let j=1;j<=32;j++)f.sample(24,-420+j*.25);
  if(fault==="walk")f.lap.cancel("On foot");
  assert.equal(f.lap.began,-1,fault);assert.equal(f.lap.finish,0);
 }
 const f=fixture(line);f.lap.select(line);f.unit.c.pose.h=180;
 f.sample(23.9);f.sample(24.1);assert.equal(f.lap.began,-1);
 f.unit.c.pose.h=0;f.unit.c.v=-1;f.sample(23.9);f.sample(24.1);assert.equal(f.lap.began,-1);
 console.log(line,routes[line].total,"m",routes[line].turns.length,"turns");
}
console.log("Freight Run OK. Both lines, interruption checks, 3960 faces. Worst centroid difference",worst*1000,"mm");
