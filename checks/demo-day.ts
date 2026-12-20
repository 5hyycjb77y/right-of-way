import assert from "node:assert/strict";
import {snapshotHash,portableSnapshotHash} from "../modes/demo-day/snapshot-hash";
import {createHash} from "node:crypto";
for(const sample of ["","A".repeat(55),"B".repeat(56),"C".repeat(64),"Quay • 🚚","bad\ud800pair","橋".repeat(12500)]){
 const expected=createHash("sha256").update(sample,"utf8").digest("hex");
 assert.equal(portableSnapshotHash(sample),expected);assert.equal(snapshotHash(sample),expected);
}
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
import {building} from "../modes/demo-day/catalog";
assert.equal(building("shed").pieces.length,36);assert.throws(()=>building("missing"));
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
import {fall,row,topple,transfer} from "../modes/demo-day/quay";
import {DemoGame as Archive} from "../modes/demo-day/legacy";
import {DemoGame,planFor,bot,replayDemo,yard,step,total} from "../modes/demo-day/game";
import {framing} from "../modes/demo-day/camera";
import {trace} from "../modes/demo-day/trace";
import type {Frame} from "../net/protocol";
trace(()=>{});
const old=new Archive(planFor()),first={seq:0,idle:0,keys:[[1,1,1]]};
assert.equal(replayDemo({plan:old.plan,frames:[first],hashes:old.play(first),log:[]}).fingerprint(),old.fingerprint());
assert.throws(()=>new DemoGame(planFor()).restore(old.snapshot()));
const [light,target]=row();
topple(light,1,0,45000,1);
const tier=light.tiers[3];tier.x=target.x-2;tier.y=2;tier.vx=.05;
assert(!transfer(light,target,2));assert(light.struck);assert.equal(target.phase,"up");
let saved=0;
for(let i=0;i<100;i++){
 const p=row()[0];topple(p,0,0,45000,1,i%2===0);
 const people=[{x:p.x+5+roll()*3,z:p.z+roll()*2,chair:!!(i%2)}];
 for(let j=0;j<100;j++){
  const prev=p.tiers.map(t=>({...t}));
  fall(p,people,()=>saved++);
  for(const t of p.tiers)assert(!crosses(prev[t.id],t,clearance(t),people[0]));
 }
}
assert(saved);console.log("Quay 10,000 guard ticks, 40,000 tier sweeps, zero breaches, deflected",saved);
for(const seed of [5308,5309]){
 const s=yard(seed),sloppy=seed===5309;
 for(let i=0;i<410;i++){
  // No bot or second pull can hide a broken domino. Early recovery is ignored.
  step(s,[sloppy?(i===0?256:0):1,128,0,0,0,0,0,0]);
  assert(s.piles.every(p=>p.phase!=="clear"));
 }
 assert.equal(s.map.blocked,sloppy);
 if(!sloppy){
  assert.deepEqual(s.piles.map(p=>p.chain),[1,2,3,4,5]);
  assert(s.piles.every((p,i)=>p.impulse>0&&(!i||p.start>s.piles[i-1].start)));
  assert(s.stacks&&!s.faults);
  assert.equal(framing(s,0,false,false).subject,s.machines[0]);
  assert.equal(framing(s,-1,true,false).cut,false);
  for(const tick of [s.shot.tick,s.shot.tick+105])assert(framing({...s,tick},-1,true,true).cut);
  assert(!framing({...s,tick:s.shot.tick+106},-1,true,true).cut);
 }else assert(s.faults>=50);
 for(let t=0;t<2300&&!s.finished;t++)step(s,s.machines.map(b=>bot(s,b.id)));
 assert(s.stacks>0&&s.stacks<s.shed&&s.shed<s.finished&&!s.map.blocked);
 assert(s.bays.every(b=>b.settled&&(b.removed&256)));
 assert.equal(total(s),s.scores.reduce((a,b)=>a+b)+Math.floor((10800-s.finished)/60));
 console.log({seed,sloppy,starts:s.piles.map(p=>p.start),ladder:[s.stacks,s.shed,s.finished],faults:s.faults,total:total(s)});
}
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
const lead=pickRoomHighlights(room.tape)[0];
assert.equal(lead.cue,"collapse");
const best=client.state.calls.filter(c=>c.kind==="drop"||c.kind==="collapse").sort((a,b)=>b.points-a.points)[0];
assert.equal(lead.tick,best.tick);assert(best.text.includes("×5"));
console.log("Eight-seat lockstep, replay and collapse highlight passed",client.tick);
import {rivalPlan,verdict,bank,slot,elapsed,cutKey} from "../modes/demo-day/rivals";
// Digests captured on the unmodified 5b2c327 checkout, before rival support.
for(const [ArchiveGame,digest] of [[Archive,"a2ea39537a7de280ca010ac6ad744718d8ab9b19fbb65d9b0b25a5aeb7901c4b"],
 [DemoGame,"a1f77fd51467948fd14bf8f336d3f782effe4068da5e1fd3d4122a6343c58782"]] as const){
 const source=new ArchiveGame(planFor()),frames:Frame[]=[],hashes:string[]=[];
 for(let seq=0;seq<600;seq++){
  const f:Frame={seq,idle:0,keys:[[1,1,1]]};frames.push(f);hashes.push(...source.play(f));
 }
 assert.equal(createHash("sha256").update(hashes.join(",")).digest("hex"),digest);
 assert.equal(replayDemo({plan:source.plan,frames,hashes,log:[]}).fingerprint(),hashes.at(-1));
}
console.log("Both archived 1,800-tick tapes matched pre-rival digests");
const roster=[0,1,2,3,4,5,6,7];
// Comma-joined per-tick fingerprints captured on be3c2e3, before the fast path.
const rivalPins:Record<string,string>={
 5308:"c701aa7b449253363388f8ed14603ebe4babc83fcf45d6f639ce17a8452f1109",
 5310:"d15f9e3f72455a711fba375568827f9af11079f634c890dcd14b6136d9f69b15",
 5312:"493052b954249f9bf93379113e1bfe0dfb790f2cc7ed6e253bed0cb4c0c62034",
 silo:"f8fff2bd7800944cebf83b0d2037436257edc114498e515cc566f8c707fc9845",
 deck:"89441382fc71c39704cd2f67021d84cdb21d5dc2f9edef6306c193fcdddd7593",
 portal:"94e09ebf95434cc6a14fef06ebe0a522212372c01ae38a4505ff39d45f3a0ed2",
};
const pinned=(id:string|number,hashes:string[])=>assert.equal(createHash("sha256").update(hashes.join(",")).digest("hex"),rivalPins[id],"rival sequence "+id);
assert.deepEqual(roster.map(i=>bank(i,1)),[0,1,0,1,0,1,0,1]);
for(const i of roster){assert.notEqual(bank(i,1),bank(i,2));assert(slot(i)<4)}
assert.throws(()=>new DemoGame(rivalPlan(6,roster,0)));
const latches=new DemoGame(rivalPlan(9,[0,1]));
while(!latches.pair!.every(q=>q.stacks)&&latches.tick<450)latches.advance([1,1]);
const [left,right]=latches.pair!;
assert.notEqual(cutKey(left),cutKey(right));
latches.advance([cutKey(left),cutKey(left)]);
assert.equal(left.penalty,0);assert.equal(right.penalty,180);
assert.equal(left.bays[0].removed,256);assert.equal(right.bays[0].removed,0);
const controlled=new DemoGame(rivalPlan(7,[0,1])),isolated=new DemoGame(rivalPlan(7,[0,1]));
for(let i=0;i<500;i++){
 controlled.advance([i===0?256:9,1]);isolated.advance([0,1]);
}
assert.deepEqual(controlled.pair![1],isolated.pair![1]);
assert(controlled.pair![0].map.blocked&&!controlled.pair![1].map.blocked);
assert.equal(controlled.pair![0].penalty,180);
assert.equal(elapsed(controlled.pair![0]),680);
const copy=new DemoGame(controlled.plan);copy.restore(controlled.snapshot());
assert.equal(copy.fingerprint(),controlled.fingerprint());
assert.throws(()=>new DemoGame(rivalPlan(7,[0,1],2)).restore(controlled.snapshot()));
const pair=copy.pair!;pair[0].finished=500;pair[1].finished=560;
assert.equal(verdict(pair).winner,1);assert(verdict(pair).photo);
pair[1].finished=680;assert.equal(verdict(pair).winner,-1);
pair[1].finished=861;assert(!verdict(pair).photo);
console.log("Isolation, alternating teams, time penalties, tie and photo cutoff passed");
import {rotation,roundSite,topology,markedCut} from "../modes/demo-day/sites";
assert.deepEqual([1,2,3,4,5].map(roundSite),[...rotation,"shed"]);
for(const site of rotation){
 let swept=0,tiers=0,settled=0;
 for(let run=0;run<(site==="shed"?20:10);run++){
  const race=new DemoGame(rivalPlan(8000+run,roster,1,site));
  for(let t=0;t<(site==="shed"?500:1000);t++){
   const before=race.pair!.map(q=>({fleet:q.machines.map(m=>({...m})),loads:q.piles.map(p=>p.tiers.map(a=>({...a})))}));
   race.advance(roster.map(i=>{
    if(t===0&&i<2)return run%2===i?256:16;
    if(site!=="shed"&&i<2&&t%12===0)return markedCut(race.pair![i])?.key??16;
    return [0,1,5,9,6,10][Math.floor(roll()*6)];
   }));
   race.pair!.forEach((q,side)=>{
    if(q.shed===q.tick)settled++;
    for(const m of q.machines){
     const old=before[side].fleet[m.id];
     for(const p of q.people){
      assert(!crosses(old,m,clearance(m),p));
      if(m.rig==="flatbed")assert(!crosses(hitch(old),hitch(m),clearance(hitch(m)),p));
     }
     swept++;
    }
    for(const pile of q.piles)for(const a of pile.tiers){
     for(const p of q.people)assert(!crosses(before[side].loads[pile.id][a.id],a,clearance(a),p));
     tiers++;
    }
   });
  }
 }
 if(site!=="shed")assert(settled>0);
 console.log({site,rivalFuzzTicks:10000,swept,tiers,settled,breaches:0});
}
for(const [seed,winner] of [[5308,0],[5310,1],[5312,0]]){
 const g=new DemoGame(rivalPlan(seed,roster)),frames:Frame[]=[],hashes:string[]=[];
 while(!g.done){
  const f:Frame={seq:frames.length,idle:0,keys:roster.map(()=>[0,0,0])};
  frames.push(f);hashes.push(...g.record(f,255));
  assert.equal(portableSnapshotHash(g.snapshot().body),hashes.at(-1));
 }
 // Budget unchanged (0.2 ms a tick). Time warm replays of the same frames, best of three,
 // so a cold JIT or a busy machine doesn't decide it; each replay must match the hashes.
 let cost=Infinity;
 for(let run=0;run<3;run++){
  const r=new DemoGame(rivalPlan(seed,roster)),seen:string[]=[],then=performance.now();
  for(const f of frames)seen.push(...r.record(f,255));
  cost=Math.min(cost,(performance.now()-then)/r.tick);
  assert.deepEqual(seen,hashes);
 }
 pinned(seed,hashes);
 const quays=g.pair!,result=verdict(quays);
 console.log({seed,rivalMsPerTick:cost,finished:quays.map(q=>q.finished),...result});
 assert(cost<=.2);assert.equal(result.winner,winner);
 assert.notDeepEqual(quays[0].piles.map(p=>p.tiers.length),quays[1].piles.map(p=>p.tiers.length));
 assert(quays.every(q=>q.finished&&q.piles[4].chain===5&&q.faults===0));
 if(seed===5312)assert(result.photo&&result.gap===1);
 const recording={plan:g.plan,frames,hashes,log:[]};
 assert.equal(replayDemo(recording).fingerprint(),g.fingerprint());
 const first=pickRoomHighlights(recording)[0];
 assert.equal(first.tick,quays[winner].calls.find(c=>c.kind==="collapse")!.tick);
 hashes[0]="";assert.throws(()=>replayDemo(recording));
}
console.log("Rival winners and winning collapse first passed");
for(const id of rotation){
 if(id==="shed")continue;
 const plan=rivalPlan(5312,roster,1,id),g=new DemoGame(plan),copy=new DemoGame(plan);
 assert.throws(()=>new DemoGame({...plan,building:{id,physics:plan.building!.physics+" "}} as typeof plan));
 assert.notEqual(g.pair![0].bays[0].variant,g.pair![1].bays[0].variant);
 const frames:Frame[]=[],hashes:string[]=[];
 while(!g.done){
  const f:Frame={seq:frames.length,idle:0,keys:roster.map(()=>[0,0,0])};
  frames.push(f);const h=g.record(f,255);hashes.push(...h);
  if(g.tick===510)copy.restore(g.snapshot());
  if(g.tick>510)assert.deepEqual(copy.play(f),h);
 }
 pinned(id,hashes);
 const result=verdict(g.pair!),tape={plan,frames,hashes,log:[]};
 assert(result.winner>=0);
 for(const q of g.pair!){
  assert.equal(q.buildingId,id);assert(q.finished&&!q.incidents&&!q.map.blocked);
  assert.equal(q.calls.find(c=>c.kind==="collapse")!.text,topology[id].caption);
  if(id==="silo")assert.deepEqual(q.bays.map(b=>b.start-q.bays[0].start),[0,28,56,84]);
  if(id==="portal")assert([3,4,5].includes(q.bays[0].variant));
 }
 assert.equal(pickRoomHighlights(tape)[0].tick,g.pair![result.winner].bays[topology[id].hero].start);
 assert.equal(replayDemo(tape).fingerprint(),g.fingerprint());
 console.log(id,topology[id].caption,"verified",g.tick,result);
}
