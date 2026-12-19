import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Grid} from "../net/race";
import {catchUp,replay} from "../net/game";
import {rules,version,type Member,type Plan,type Tape} from "../net/protocol";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

const drivers:Member[]=Array.from({length:8},(_,seat)=>({id:seat+1,seat,engine:"V8",signature:signature()}));
const plan:Plan={version,rules,seed:5308,seats:drivers.map(m=>m.seat),limit:720};
const clone=<T>(t:T):T=>JSON.parse(JSON.stringify(t));
function trial(back:boolean){
 const room=new Lockstep(plan,drivers,drivers);
 const grants=drivers.map(m=>room.seats.issue(m)!);
 const clients=drivers.map(()=>new Grid(plan)),seen=clients.map(()=>[] as string[]);
 const who=back?5:2,m=drivers[who];
 let snapshot=room.race.snapshot(),connected=true;
 while(!room.ended){
  const seq=room.seq;
  if(seq%20===0)snapshot=clone(room.race.snapshot());
  // Tick 200 is inside the committed 199–201 bundle. The first mutable tick is 202.
  if(seq===(back?100:67)){
   assert(room.input(m,seq,[16,0,0]));
   room.away(m,back?"hidden":"close");connected=false;
   assert(!room.input(m,seq,[1,1,1]));
  }
  if(back&&seq===178){
   const before=JSON.stringify(room.tape);
   assert(!room.resume(m.id,who,grants[3],m.signature));
   assert(!room.resume(m.id,who,grants[who],"0000000000000000"));
   assert(!room.resume(4,3,grants[3],m.signature));
   assert.equal(JSON.stringify(room.tape),before);
   const b=room.resume(m.id,who,grants[who],m.signature)!;
   assert.equal(b.member,m);assert.equal(b.at,180);
   assert(!room.resume(m.id,who,grants[who],m.signature));
   const frames=clone(room.tape.frames.slice(snapshot.tick/3));
   assert.equal(frames.length,18);
   assert(catchUp(clients[who],{snapshot,frames,hash:room.tape.hashes.at(-1)}).matched);
   assert(!room.input(m,b.at-1,[2,2,2]));
   assert(room.input(m,b.at,[2,2,2]));connected=true;
  }
  for(const d of drivers)if(d!==m||connected&&(!back||seq<100||seq>180))
   assert(room.input(d,seq,[1,1,1]));
  const frame=room.advance()!;
  assert.equal(frame.idle,0);
  if(back&&seq===180)assert.deepEqual(frame.keys[who],[2,2,2]);
  for(const d of drivers){
   if(d===m&&!connected)continue;
   const hashes=clients[d.seat].play(frame);
   assert.deepEqual(hashes,room.tape.hashes.slice(-3));
   seen[d.seat].push(...hashes);
   const end=room.seq*3;
   if(end%60===0&&room.seats.owes(d,end))assert(room.report(d,end,seen[d.seat].slice(-60)));
  }
 }
 const t=room.tape;
 assert.equal(t.reason,"finish");assert(t.assisted);assert.equal(t.hashes.length,plan.limit);
 assert.deepEqual(t.transfers,back?[
  {rule:"takeover",id:6,seat:5,tick:301,reason:"hidden"},{rule:"handback",id:6,seat:5,tick:541}
 ]:[{rule:"takeover",id:3,seat:2,tick:202,reason:"close"}]);
 assert.deepEqual(plan.seats.map(s=>t.awayTicks![s]),plan.seats.map(s=>s===who?(back?240:519):0));
 assert.equal(replay(clone(t)).fingerprint(),room.race.fingerprint());
 assert(grants.every(g=>!JSON.stringify(t).includes(g)));
 if(back)writeFileSync("checks/out/net2/away.json",JSON.stringify(t));
 console.log("8 crews",t.transfers,"away ticks",t.awayTicks![who],"assisted finish, no idles, Node replay",t.hashes.at(-1));
}

mkdirSync("checks/out/net2",{recursive:true});
for(const name of ["original","add1"]){
 const t:Tape=JSON.parse(gunzipSync(readFileSync("checks/fixtures/net-"+name+"-v1.json.gz")).toString());
 assert.equal(t.plan.version,"row-gp/1");assert.equal(t.hashes.length,720);
 assert.equal(replay(t).fingerprint(),t.hashes.at(-1));
 console.log(name,"v1 replay",t.hashes.length,t.hashes.at(-1));
}
for(const bad of [{version:"row-gp/3"},{rules:undefined},{rules:{items:"unknown"}},{rules:{...rules,gp:2}}])
 assert.throws(()=>new Grid({...plan,...bad} as Plan),/Incompatible/);
const room=new Lockstep(plan,drivers,drivers);
const token=drivers.map(m=>room.seats.issue(m)!);
room.away(drivers[6],"close");
const before=JSON.stringify(room.tape);
assert(!room.resume(7,6,token[3],drivers[6].signature));
assert.equal(JSON.stringify(room.tape),before);
assert(room.resume(7,6,token[6],drivers[6].signature));
room.away(drivers[6],"close"); // detach during the handback countdown
for(let i=0;i<30;i++)assert.equal(room.advance()!.idle,191);
assert.equal(room.advance()!.idle,0);
assert.equal(room.tape.transfers.length,8);
assert(room.tape.transfers.slice(1).every(t=>t.rule==="takeover"&&t.reason==="silent"&&t.tick===91));
console.log("Seat 3 token refused for 6, tape unchanged. Silence idles 30 bundles then takes over at 91.");
trial(true);trial(false);

// Rejoin for just the last three ticks of a window. A disagreement there
// must still freeze the room, even with a second driver missing.
const pair=drivers.slice(0,2);
function shortRoom(){return new Lockstep({...plan,limit:60,seats:[0,1]},pair,pair)}
const partial=shortRoom(),grant=partial.seats.issue(pair[0])!;
partial.away(pair[0],"close");
for(let i=0;i<17;i++)partial.advance();
assert.equal(partial.resume(1,0,grant,pair[0].signature)?.at,19);
for(let i=17;i<20;i++)partial.advance();
const changed=partial.tape.hashes.slice();changed[57]="0".repeat(64);
assert(partial.report(pair[0],60,changed));partial.drainTimeout();
assert.equal(partial.tape.split?.tick,58);assert.deepEqual(partial.tape.unreported,[pair[1]]);
const late=shortRoom();
for(let i=0;i<20;i++)late.advance();
assert(late.report(pair[0],60,late.tape.hashes));late.drainTimeout();
assert.equal(late.tape.reason,"finish");assert(late.tape.assisted);
assert.equal(late.tape.awayTicks![1],0);
console.log("First bundle back froze at tick 58. Final-window silence finished with zero bot ticks.");

// Keep the last driving bits for four deadlines, even across a recovery.
// The roster is deliberately out of seat order. An early future packet
// must not drive the seat before its exact target.
{
 const team=[drivers[5],drivers[1]],m=team[0];
 const fresh=()=>new Lockstep({...plan,seats:[5,1]},team,team);
 let r=fresh();
 assert(r.input(m,0,[17,5,89])); // Last tick has gas, wide and two actions.
 assert(r.input(m,7,[2,2,2]));
 assert(!r.input(m,7,[1,1,1]));assert(!r.input(m,8,[1,1,1]));
 for(let seq=0;seq<8;seq++){
  assert(r.input(team[1],seq,[5,5,5]));
  const f=r.advance()!;
  assert.deepEqual(f.keys[1],[5,5,5]);
  assert.equal(f.idle,seq>0&&seq<7?32:0);
  if(seq>0)assert.deepEqual(f.keys[0],seq<=4?[9,9,9]:seq===7?[2,2,2]:[0,0,0]);
  if(seq===2){
   const saved=r;r=fresh();
   r.restore(clone(saved.tape),clone(saved.checkpoint()),clone(saved.race.snapshot()),saved.seq);
  }
 }
 const token=r.seats.issue(m)!;
 r.away(m,"hidden");assert.equal(r.resume(m.id,m.seat,token,m.signature)?.at,10);
 r.advance();r.advance();
 assert.deepEqual(r.advance()!.keys[0],[0,0,0]); // No hold across handback.
 assert.equal(replay(clone(r.tape)).fingerprint(),r.race.fingerprint());
}

// One driver only sends late packets, then repeats the last one. Another
// goes quiet after frame zero. Neither bad keys nor duplicates buy time.
{
 const r=new Lockstep({...plan,seats:[0,1],limit:240},pair,pair);
 for(let seq=0;seq<80;seq++){
  if(seq===0)assert(r.input(pair[1],0,[5,5,5]));
  else{
   const before=r.tape.frames.at(-1)!;
   assert(!r.input(pair[0],Math.min(seq-1,33),[9,9,9]));
   if(seq<=64)assert.deepEqual(before.keys[0],[0,0,0]);
   assert(!r.input(pair[1],0,[9,9,9]));
   assert(!r.input(pair[1],seq-1,[1,32,1]));
   assert(!r.input(pair[1],-1,[1,1,1]));
   assert(!r.input(pair[1],seq+8,[1,1,1]));
  }
  r.advance();
  if(r.seq%20===0)for(const m of pair)if(r.seats.owes(m,r.seq*3))
   assert(r.report(m,r.seq*3,r.tape.hashes.slice(-60)));
 }
 assert.deepEqual(r.tape.transfers,[
  {rule:"takeover",tick:91,id:2,seat:1,reason:"silent"},
  {rule:"takeover",tick:193,id:1,seat:0,reason:"silent"}
 ]);
 assert.equal(replay(clone(r.tape)).fingerprint(),r.race.fingerprint());
}
console.log("Bounded hold, future slots, late-only input, duplicate rejection, handback and restore passed");
