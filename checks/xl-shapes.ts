// Eight radial approaches per target. Isolate the contacted assembly so no
// neighbouring fixture (tyre wall, pallet, other trees) can earn it a pass.
import "./xl-globals";
import assert from "node:assert/strict";
import {site} from "../station9/site";
import {dressing} from "../station9/neon";
import {forest,treeSolids} from "../station9/tree-solids";
import {practice} from "../machines/free";
import {setSceneHit} from "../station9/solid";
import {tread} from "../station9/footing";
import {benchHit} from "../station9/yard-frame";
import {prefilterSweptObstacles} from "../spatial";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
const world=site(),scene=dressing(true);
const log=treeSolids.find(t=>t.id==="dot-900")!,snag=treeSolids.find(t=>t.id==="dot-897")!;
const targets:[string,number,number,string][]=[
 ["log",log.x,log.y,"Tree "+log.id],["snag",snag.x,snag.y,"Tree "+snag.id],
 ["scaffold",-418,32,"scaffold"],["spoil",-356,-201,"spoil-3"],
 ["bleacher",197,431,"bleacher"],["barrel",-414,32,"barrel"]];
let count=0;
for(const [name,x,y,label] of targets){
 const tree=treeSolids.find(t=>"Tree "+t.id===label);
 const box=[...forest.trucks,...scene.trucks].find(t=>t.id.includes(label)&&Math.abs((t.x[0]+t.x[1])/2000-x)<.1)!;
 assert(box,name);
 const fixed={...world,obstacles:[box]};
 const hit=(a:number,b:number)=>tree?tree.shape!.touches(a,b,.26,2.03,.28):name==="bleacher"?benchHit(a,b,.26,2.03,.28):scene.touches(a,b,.26,2.03,.28);
 for(let k=0;k<8;k++){
  const angle=k*Math.PI/4,c=Math.cos(angle),s=Math.sin(angle);
  // Step inward in 10 mm centre increments using the live walking capsule.
  // Start inside the spacing to adjacent impact targets.
  let distance=name==="spoil"?4.8:name==="bleacher"?4:name==="scaffold"||name==="barrel"?2:4;
  const at=(r:number)=>hit(x+c*r,y+s*r);
  assert(!at(distance),name+" start "+k);
  for(;distance>0&&!at(distance);distance-=.01){}
  assert(distance>0&&at(distance)&&!at(distance+.01),name+" walk "+k);
  const g=practice(["flatbed","pumper"],fixed),truck=g.units[0].c;
  const yaw=k*45-180;
  Object.assign(truck.pose,{x:(x+13*c)*1000,y:(y+13*s)*1000,h:yaw});
  truck.v=18000;
  let ticks=0;
  while(truck.v&&ticks++<48)g.step([{throttle:1},{}]);
  const call=g.match.log.find(e=>e.call?.text.includes(box.id))?.call;
  assert(!truck.v&&call,JSON.stringify([name,k,truck.v,truck.pose,g.match.log.at(-1)]));
  const start={x:truck.pose.x,y:truck.pose.y,headingDeg:truck.pose.h};
  const segments=[{kind:"straight" as const,length:.01}];
  const parts=prefilterSweptObstacles(truck.def,start,segments,[box],60);
  const result=checkSweptPath({vehicle:truck.def,start,segments,obstacles:parts});
  assert.equal(result.state,"clear",name+" intrusion "+k);
  console.log(name,k*45,"foot boundary (m)",distance.toFixed(2),"stopped axle (m)",Math.hypot(start.x/1000-x,start.y/1000-y).toFixed(2),call!.text);
  count+=2;
 }
}
assert.equal(count,96);
setSceneHit(scene.touches);
// Where there used to be false walls. Test full traversal, not just an empty sample.
for(const offset of [-.50,.50]){
 let p={x:-418+offset,y:30.5,z:0};
 for(let i=0;i<100;i++)p=tread(p,0,.03,null,()=>false)??p;
 assert(p.y>33.4,JSON.stringify(p));
}
const stairs=new Set<number>();
let p={x:197,y:428.8,z:0};
for(let i=0;i<160;i++){
 const q=tread(p,0,.025,null,()=>false)??p;
 assert(Math.abs(q.z-p.z)<.205);p=q;stairs.add(Math.round(p.z*1000));
}
assert(stairs.size===12&&p.z>1.75&&p.y<432.62,JSON.stringify([p,[...stairs]]));
for(let i=0;i<137;i++)p=tread(p,0,-.025,null,()=>false)??p;
assert(p.z<.01,JSON.stringify(p));
assert(!scene.touches(-414+.42,32+.42,.26,2.03,.28));
assert(!scene.touches(-356+3.65,-201+2.85,.26,2.03,.28));
assert(!scene.touches(-356+3.2,-201,2.15,2.52,.28));
for(const [t,u,v] of [[log,-.876,-.482],[snag,-.551,.834]] as const)
 assert(!t.shape!.touches(t.x+u*1.15,t.y+v*1.15,.26,2.03,.28));
console.log("PASS",count,"radial probes, two open bays, 11 stair heights up/down, clear corners and deadwood flanks");
