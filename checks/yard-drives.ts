import "./cast-env";
import assert from "node:assert/strict";
import {paveTier} from "../../../moves-answer/packages/bim-lint/src/geometry/tier-pave";
import {checkTierWitness} from "../../../moves-answer/packages/bim-lint/src/geometry/tier-pave-witness";
import {LiveYard,strokeHits} from "../station9/live-yard";
import {Yard} from "../works-xl/filled";
import type {Shape} from "../station9/driven-frames";

// A turn across the atan2 seam is two milliradians. Padding it for a
// complete revolution would stop a clear machine beside a parked truck.
const part={id:"T15/live/4",x:0,y:0,width:2,depth:1,bottom:0,top:1,yaw:Math.PI-.001};
const next={...part,yaw:-Math.PI+.001};
const actor={...part,id:"parked",y:1.5,yaw:0};
assert.equal(strokeHits(part,next,actor),false);
assert.equal(strokeHits(part,next,{...actor,y:1.03}),true);

const cycles:Record<string,number>={T07:1800,T10:480,T11:320,T12:240,T13:900,T14:480,T15:480,T16:900,T17:420,T18:480,T19:840,T20:1320,T21:540,T22:4190,T23:400,T24:1080};
const yard=new LiveYard(new Yard().machines);
assert.deepEqual(yard.stations.filter(s=>s.drive).map(s=>s.m.id),Object.keys(cycles));
for(const {m,drive} of yard.stations){
 if(!drive)continue;
 const {fixture:f,inputs,sample}=drive;
 const result=paveTier(f);
 assert.equal(result.verdict,"clear",m.id+" "+result.stop);
 assert.equal(checkTierWitness(result.witness,f).status,"ok");
 const stale=structuredClone(f);
 stale.joints[0].offset+=.001;
 assert.notEqual(checkTierWitness(result.witness,stale).status,"ok");
 const values=inputs(17);
 for(const [i,d] of f.drivers.entries()){
  const changed=values.slice();
  changed[i]=d.range[0]+.381*(d.range[1]-d.range[0]);
  assert.notDeepEqual(sample(17,changed),sample(17),m.id+" disconnected "+d.id);
  changed[i]=d.range[1]+.01;
  assert.throws(()=>sample(17,changed),/refused actuator/);
 }
 let maxM=0,maxRad=0,parts=0;
 for(let t=0;t<=cycles[m.id];t++){
  const expected:Shape[]=[];
  m.move!((...b)=>{expected.push(b)},t);
  const shapes=sample(t);
  assert.equal(shapes.length,expected.length);
  for(const [i,b] of shapes.entries()){
   const a=expected[i];parts++;
   assert.equal(a[6],b[6]);assert.equal(a[9],b[9]);
   for(const k of [0,1,2,3,4,5,7,8]){
    const u=(a[k]??0) as number,v=(b[k]??0) as number;
    const error=k<6?Math.abs(u-v):Math.abs(Math.atan2(Math.sin(u-v),Math.cos(u-v)));
    if(!(error<=1e-7))throw Error(m.id+" tick "+t+" part "+i+" field "+k+" expected "+u+" got "+v+" error "+error);
    if(k<6)maxM=Math.max(maxM,error);else maxRad=Math.max(maxRad,error);
   }
  }
 }
 m.move=()=>{throw Error("Race pose called in Free Drive")};
 console.log(JSON.stringify({id:m.id,frames:f.joints.length,drivers:f.drivers.length,limits:result.rows.length,samples:cycles[m.id]+1,parts,maxM,maxRad}));
}
for(const tick of [0,17,731,1212,4193,0xfffffffe]){
 yard.load(Array(24).fill(tick));
 for(const s of yard.stations)if(s.drive)assert.deepEqual(s.now.shapes,s.drive.sample(tick));
}
console.log("16 native drives, travel witnesses, stale binding, input perturbation, refusal and isolated restore passed");
