import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, type ModelState, type Revision } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { Match } from "../spine/contract";
import { MAX_BUSY_RIGS, MAX_LIVE_RIGS, ToyBank, ToyRig } from "../mech/toys/rig";

function match(): Match {
  const model:ModelState={modelId:"toy-scheduler",revision:0 as Revision,elements:{},connections:[],settings:DEFAULT_SETTINGS};
  return {state:{},modeState:{},scores:[0,0],rng:1,seq:0,workerResults:[],replay:false,last:{},inputs:[],seed:1,
    model,tick:0,crews:[],mech:new Map(),log:[],hashes:[]} as Match;
}
function rig(id:string,busy:boolean,slots:number[]):ToyRig {
  return new ToyRig({id,ready:()=>busy,
    step:m=>{slots.push(m.tick);return [{tick:m.tick,call:{basis:"game-rule",text:"scheduler:"+id}}];},
    obstaclesFor:()=>[],sight:()=>({transmittance:1})});
}

const m=match(),slots=Array.from({length:MAX_LIVE_RIGS},()=>[] as number[]);
const rigs=slots.map((list,i)=>rig("schedule-"+i,i<MAX_BUSY_RIGS,list));
assert.equal(rigs.length,8);
const bank=new ToyBank(rigs);bank.onModelChange(m);
for(m.tick=0;m.tick<600;m.tick++){
  const log=bank.preStep(m),drivers=log.filter(e=>e.call?.text.startsWith("scheduler:"));
  assert(drivers.length<=1,"at most one driver may advance in a tick");
  assert.deepEqual(bank.preStep(m),[],"a second preStep in one tick must be inert");
}
for(let i=0;i<MAX_BUSY_RIGS;i++){
  assert.equal(slots[i]!.length,100,`busy rig ${i} receives 10 Hz over 600 ticks`);
  assert(slots[i]!.every((tick,j)=>!j||(tick-slots[i]![j-1]!)===6),`busy rig ${i} receives fair six-tick spacing`);
}
assert.deepEqual(slots.slice(MAX_BUSY_RIGS).map(s=>s.length),[0,0],"idle registered rigs take no slots");
const stats=bank.loadStats(m);
for(let i=0;i<MAX_BUSY_RIGS;i++)assert.equal(stats.perRigHz["schedule-"+i],10);
assert.equal(stats.perRigHz["schedule-6"],0);assert.equal(stats.perRigHz["schedule-7"],0);
assert.equal(stats.registered,8);assert.equal(stats.active,6);
assert.throws(()=>new ToyBank([...rigs,rig("ninth",false,[])]),/at most 8/);

const refusalMatch=match(),six=Array.from({length:6},(_,i)=>rig("busy-"+i,true,[]));
const refusalBank=new ToyBank(six);refusalBank.onModelChange(refusalMatch);
assert.throws(()=>refusalBank.register(refusalMatch,rig("seventh",true,[])),/6 are already busy/);
const overloaded=new ToyBank([...six,rig("over-capacity",true,[]),rig("idle",false,[])]);
const overloadedMatch=match();overloaded.onModelChange(overloadedMatch);
const refusal=overloaded.preStep(overloadedMatch).find(e=>e.call?.detail&&
  (e.call.detail as {code?:string}).code==="toy-bank-busy-capacity");
assert.equal(refusal?.call?.basis,"game-rule");
assert.equal(overloaded.loadStats(overloadedMatch).active,MAX_BUSY_RIGS);
console.log("ToyBank 8 registered / 6 busy: ",JSON.stringify(stats.perRigHz),"; idle [6,7]=0 Hz; 7th busy refused");
