import {Seat} from "../toys/seat";
import {site,prepare} from "../toys/plant";
import {barrier,restore,save,type Tape} from "../toys/timeline";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
async function test(){
 const tape:Tape=JSON.parse(readFileSync("proof/shift-save.json","utf8")).tape;
 const s=await site(2),shadow=await site(2);
 const b=new Seat(s.m);
 await restore(b,tape.seed,tape,o=>prepare(shadow,{id:o.id,far:o.far}),async()=>{throw Error("unexpected recovery")});
 assert.deepEqual(save(b,tape.seed),tape);
 assert(b.ticks.length<=1024&&!b.trace.length);
 const q=new Seat(s.m);q.cutAt=1;q.world.terrain={...q.world.terrain,stage:"cut"};
 for(const id of ["T06","T04","T05","T02"] as const)assert(q.request(id));
 assert.equal(q.decide(true),false);assert.equal(q.decision,"");
 q.withdraw(4);q.decide(true);assert.equal(q.decision,"HOLD");
 q.withdraw(5);assert.equal(q.decision,"");
 while(q.tick<299)q.step();assert(!barrier(q));assert.equal(q.tick,299);
 s.game.close();shadow.game.close();
 console.log("Live Chrome replay matched",b.tick,b.release,"poses. Hold retry, cancellation, timing cap and slow barrier passed.");
}
test().catch(e=>{console.error(e);process.exitCode=1});
