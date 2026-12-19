import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Driven,Input,replayInput} from "../royale/driven";
import {R,final} from "../royale/rules";
import {Grid} from "../net/race";
import {catchUp,createGame,replay} from "../net/game";
import {Rolling,rollingLimit} from "../net/rolling";
import {rollingVersion,rules,version,type Keys,type Member,type Plan,type RollingPlan,type Tape} from "../net/protocol";
import {perturb} from "../net/perturb";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

const wire=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const plan=(seats:number[]):RollingPlan=>({version:rollingVersion,seed:389,limit:rollingLimit,seats});
const members=(p:Plan):Member[]=>p.seats.map(seat=>({seat,id:seat+1,signature:signature(),engine:"V8"}));
function setup(p:RollingPlan){
 const drivers=members(p),room=new Lockstep(p,drivers,drivers);
 assert(room.race instanceof Rolling);
 return {drivers,room,game:room.race};
}

function compatibility(){
 const gp:Plan={version,rules,seats:[0],limit:720,seed:5308};
 assert.throws(()=>new Grid(plan([0])),/Incompatible/);
 assert.throws(()=>new Rolling(gp),/Incompatible/);
 assert.throws(()=>createGame({...plan([0]),version:"row-rolling/2"} as unknown as Plan),/Incompatible/);
 assert.throws(()=>new Rolling(plan([1,1])),/Incompatible/);
 const tape:Tape=JSON.parse(gunzipSync(readFileSync("checks/fixtures/net-away-v2.json.gz")).toString());
 assert.equal(tape.plan.version,version);assert(tape.assisted);
 assert.equal(replay(tape).fingerprint(),tape.hashes.at(-1));
 console.log("GP v2 assisted archive",tape.hashes.length,"hashes. Wrong modes and unknown version refused.");
}

function offline(){
 // The driven gate's recorded winning Broom reel, including both final orders.
 const p=plan([7]),{room,drivers,game}=setup(p),m=new Driven(p.seed,p.seats.slice());
 const observed:string[]=[];
 const start=R.phases[final][0]*R.driven.hz;
 assert.equal(m.hash(),game.fingerprint());
 while(!m.finished){
  const key=m.frame===start?Input.Gas|Input.Left|Input.Cab:Input.Gas;
  assert(room.input(drivers[0],room.seq,[key,1,1]));
  assert(room.advance());
  for(let j=0;j<3;j++){
   replayInput(m);observed.push(m.hash());
   assert.equal(room.tape.hashes[m.frame-1],observed.at(-1),"offline tick "+m.frame);
  }
  if(m.frame%60===0)assert(room.report(drivers[0],m.frame,observed.slice(-60)));
 }
 assert.equal(room.tape.reason,"finish");assert.equal(m.winner,7);
 assert.equal(game.match.winner,m.winner);
 console.log("Offline replayInput matched every tick",m.frame,"winner",m.winner,m.hash());
}

function orders(){
 const p=plan([3,1]),{room,drivers,game}=setup(p);
 assert(!room.input(drivers[0],0,[64,0,0]));assert(!room.input(drivers[0],0,[-1,0,0]));
 for(const m of drivers)assert(room.input(m,0,[1,61,1]));
 const frame=room.advance()!,expected=room.tape.hashes;
 for(const _ of drivers)assert.deepEqual(new Rolling(p).play(wire(frame)),expected);
 const reference=new Driven(p.seed,p.seats.slice());
 for(let j=0;j<3;j++){
  if(j===1)for(const i of [1,3])for(const bit of [Input.Left,Input.Right,Input.Cab,Input.Safe])reference.order(i,bit);
  reference.tick([1,1]);assert.equal(reference.hash(),expected[j]);
 }
 const later=wire(frame);later.keys[0]=[1,1,61];
 const delayed=new Rolling(p).play(later);
 assert.equal(delayed[0],expected[0]);assert.notEqual(delayed[1],expected[1]);
 assert.deepEqual(game.match.controls.filter(Boolean),[1,1]);
 assert(room.input(drivers[0],1,[1,1,61]));room.advance();
 assert.deepEqual(room.advance()!.keys[0],[1,1,1]); // No repeated order on a missed frame.
 console.log("Orders in seat and bit order at tick 2. Moving one bundle's edges to tick 3 diverged at 2.");
}

function repair(foreign:boolean){
 const p=plan([0,1]),fault=perturb(1),drivers=members(p);
 if(foreign)drivers[1].signature=fault.run(signature);
 const room=new Lockstep(p,drivers,drivers),peer=new Rolling(p),seen:string[]=[];
 let snapshot=room.race.snapshot();
 for(let i=0;i<22;i++){
  for(const m of drivers)assert(room.input(m,i,[1,1,1]));
  const frame=room.advance()!;
  // Driven doesn't call trig every tick. Flip one low bit of a real
  // continuation field with the same perturbed hypot used in the probe.
  if(i===4){
   const trip=peer.match.crews[0].trip!;
   trip.start=fault.run(()=>Math.hypot(trip.start,0));
  }
  seen.push(...peer.play(frame));
  if(room.seq===20)snapshot=room.race.snapshot();
 }
 assert.equal(seen.findIndex((v,i)=>room.tape.hashes[i]!==v),12);
 assert(room.report(drivers[0],60,room.tape.hashes.slice(0,60)));
 assert(room.report(drivers[1],60,seen.slice(0,60)));
 if(!foreign){
  assert.equal(room.tape.split?.tick,13);assert.equal(room.tape.reason,"desync");assert(!room.advance());return;
 }
 const [r]=room.tape.resyncs;assert.equal(r.tick,13);assert.equal(r.confirmTick,66);
 assert(catchUp(peer,wire({snapshot,frames:room.tape.frames.slice(20),hash:room.tape.hashes.at(-1)})).matched);
 assert(room.confirm(drivers[1],r.confirmTick,peer.fingerprint()));assert.equal(r.outcome,"confirmed");
 assert.deepEqual(peer.play(room.advance()!),room.tape.hashes.slice(-3));
 console.log("Same signature froze at 13. Foreign signature repaired at 60 + 2 bundles and confirmed at 66.");
}

function script(seed:number,seat:number,seq:number):Keys{
 const draw=(Math.imul(seq+seed,1664525)+Math.imul(seat+1,1013904223))>>>0;
 const pedal=draw%97<2?Input.Brake:Input.Gas;
 const keys:Keys=[pedal,pedal,pedal];
 if(seq%401===seat*5+1)keys[draw%3]|=[Input.Left,Input.Right,Input.Cab,Input.Safe][(draw>>>16)%4];
 return keys;
}

function full(away:boolean){
 const p=plan([0,1,2,3]),{room,drivers,game}=setup(p);
 const copies=drivers.map(()=>new Rolling(p)),seen=drivers.map(()=>[] as string[]);
 const grants=drivers.map(m=>room.seats.issue(m)!);
 const shadow=new Rolling(p);
 let snapshot=game.snapshot(),verified=0;
 while(!room.ended){
  const seq=room.seq;
  if(seq%20===0)snapshot=game.snapshot();
  if(away&&seq===100)room.away(drivers[1],"hidden");
  if(away&&seq===178){
   const back=room.resume(drivers[1].id,1,grants[1],drivers[1].signature)!;
   assert.equal(back.at,180);assert.equal(back.member,drivers[1]);
   const result=catchUp(copies[1],wire({snapshot,frames:room.tape.frames.slice(snapshot.tick/3),hash:room.tape.hashes.at(-1)}));
   assert(result.matched);
   assert(room.input(drivers[1],back.at,script(p.seed,1,back.at)));
  }
  if(away&&seq===240)room.away(drivers[3],"close");
  for(const m of drivers)if(!room.seats.isAway(m)){
   const keys=script(p.seed,m.seat,seq);
   // Leave the human pointed at refuge. A native post choice now needs
   // an actual edge command from the substitute, not just a stuck pedal.
   if(away&&m.seat===3&&seq===239)keys[2]|=Input.Safe;
   assert(room.input(m,seq,keys));
  }
  const f=room.advance()!;assert.equal(f.idle,0);
  for(const [i,copy] of copies.entries()){
   if(away&&(i===1&&seq>=100&&seq<178||i===3&&seq>=240))continue;
   const hashes=copy.play(f);
   assert.deepEqual(hashes,room.tape.hashes.slice(-3));
   seen[i].push(...hashes);
   if(room.seq%20===0&&room.seats.owes(drivers[i],room.seq*3))
    assert(room.report(drivers[i],room.seq*3,seen[i].slice(-60)));
  }
  if(room.seq===2200){
   const state=wire(game.snapshot());
   assert(state.lanes.length>0);shadow.restore(state);
   assert.equal(shadow.fingerprint(),game.fingerprint());
   assert.deepEqual(shadow.match.laneOrder(),game.match.laneOrder());
  }else if(room.seq>2200&&room.seq<=2400){
   assert.deepEqual(shadow.play(f),room.tape.hashes.slice(-3));verified+=3;
  }
 }
 const t=room.tape;
 assert(game.done);assert.equal(t.reason,"finish");assert.equal(verified,600);
 assert.deepEqual(game.match.seats,p.seats);assert.equal(t.assisted,away);
 assert.equal(t.resyncs.length,0);
 if(away){
  assert.deepEqual(t.transfers.map(c=>[c.rule,c.seat,c.tick]),[["takeover",1,301],["handback",1,541],["takeover",3,721]]);
  assert.equal(t.awayTicks![1],240);assert.equal(t.awayTicks![3],t.hashes.length-720);
  assert(t.frames.slice(240).some(f=>f.keys[3].some(k=>k&Input.Gas)));
  assert(t.frames.slice(240).some(f=>f.keys[3].some(k=>k&(Input.Left|Input.Right|Input.Cab))));
 }else for(const client of seen)assert.deepEqual(client,t.hashes);
 const result=replay(wire(t));assert.equal(result.fingerprint(),game.fingerprint());
 assert(result instanceof Rolling&&result.match.winner===game.match.winner);
 writeFileSync("checks/out/rolling/"+(away?"assisted":"four")+".json",JSON.stringify(t));
 console.log({humans:4,AI:4,verified,assisted:t.assisted,awayTicks:t.awayTicks,ticks:t.hashes.length,winner:game.match.winner,final:game.fingerprint()});
}
mkdirSync("checks/out/rolling",{recursive:true});
compatibility();orders();repair(false);repair(true);offline();full(false);full(true);
