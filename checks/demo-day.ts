import assert from "node:assert/strict";
import {clamp} from "../modes/demo-day/numeric";
assert.throws(()=>clamp(NaN,0,1));
assert.throws(()=>clamp(Infinity,0,1));
assert.equal(clamp(-0,-1,1),0);
import {body,resolve,drive,axleLimit} from "../modes/demo-day/physics";
const a=body(0,-5,1),b=body(4,0,0);a.vx=7;
assert(resolve(a,b)!>0);assert(b.spin!==0);
assert(Math.abs(a.vx+b.vx-7)<1e-9);
const truck=body(2,0,0);
for(let i=0;i<450;i++){
 drive(truck,10);assert(Math.abs(truck.yaw-truck.trailer)<=axleLimit+1e-12);
}
assert(Math.abs(truck.yaw-truck.trailer)>1.3);
console.log("Shunt, spin, momentum and reverse jackknife passed");
import {stack,advanceStack,strike,revision,sweep,critical} from "../modes/demo-day/stack";
for(const [id,high] of [[3,false],[0,false],[3,true]] as const){
 const s=stack(),b=body(id,0,0),before=revision(0,s,[]);b.vz=5.5;
 strike(s,b,high);let peak=0,swaps=0;
 for(let i=0;i<110;i++){if(advanceStack(s,()=>false))swaps++;peak=Math.max(peak,s.angle)}
 if(id===3&&!high){assert(peak<critical);assert.equal(s.phase,"up");continue}
 assert.equal(swaps,1);assert.equal(s.shear,high);assert.equal(s.phase,"settled");
 assert(s.tiers.every(p=>p.v===0&&p.quiet>=15));
 const map=revision(1,s,[]);assert(!before.blocked&&map.blocked);
 assert(map.boxes.some(o=>sweep({x:-20,z:5},{x:20,z:5},o,1,1)));
 s.phase="clear";assert(!revision(2,s,[]).blocked);
}
console.log("Rock, tip, shear, 15 quiet ticks, blocked sweep and recovery passed");
import {braking,clearance,crosses,deflect,repel,stop} from "../modes/demo-day/safety";
import {hitch,momentum} from "../modes/demo-day/physics";
const pedestrians=[{x:0,z:0,chair:false},{x:-5,z:9,chair:true}];
let random=5308;
function roll(){random=(Math.imul(1664525,random)+1013904223)>>>0;return random/4294967296}
let brakes=0,faults=0,deflections=0;
for(let run=0;run<100;run++){
 const fleet=Array.from({length:8},(_,i)=>body(i,-21+i*6,-15,Math.PI/2));
 const pile=stack();pile.phase="tip";
 for(let step=0;step<100;step++){
  const prev=fleet.map(b=>({...b}));
  for(const b of fleet){
   b.vx=roll()*6-3;b.vz=Math.sqrt(196-b.vx*b.vx);
   if(braking(b,pedestrians)){stop(b);brakes++}
   // A rear impact can still push a stopped chassis into the last-resort guard.
   if(run%2===0)b.vz=14;
  }
  momentum.step(fleet,fleet.map(()=>roll()<.5?5:9));
  for(const b of fleet){
   const old=prev[b.id];
   if(repel(b,old,pedestrians)>=0)faults++;
   for(const p of pedestrians){
    assert(!crosses(old,b,clearance(b),p));
    if(b.rig==="flatbed")assert(!crosses(hitch(old),hitch(b),clearance(hitch(b)),p));
   }
  }
  advanceStack(pile,(p,o)=>{
   const hit=deflect(p,o,pedestrians);if(hit)deflections++;
   for(const person of pedestrians)assert(!crosses(o,p,clearance(p),person));
   return hit;
  });
 }
}
assert(brakes&&faults&&deflections);
console.log({ticks:10000,machineSweeps:80000,brakes,faults,deflections,breaches:0});
import {shed,remove,fail,supports,frames,count} from "../modes/demo-day/shed";
import {pose} from "../modes/demo-day/clip";
const bays=shed(5308);
remove(bays,0,1,0);remove(bays,2,2,0);
assert(supports(bays)[2].capacity>=11);
for(let i=0;i<140;i++)fail(bays,i);
assert.deepEqual(bays.map(b=>b.start),[0,28,-1,-1]);
assert(bays[0].settled&&bays[1].settled);
for(let v=0;v<4;v++)for(let j=0;j<count;j++)for(let t=0;t<frames;t++){
 const {q}=pose(v,t*2,j);assert(Math.abs(q.reduce((s,x)=>s+x*x,0)-1)<1e-9);
}
console.log("Pancake, delayed zipper, alternate load path and four 30 Hz clips passed");
import {DemoGame,planFor,bot,replayDemo} from "../modes/demo-day/game";
import {trace} from "../modes/demo-day/trace";
import type {Frame} from "../net/protocol";
trace(()=>{});
const game=new DemoGame(planFor(5308,[0,1,2,3,4,5,6,7]));
const tape={plan:game.plan,frames:[] as Frame[],hashes:[] as string[],log:[]};
const start=performance.now();
for(let seq=0;seq<900;seq++){
 const f:Frame={seq,idle:0,keys:game.plan.seats.map(()=>[0,0,0])};
 tape.frames.push(f);tape.hashes.push(...game.record(f,255));
}
const msPerTick=(performance.now()-start)/game.tick;
console.log({msPerTick,finished:game.state.finished,events:game.state.calls.map(c=>[c.tick,c.text])});
assert(game.done);assert(msPerTick<1);
assert.equal(replayDemo(tape).fingerprint(),game.fingerprint());
const clone=new DemoGame(game.plan);clone.restore(game.snapshot());assert.equal(clone.fingerprint(),game.fingerprint());
tape.hashes[40]="";assert.throws(()=>replayDemo(tape));
import {pickRoomHighlights} from "../highlights/room";
import {Lockstep} from "../server/lockstep";
import {signature} from "../net/signature";
const members=game.plan.seats.map(seat=>({id:seat+1,seat,signature:signature(),engine:"V8" as const}));
const room=new Lockstep(game.plan,members,members);
const client=new DemoGame(game.plan);
for(let i=0;i<600&&!room.draining;i++){
 for(const m of members){
  const key=bot(client.state,m.seat);
  assert(room.input(m,i,[key,key&79,key&79]));
 }
 const frame=room.advance()!;
 assert.deepEqual(client.play(frame),room.tape.hashes.slice(-3));
 if(client.tick%60===0)for(const m of members)assert(room.report(m,client.tick,room.tape.hashes.slice(-60)));
}
assert(client.done);
assert(pickRoomHighlights(room.tape).some(p=>p.cue==="collapse"));
console.log("Eight-seat lockstep, replay and collapse highlight passed",client.tick);
