import assert from "node:assert/strict";
import {wetWell,waterSlice,capacity,type Well,type Plan} from "../station9/ternwater";
import {northRoad} from "../station9/job-weather";

const weather=northRoad(5308);
const storms=Array.from({length:24},(_,i)=>{
 const t=i*7200,start=weather(t).nextSeconds*60;
 return {start,duration:weather(t+start).nextSeconds*60};
});
const plan:Plan=i=>storms[i];
const fresh=()=>wetWell(plan);
function advance(w:Well,target:number){
 while(w.now<target){
  const {wet,seconds}=waterSlice(w.now,plan);
  const before=w.water!;
  w.step(w.now,seconds,wet);
  const b=w.water!;
  const ml=(n:number)=>Math.round(n*1000);
  assert.equal(ml(b.inlet),ml(b.pumped)+ml(b.litres)+ml(b.spill));
  assert(b.litres>=0&&b.litres<=capacity&&b.pumped>=before.pumped&&b.spill>=before.spill);
  if(before.storms)assert.equal(b.inlet-before.inlet,seconds*(wet?100:20));
 }
}
function reopen(w:Well){
 const a=fresh(),data=JSON.stringify(w.save());assert(data.length<1500);
 a.restore(JSON.parse(data),w.now);
 assert(!a.blocked,"blocked at "+w.now);assert.equal(JSON.stringify(a.save()),data);
 assert.deepEqual(a.water,w.water);assert.deepEqual(a.reading(),w.reading());return a;
}
const p=fresh();p.arm("east","west");advance(p,1410);assert(p.request());advance(p,2466);
assert.equal(p.run!.finished,2466);assert.equal(p.water!.litres,0);
advance(p,4500);assert.equal(p.water!.litres,8708.761);assert(p.water!.lead);
const checkpoint=JSON.stringify(p.save());
let q=reopen(p);
for(const t of [5004,5400,7200,7854,7860,8070,12000,15120,15600,21000]){
 advance(p,t);advance(q,t);assert.deepEqual(q.save(),p.save());q=reopen(q);
 if(t===5400)assert(!p.water!.lead);
 if(t===7860||t===15120){
  assert.equal(p.water!.litres,t===7860?1220:10420);
  assert.equal(p.run!.opening,p.water!.litres);assert.equal(p.run!.pressed,-1);
  assert.equal(p.water!.storms,t===7860?2:3);
 }
}
const raw=JSON.parse(checkpoint);
for(const damaged of [{...raw,at:4506},{...raw,book:{...raw.book,lead:false}},{...raw,model:"other"},
 {...raw,anchor:{...raw.anchor,at:0}},{...raw,seal:"missing"},{...raw,book:{...raw.book,storedMl:0}},
 {...raw,queued:{name:"east",fault:"main",bore:200}},{...raw,version:7},{...raw,pressed:-1}]){
 const a=fresh();a.restore(damaged,4500);assert(a.blocked);assert(!a.arm("west","west"));
 assert(!a.request());a.step(4500,2,false);assert.deepEqual(a.save(),damaged);
}
const stale=wetWell(i=>({...plan(i),start:plan(i).start+60}));stale.restore(raw,4500);assert(stale.blocked);
const wrongClock=fresh();wrongClock.restore(raw,4506);assert(wrongClock.blocked);
const dark=fresh();dark.arm("direct","main");advance(dark,2280);
assert.equal(dark.water!.litres,60000);assert.equal(dark.water!.spill,0);
advance(dark,7860);assert.equal(dark.water!.spill,36880);assert.equal(dark.run!.opening,60000);
assert.equal(dark.reading()!.net,0);assert.equal(dark.reading()!.overflow,100);
const other=reopen(dark);advance(other,9720);assert.equal(other.water!.spill,96880);
assert.equal(other.water!.pumped,0);assert(other.arm("east","west",200));
assert.equal(other.water!.litres,60000);assert(other.water!.lead);
const drain=reopen(other);advance(drain,12000);
assert(drain.water!.litres<60000);assert.equal(drain.water!.spill,96880);reopen(drain);
// A completed pre-memory report is authoritative at its save tick.
// No synthetic history or double-counting across the migration.
const legacy=fresh();legacy.restore({version:3,bore:250,model:"a7e132b68c7f9373c70e1ebecaa7eec0d827ef093f29c091be263899c14bf1b9",
 name:"east",fault:"west",accepted:30,trip:540,pressed:1410,inlet:61220,pumped:61220,litres:0,peak:10255.541,spill:0,finished:2466},5004);
assert(!legacy.blocked);assert.equal(legacy.water!.inlet,61220);assert.equal(legacy.water!.litres,0);
const late=fresh();late.restore({version:3,bore:250,model:"a7e132b68c7f9373c70e1ebecaa7eec0d827ef093f29c091be263899c14bf1b9",
 name:"east",fault:"west",accepted:30,trip:540,pressed:1410,inlet:61220,pumped:61220,litres:0,peak:10255.541,spill:0,finished:2466},9600);
assert.equal(late.run!.trip,9600);advance(late,9720);assert(late.water!.litres>0);reopen(late);
const moved=reopen(legacy);advance(moved,5100);assert(moved.water!.litres>0);reopen(moved);
for(let cycle=3;cycle<=20;cycle++){
 const t=cycle*7200+plan(cycle).start+300;
 advance(p,t);advance(q,t);assert.equal(p.water!.storms,cycle+1);assert.deepEqual(p.save(),q.save());
 if(cycle%2){assert(p.request());assert(q.request())}
 q=reopen(q);
}
console.log("21 storms, exact continuous and resumed trip ledger",p.water,JSON.stringify(p.save()).length,"bytes");
console.log("Dry hysteresis, carried storage, dark spill and recovery, legacy migration, stale clock, changed forecast and damaged saves passed");
