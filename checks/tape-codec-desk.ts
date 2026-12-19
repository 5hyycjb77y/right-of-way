import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decodeTape,encodeTape} from "../tape/codec";
import {site,prepare,bound} from "../toys/plant";
import {Seat} from "../toys/seat";
import {trial} from "../toys/trial";
import {restore,save,type Tape} from "../toys/timeline";

const load=(name:string)=>decodeTape(encodeTape(JSON.parse(readFileSync("checks/fixtures/"+name,"utf8"))));
async function tapes(){
 for(const file of ["shift-save.json","second-2.json","second-8.json"]){
  const {tape}=load(file) as {tape:Tape};
  const s=await site(tape.count),shadow=await site(tape.count);
  try{
   const b=new Seat(s.m);
   await restore(b,tape.seed,tape,o=>prepare(shadow,file==="shift-save.json"?{id:o.id,far:o.far}:bound(shadow.m,o)),
    async()=>{throw Error("unexpected Desk reset")});
   assert.deepEqual(save(b,tape.seed),tape);
   console.log(JSON.stringify({file,ticks:tape.tick,events:tape.events.length,match:true,proof:"native Desk save/restore"}));
  }finally{s.game.close();shadow.game.close()}
 }
 const src=load("toys-chrome.json") as {results:Array<{count:number;events:unknown[];hash:string;availability:any}>};
 for(const count of [2,8]){
  const seed=count===2?5308:5319, shadow=await site(count,seed), expected=src.results.find(r=>r.count===count);
  assert(expected);
  try{
   const observed=await trial(count,seed,o=>prepare(shadow,{id:o.id,far:o.far}),expected.availability);
   assert.deepEqual(observed.events,expected.events);assert.equal(observed.hash,expected.hash);
   console.log(JSON.stringify({file:"toys-chrome.json",count,events:observed.events.length,match:true,proof:"native Desk availability transcript"}));
  }finally{shadow.game.close()}
 }
}
tapes().catch(e=>{console.error(e);process.exitCode=1});
