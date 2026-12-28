import assert from "node:assert/strict";
import type {Well,Plan} from "../station9/ternwater";
// Select the same ground as Free Drive before site modules read the URL.
Object.assign(globalThis,{location:{search:"?map=works-xl&shift=free&mode=solo"}});
const {surfaceAt}=require("../station9/site") as typeof import("../station9/site");
const {wetWell,waterSlice}=require("../station9/ternwater") as typeof import("../station9/ternwater");
const {cell,spillSurvey,spread,source,exchange}=require("../station9/ternwater-spill") as typeof import("../station9/ternwater-spill");
const plan:Plan=i=>[{start:540,duration:1740},{start:660,duration:1860},{start:720,duration:2040}][i];
function fresh(){
 const w=wetWell(plan);w.surface.bind(surfaceAt);return w;
}
function advance(w:Well,target:number){
 while(w.now<target){
  const {seconds,wet}=waterSlice(w.now,plan);
  w.step(w.now,seconds,wet);
  const flow=w.surface.flow;
  assert.equal(w.surface.prior+(flow?.report().received??0),Math.round(w.water!.spill*1000));
 }
}
function reopen(w:Well){
 const a=fresh(),data=JSON.stringify(w.save());assert(data.length<36000);
 a.restore(JSON.parse(data),w.now);assert(!a.blocked);assert.equal(JSON.stringify(a.save()),data);
 assert.deepEqual(a.surface.flow?.v,w.surface.flow?.v);return a;
}
const s=spillSurvey(surfaceAt),feed=cell(source.x,source.n);
assert.equal(s.ground[feed],4000);assert.equal(s.solid[feed],0);
assert.equal(s.zone[cell(-88,18)],2);assert(s.ground[cell(-88,18)]<0);
assert.equal(s.solid[cell(-48,30)],1);
assert.throws(()=>spillSurvey(()=>null));
for(const h of [-1,0,1,3,1000,1999,50000,400000,5000000]){
 const q=exchange(h);assert(Number.isInteger(q)&&q>=0&&2*q<=Math.max(0,h));
}
// A dry raised rim isolates the same source that wets adjacent flat cells.
const rim=spread(spillSurvey((x,n)=>cell(x,n)===feed?0:1));
rim.second(50000);assert.equal(rim.v[feed],50000);
const flat=spread(s);flat.second(50000);assert(flat.v[feed]<50000);
// No interpolation across a raised crest, even if both centres are flat.
const fenced=spread(spillSurvey((x,n)=>x===-92?1:surfaceAt(x,n)));
const start=cell(-91.5,18.5);fenced.v[start]=50000;
fenced.second(0);assert.equal(fenced.v[start-1],0);
// A previous survey save keeps its footprint. Its four past exits are final.
const {sha256Text}=require("../station9/flood-engine/hash.mjs");
const original={model:"d804b156c25095cae360a7707e4edc396cffa9823e8a3fbfc455d6482dc97bcf",
 at:4500,prior:0,time:731,received:14620000,out:[0,0,305299,7753],depth:Array(3822).fill(0)};
original.depth[feed-17*78]=14306948;
const carry=spread(s);
assert(carry.load({...original,seal:sha256Text(JSON.stringify(original))},4500,14620000));
assert.equal(carry.v[feed],14306948);assert.equal(carry.report().legacy,313052);
assert.deepEqual(carry.report().creek,[0,0]);assert.deepEqual(carry.report().out,[0,0,0,0]);
const safe=fresh();assert(safe.arm("east","west"));advance(safe,1410);
assert(safe.request());advance(safe,4500);assert.equal(safe.surface.flow,undefined);
const a=fresh();assert(a.arm("east","main"));advance(a,2280);
assert.equal(a.water!.litres,60000);assert.equal(a.surface.flow,undefined);
advance(a,4500);assert.equal(a.surface.flow?.report().received,14620000);
const raw=JSON.parse(JSON.stringify(a.save())),{surface,...legacy}=raw;
const old=fresh();old.restore(legacy,4500);assert(!old.blocked);assert.equal(old.surface.prior,14620000);
assert.equal(old.surface.flow,undefined);advance(old,4512);
assert.equal(old.surface.flow?.report().received,80000);reopen(old);
for(const patch of [{at:4506},{model:"other"},{seal:"bad"},{time:1},{out:[0,0,0,0]},
 {depth:surface.depth.slice().reverse()},{depth:[-1,...surface.depth.slice(1)]}]){
 const bad={...raw,surface:{...surface,...patch}},x=fresh();x.restore(bad,4500);
 assert(x.blocked);assert(!x.request());assert(!x.arm("east","main"));
 x.step(4500,2,false);assert.deepEqual(x.save(),bad);
}
const changed=fresh();changed.surface.bind((x,n)=>surfaceAt(x,n)!+(x< -90?.001:0));
changed.restore(raw,4500);assert(changed.blocked);assert.deepEqual(changed.save(),raw);
let b=reopen(a);
for(const t of [7854,7860,8400,9714,9720]){
 advance(a,t);advance(b,t);assert.deepEqual(a.save(),b.save());b=reopen(b);
}
const high=b.surface.flow!.report();
assert.equal(high.received,96880000);assert.deepEqual(high.zones,[59125888,16458196,412141,14327854]);
assert.deepEqual(high.out,[1031,1496007,434226,4624657]);assert.equal(high.wet,2660);
assert.equal(high.entered,0);assert.equal(s.mouths.length,12);
assert(b.surface.flow!.v.every((v,i)=>Number.isSafeInteger(v)&&v>=0&&(!s.solid[i]||v===0)));
assert(b.arm("east","west"));advance(b,12120);const after=b.surface.flow!.report();
assert.equal(after.received,high.received);assert(after.left>high.left&&after.zones[2]>high.zones[2]);
advance(a,12120);assert(a.surface.flow!.report().received>after.received);reopen(b);
console.log("Unpowered",high,"Restored",after);
console.log("XL spill balance, terrain, legacy, held data and continuous vs reopened OK");
