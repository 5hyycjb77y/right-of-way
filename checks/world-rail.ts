import assert from "node:assert/strict";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { garage, walker } from "../garage";
import { buildWorld, obstaclesFromModel, transmittance } from "../world";

const model=buildWorld();
const rails=obstaclesFromModel(model).filter(o=>o.id.startsWith("north-rail-"));
assert.equal(rails.length,47,"expected 41 real posts and 6 real rail spans");
const crossing=(vehicle:typeof walker,x:number)=>checkSweptPath({vehicle,
  start:{x,y:18000,headingDeg:90},segments:[{kind:"straight",length:4000}],obstacles:rails});
const blocked=garage.map(rig=>{
  const result=crossing(rig,0);
  assert.equal(result.state,"blocked",`${rig.type} crossed the guardrail`);
  return {rig:rig.type,solid:result.state};
});
const gapX=[-14000,14000];
for(const x of gapX){
  const result=crossing(walker,x);
  assert.equal(result.state,"clear",`walker could not use the ${x} mm gap`);
}
const walkerSolid=crossing(walker,0);
assert.equal(walkerSolid.state,"blocked","walker crossed through the continuous rail span");
let walkerPasses=0,walkerStops=0;
for(let x=-38000;x<=38000;x+=1000){
  const result=crossing(walker,x),canPass=gapX.some(center=>Math.abs(x-center)<=340);
  assert.equal(result.state,canPass?"clear":"blocked",`walker at x=${x} mm: passage outside the two certified gaps`);
  if(canPass)walkerPasses++;else walkerStops++;
}
const gapBlocked=garage.map(rig=>{
  for(const x of gapX) assert.equal(crossing(rig,x).state,"blocked",`${rig.type} fit the 1.3 m pedestrian gap`);
  return rig.type;
});

assert.equal(transmittance(model,{x:1000,y:18000,z:300},{x:1000,y:22000,z:300}),0,"low survey ray passed through the lower rail");
assert.equal(transmittance(model,{x:1000,y:18000,z:600},{x:1000,y:22000,z:600}),0,"survey ray passed through the upper rail");
assert.equal(transmittance(model,{x:1000,y:18000,z:500},{x:1000,y:22000,z:500}),1,
  "survey ray in the 100 mm vertical rail gap was blocked away from a post");
for(const x of gapX){
  assert.equal(transmittance(model,{x,y:18000,z:300},{x,y:22000,z:300}),1,`survey ray was blocked in the ${x} mm gap`);
  assert.equal(transmittance(model,{x,y:18000,z:600},{x,y:22000,z:600}),1,`survey ray was blocked in the ${x} mm gap`);
}
const shotClearance=garage.map(rig=>{
  const t=transmittance(model,{x:0,y:18000,z:rig.cab},{x:0,y:22000,z:rig.cab});
  assert.equal(t,1,`${rig.type} survey ray should pass above the 1.15 m guardrail`);
  return {rig:rig.type,cabMm:rig.cab,transmission:t};
});
console.log(JSON.stringify({railObstacles:rails.length,railCert:"checkSweptPath",blocked,
  walkerGaps:gapX,walkerSolid:walkerSolid.state,walkerSamples:{passes:walkerPasses,blocked:walkerStops},
  gapBlocked,lowShotAtRail:0,shotsAboveRail:shotClearance}));
