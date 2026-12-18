import assert from "node:assert/strict";
import {checkpoint,encode,decode,digest} from "../spine/history";
import type {Match} from "../spine/contract";
import {inputBundles} from "../spine/sync";
const fixture={model:{elements:{}},tick:1,seed:5308,rng:901,seq:1,
 crews:[{id:"a",pose:{x:3},holdUntil:5,zones:["yard"]},{id:"b"}],modeState:{mode:"capture-the-beacon"},last:{a:{buttons:1}},scores:[0,0],workerResults:[],
 mech:new Map([["bay",{target:88}]]),state:{eventOrdinal:2,livingYardScheduler:{cursor:1},earthwork:{pending:{dueTick:120}},beacon:{dwell:{}},plan:{pending:new Map([["a",{x:1}]])}}} as unknown as Match;
const a=checkpoint(fixture);
for(const mutate of [(m:any)=>m.tick++,(m:any)=>m.last.a.buttons++,(m:any)=>m.crews.reverse(),(m:any)=>m.rng++,
 (m:any)=>m.crews[0].pose.x+=1e-6,(m:any)=>m.crews[0].holdUntil++,(m:any)=>m.mech.get("bay").target=0,
 (m:any)=>m.state.beacon.dwell.b=1,(m:any)=>m.state.plan.pending.get("a").x++,(m:any)=>m.seq++,
 (m:any)=>m.crews[0].zones.push("annex"),(m:any)=>m.modeState.mode="different",(m:any)=>m.state.eventOrdinal++,
 (m:any)=>m.state.livingYardScheduler.cursor++,(m:any)=>m.state.earthwork.pending.dueTick++]){
 const m=JSON.parse(JSON.stringify(fixture,encode),decode); assert.deepEqual(checkpoint(m),a);
 mutate(m);const b=checkpoint(m);assert.equal(a.sha,b.sha);assert.notEqual(a.continuation,b.continuation);
}
assert.notEqual(digest(-0),digest(0));console.log("15/15 continuation mutations detected, Map round trip and signed zero retained");
const packets=inputBundles([{a:1},{a:2},{a:3},{a:4},{a:5},{a:6}],12);
assert.deepEqual(packets.map(p=>[p.firstTick,p.ticks.length]),[[12,3],[15,3]]);
assert.deepEqual(inputBundles([{a:1},{a:2}],20).map(p=>[p.firstTick,p.ticks.length]),[[20,2]]);
console.log("3-tick input bundler preserves contiguous ticks");
