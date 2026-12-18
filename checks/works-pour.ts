import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {roster} from "../spine/bots";
import {Button} from "../spine/contract";
import type {WorksYardState} from "../works-yard";
import {decode,digest,encode,checkpoint} from "../spine/history";
import {saveRecord,validateArena} from "../spine/record";

async function main(){
 const crews=()=>roster().map(c=>({...c,human:true}));
 const g=await newMatch(5308,crews(),undefined,undefined,{map:"works",mode:"the-pour"});
 const {m}=g;
 try{
  g.warmup();
  assert.equal(m.crews.length,8);
  const team=Number(m.modeState.state.teams[0]),crew=m.crews.find(c=>c.team===team)!;
  const mixer=()=> (m.state.worksYard as WorksYardState).mixer;
  const action={...idle,buttons:Button.Use,action:{elementId:"works-mixer"}};
  const key=async()=>{
   await g.step({[crew.id]:action});
   await g.step({[crew.id]:idle});
  };
  const wait=async(condition:()=>boolean,n:number)=>{
   const end=m.tick+n;
   while(!condition()&&m.tick<end)await g.step();
   if(!condition())throw Error("D14 timeout "+JSON.stringify({mixer:mixer(),last:m.log.slice(-4)}).slice(0,1700));
  };
  const ids=new Set<string>();
  for(let leg=1;leg<=2;leg++){
   const start=m.tick;
   await key();
   await wait(()=>mixer().stage==="charging",900);
   const charge=m.tick;
   assert.equal(m.scores[team],leg-1);
   await wait(()=>mixer().stage==="loaded",610);
   const full=m.tick;
   assert(full-charge>=598&&full-charge<=601);
   assert.equal(mixer().volumeM3,8);
   assert.equal(m.scores[team],leg-1);
   await key();
   assert.equal(mixer().stage,"arrived",JSON.stringify(m.log.slice(-2)).slice(0,1000));
   assert.equal(m.scores[team],leg-1);
   const arrival=mixer().arrivedTick!;
   await wait(()=>m.tick-arrival>=32,42);
   await key();
   const receipt=mixer().receipt;
   assert(receipt&&mixer().stage==="delivered",JSON.stringify(mixer()).slice(0,1000));
   assert.equal(receipt.arrivalTick,arrival);
   assert.equal(receipt.crew,crew.id);assert.equal(receipt.basis,"certified");
   assert.equal(receipt.volumeM3,8);assert.equal(receipt.receiverGapMm,10);
   assert(receipt.dischargeTick>receipt.arrivalTick);
   assert(!ids.has(receipt.id));ids.add(receipt.id);
   const e=m.log.find(e=>e.modeEvent?.kind==="pour"&&e.modeEvent.pourId===receipt.id)?.modeEvent;
   assert(e?.kind==="pour"&&e.basis==="certified"&&e.volumeM3===8);
   assert.equal(e.receipt,JSON.stringify(receipt));
   assert.equal(m.scores[team],leg);assert.equal(m.scores[1-team],0);
   console.log(JSON.stringify({start,charge,full,receipt,score:m.scores}));
   await wait(()=>m.tick-receipt.dischargeTick>=32,42);
  }
  const save=JSON.parse(JSON.stringify(saveRecord(m),encode),decode);
  const replay=await newMatch(m.seed,crews(),undefined,save.worker,save.options);
  try{
   validateArena(save,replay.m);
   for(const f of save.inputs)await replay.step(f,true);
   assert.deepEqual(checkpoint(replay.m),save.final);
   assert.equal(digest(replay.m.log),digest(save.events));
   console.log("Two distinct charges, hauls and D11 scores. Eight-crew replay matched.",save.final);
  }finally{replay.close()}
 }finally{g.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
