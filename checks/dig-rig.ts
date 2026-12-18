import assert from "node:assert/strict";
import { excavatorFixture } from "../../../moves-answer/packages/bim-lint/src/geometry/pave-chain-templates";
import { paveChain } from "../../../moves-answer/packages/bim-lint/src/geometry/pave-chain";
import { checkPaveChainWitness, type PaveChainWitnessIn } from "../../../moves-answer/packages/bim-lint/src/geometry/pave-chain-witness";
import { DEFAULT_SETTINGS,executeCommand,withUpgradePolicy,type ModelState,type Command } from "../../../moves-answer/packages/bim-kernel/src/index";
import { PackSet,withPackSet } from "../../../moves-answer/packages/bim-kernel/src/packs";
import { PLUMBING_GAS_PACK } from "../../../moves-answer/packages/bim-pack-plumbing/src/pack";
import { biteFootprint,DIG_ENVELOPE,LINE_ENVELOPE,excavatorParts,excavatorSpec,nativeDig,toyUtility } from "../mech/excavator";
const pk=PackSet.create([PLUMBING_GAS_PACK]);
const empty:ModelState={modelId:"d9-rig",revision:0 as ModelState["revision"],elements:{},connections:[],settings:DEFAULT_SETTINGS};
const run=(model:ModelState,c:Command)=>{
 const result=withPackSet(pk,()=>withUpgradePolicy(()=>true,()=>executeCommand(model,c)));
 assert(result.ok,result.ok?"":result.error.message); return result.model;
};
const level=run(empty,{type:"create_level",levelId:"yard",name:"Synthetic rig yard",elevationMm:0});
const q=[10,-105,-10];
const rig=excavatorParts("yard",0,0,q).reduce(run,level);
const fp=biteFootprint(q,0,0);
const spec=excavatorSpec(DIG_ENVELOPE,q,0,0,768);
const timed=(label:string,m:ModelState,s:typeof spec)=>{
 const t0=performance.now();
 const a=withPackSet(pk,()=>nativeDig(m,s,[]));
 console.log(label, JSON.stringify({state:a.state,count:a.count,unresolved:a.unresolved,summary:a.summary,ms:performance.now()-t0,first:a.cells.find(x=>x.verdict==="blocked"),firstUnknown:a.cells.find(x=>x.verdict==="not_proven")}));
 return a;
};
const a=timed("dig native full request",rig,spec);
const line=[50,-52.5,30];
const lineModel=excavatorParts("yard",0,0,line).reduce(run,level);
const b=timed("line native full request",lineModel,excavatorSpec(LINE_ENVELOPE,line,0,0,768));
const near=[[9.9,10.1],[-105.1,-104.9],[-10.1,-9.9]] as const;
const clear=timed("bite parked local box",rig,excavatorSpec(near,q,0,0,32));
const utility=run(rig,toyUtility("yard",fp.x,fp.y,-fp.maxDepth+250));
const guarded=timed("utility near bite",utility,excavatorSpec(near,q,0,0,32));
assert(utility.elements["d9-utility-s1"]?.kind==="run_segment");
assert.notEqual(guarded.state,"clear");
assert.equal(a.state,"clear");
assert.equal(b.state,"not-proven");
assert.equal(clear.state,"clear");
console.log(JSON.stringify({footprint:fp,wideStatus:a.state,overheadStatus:b.state,localStatus:clear.state,utility:guarded.coverage.find(x=>x.id==="d9-utility-s1")}));
for(const [label,input,status] of [["toy dig",DIG_ENVELOPE,"met"],["toy power line",LINE_ENVELOPE,"short"]] as const) {
  const t=performance.now(), f=excavatorFixture(), a=paveChain(f,input);
  const second=checkPaveChainWitness(a.witness as unknown as PaveChainWitnessIn,{receiving:f});
  assert.equal(a.witness.row?.status,status);
  assert.equal(second.status,"ok");
  console.log(label,status,"independent reader",second.status,Math.round(performance.now()-t),"ms");
}
