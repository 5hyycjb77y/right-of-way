import assert from "node:assert/strict";
import {creek,low} from "../station9/creek";
import {retention} from "../station9/ditch-retention";
import {rainField,startSecond} from "../station9/rainfront";
import {northernWater} from "../station9/northern-water";
import {waterSlice,type Plan} from "../station9/ternwater";
import {shower} from "../station9/job-weather";

// Paired replay of the actual North Road creek, roof, travelling rain front,
// and northern hills. The only changed control is clearing the bad culvert
// during the storm. No terrain or solver code is copied into this check.
const seed=5308,plan:Plan=(cycle:number)=>shower(seed,cycle);
const clearAt=1860,stopAt=7200,checkpointAt=2070;
type Snapshot={tick:number;seconds:number;creek:ReturnType<ReturnType<typeof creek>["save"]>;
 front:ReturnType<ReturnType<typeof rainField>["save"]>;hill:ReturnType<ReturnType<typeof northernWater>["save"]>};
function boot(mode:"blocked"|"cleared"){
 const pools=retention(false),c=creek(pools,true,seed),front=rainField(),hill=northernWater(0,true);
 const settings={soak:25,sea:low,blocked:false,large:false,boards:true};
 let tick=0,checkpoint:Snapshot|undefined;
 function frame(to:number){
  while(tick<to){
   const cycle=Math.floor(tick/7200),{seconds,wet}=waterSlice(tick,plan);
   const jamAt=cycle*7200+plan(cycle).start;
   settings.blocked=tick>=jamAt&&(mode==="blocked"||tick<clearAt);
   const age=hill.second-cycle*2400-startSecond(plan(cycle));
   c.step(seconds,wet,settings,undefined,hill,(t,rate,road)=>front.sample(age+t,rate,road));
   tick+=6;
   if(tick===checkpointAt)checkpoint={tick,seconds:hill.second,creek:c.save(),front:front.save(),hill:hill.save()};
  }
 }
 return {c,front,hill,settings,frame,restoreClock:(at:number)=>{tick=at},get checkpoint(){return checkpoint},get tick(){return tick}};
}
function run(mode:"blocked"|"cleared"){
 const live=boot(mode);live.frame(stopAt);
 assert(live.checkpoint,"checkpoint captured");
 const expected={books:live.c.books(),depth:[...live.c.depth],ditch:[...live.c.ditch],flow:[...live.c.flow],front:live.front.save(),hill:live.hill.save(),hillBooks:live.hill.books(),roof:live.c.roof?.save()};
 if(expected.roof?.awaiting){
  assert.equal(live.c.roof!.receive(expected.roof.awaiting).status,"duplicate","last roof receipt is idempotent");
  assert.deepEqual(live.c.roof!.save(),expected.roof,"duplicate receipt leaves the exact ledger unchanged");
 }
 const replay=boot(mode),p=live.checkpoint;
 assert.equal(replay.c.resume(p.creek,p.seconds),true,"creek checkpoint accepted");
 assert.equal(replay.front.resume(p.front,p.tick),true,"front checkpoint accepted");
 assert.equal(replay.hill.resume(p.hill,p.seconds),true,"hill checkpoint accepted");
 replay.settings.blocked=p.tick>=plan(Math.floor(p.tick/7200)).start&&
  (mode==="blocked"||p.tick<clearAt);
 replay.restoreClock(p.tick);
 replay.frame(stopAt);
 const actual={books:replay.c.books(),depth:[...replay.c.depth],ditch:[...replay.c.ditch],flow:[...replay.c.flow],front:replay.front.save(),hill:replay.hill.save(),hillBooks:replay.hill.books(),roof:replay.c.roof?.save()};
 assert.deepEqual(actual,expected,"save/restart replay is deterministic");
 return {books:expected.books,depth:expected.depth,flow:expected.flow,roof:expected.roof,hill:expected.hillBooks};
}
const blocked=run("blocked"),cleared=run("cleared");
assert(cleared.depth[3]<blocked.depth[3],"clearing draws down the upstream pool");
assert(cleared.flow[3]>blocked.flow[3],"clearing increases flow through North Road");
assert(cleared.depth[4]>blocked.depth[4],"clearing produces a positive downstream response");
for(const r of [blocked,cleared]){
 const b=r.books;
 assert.equal(b.input+b.tide,b.out+b.verge+b.channel+b.soil+r.roof!.held+r.roof!.pending,"native creek exact µL ledger including roof stock");
 assert(r.roof,"roof is connected");
 assert(r.roof.rain>0&&r.roof.received>0,"storm roof delivered water to its surveyed receiver");
 assert.equal(r.roof.held+r.roof.pending+r.roof.received,r.roof.rain,"native roof exact µL ledger");
 assert.equal(r.hill.rain,r.hill.loss+r.hill.detained+r.hill.moving+r.hill.sent,"native hill exact µL ledger");
}
console.log(JSON.stringify({seed,plan:plan(0),jamAtTick:plan(0).start,clearAtTick:clearAt,checkpointTick:checkpointAt,stopTick:stopAt,
 blocked:{upstreamM:blocked.depth[3],downstreamM:blocked.depth[4],culvertM3s:blocked.flow[3]},
 cleared:{upstreamM:cleared.depth[3],downstreamM:cleared.depth[4],culvertM3s:cleared.flow[3]},
 response:{upstreamDrawdownM:blocked.depth[3]-cleared.depth[3],downstreamRiseM:cleared.depth[4]-blocked.depth[4],flowGainM3s:cleared.flow[3]-blocked.flow[3]},
 exactNativeLedgers:true,saveReplay:"byte-identical state"},null,2));
