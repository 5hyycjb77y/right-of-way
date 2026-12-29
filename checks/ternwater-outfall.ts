// Same clock and grade as solo XL. Store both sides of the transfer at the same tick.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
Object.assign(globalThis,{location:{search:"?map=works-xl&shift=free&mode=solo"}});
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<div id='live'></div>").window.document;Object.assign(globalThis,{document:doc});
const {surfaceAt}=require('../station9/site'),{northRoad}=require('../station9/job-weather'),{installCreek}=require('../station9/creek-play');
const {retention}=require('../station9/ditch-retention');
const weather=northRoad(5308);
function plan(i:number){const t=i*7200,start=weather(t).nextSeconds*60;return {start,duration:weather(t+start).nextSeconds*60}}
function make(blocked:boolean,roof=true){
 const p=installCreek({userData:{}},doc.createElement('div'),{obstacles:[],person:()=>undefined},()=>[],plan,{pools:retention(false),update(){},dispose(){}},blocked,5308,roof);
 p.pumps.surface.bind(surfaceAt);return p;
}
const {creek,low}=require("../station9/creek");
const open=make(false),blocked=make(true),dry=make(false);
const legacy=make(false,false);
for(const a of [open,blocked,legacy])assert(a.pumps.arm("east","main"));
for(const tick of [2280,4500,9720,10920,12120,14400,15120]){
 for(const a of [open,blocked,dry,legacy]){
  a.step(tick);
  if(tick===9720&&a!==dry)assert(a.pumps.arm("east","west"));
 }
 assert.equal(dry.c.save().reliefMl,undefined);
 for(const a of [open,blocked]){
  const snap=a.save(),r=a.pumps.surface.flow?.report();
  const sent=r?.entered??0;
  assert.equal(a.c.books().input-dry.c.books().input,1000*sent);
  assert.deepEqual(snap.ledger.reliefMl??[0,0],r?.creek??[0,0]);
  const b=make(a.s.blocked);
  assert(b.resume(JSON.parse(JSON.stringify(snap)),tick));
  assert(!b.pumps.blocked);assert.deepEqual(b.save(),snap);
  b.dispose();
 }
}
const arrived=open.pumps.surface.flow.report(),held=blocked.pumps.surface.flow.report();
assert.deepEqual(arrived.first,[2849,3918]);assert.deepEqual(arrived.creek,[1672654,19234]);
assert.deepEqual(held.first,[0,3918]);assert.deepEqual(held.creek,[0,19278]);
assert.equal(arrived.received,96880000);assert.equal(held.received,arrived.received);
// A sealed v4 rejects the whole altered ledger. A real v3 still isolates the mismatched pump.
const tampered=open.save();assert.equal(tampered.version,4);tampered.ledger.reliefMl.reverse();
const guarded=make(false),before=guarded.save();assert(!guarded.resume(tampered,15120));assert.deepEqual(guarded.save(),before);
const swapped=legacy.save();assert.equal(swapped.version,3);assert.deepEqual(swapped.ledger.reliefMl,arrived.creek);
swapped.ledger.reliefMl.reverse();
const mismatch=make(false);assert(mismatch.resume(swapped,15120));assert(mismatch.pumps.blocked);
mismatch.step(15180);assert.deepEqual(mismatch.save().pumps,swapped.pumps);
assert.deepEqual(mismatch.c.save().reliefMl,swapped.ledger.reliefMl);
const invalid=open.save();invalid.ledger.reliefMl[1]=-1;assert(!make(false).resume(invalid,15120));
// A single second credits the actual receiving reach even under a blocked pipe.
const control=creek(),c=creek(),opts={soak:25,sea:low,blocked:true,boards:true,large:false};
control.step(1,false,opts);c.step(1,false,opts,()=>[0,37000]);
assert.equal(c.books().input-control.books().input,37000000);
assert.equal(c.depth[3],control.depth[3]);assert(c.depth[4]>control.depth[4]);
assert.throws(()=>creek().step(1,false,opts,()=>[-1,0]));
for(const p of [open,blocked,dry,mismatch,guarded,legacy])p.dispose();
console.log("Open",arrived.creek,"High north",held.creek,"First simulated seconds",arrived.first);
console.log("Wet well, terrain and creek imports balance exactly. Tailwater, reach, held record and reload passed.");
