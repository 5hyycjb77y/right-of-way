import assert from "node:assert/strict";
import {DEFAULT_SETTINGS, executeCommand, withUpgradePolicy, type Command, type ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {PackSet, withPackSet} from "../../../moves-answer/packages/bim-kernel/src/packs";
import {CIVIL_PACK} from "../../../moves-answer/packages/bim-pack-civil/src/pack";
import {PLUMBING_GAS_PACK} from "../../../moves-answer/packages/bim-pack-plumbing/src/pack";
import {biteFootprint as crossFoot, excavatorParts as crossParts, excavatorSpec as crossSpec, toyUtility as crossUtility} from "../mech/excavator";
import {flatPad as crossPad, planBite as crossBite, localGradePlanner as crossPlanner} from "../mech/dig";
import {biteFootprint as worksFoot, excavatorParts as worksParts, excavatorSpec as worksSpec, toyUtility as worksUtility} from "../works/mech/excavator";
import {flatPad as worksPad, planBite as worksBite, localGradePlanner as worksPlanner} from "../works/mech/dig";

const packs=PackSet.create([CIVIL_PACK,PLUMBING_GAS_PACK]);
const scope=<T>(f:()=>T)=>withPackSet(packs,f);
const pose=[10,-105,-10], env=[[9.9,10.1],[-105.1,-104.9],[-10.1,-9.9]] as const;
function run(m:ModelState,c:Command) {
  const r=scope(()=>withUpgradePolicy(()=>true,()=>executeCommand(m,c)));
  assert(r.ok,r.ok?"":r.error.message);
  return r.model;
}
async function audit(which: "Crossdock"|"Works") {
  const cross=which==="Crossdock";
  const start0:ModelState={modelId:"dig-turn",revision:0 as ModelState["revision"],elements:{},connections:[],settings:DEFAULT_SETTINGS};
  const lev=run(start0,{type:"create_level",levelId:"yard",name:"Dig Yard",elevationMm:0});
  const f=(cross?crossFoot:worksFoot)(pose,0,0), spec=(cross?crossSpec:worksSpec)(env,pose,0,0,32);
  const start=run((cross?crossParts:worksParts)("yard",0,0,pose).reduce(run,lev),(cross?crossPad:worksPad)("yard",f.x,0,3200,3600) as unknown as Command);
  const obstructed=run(start,(cross?crossUtility:worksUtility)("yard",f.x,f.y,-f.maxDepth+250));
  let pending!: ReturnType<typeof crossBite>|ReturnType<typeof worksBite>;
  scope(()=>{pending=cross?crossBite(start,obstructed,"yard",spec,pose,350,[],crossPlanner)
    :worksBite(start,obstructed,"yard",spec,pose,350,[],worksPlanner);});
  const planned=await pending;
  assert(!planned.ok);
  assert.equal(planned.call.basis,"certified");
  assert.match(planned.call.ref??"",/move-pave\.ts(?::93)?$/);
  console.log(JSON.stringify({which,call:planned.call}));
}
void (async()=>{await audit("Crossdock");await audit("Works");})().catch(e=>{console.error(e);process.exitCode=1});
