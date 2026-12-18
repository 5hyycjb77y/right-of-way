import assert from "node:assert/strict";
import {districtTrips,roadGraph} from "../routes";
import site from "../works-map.v3.json";
import {MACHINE_SPECS} from "../machines/r2-spec";

const down=districtTrips(true),raised=districtTrips(false);
const gates:Record<string,number[]>=site.gatesM;
assert.equal(down.speed*1000,MACHINE_SPECS.flatbed.maxSpeed);
assert.equal(down.speed,11);
for(const report of [down,raised]){
  const graph=roadGraph(site.lanes.filter(l=>report.bridgeDown||!site.slots.bridge.downOnly.includes(l.id)));
  const ids=[...graph.points.keys()];
  const best=ids.map(u=>ids.map(v=>u===v?0:graph.edges.get(u)!.get(v)?.m??Infinity));
  for(let k=0;k<ids.length;k++)for(let i=0;i<ids.length;i++)for(let j=0;j<ids.length;j++)
    best[i][j]=Math.min(best[i][j],best[i][k]+best[k][j]);
  assert.equal(report.pairs,21);
  assert.equal(new Set(report.trips.map(t=>[t.from,t.to].sort().join("/"))).size,21);
  for(const t of report.trips){
    assert.deepEqual(t.pathM[0],gates[t.from]);
    assert.deepEqual(t.pathM.at(-1),gates[t.to]);
    const steps=t.pathM.map(p=>ids.indexOf(p.join(",")));
    const sum=steps.slice(1).reduce((m,v,i)=>{
      const edge=graph.edges.get(ids[steps[i]])!.get(ids[v])!;
      assert.equal(edge.lane,t.route[i]);return m+edge.m;
    },0);
    assert.equal(sum,t.lengthM);
    assert.equal(sum,best[steps[0]][steps.at(-1)!]);
    if(!report.bridgeDown)assert.ok(t.route.every(id=>!site.slots.bridge.downOnly.includes(id)));
  }
}
assert.ok(raised.trips.every((t,i)=>t.lengthM>=down.trips[i].lengthM));
assert.ok(raised.trips.some((t,i)=>t.lengthM>down.trips[i].lengthM));
assert.ok(down.medianSec<=site.sizeJudgement.medianTargetS&&down.longestSec<=site.sizeJudgement.longestTargetS);
const centerlineM=site.lanes.map(l=>({id:l.id,m:l.polylineM.slice(1).reduce((length,p,i)=>
  length+Math.hypot(p[0]-l.polylineM[i][0],p[1]-l.polylineM[i][1]),0)}));
console.log(JSON.stringify({gatePolicy:site.gatePolicy,centerlineM,totalM:centerlineM.reduce((n,l)=>n+l.m,0),gatesM:gates,down,raised},null,2));
