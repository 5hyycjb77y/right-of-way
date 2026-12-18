import assert from "node:assert/strict";
import {measure,model} from "./measure";
import {createWorksToys,seedWorksToys} from "../toys";

const start=performance.now();
const bank=createWorksToys(seedWorksToys(model));
const seedAndInstallMs=Number((performance.now()-start).toFixed(5));
const ticks=process.argv.includes("--short")?120:3600;
const report=measure(bank,ticks);
const stats=report.rigs as {perRig:Record<string,{busyTicks:number;calls:number;accepted:number;held:number;elapsedHz:number}>};
console.log(JSON.stringify({...report,seedAndInstallMs},null,2));
assert.equal(Object.keys(stats.perRig).length,8);
const active=Object.keys(stats.perRig).filter(id=>stats.perRig[id].busyTicks>0);
assert.equal(active.length,6);
assert.deepEqual(active.sort(),Object.keys(report.tickByScheduledRigMs).sort());
for(const [id,r] of Object.entries(stats.perRig)){
  if(!active.includes(id)){assert.equal(r.calls,0);continue;}
  assert.equal(r.busyTicks,ticks,id);
  assert.equal(r.calls,ticks/6,id);
  assert.equal(r.accepted,ticks/6,id);
  assert.equal(r.held,0,id);
  assert.equal(r.elapsedHz,10,id);
  assert.equal(report.tickByScheduledRigMs[id].n,ticks/6,id);
}
