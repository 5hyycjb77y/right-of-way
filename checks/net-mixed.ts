import assert from "node:assert/strict";
import {Grid} from "../net/race";
import {catchUp,replay} from "../net/game";
import {signature} from "../net/signature";
import {perturb} from "../net/perturb";
import {rules,version,type Member,type Plan} from "../net/protocol";
import {Lockstep} from "../server/lockstep";
import {survey} from "../prix/course";

function trial(forced:boolean,persistent=false){
 const fault=perturb(forced?1:100000,forced);
 const sig=signature(),clientSig=fault.run(signature);
 if(forced)assert.notEqual(sig,clientSig);
 const drivers:Member[]=Array.from({length:8},(_,seat)=>({
  seat,id:seat+1,engine:"V8",signature:seat===7?clientSig:sig
 }));
 const plan:Plan={version,rules,limit:240,seed:5308,seats:drivers.map(m=>m.seat)};
 const room=new Lockstep(plan,drivers,drivers);
 // Perturb only the last seat's synchronous step. For the sparse X1 trial
 // include an independent course survey and all operations in each frame.
 class TestGrid extends Grid{
  override step(input=0){fault.run(()=>super.step(input))}
 }
 const clients=drivers.map((_,i)=>i!==7?new Grid(plan):forced?new TestGrid(plan):
  fault.run(()=>new Grid(plan,survey(false))));
 const observed=clients.map(()=>[] as string[]);
 let first=0;
 while(!room.ended){
  for(const m of drivers)if(!room.seats.isAway(m))assert(room.input(m,room.seq,[1,1,1]));
  const frame=room.advance()!;
  for(const [i,g] of clients.entries()){
   const values=i===7&&!forced?fault.run(()=>g.play(frame)):g.play(frame);
   observed[i].push(...values);
   if(i===7&&!first){
    const diff=values.findIndex((h,j)=>h!==room.tape.hashes[frame.seq*3+j]);
    if(diff>=0)first=frame.seq*3+diff+1;
   }
  }
  if(room.seq%20)continue;
  const end=room.seq*3,snapshot=room.race.snapshot();
  // A report arriving one frame late forces the perturbed client to play
  // a real suffix after restoring, instead of hashing a pristine snapshot.
  if(persistent&&end<plan.limit){
   for(const m of drivers)if(!room.seats.isAway(m))assert(room.input(m,room.seq,[1,1,1]));
   const next=room.advance()!;
   clients.forEach((g,i)=>observed[i].push(...g.play(next)));
  }
  const before=room.tape.resyncs.length;
  for(const m of drivers.slice().reverse())if(!room.seats.isAway(m))assert(room.report(m,end,observed[m.seat].slice(end-60,end)));
  for(const rule of room.tape.resyncs.slice(before)){
   assert.equal(rule.seat,7);assert.equal(rule.signature,clientSig);assert.equal(rule.referee,sig);
   assert.equal(rule.snapshotTick,end);
   const message={snapshot,frames:room.tape.frames.slice(end/3),hash:room.tape.hashes.at(-1)};
   assert.equal(catchUp(clients[7],JSON.parse(JSON.stringify(message))).matched,!persistent);
   assert(!room.confirm(drivers[7],rule.confirmTick-1,clients[7].fingerprint()));
   assert(room.confirm(drivers[7],rule.confirmTick,clients[7].fingerprint()));
   assert(!room.confirm(drivers[7],rule.confirmTick,clients[7].fingerprint()));
  }
 }
 assert.equal(signature(),sig);
 const {calls,flips}=fault.stats();
 assert(flips>0);assert.equal(flips,forced?calls:Math.floor(calls/100000));
 for(const h of observed.slice(0,7))assert.deepEqual(h,room.tape.hashes);
 assert.equal(replay(JSON.parse(JSON.stringify(room.tape))).fingerprint(),room.race.fingerprint());
 if(persistent){
  assert.deepEqual(room.tape.resyncs.map(r=>r.outcome),["mismatch","mismatch","mismatch"]);
  assert(room.seats.watching(drivers[7]));assert.equal(room.tape.reason,"finish");
  assert.deepEqual(room.tape.transfers,[{rule:"takeover",tick:184,seat:7,id:8,reason:"repair"}]);
  console.log("Three failed confirmations, seat 7 watching, bot at 184, other seven matched");
 }else if(forced){
  assert(room.tape.resyncs.every(r=>r.outcome==="confirmed"));
  assert.equal(first,1);assert.deepEqual(room.tape.resyncs.map(r=>r.tick),[1,61,121,181]);
  assert.equal(room.tape.reason,"finish");
 }else if(first&&clientSig===sig)assert.equal(room.tape.split?.tick,first);
 else{
  assert.equal(room.tape.reason,"finish");
  assert.equal(room.tape.resyncs[0]?.tick??0,first);
 }
 console.log({forced,...fault.stats(),sig,clientSig,first,repairs:room.tape.resyncs.length,reason:room.tape.reason});
}

export function mixed(){
 trial(true);trial(false);trial(true,true);
 // Two foreign peers differ from V8 in the same way at tick 2, then
 // disagree with each other at tick 7. The latter is the blocking split.
 const peers:Member[]=[0,1].map(seat=>({id:seat+1,seat,signature:"0123456789abcdef",engine:"unknown"}));
 const room=new Lockstep({version,rules,seed:5308,limit:120,seats:[0,1]},peers,peers);
 for(let i=0;i<20;i++)room.advance();
 const a=room.tape.hashes.slice();a[1]="a".repeat(64);
 const b=a.slice();b[6]="b".repeat(64);
 room.report(peers[0],60,a);assert(!room.draining);
 room.report(peers[1],60,b);
 assert.equal(room.tape.split?.tick,7);assert.equal(room.tape.resyncs.length,0);
}
