import assert from "node:assert/strict";
import {apply,part} from "../author";
import {buildWorks} from "../world";
import {bridgeParts} from "../mech/toys/bridge";
import {scissorParts} from "../mech/toys/scissor";
import {readBox} from "../mech/toys/solids";
import {checkTurnMove,checkStraightMove} from "../../../../moves-answer/packages/bim-lint/src/moves";
import {shiftM,shiftMm} from "../layout";

// Moves treats every civil TIN as unknown. Exclude only surfaces whose entire
// vertex hull is disjoint in plan from the union of both swept workspaces.
// A triangle cannot leave the axis-aligned bounds of its vertices.
function checkedScene(originalYard=false) {
  const {model}=buildWorks({originalYard});
  const [dx,dy]=originalYard?[0,0]:shiftM("zone-crane-yard");
  const windows=[[-16.01,4.39,4.01,15.61],[-144.76+dx,76.49+dy,-143.24+dx,79.01+dy]];
  const elements={...model.elements};
  for(const p of Object.values(elements))if(String(p.kind)==="civil.grading_surface"){
    const t=p as unknown as {linearUnit:string;points:{easting:number;northing:number}[]};
    assert.equal(t.linearUnit,"m");
    const x=t.points.map(q=>q.easting),y=t.points.map(q=>q.northing);
    assert.ok(x.length>=3&&[...x,...y].every(Number.isFinite));
    for(const [a,b,c,d] of windows)
      assert.ok(Math.max(...x)<a||Math.min(...x)>c||Math.max(...y)<b||Math.min(...y)>d,p.id+" in moving footprint");
    delete elements[p.id];
  }
  return {...model,elements};
}
const model=checkedScene();
const obstacle="blocked-travel-probe";
function bridge(withBlock=false,original=false) {
  let m=bridgeParts().reduce(apply,original?checkedScene(true):model);
  const leaf=readBox(m,"d10-bridge-leaf");
  assert.deepEqual(leaf.centre,[-6000,10000,-150]);
  assert.deepEqual(leaf.size,[20000,11200,300]);
  if(withBlock)m=apply(m,part(obstacle,-4000,10000,8100,1000,1000,1000));
  const sweep=(fromDeg:number,toDeg:number)=>checkTurnMove(m,{kind:"turn",partId:leaf.id,localAxis:[0,-1,0],
    localPivotMm:[-leaf.size[0]/2,0,original?0:leaf.size[2]/2],fromDeg,toDeg},[]);
  const full=sweep(0,90);
  // Refine an indeterminate arc into contiguous intervals, never pose samples.
  const spans=full.state==="not-proven"?[0,1,2,3,4,5,6,12,30,60,90]:[0,90];
  const results=spans.length===2?[full]:spans.slice(1).map((to,i)=>sweep(spans[i],to));
  const state=results.some(r=>r.state==="blocked")?"blocked":results.every(r=>r.state==="clear")?"clear":"not-proven";
  return {state,hit:results.flatMap(a=>a.contacts.map(c=>c.obstacleId)),uncertain:results.flatMap(a=>a.unresolvedEvidence),
    initial:full.state,spans,counts:results.map(r=>r.state),minimumMm:state==="clear"?Math.min(...results.map(r=>r.minimumClearance!.lowerMm)):null};
}
function lift(withBlock=false,original=false) {
  const [dx,dy]=original?[0,0]:shiftMm("zone-crane-yard");
  const x=-144000+dx,y=77750+dy;
  let m=scissorParts(x,y).reduce(apply,original?checkedScene(true):model);
  const platform=readBox(m,"d10-scissor-platform");
  assert.deepEqual(platform.centre,[x,y,-100]);
  assert.deepEqual(platform.size,[1500,2500,200]);
  if(withBlock)m=apply(m,part(obstacle,x,y,1830,600,600,50));
  const a=checkStraightMove(m,{kind:"slide",partId:platform.id,localAxis:[0,0,1],fromMm:0,toMm:3200},[]);
  return {state:a.state,hit:a.contacts.map(c=>c.obstacleId),uncertain:a.unresolved};
}
const result={bridge:bridge(),lift:lift(),blockedBridge:bridge(true),blockedLift:lift(true),
  v2Bridge:bridge(false,true),v2Lift:lift(false,true)};
console.log(JSON.stringify(result,null,2));
assert.ok(result.v2Bridge.hit.includes("bridge-hinge")&&result.v2Bridge.hit.includes("west-bank")&&result.v2Bridge.hit.includes("east-bank"));
assert.ok(result.v2Lift.hit.includes("shed-loft")&&result.v2Lift.hit.some(id=>id.startsWith("apron-zone-crane-yard")));
for(const r of [result.bridge,result.lift])assert.equal(r.state,"clear");
for(const r of [result.blockedBridge,result.blockedLift]){
  assert.equal(r.state,"blocked");assert.ok(r.hit.includes(obstacle));
}
