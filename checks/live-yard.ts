import "./cast-env";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {LiveYard,strokeHits} from "../station9/live-yard";
import {Yard} from "../works-xl/filled";
import {machineContacts} from "../station9/machine-contacts";
import {createUnit} from "../machines/free";
import {stand} from "../spine/referee";
import {slots} from "../works-xl/scenery";
import {pieces} from "../station9/props";
import {sceneryBytes,hasScenery} from "../web/scenery-src";

const base=new Yard(),yard=new LiveYard(base.machines);
const fixture:PathObstacle={kind:"box",id:"preserve",x:[0,1],y:[0,1],z:[0,1]};
const world:PathObstacle[]=[fixture,{...fixture,id:"T02/parked/0"}];
yard.connect(world,machineContacts(base.machines));
world.push(fixture);
const sample=(t:number)=>yard.load(Array(24).fill(t));
const states=yard.stations.map(s=>JSON.stringify(s.now.shapes.map(p=>[...p.slice(0,6),...p.slice(7)])));
const moved=new Set<string>();
for(const t of [1,51,109,203,377,529,732,851,970,1111,1260,1410,1623,1840,2371]){
 sample(t);
 for(const [i,s] of yard.stations.entries()){
  if(JSON.stringify(s.now.shapes.map(p=>[...p.slice(0,6),...p.slice(7)]))!==states[i])moved.add(s.m.id);
  for(const b of s.now.bodies)assert([b.x,b.y,b.top,b.bottom,b.width,b.depth,b.yaw].every(Number.isFinite));
 }
}
assert.deepEqual([...moved].sort(),yard.stations.map(s=>s.m.id));
assert(!world.some(b=>b.id.includes("/parked/")));assert.equal(world[0],fixture);assert.equal(world.at(-1),fixture);
const body={id:"rail",x:0,y:0,bottom:.5,top:1,width:.1,depth:.1,yaw:0};
assert(strokeHits(body,{...body,x:2},{...body,x:.7,yaw:.61}));
assert(!strokeHits(body,{...body,x:2},{...body,x:.7,bottom:2,top:3}));
assert(strokeHits({...body,bottom:4,top:4.5},body,{...body,bottom:2,top:3}));
// A horizontal chute sweeps through the pin between two clear endpoints.
const pivot=222.36+.85*2.675;
const arm={...body,id:"T02/live/0",x:pivot+.9,y:-135,width:1.8,depth:.1};
const swung={...arm,x:pivot,y:-134.1,yaw:Math.PI/2};
const pin={...body,x:pivot+1.1,y:-133.9};
assert(!strokeHits(arm,arm,pin));assert(!strokeHits(swung,swung,pin));
assert(strokeHits(arm,swung,pin));
assert(!strokeHits(arm,swung,{...pin,x:pivot-1.1}));
const truck=createUnit("flatbed",0);
Object.assign(truck.c.pose,{x:-7000,y:10000,h:0,z:0});
const verdict=()=>checkSweptPath({start:stand(truck.c),vehicle:truck.c.def,segments:[{kind:"straight",length:0}],obstacles:world.filter(o=>o.id.startsWith("T04/"))}).state;
sample(809);assert.equal(verdict(),"clear");
for(let i=0;i<12;i++)yard.step([truck]);
assert.equal(yard.save()[3],809);assert.equal(yard.save()[0],821);
yard.step([],{x:-6,y:10});assert.equal(yard.save()[3],809);
yard.step([],{x:4.5,y:10,chairHeading:Math.PI});assert.equal(yard.save()[3],809);
yard.step([]);assert.equal(yard.save()[3],810);
assert.notEqual(verdict(),"clear");assert(yard.blocks(-6,10,.24,false));
const saved=yard.save(),before=JSON.stringify(world);
sample(0);assert(!yard.blocks(-6,10,.24,false));
yard.load(saved);assert.equal(JSON.stringify(world),before);
for(const bad of [[],null,Array(24).fill(-1),saved.map((x,i)=>i===1?x+1:x)])assert.throws(()=>yard.load(bad));
assert.deepEqual(yard.save(),saved);
yard.load(undefined);assert(yard.save().every(x=>x===0));
sample(179);yard.step([],{x:214,y:-125});assert.equal(yard.save()[8],179);assert.equal(yard.save()[1],179);
yard.step([]);assert.equal(yard.save()[1],180);assert.equal(yard.save()[8],180);
sample(1230);const car=()=>yard.stations[4].now.bodies.find(b=>b.id==="T05/car/0")!.x;
const x=car();sample(1233);assert(Math.abs(car()-x-.3)<1e-8);
// Displace a real car through a parked truck away from the crossing
// reservation. The 300 mm slot has to stop before entering its nose.
sample(1232);
Object.assign(truck.c.pose,{x:-225900,y:-164000,h:0});
const nose=truck.c.def.layers.reduce((p,l)=>Math.min(p,l.x[0]),Infinity);
truck.c.pose.x=-226300-nose;
yard.step([truck]);assert.equal(yard.save()[4],1232);
yard.step([]);assert.equal(yard.save()[4],1233);
// Isolated interference check at every station. Insert a tiny synthetic
// layer into a moving part at its proposed pose, including overhead work.
// This tests the machine-side interlock, not accessibility of the probe site.
const probe=createUnit("flatbed",0),confirmed:string[]=[];
for(const [i,s] of yard.stations.entries()){
 for(let tick=0;tick<1700;tick++){
  sample(tick);
  const before=s.now;
  sample(tick+1);
  const part=s.now.bodies.find(p=>{
   const old=before.bodies.find(a=>a.id===p.id);
   return old&&Math.hypot(old.x-p.x,old.y-p.y,old.top-p.top,old.yaw-p.yaw)>.00001;
  });
  if(!part)continue;
  const height=Math.round((part.bottom+part.top)*500);
  Object.assign(probe.c.pose,{x:Math.round(part.x*1000),y:Math.round(part.y*1000),h:0,z:0});
  probe.c.def={...probe.c.def,layers:[{...probe.c.def.layers[0],x:[-5,5],y:[-5,5],z:[height-5,height+5]}]};
  sample(tick);yard.step([probe]);
  assert.equal(yard.save()[i],tick,part.id+" ignored contact");
  yard.step([]);assert.equal(yard.save()[i],tick+1,part.id+" did not restart");
  confirmed.push(s.m.id);break;
 }
}
assert.equal(confirmed.length,24,confirmed.join(" "));
console.log("Independent machine holds and restarts",confirmed.join(" "));

const t=performance.now();for(let i=0;i<2400;i++)yard.step([]);
console.log("24 geometry changes, bridge and batch holds, release, chair, truck, save, native swept slots. ms/tick",((performance.now()-t)/2400).toFixed(3));
async function assets(){
 const files=new Set(["woods/atlas.png","woods/near.bin","woods/far.bin","scenery/yard-bits.glb"]);
 for(const p of [...pieces,...slots.flatMap(s=>s.places)])for(const suffix of ["","-far"])files.add("scenery/"+p.art+suffix+".glb");
 for(const f of files){
  const path=f==="scenery/mixer.glb"?"yard/mixer.glb":f==="scenery/mixer-far.glb"?"yard/mixer-lod1.glb":f;
  assert(hasScenery(f),f);assert(Buffer.from(await sceneryBytes(f)).equals(readFileSync("machines/"+path)),f);
 }
 console.log("Offline placement sources byte matched",files.size);
}
assets().catch(e=>{console.error(e);process.exitCode=1});
