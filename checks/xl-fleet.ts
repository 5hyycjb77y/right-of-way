// zsh heavy.sh zsh checks/run.sh xl-fleet
// XL follows the centre of the rig, with guided changes of heading at nodes.
// Run the pinned engine over each complete straight, including both endpoints.
// Timed barriers are open. Unguided steering, passing, operating attachments
// and clearance during closing cycles are outside this static check.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {checkSweptPath,type PathObstacle,type Vehicle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {garage} from "../garage";
import {vehicle} from "../machines/rig";
import {MACHINE_SPECS,responseTypes,toVehicle} from "../machines/spec";
import {MIXER} from "../works/mech/toys/pour";
import {FilledHeat} from "../works-xl/filled";
import {data,type Segment} from "../works-xl/track";

const fleet:[string,Vehicle][]=[
 ...garage.map((v):[string,Vehicle]=>[v.type,v]),
 ["mixer",MIXER],
 ...responseTypes.map((t):[string,Vehicle]=>[t,vehicle(t,{})]),
 ["broom-wide",toVehicle(MACHINE_SPECS.broom,{brush:"wide"})],
 ["telehandler-wide",toVehicle(MACHINE_SPECS.telehandler,{bucket:"wide"})],
];
const courses=data.courses.flatMap((_,i)=>Array.from({length:i===2?8:2},
 (_,mask)=>new FilledHeat(i,mask,{d17Trench:"off"},true)));
courses.push(new FilledHeat(4,0,{d17Trench:"off"},true));
assert.equal(courses.length,13);
assert.equal(new Set(fleet.map(([id])=>id)).size,11);
const {yard}=courses[0];
assert.equal(yard.sites.length,24,"Missing live sites in R2 fleet test");
const spans=new Map<string,Segment>(),turns=new Map<string,Segment>();
for(const {track} of courses){
 for(const [i,p] of track.path.entries()){
  const prev=track.path[(i+track.path.length-1)%track.path.length];
  assert.equal(prev.b,p.a);
  assert.equal(Math.abs(p.dx)+Math.abs(p.dy),1);
  assert(p.dx*p.dy===0);
  spans.set(p.id+"@"+p.a,p);
  if(prev.dx!==p.dx||prev.dy!==p.dy)turns.set(p.a,p);
 }
}
function wall(id:string,x0:number,y0:number,x1:number,y1:number):PathObstacle{
 return {id,kind:"box",x:[Math.floor(x0*1000),Math.ceil(x1*1000)],
  y:[Math.floor(y0*1000),Math.ceil(y1*1000)],z:[-1000,100000],grade:"outer"};
}
const solids=yard.machines.flatMap(m=>(m.solids??[]).map((r,i)=>wall(m.id+"-"+i,...r)));
assert(solids.length>0);
function sweep(p:Segment,rig:Vehicle){
 // Translate the rear-axle frame. The XL anchor is the longitudinal midpoint.
 const center=(Math.min(...rig.layers.map(l=>l.x[0]))+Math.max(...rig.layers.map(l=>l.x[1])))/2;
 const start={x:p.x*1000-center*p.dx,y:p.y*1000-center*p.dy,
  headingDeg:p.dx===1?0:p.dy===1?90:p.dx===-1?180:270};
 const w=p.width/2,rails=[-1,1].map(s=>{
  const off=s*(w+.05);
  return p.dx?wall("edge"+s,-700,p.y+off-.05,700,p.y+off+.05):
   wall("edge"+s,p.x+off-.05,-550,p.x+off+.05,550);
 });
 return checkSweptPath({vehicle:rig,start,segments:[{kind:"straight",length:p.len*1000}],obstacles:[...solids,...rails]});
}

const results=fleet.map(([id,rig])=>{
 let laneMm=Infinity,solidMm=Infinity,turnMm=Infinity;
 for(const p of spans.values()){
  const result=sweep(p,rig);
  assert.equal(result.state,"clear",id+" "+p.id+" "+JSON.stringify(result.firstContact??result.touchPossible));
  assert.equal(result.validTo,p.len*1000);
  assert.equal(result.clearance.length,solids.length+2);
  for(const c of result.clearance){
   assert(c.lower>0,id+" "+p.id+" "+c.obstacle);
   if(c.obstacle.startsWith("edge"))laneMm=Math.min(laneMm,c.lower);
   else solidMm=Math.min(solidMm,c.lower);
  }
 }
 // A disk encloses every yaw about the XL anchor. This is a conservative
 // extra check against solids at nodes, with no claim about wheel lock.
 const hx=(Math.max(...rig.layers.map(l=>l.x[1]))-Math.min(...rig.layers.map(l=>l.x[0])))/2;
 const hy=Math.max(...rig.layers.flatMap(l=>l.y.map(Math.abs)));
 const radius=Math.ceil(Math.hypot(hx,hy));
 for(const p of turns.values())for(const b of solids){
  assert(b.kind==="box");
  const x=1000*p.x,y=1000*p.y;
  const gap=Math.hypot(Math.max(0,x-b.x[1],b.x[0]-x),Math.max(0,y-b.y[1],b.y[0]-y))-radius;
  assert(gap>0,id+" turn envelope "+p.a+" "+b.id);
  turnMm=Math.min(turnMm,gap);
 }
 const row={id,laneMm:Math.floor(laneMm),solidMm:Math.floor(solidMm),turnMm:Math.floor(turnMm)};
 console.log(JSON.stringify(row));return row;
});
// The 12.2 m operating spreader must be retracted to the default 6.1 m
// travel setting. Detect a guard accidentally omitting the lane boundaries.
const gallery=[...spans.values()].find(p=>p.lane==="xl-gp-gallery")!;
const wide=sweep(gallery,toVehicle(MACHINE_SPECS.reach,{spreader:"40ft"}));
assert.notEqual(wide.state,"clear");
assert(wide.clearance.some(c=>c.obstacle.startsWith("edge")&&c.lower<=0));
const report={revision:2,courses:courses.length,directedSpans:spans.size,turns:turns.size,
 solids:solids.length,sweeps:fleet.length*spans.size,results};
writeFileSync("checks/out/xl-fleet.json",JSON.stringify(report,null,2)+"\n");
console.log("PASS open XL guided lanes,",report.sweeps,"sweeps,",spans.size,"directed spans,",turns.size,"turn nodes,",solids.length,"solids");
