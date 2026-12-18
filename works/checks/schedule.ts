import assert from "node:assert/strict";
import {ToyBank,ToyRig,CONTACT_HZ,MAX_BUSY_RIGS,MAX_LIVE_RIGS,MIN_BUSY_HZ} from "../mech/toys/rig";
import {TICK_HZ,type Match} from "../spine/contract";
import {buildWorks} from "../world";
import design from "../works-map.v3.json";

const {model}=buildWorks();
assert.deepEqual([TICK_HZ,CONTACT_HZ,MIN_BUSY_HZ,MAX_BUSY_RIGS,MAX_LIVE_RIGS],[60,20,10,6,8]);
assert.equal(design.maxLiveToysPerMatch,MAX_LIVE_RIGS);
assert.equal(design.toyScheduling.maximumBusy,MAX_BUSY_RIGS);
assert.equal(design.toyScheduling.minimumBusyHz,MIN_BUSY_HZ);
assert.equal(design.toyScheduling.tickHz,TICK_HZ);
assert.equal(design.toyScheduling.driversPerTick,1);
// Scheduling-only fixtures. The separate combined capture uses the actual six
// mechanisms and their physical colliders, with no stand-ins in the timed run.
function fixture(){
  const m:Match={seed:1,tick:0,model,crews:[],mech:new Map(),log:[],hashes:[]};
  const active=new Set<number>();
  const samples=Array.from({length:9},()=>[] as number[]);
  const rigs=samples.map((times,id)=>new ToyRig({
    id:"test-"+id,ready:()=>active.has(id),step:match=>{times.push(match.tick);return []},
    obstaclesFor:()=>[],sight:()=>({transmittance:1}),
  }));
  const bank=new ToyBank([]);
  function run(n:number){
    for(let i=0;i<n;i++){
      bank.preStep(m);
      bank.preStep(m); // same tick must be idempotent
      assert.ok(samples.filter(s=>s.at(-1)===m.tick).length<=1);
      m.tick++;
    }
  }
  return {m,active,rigs,samples,bank,run};
}
const rates=[];
for(let count=0;count<=6;count++){
  const {active,rigs,bank,m,run,samples}=fixture();
  for(let i=0;i<8;i++)assert.ok(bank.addRig(rigs[i],m));
  assert.ok(!bank.addRig(rigs[8],m));
  for(let i=0;i<count;i++)active.add(i);
  run(600);
  const hz=samples.slice(0,8).map(s=>s.length/10);
  assert.deepEqual(hz,Array.from({length:8},(_,i)=>i<count?Math.min(20,60/count):0));
  const largestGapTicks=Math.max(0,...samples.flatMap(s=>s.slice(1).map((n,i)=>n-s[i])));
  assert.ok(largestGapTicks<=6);
  rates.push({count,hz,largestGapTicks});
}
const {m,active,rigs,samples,bank,run}=fixture();
assert.throws(()=>new ToyBank(rigs),RangeError);
assert.throws(()=>new ToyBank([rigs[0],rigs[0]]),RangeError);
for(let i=0;i<6;i++){active.add(i);assert.ok(bank.addRig(rigs[i],m))}
run(60);
active.add(6);
assert.equal(bank.addRig(rigs[6],m),false);
active.delete(6);
assert.ok(bank.addRig(rigs[6],m));
assert.ok(bank.addRig(rigs[7],m));
active.add(6);active.add(7);
run(60);
const refused=bank.refusedIds.slice();
assert.deepEqual(refused,["test-6","test-7"]);
assert.equal(bank.capacityRefused,true);
assert.deepEqual(samples.map(s=>s.length),[20,20,20,20,20,20,0,0,0]);
active.delete(0);active.delete(4);
run(60);
assert.equal(bank.capacityRefused,false);
assert.deepEqual(samples.map(s=>s.length),[20,30,30,30,20,30,10,10,0]);
for(const sample of samples)assert.ok(sample.every((t,i)=>!i||t-sample[i-1]<=6));
console.log(JSON.stringify({liveCap:8,minimumHz:10,tickHz:60,rates,refusedWhileBusy:refused,
  seventhBusyAddRefused:true,ninthLiveAddRefused:true,acceptedAfterVacancy:true,
  duplicateTickIgnored:true,oneDriverPerTick:true},null,2));
