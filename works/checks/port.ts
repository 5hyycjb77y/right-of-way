import assert from "node:assert/strict";
import {buildWorks} from "../world";
import {laneVehicles,obstaclesFromModel} from "../drive";
import {checkSweptPath,type PathObstacle} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {dockCrossing} from "../routes";
import site from "../works-map.v3.json";

const {model}=buildWorks();
const fixed=obstaclesFromModel(model);
const [a,b,c,d]=site.slots.bridge.leafM.map(v=>Math.round(v*1000));
const deckLimits:PathObstacle[]=[b,d].map((y,i)=>({
  kind:"box",id:i?"north-deck-limit":"south-deck-limit",x:[a,c],y:i?[y,y+5000]:[y-5000,y],
  z:[-10,6000],grade:"exact",clearance:60
}));
const rows=[];
for(const {vehicle,id} of laneVehicles())for(const outbound of [true,false]){
  assert.equal(dockCrossing(outbound,false),null);
  const {start,segments,goal,lanes}=dockCrossing(outbound,true)!;
  const result=checkSweptPath({vehicle,start,segments,obstacles:[...fixed,...deckLimits]});
  assert.equal(result.state,"clear",id+" "+JSON.stringify(result.firstContact));
  const ends=result.segments.at(-1)!.end;
  for(const [i,band] of [ends.x,ends.y,ends.h].entries()){
    const target=[goal.x,goal.y,goal.headingDeg*Math.PI/180][i];
    assert.ok(band[0]<=target&&target<=band[1]&&band[1]-band[0]<.001);
  }
  const limits=result.clearance.filter(c=>c.obstacle.endsWith("-deck-limit"));
  assert.equal(limits.length,2);
  const edge=Math.min(...limits.map(c=>c.lower));
  assert.ok(edge>=60);
  rows.push({id,outbound,state:result.state,edge,start,goal,lanes});
}
assert.equal(rows.length,12);
console.log(JSON.stringify({lengthM:Math.abs(rows[0].goal.x-rows[0].start.x)/1000,leafWidthMm:d-b,
  minimumEdgeMm:Math.min(...rows.map(row=>row.edge)),rows},null,2));
