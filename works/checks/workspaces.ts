import assert from "node:assert/strict";
import {parkedRigObstacles,r2Vehicle} from "../drive";
import {buildWorks} from "../world";
import {createWorksToys,seedWorksToys} from "../toys";
import {worksCrews} from "../traffic";
import {nearEquipment} from "../workspaces";
import {localScene} from "../mech/toys/parts";
import {apply,part} from "../author";
const {model,map}=buildWorks(), seeded=seedWorksToys(model);
const all=createWorksToys(seeded,true), filtered=createWorksToys(seeded);
const fleet=worksCrews(map.flatPadsM);
const inWay=parkedRigObstacles({id:"deck-control",type:"flatbed",vehicle:r2Vehicle("flatbed"),x:-11000,y:10000});
assert.ok(inWay.every(nearEquipment));
const pad=fleet.flatMap(parkedRigObstacles);
assert.ok(!pad.some(nearEquipment));
const held:string[]=[];
for(let tick=0;tick<36;tick++){
  const nearby=tick<6?inWay.map(p=>({...p,grade:"exact" as const})):tick<12?inWay:[];
  const crewBoxes=[...pad,...nearby];
  const a=all.step(crewBoxes) as {scheduled:string|null;logs:readonly {call?:{text:string}}[]};
  const b=filtered.step(crewBoxes) as typeof a;
  const messages=(r:typeof a)=>r.logs.map(l=>l.call?.text).filter((s):s is string=>!!s);
  assert.equal(a.scheduled,b.scheduled);
  assert.deepEqual(messages(a),messages(b));
  assert.deepEqual(all.obstacles(),filtered.obstacles());
  assert.deepEqual(all.stats(),filtered.stats());
  held.push(...messages(a).filter(t=>t.startsWith("Bridge held")));
}
assert.ok(held.some(m=>m.includes("deck-control")),JSON.stringify(held));
assert.ok(held.some(m=>m.includes("not proven")),JSON.stringify(held));
// Same object can reuse a static projection. A model edit must expose a new
// obstacle immediately, even where a prior query returned empty pavement.
function select(m:typeof model){
  return localScene(m,[-16500,4390,-1000],[5000,15610,21000],["d10-bridge-leaf"]);
}
const before=select(seeded),after=select(apply(seeded,part("added-under-bridge",-4000,10000,8100,1000,1000,1000)));
assert.equal(select(seeded),before);
assert.notEqual(after,before);
assert.ok(!before.elements["added-under-bridge"]&&after.elements["added-under-bridge"]);
console.log(JSON.stringify({ticks:36,allDriversCompared:6,held,remoteLayers:pad.length,
  oneTickComparison:"driver selection, game calls, accepted obstacles, cumulative rig counts",
  realModelEditInvalidatedProjection:true,disagreements:0},null,2));
