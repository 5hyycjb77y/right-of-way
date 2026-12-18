import assert from "node:assert/strict";
import {withModelPacks} from "../../../../moves-answer/packages/bim-kernel/src/packs";
import {checkTurnMove,type TurnMove} from "../../../../moves-answer/packages/bim-lint/src/moves";
import {buildWorks} from "../world";
import {seedWorksToys} from "../toys";
import {terrainBounds} from "../terrain-proof";
import {apply,tin} from "../author";
import {seedCrossing} from "../mech/toys/crossing";
import {readRailDatum} from "../mech/toys/rail";
import compact from "../works-map.compact.json";
const results=[];
for(const old of [false,true]){
  const {model}=buildWorks({compactYard:old});
  const m=old?seedCrossing(model,readRailDatum(compact)):seedWorksToys(model);
  const datum=readRailDatum(old?compact:buildWorks().map);
  const spec:TurnMove={kind:"turn",partId:"d13-arm-north",localAxis:[0,-1,0],localPivotMm:[-(datum.laneWidth+2000)/2,0,0],fromDeg:90,toDeg:0};
  const raw=checkTurnMove(m,spec,[]);
  const check=(model:typeof m)=>withModelPacks(model.modelId,()=>checkTurnMove(model,spec,[]));
  const native=check(m),bounds=terrainBounds(m);
  assert.equal(raw.state,"not-proven");
  assert.deepEqual(raw.unresolvedEvidence.map(e=>e.obstacleId).sort(),bounds.map(e=>e.id).sort());
  assert.equal(native.state,"clear");
  assert.equal(native.unresolvedEvidence.length,0);
  assert(bounds.length===(old?4:2)&&bounds.every(b=>b.armFloorMm===1525&&b.verticalGapMm>=305));
  const coverage=native.coverage.filter(e=>bounds.some(b=>b.id===e.id));
  assert.equal(coverage.length,bounds.length);assert(coverage.every(e=>e.grade==="outer"));
  // An extra proposed TIN physically cuts the final arm pose. Its outer
  // representation can withhold permission but cannot certify an exact hit.
  const x=datum.crossingX/1000,y=datum.y/1000+6;
  const cut=apply(m,tin("ArmControl",x-1,x+1,[[y-1,1.7],[y+1,1.7]]));
  const held=check(cut);assert.equal(held.state,"not-proven");
  assert(held.unresolvedEvidence.some(e=>e.obstacleId==="gs-armcontrol"));
  assert.deepEqual(checkTurnMove(m,spec,[]).unresolvedEvidence,raw.unresolvedEvidence);
  results.push({map:old?"compact":"v3",raw:raw.state,unresolved:raw.unresolvedEvidence,
    scoped:native.state,coverage,bounds,raisedTin:held.state,control:held.unresolvedEvidence});
}
console.log(JSON.stringify(results,null,2));
