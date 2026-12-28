import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Scene} from "three";
import {stormPhase} from "../station9/clouds";
import {northRoad,shower} from "../station9/job-weather";
import {town} from "../station9/stormwatch";
import {installCreek} from "../station9/creek-play";
import {retention} from "../station9/ditch-retention";
import {layouts,waterSlice} from "../station9/ternwater";

let samples=0;
for(const seed of [0,1,5308,4294967295]){
 const plan=(cycle:number)=>shower(seed,cycle),read=northRoad(seed);
 for(let i=0;i<8;i++){
  const {start,duration}=plan(i);
  for(const t of [0,start-6,start,start+6,start+duration-6,start+duration,6300,7194]){
   const tick=i*7200+t,f=stormPhase(tick,plan),actual=read(tick);
   assert.equal(f.wet,actual.raining);
   assert.equal(Math.ceil(f.change/60),actual.nextSeconds);
   assert.equal(f.wet,waterSlice(tick,plan).wet);
   assert.equal(stormPhase(tick+f.change,plan).sky.cover,1);
   if(f.wet)assert.equal(f.sky.cover,1);
   for(let dt=0;dt<7200;dt+=6){
    const wet=f.windows.some(([l,r])=>dt/7200>=l&&dt/7200<r);
    assert.equal(wet,waterSlice(tick+dt,plan).wet);samples++;
   }
  }
  const end=(i+1)*7200;
  assert(Math.abs(stormPhase(end-1,plan).sky.cover-stormPhase(end,plan).sky.cover)<.002);
 }
}
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<main/>").window.document;
Object.assign(globalThis,{document:doc});
const plan=(cycle:number)=>shower(5308,cycle);
function create(){
 return installCreek(new Scene(),doc.createElement("div"),{obstacles:[],person:()=>undefined},()=>[],plan,
  {pools:retention(false),update(){},dispose(){}},false);
}
const s=create(),base=create();
assert.equal(town(s).rows[3].value,"No call");
for(const x of [s,base])assert(x.pumps.arm(layouts[0],"west"));
for(const t of [534,540,1200,1974,2280,4500,7200]){
 s.step(t);base.step(t);
 const snap=town(s);assert.deepEqual(snap,town(s));
 assert.deepEqual(s.save(),base.save());
 if(t===534)assert.equal(snap.priority,null);
 if(t===540)assert.equal(snap.priority,"West out");
 if(t===1200){
  assert.equal(s.pumps.request(),base.pumps.request());
  assert.match(town(s).rows[3].note,s.pumps.running?/spare on/:/start refused/);
 }
 if(t===4500)assert(snap.rows[2].fraction>0&&s.north().rate>0);
}
const resumed=create();assert(resumed.resume(s.save(),7200));
assert.deepEqual(town(resumed),town(s));
resumed.s.blocked=true;assert.match(town(resumed).rows[1].note,/Pipe blocked/);
resumed.pumps.restore({version:99},7200);assert.equal(town(resumed).rows[3].value,"Unavailable");
console.log(samples,"forecast samples matched, including cycle wraps. Read-only gauges, supply, retention and restart passed.");
