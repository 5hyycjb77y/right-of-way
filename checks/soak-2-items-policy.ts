import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {load} from "./tape-doctor";

const seed=8004, fit=survey(false);
const config={seed,human:false,pick:"flatbed",round:1,items:true,bots:"fast"} as const;
const live=new Race(config,fit,"","last-gate"),inputs:number[]=[],trace=[live.fingerprint()];
while(!live.done&&inputs.length<36000){
 inputs.push(0); live.step(0); live.sync(); trace.push(live.fingerprint());
}
assert(live.done);
const wire=JSON.parse(JSON.stringify({format:"row/works-pit-1",itemRules:2,config,course:fit.id,inputs,
 events:live.events,final:live.fingerprint()}));
// Same explicit version-to-policy choice as the current native viewer.
const native=new Race(wire.config,fit,"",wire.itemRules===2?"last-gate":"archive-items1");
for(const [i,key] of wire.inputs.entries()){
 native.step(key);native.sync();assert.equal(native.fingerprint(),trace[i+1],"native tick "+(i+1));
}
assert.equal(native.fingerprint(),wire.final);assert.deepEqual(native.events,wire.events);
const dir=mkdtempSync(join(tmpdir(),"row-soak-items-"));
try{
 const path=join(dir,"current-item-rules-2.json");
 writeFileSync(path,JSON.stringify(wire));
 const tape=load(path)[0],probe=tape.make(),header=tape.header as {policy?:string};
 let firstDifferent=probe.hash()===trace[0]?null:0;
 for(let i=0;i<tape.ticks;i++){
  const before=probe.tick;probe.step();
  if(probe.hash()!==trace[i+1]&&firstDifferent===null)firstDifferent=i+1;
  if(probe.tick===before)break;
 }
 // Legacy stock archive control: no silent downgrade or change to its pins.
 const archive=load("Finish.json")[0].header as {policy?:string;itemRules?:number|null};
 assert.equal(archive.policy,"archive-items1");
 if(header.policy==="last-gate")assert.equal(firstDifferent,null,"correct policy must reproduce fresh tape");
 console.log(JSON.stringify({seed,format:wire.format,itemRules:wire.itemRules,ticks:wire.inputs.length,
  nativePolicy:"last-gate",nativeExact:true,doctorPolicy:header.policy,doctorComparedTicks:probe.tick,
  firstDifferent,doctorFinalExact:probe.hash()===wire.final,
  legacyArchivePolicy:archive.policy,legacyArchiveItemRules:archive.itemRules,
  scope:"check-only diagnostic policy comparison, not a native viewer failure"}));
}finally{rmSync(dir,{recursive:true,force:true})}
