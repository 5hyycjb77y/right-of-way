import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildWorks} from "../world";
import {shiftMm} from "../layout";
import site from "../works-map.v3.json";
import {checkBotTick,laneVehicles,obstaclesFromModel} from "../drive";
import {StrokeIndex,travelDecision,solidBounds} from "../spatial";
import type {PathObstacle} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

const baseline=buildWorks({originalYard:true});
const originalHash=createHash("sha256").update(JSON.stringify(baseline)+"\n").digest("hex");
assert.equal(originalHash,"02efdc1bd7f0434b7284bb0968188f6cab351b34e2eb9e3698f5134fac41d40b");
assert.equal(obstaclesFromModel(baseline.model).length,271);
const {model,map}=buildWorks(), obstacles=obstaclesFromModel(model);
// Count both authored ownership and spatial inclusion. Multi-district queries
// union IDs, including boundary objects once. Dynamic poses are separate.
const counts:Record<string,{owned:number;intersecting:number}>={};
const active=new Set<string>();
for (const {zoneId,boundsM:{x,y}} of map.districts){
  const hits=obstacles.filter(o=>{
    const b=solidBounds(o);
    return b.left<=x[1]*1000&&b.right>=x[0]*1000&&b.bottom<=y[1]*1000&&b.top>=y[0]*1000;
  });
  if(["zone-forge","zone-batch"].includes(zoneId))for(const o of hits)active.add(o.id);
  counts[zoneId]={owned:obstacles.filter(o=>model.elements[o.id.split("#")[0]]?.partition?.zone===zoneId).length,
    intersecting:hits.length};
}
for(const {id,rectM:[x,y,u,v],cover} of site.laydowns){
  const owned=obstacles.filter(o=>model.elements[o.id.split("#")[0]]?.partition?.zone===id);
  assert.equal(owned.length,cover.length);
  assert.ok(owned.every(o=>{
    const b=solidBounds(o);
    return b.left>=x*1000&&b.right<=u*1000&&b.bottom>=y*1000&&b.top<=v*1000;
  }));
  counts[id]={owned:owned.length,intersecting:owned.length};
}
assert.equal(Object.values(counts).reduce((n,r)=>n+r.owned,0),obstacles.length);
const states={clear:0,blocked:0,"not-proven":0};
let probes=0,short=0;
const far:PathObstacle={kind:"box",id:"outside",x:[111000,115000],y:[88000,90000],z:[0,5000]};
const index=new StrokeIndex([far]);
assert.throws(()=>new StrokeIndex([far,far]),/Duplicate/);
for(const {vehicle} of laneVehicles())for(const h of [-90,-45,0,60,90,180,255])for(const sign of [-1,1]){
  const x=sign*16000,y=-16000;
  const c=Math.cos(h*Math.PI/180),s=Math.sin(h*Math.PI/180);
  const a=x+sign*c*15000,b=y+sign*s*15000;
  const wall:PathObstacle={id:"wall",kind:"box",x:[a-50,a+50],y:[b-6000,b+6000],z:[0,5000],rotDeg:h};
  const nearbyPost:PathObstacle={kind:"post",id:"bollard",at:[a-s*7000,b+c*7000],radius:200,z:[0,5000],clearance:8000};
  const transverse:PathObstacle={...wall,id:"long-rotated",
    x:[a-s*10000-12000,a-s*10000+12000],y:[b+c*10000-60,b+c*10000+60],rotDeg:h+90};
  const block:PathObstacle={...wall,x:[a-3500,a+3500],grade:"exact"};
  const cases:PathObstacle[][]=[[block,{...block,id:"equal-time"}],[wall],[{...block,grade:"outer"}],
    [{...nearbyPost,at:[a,b]}],[nearbyPost],[transverse],[{...wall,z:[12000,14000]}],[]];
  for(const live of cases) {
    const full=checkBotTick(vehicle,x,y,h,sign*30000,[far,...live]);
    const fast=index.check(vehicle,x,y,h,sign*30000,live);
    assert.deepEqual(travelDecision(fast.answer),travelDecision(full));
    const stationary=new StrokeIndex([far,...live]).check(vehicle,x,y,h,sign*30000);
    assert.deepEqual(stationary.answer,fast.answer);
    assert(!fast.nearby.includes(far));
    if(live.length===2)assert.equal(fast.answer.firstContact?.obstacle,"wall",JSON.stringify({h,sign,state:full.state,touches:full.touchPossible,halt:full.halt}));
    if(full.clearance.some(o=>o.required>0&&o.lower<o.required))short++;
    states[full.state]++;probes++;
  }
}
// Invalid rotations can never be silently culled as distant objects.
const invalid:PathObstacle={...far,rotDeg:NaN};
assert.deepEqual(new StrokeIndex([invalid]).check(laneVehicles()[0].vehicle,0,0,0,1).nearby,[invalid]);
assert.ok(states.blocked>0&&states["not-proven"]>0&&states.clear>0&&short>0);
// The original pad shuttles have almost no low-level obstructions. Deliberately
// cross the actual cabins, gantries and trench box as a second, nonempty audit.
const yard=new StrokeIndex(obstacles);
const layout:{target:string;move:[number,number,number,number]}[]=[
  {target:"hopper",move:[71000,-50000,0,24000]},
  {target:"rail",move:[-112000,-54000,0,-26000]},
  {target:"shed",move:[-144000,66000,90,30000]},
  {target:"trench",move:[57000,95800,0,28000]},
  {target:"furnace",move:[21500,27000,15,26000]},
  {target:"pump",move:[9500,98000,-90,26000]},
];
let retainedPairs=0;
const probeDistricts:Record<string,string>={hopper:"zone-batch",rail:"zone-rail-spur",shed:"zone-crane-yard",
  trench:"zone-dig",furnace:"zone-forge",pump:"zone-channel"};
const mapControls=layout.map(({target,move:local})=>{
  const [dx,dy]=shiftMm(probeDistricts[target]);
  const move=[local[0]+dx,local[1]+dy,local[2],local[3]];
  const actual=laneVehicles().map(({vehicle,id})=>{
    const [x,y,h,len]=move;
    const full=checkBotTick(vehicle,x,y,h,len,obstacles);
    const {nearby,answer}=yard.check(vehicle,x,y,h,len);
    const selected=new Set(nearby.map(o=>o.id));
    assert.deepEqual(travelDecision(answer),travelDecision(full));
    assert.deepEqual(answer.clearance,full.clearance.filter(c=>selected.has(c.obstacle)));
    assert.deepEqual(answer.segments[0].pairs,full.segments[0].pairs.filter(p=>selected.has(p.obstacle)));
    retainedPairs+=answer.segments[0].pairs.length;
    return {id,state:full.state,hit:full.firstContact?.obstacle??full.touchPossible[0]?.obstacle};
  });
  assert.ok(actual.some(r=>r.state!=="clear"),target+" should obstruct at least one rig");
  return {target,move,actual};
});
assert.ok(retainedPairs>0);
console.log(JSON.stringify({originalHash,staticSolids:obstacles.length,counts,forgeAndBatch:active.size,
  probes,states,short,disagreements:0,retainedPairs,mapControls,comparisons:["all travel fields","equal-time contacts","static vs live projection","invalid rotation fallback"]},null,2));
