// zsh heavy.sh zsh checks/run.sh bots-room
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createGame,replay,type RoomGame} from "../net/game";
import {roomPlan,reportTicks,type Plan,type Member} from "../net/protocol";
import {Grid} from "../net/race";
import {Rolling,rollingLimit} from "../net/rolling";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";
import {Race,Key} from "../prix/race";
import {survey} from "../prix/course";
import {Driven,Input} from "../royale/driven";

const wire=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
const config={seed:5308,human:true,pick:"flatbed",round:1,items:true};
const fit=survey(false);
const original=new Race(config,fit),steady=new Race({...config,bots:"steady"},fit);
const fast=new Race({...config,bots:"fast"},fit),copy=new Race(wire(fast.config),fit);
assert.throws(()=>new Race({...config,bots:"slow" as "fast"},fit),/Incompatible/);
for(let i=0;i<36000&&!original.done;i++){
 for(const race of [original,steady,fast,copy])race.step(Key.Gas);
 if(i%60===0){
  assert.equal(original.fingerprint(),steady.fingerprint());
  assert.equal(fast.fingerprint(),copy.fingerprint());
 }
}
assert(original.done&&steady.done&&fast.done&&copy.done);
assert.deepEqual(original.events,steady.events);
assert.deepEqual(fast.events,copy.events);
assert.notEqual(original.fingerprint(),fast.fingerprint());
console.log("Default GP",config.seed,"original / Fast places",...[original,fast].map(r=>r.standings().indexOf(r.runners[0])+1));
const old=new Driven(389,[0]),same=new Driven(389,[0],true,"steady");
while(!old.finished){
 old.tick([Input.Gas]);same.tick([Input.Gas]);
 if(!(old.frame%60))assert.equal(old.hash(),same.hash());
}
assert.equal(old.hash(),same.hash());

for(const rolling of [false,true]){
 const base={seed:rolling?389:5308,seats:[0,1],limit:rolling?rollingLimit:720};
 const plan=wire(roomPlan(rolling,base,"fast"));
 assert("rules" in plan&&"bots" in plan.rules&&plan.rules.bots==="fast");
 for(const bots of [null,undefined,"turbo",1]){
  assert.throws(()=>createGame({...plan,rules:{...plan.rules,bots}} as unknown as Plan),/Incompatible/);
 }
 assert.throws(()=>createGame({...plan,rules:{...plan.rules,other:1}} as unknown as Plan),/Incompatible/);
 const legacy=createGame(roomPlan(rolling,base)),control=createGame(roomPlan(rolling,base,"steady"));
 const client=createGame(plan);
 if(client instanceof Rolling&&legacy instanceof Rolling){
  for(const i of base.seats)assert.equal(client.match.crews[i].skill,legacy.match.crews[i].skill);
  assert(client.match.crews.some((c,i)=>c.skill>legacy.match.crews[i].skill));
 }else{
  assert(client instanceof Grid&&legacy instanceof Grid);
  for(const i of base.seats)assert.equal(client.runners[i].pace,1);
  assert(client.runners.slice(2).every(r=>r.pace>=.99&&r.pace<=1.03));
 }
 const drivers:Member[]=base.seats.map(seat=>({id:seat+1,seat,engine:"V8",signature:signature()}));
 const room=new Lockstep(wire(plan),drivers,drivers),observed:string[]=[];
 while(!room.ended){
  for(const m of drivers)assert(room.input(m,room.seq,[1,1,1]));
  const frame=room.advance();assert(frame);
  const hashes=client.play(wire(frame));
  assert.deepEqual(hashes,room.tape.hashes.slice(-3));observed.push(...hashes);
  if(room.seq<=40)assert.deepEqual(legacy.play(frame),control.play(frame));
  if(room.seq===40){
   assert.notEqual(client.fingerprint(),legacy.fingerprint());
   const restored:RoomGame=createGame(plan);
   restored.restore(wire(client.snapshot()));
   assert.equal(restored.fingerprint(),client.fingerprint());
  }
  if(!(observed.length%reportTicks)){
   for(const m of drivers)assert(room.report(m,observed.length,observed.slice(-reportTicks)));
  }
 }
 const tape=wire(room.tape);
 assert.equal(tape.reason,"finish");assert.deepEqual(tape.resyncs,[]);
 assert.equal(replay(tape).fingerprint(),observed.at(-1));
 const path="checks/out/bots-"+(rolling?"rolling":"gp")+".json";
 writeFileSync(path,JSON.stringify(tape));
 console.log(path,plan.version,plan.rules.bots,signature(),observed.length,observed.at(-1));
}
