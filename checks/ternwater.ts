import assert from "node:assert/strict";
import {wetWell,layouts,faults,waterSlice,type Well} from "../station9/ternwater";
import {depth,duty,capacity} from "../station9/ternwater-hydraulics";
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
  if(s)assert.equal(s.inlet*1000,[s.litres,s.pumped,s.spill].reduce((a,v)=>a+Math.round(v*1000),0));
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
 advance(p,1410);assert.equal(p.run!.litres,fault==="main"?30000:10255.541);
 const ok=fault!=="main"&&(supplies[name]==="both"||supplies[name]===fault);
 assert.equal(p.request(),ok);assert.equal(p.running,ok);assert(!p.request());
 const resumed=reload(p);
 advance(p,1590);const middle=reload(p);
 advance(p,2280);assert.equal(p.raining,false);
 assert.equal(p.run!.litres,fault==="main"?60000:ok?5575.306:19847.531);
 advance(p,6600);advance(resumed,6600);advance(middle,6600);
 assert.deepEqual(resumed.save(),p.save());assert.deepEqual(middle.save(),p.save());
 const r=p.run!;assert(r.finished>0);assert(!p.running);assert(!p.request());
 assert.equal(r.peak,fault==="main"?60000:ok?10255.541:19847.531);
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
assert.equal(capacity,60000);assert.throws(()=>depth(-1));assert.throws(()=>depth(60001));
assert.throws(()=>duty(100,1,225));assert.throws(()=>duty(0,3));
for(let i=0;i<=60;i++){
 const z=i/20,v=16000*z+4000/3*z*z;
 assert(Math.abs(depth(v)-z)<1e-7);
 for(const size of [200,250]){
  const a=duty(v,1,size),b=duty(v,2,size);
  assert(a.flow<b.flow&&b.flow<2*a.flow);
  assert(a.mainLoss<b.mainLoss&&a.branchLoss>b.branchLoss);
  assert.equal(duty(v,0,size).flow,0);
  for(const [n,p] of [[1,a],[2,b]] as const){
   assert(Math.abs(p.head-(16-8*(p.flow/n/70)**2))<1e-9);
   assert(Math.abs(p.head-(8-z+p.mainLoss+p.branchLoss))<1e-6);
   if(i)assert(p.flow>duty(v-100,n,size).flow);
  }
 }
}
const narrow=fresh();assert(!narrow.arm("east","west",0));assert(narrow.arm("east","west",200));
advance(narrow,1410);assert.equal(narrow.run!.litres,12211.258);assert(narrow.request());
assert(narrow.reading()!.net>0);advance(narrow,2280);assert.equal(narrow.run!.litres,15216.253);
assert(narrow.reading()!.net<0);const re=reload(narrow);advance(re,6000);
assert.equal(re.run!.litres,0);assert.equal(re.run!.inlet,re.run!.pumped);
const wrong=fresh();wrong.restore({...narrow.run,bore:250},2280);assert(wrong.blocked);
const immediate=fresh();immediate.arm("east","west");advance(immediate,540);assert(immediate.request());
advance(immediate,1500);assert.equal(immediate.run!.litres,0);assert.equal(immediate.reading()!.out,100);
const dark=fresh();dark.arm("direct","main");dark.step(540,601,true);
assert.equal(dark.run!.spill,100);assert.equal(dark.run!.litres,capacity);assert.equal(dark.run!.pumped,0);
console.log("61 elevations, two bores, head closure, rising with S, empty limit, overflow and model mismatch passed");
console.log("4 weather cycles, 15 circuits, 14 held saves, no legacy state required");
