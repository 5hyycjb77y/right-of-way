import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {barTicks,fadeSeconds,gpPressure,IntensityTimeline,type Pressure} from "../prix/score-timeline";
const tape=JSON.parse(gunzipSync(readFileSync("checks/fixtures/prix.json.gz")).toString());
function run(f:(t:number)=>Pressure,steps:number){
 const lens=new IntensityTimeline(),out=[];
 for(let t=0;t<=steps;t++){const e=lens.step(f(t));if(e)out.push(e)}
 for(const [i,e] of out.entries()){
  assert.equal(e.tick,Math.ceil(e.bar*barTicks-1e-9));
  if(i)assert(e.tick-out[i-1]!.tick>=240);
 }
 return out;
}
const byTick=new Map<number,typeof tape.events>();
for(const e of tape.events)byTick.set(e.tick,[...(byTick.get(e.tick)??[]),e]);
const finish=tape.events.find((e:{kind:string})=>e.kind==="finish")?.tick??tape.inputs.length;
const real=()=>run(t=>({...gpPressure(t,byTick.get(t)??[]),endTick:finish}),finish);
const r=real();assert.deepEqual(r,real());assert(r.length,"archived finish timing exercises a switch");
const controls=run(t=>({tick:t,endTick:3900,hold:t===245,locked:t>=251&&t<290,walkerAdvisory:t===258}),3900);
assert.deepEqual(controls.map(e=>e.level),[2,1,3]);
assert(controls[1]!.tick>=289+480);
assert(controls[2]!.tick>=2100);
const contest=run(t=>({tick:t,contested:t>=250&&t<=420}),1200);assert.deepEqual(contest.map(e=>e.level),[3,1]);
const fake=gpPressure(300,[{kind:"contact",proof:{state:"blocked",contact:{}}}]);
assert(!fake.certifiedBlocked);assert(gpPressure(300,[{kind:"contact",proof:{state:"blocked",contact:{},witness:{}}}]).certifiedBlocked);
assert(Math.abs(fadeSeconds-24/7)<1e-12);
console.log(JSON.stringify({archivedTicks:tape.inputs.length,archivedEvents:tape.events.length,archivedSwitches:r,controls,contest,fadeSeconds}));
