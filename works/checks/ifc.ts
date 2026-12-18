import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {installFirstPartyAddOns} from "../../../../moves-answer/packages/bim-first-party/src/index";
import {exportIfc, importIfc, readStep, danglingReferences} from "../../../../moves-answer/packages/bim-ifc/src/index";
import type {BimElement} from "../../../../moves-answer/packages/bim-kernel/src/index";
import {buildWorks} from "../world";
import {start} from "../author";
import {chainMoveScene} from "../../../../moves-answer/packages/bim-lint/src/moves";
import type {ModelState} from "../../../../moves-answer/packages/bim-kernel/src/index";

installFirstPartyAddOns();
const {model}=buildWorks();
const before=Object.values(model.elements);
for(const [id,e] of Object.entries(model.elements))assert.equal(e.id,id);
function counts(es:readonly BimElement[]){
  const c:Record<string,number>={};
  assert.equal(new Set(es.map(e=>e.id)).size,es.length,"duplicate element IDs");
  for(const e of es)c[e.kind]=(c[e.kind]??0)+1;
  return c;
}
const exported=exportIfc({model,project:{id:"right-of-way-works",name:"The Works"},
  timeStamp:"2026-12-18T00:00:00Z",fileName:"works.ifc",author:"Right of Way"});
const {globalIds,...summary}=exported.report;
assert.deepEqual(danglingReferences(readStep(exported.text)),[]);
assert.equal(new Set(Object.values(globalIds)).size,Object.keys(globalIds).length,"IFC GUID collision");
writeFileSync("results/works.ifc",exported.text);
const plan=importIfc(exported.text,{model:start("works-ifc-roundtrip"),referenceId:"ref",sourceKey:"works",
  sourceId:"works", label:"Works IFC",disciplines:["architecture","structure","civil","electrical"]});
const original=counts(before), returned=counts(plan.records);
const back={...start("works-ifc-inspection"),elements:Object.fromEntries(plan.records.map(e=>[e.id,e]))};
// Compare complete world AABBs as multisets. This tests extents, not retention
// of the source parametric definitions, grid references or play semantics.
function physicalBounds(m:ModelState,kind:string){
  const boxes:string[]=[],unresolved:string[]=[];
  for(const [id,body] of chainMoveScene(m,{partId:""},[],[]).obstacleBodies){
    if(m.elements[id].kind!==kind)continue;
    const ps=body.pieces.flatMap(p=>p.points);
    if(!ps.length){unresolved.push(id);continue;}
    boxes.push((["x","y","z"] as const).flatMap(k=>{
      const xs=ps.map(p=>p[k]);
      return [Math.round(Math.min(...xs)),Math.round(Math.max(...xs))];
    }).join(","));
  }
  return {boxes,unresolved};
}
const geometry=Object.fromEntries(["wall","slab","part"].map(k=>{
  assert.equal(original[k],returned[k],k+" count");
  const src=physicalBounds(model,k), dest=physicalBounds(back,k);
  const remaining=[...dest.boxes];
  const missing=src.boxes.filter(b=>{
    const pos=remaining.indexOf(b);
    if(pos<0)return true;
    remaining.splice(pos,1);
    return false;
  });
  assert.equal(src.boxes.length,original[k]);
  assert.equal(dest.boxes.length,returned[k]);
  assert.deepEqual(missing,[],k+" missing solid bounds");
  assert.deepEqual(remaining,[],k+" extra solid bounds");
  return [k,{matchedBounds:src.boxes.length-missing.length,missing,extra:remaining,
    unresolvedBefore:src.unresolved,unresolvedAfter:dest.unresolved}];
}));
const {objectEvidence,...report}=plan.report;
// Re-import allocates fresh IDs. Compare wall solids independent of id and path direction.
function walls(es:readonly BimElement[]){
  return es.flatMap(e=>e.kind==="wall"?[JSON.stringify([
    ...[e.start,e.end].map(p=>[Math.round(p.x),Math.round(p.y)]).sort(),
    Math.round(e.thickness),Math.round(e.height)
  ])]:[]).sort();
}
assert.ok(original.wall>0);
assert.deepEqual(walls(plan.records),walls(before),"wall geometry changed at millimetre resolution");
const differences=Object.fromEntries([...new Set([...Object.keys(original),...Object.keys(returned)])]
  .map(k=>[k,(original[k]??0)-(returned[k]??0)]).filter(([,n])=>n!==0));
console.log(JSON.stringify({bytes:exported.bytes.length,uniqueGlobalIds:Object.keys(globalIds).length,
  source:before.length,original,returned,sourceMinusReadBack:differences,wallSolidsMatched:original.wall,
  geometry,export:summary,import:report},null,2));
