import assert from "node:assert/strict";
import {wetWell,layouts,faults,waterSlice,type Well} from "../station9/ternwater";
import {northRoad} from "../station9/job-weather";
const seed=5308,read=northRoad(seed);
const plan=(i:number)=>{
 const start=read(i*7200).nextSeconds*60;
 return {start,duration:read(i*7200+start).nextSeconds*60};
};
const plans=Array.from({length:4},(_,i)=>plan(i)),schedule=(i:number)=>plans[i];
const fresh=()=>wetWell(schedule);
const advance=(p:Well,target:number)=>{
 for(let t=p.now;t<target;t+=6){
  const {seconds,wet}=waterSlice(t,schedule);p.step(t,seconds,wet);
  const s=p.run;
  if(s)assert.equal(s.inlet,s.litres+s.pumped+s.spill);
 }
};
const reload=(p:Well)=>{
 const a=fresh();a.restore(JSON.parse(JSON.stringify(p.save())),p.now);
 assert(!a.blocked);assert.deepEqual(a.save(),p.save());assert.equal(a.running,p.running);return a;
};
const weather=northRoad(seed);
for(let cycle=0;cycle<4;cycle++){
 let rain=0,dry=0;
 for(let n=0;n<7200;n+=6){
  const t=cycle*7200+n,{wet,seconds}=waterSlice(t,schedule);
  assert.equal(wet,weather(t).raining);if(wet)rain+=seconds;else dry+=seconds;
 }
 assert.equal(rain,600);assert.equal(dry,1800);
}
const supplies:Record<string,string>={east:"west",west:"east",direct:"both",absent:"none",swapped:"east"};
assert.equal(layouts.length,5);assert.equal(faults.length,3);
for(const name of layouts)for(const fault of faults){
 const p=fresh();assert(p.arm(name,fault));
 assert(!p.request());assert(!p.arm("direct","west"));
 advance(p,534);assert(!reload(p).request());
 advance(p,540);assert.equal(p.raining,true);
 advance(p,1410);assert.equal(p.run!.litres,fault==="main"?30000:12000);
 const ok=fault!=="main"&&(supplies[name]==="both"||supplies[name]===fault);
 assert.equal(p.request(),ok);assert.equal(p.running,ok);assert(!p.request());
 const resumed=reload(p);
 advance(p,1590);const middle=reload(p);
 advance(p,2280);assert.equal(p.raining,false);
 assert.equal(p.run!.litres,fault==="main"?60000:ok?6000:24000);
 advance(p,6600);advance(resumed,6600);advance(middle,6600);
 assert.deepEqual(resumed.save(),p.save());assert.deepEqual(middle.save(),p.save());
 const r=p.run!;assert(r.finished>0);assert(!p.running);assert(!p.request());
 assert.equal(r.peak,fault==="main"?60000:ok?12000:24000);
 assert.equal(r.spill,0);
 if(fault==="main"){assert.equal(r.finished,2280);assert.equal(r.inlet,60000);assert.equal(r.pumped,0)}
 assert.equal(r.litres,fault==="main"?60000:0);
 assert.equal(p.row!.status[2],name==="absent"?"unknown":ok?"connected":"lost");
 reload(p);
 assert(p.arm("east","west"));assert.equal(p.run!.trip,7860);
 console.log(name,fault,ok?"started":"refused",r.peak,r.spill,r.finished);
}
const x=fresh();assert(!x.arm("unknown","west"));assert(!x.arm("east","none"));
advance(x,2202);assert(x.arm("east","west"));assert.equal(x.run!.trip,7860);
advance(x,8100);assert(x.request());advance(x,8202);reload(x);
const raw=x.run!;
for(const invalid of [null,{},false,{...raw,version:2},{...raw,model:"changed"},{...raw,fault:"east"},
 {...raw,name:"west"},{...raw,litres:raw.litres+1},{...raw,pressed:-1},{...raw,accepted:1},
 {...raw,trip:raw.trip+6},{...raw,peak:0},{...raw,inlet:0},{...raw,extra:1}]){
 const p=fresh();p.restore(invalid,x.now);assert(p.blocked);assert(!p.request());assert(!p.arm("direct","east"));
 advance(p,x.now+60);assert.deepEqual(p.save(),invalid);
}
const old=fresh();old.restore(undefined,1020);assert(!old.blocked);assert.equal(old.save(),undefined);
assert(old.arm("west","east"));assert.equal(old.run!.trip,1020);advance(old,1200);assert(old.request());reload(old);
console.log("4 weather cycles, 15 circuits, 14 held saves, no legacy state required");
