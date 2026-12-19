// PLAYLIST-1. Drive the real Worker against the same SQLite and virtual clock
// as CREW-8, then score archived recordings without using the room's scorer.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {withRig,join,drop,type Rig,type Peer} from "./crew-night";
import type {Format,Standing} from "../night/playlist";
import {roomStart,type Lobby} from "../net/client";
import type {Tape} from "../net/protocol";
import {replay} from "../net/game";
import {Grid} from "../net/race";
import {rank} from "../royale/match";
import {DemoGame,replayDemo} from "../modes/demo-day/game";
import {bank,verdict} from "../modes/demo-day/rivals";
import {pickRoomHighlights} from "../highlights/room";
import {describe} from "../highlights/tape";

const lobby=(p:Peer)=>p.lobby as Lobby;
function board(p:Peer){
 const n=lobby(p).night;assert(n);return n;
}
function publicBoard(viewer:Peer,peers:Peer[]){
 const message=JSON.stringify(board(viewer));
 for(const {ws,pass} of peers){
  const {ticket}=ws.deserializeAttachment() as {ticket:{jti:string}};
  assert(ticket.jti&&!message.includes(ticket.jti)&&!message.includes(pass));
 }
}
function awards(t:Tape){
 const game=t.plan.version==="row-demo/1"?replayDemo(t):replay(t);
 return t.plan.seats.map((seat,i)=>{
  const {id}=t.log.find(m=>m.seat===seat)!;
  let points:number;
  if(game instanceof Grid)points=8-game.standings().findIndex(r=>r.i===seat);
  else if(game instanceof DemoGame){
   if(!game.pair)points=8/t.plan.seats.length;
   else{
    const {winner}=verdict(game.pair);
    points=winner===-1?4:winner===bank(i,game.round)?8:0;
   }
  }else{
   assert("match" in game);
   const crews=game.match.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b));
   points=8-crews.findIndex(c=>c.i===seat);
  }
  return {id,seat,points};
 });
}
type Scores=Map<number,ReturnType<typeof awards>>;
function totals(peers:Peer[],scores:Scores){
 const rows=new Map<number,Standing>();
 for(const {member:m,connected} of peers)if(connected&&m&&m.seat>=0)
  rows.set(m.id,{id:m.id,seat:m.seat,away:false,points:0});
 for(const results of scores.values())for(const {id,seat,points} of results){
  const row=rows.get(id)??{id,seat,away:true,points:0};
  row.points+=points;rows.set(id,row);
 }
 return [...rows.values()].sort((a,b)=>b.points-a.points||a.id-b.id);
}

async function room(r:Rig){
 const g=await r.open(7501),c=r.clock,peers:Peer[]=[];
 const wire=(p:Peer,msg:object)=>r.wire(g,p.ws,msg);
 async function add(pass?:string){
  const p=await join(r,g,pass??await r.redeem(g),()=>c.now);
  peers.push(p);return p;
 }
 const command=(p:Peer)=>({round:p.round,revision:lobby(p).night?.revision??0});
 const select=(p:Peer,action:string,formats?:string[])=>wire(p,{type:"night",action,formats,...command(p)});
 const records:Tape[]=[],scores:Scores=new Map();
 async function run(p:Peer,format:Format,slot:number,during?:()=>Promise<void>){
  const before=lobby(p).night,at=c.now;
  if(before)assert.equal(lobby(p).format,format);
  await wire(p,{...roomStart(format,"fast",format==="demo"||format==="coop"),round:p.round,revision:before?.revision});
  assert.equal(p.start,at);
  await during?.();
  const limit=at+p.game!.plan.limit*1000/60+12000;
  while(!p.end&&c.now<limit)await c.to(c.now+1000);
  const tape=await r.tape(g,records.length+1);
  assert.equal(tape.reason,"finish");assert(!tape.split);
  assert.equal(tape.hashes.length,tape.frames.length*3);
  for(const peer of peers.filter(x=>x.connected)){
   assert.equal(peer.end,"finish");
   assert.equal(peer.game!.fingerprint(),tape.hashes.at(-1));
   assert.deepEqual(lobby(peer).night,lobby(p).night);
  }
  records.push(tape);
  if(before){
   // Last performance per driver in this slot, even if a driver has left.
   const byId=new Map((scores.get(slot)??[]).map(row=>[row.id,row]));
   for(const row of awards(tape))byId.set(row.id,row);
   scores.set(slot,[...byId.values()]);
   const n=board(p);assert.equal(n.index,slot+1);
   assert.deepEqual(n.completed,[...scores.keys()]);
   assert.deepEqual(n.standings,totals(peers,scores));
   console.log("Race",records.length,format,"slot",slot+1,tape.hashes.length,"verified ticks",n.standings.map(row=>row.points));
  }
 }
 async function verify(p:Peer){
  const n=board(p);
  assert.equal(n.index,n.formats.length);
  assert.deepEqual(n.rounds,records.map((_,i)=>i+1));
  for(const [i,t] of records.entries())assert.deepEqual(await r.tape(g,i+1),t);
  assert(n.best);
  const pick=pickRoomHighlights(records[n.best.round-1])[0];
  assert.deepEqual(n.best.play,describe(pick));
  console.log("Verified play",n.best.play.cue,"from race",n.best.round);
 }
 return {g,add,peers,wire,command,select,run,verify,records,scores};
}

async function full(r:Rig){
 const s=await room(r),host=await s.add(s.g.host);
 await s.select(host,"full");
 const {formats}=board(host);
 assert.deepEqual(formats,["dash","prix","coop","rolling","demo"]);
 for(const [slot,format] of formats.entries())await s.run(host,format,slot);
 await s.verify(host);
 console.log("Full night matched archived scores for all five slots");
}

async function custom(r:Rig,playlist:boolean){
 const s=await room(r),c=r.clock;
 const host=await s.add(s.g.host),next=await s.add(),watch=await s.add(s.g.spectator);
 assert.equal(watch.member!.seat,-1);
 const formats:Format[]=["dash","prix","sprint","dash","dash","dash"];
 if(playlist){
  await s.select(next,"full");assert(!lobby(host).night);
  await s.select(host,"quick");assert.deepEqual(board(host).formats,["dash","prix","demo"]);
  await s.select(host,"surprise");
  const surprise=board(host);
  assert.equal(surprise.kind,"surprise");assert.equal(surprise.seed,7501);
  assert.equal(new Set(surprise.formats).size,5);
  for(const p of [next,watch])assert.deepEqual(board(p),surprise);
  await s.select(host,"quick");await s.select(host,"surprise");
  assert.deepEqual(board(host).formats,surprise.formats);
  await s.select(host,"off");assert(!lobby(watch).night);
  for(const invalid of [[],["unknown"],[...formats,"demo"]]){
   await s.select(host,"custom",invalid);assert(!lobby(host).night);
  }
  await s.select(host,"custom",formats);assert.deepEqual(board(host).formats,formats);
  await s.wire(host,{type:"start",format:"prix",...s.command(host)});assert(!host.game);
  await s.wire(host,{type:"format",format:"rolling"});assert.equal(lobby(host).format,"dash");
 }
 let late!:Peer;
 await s.run(host,"dash",0,async()=>{
  await c.to(c.now+2000);
  late=await s.add();assert.equal(late.member!.seat,-1);
 });
 assert.equal(late.member!.seat,2);
 if(playlist){
  const first=board(host);assert.equal(first.standings.find(x=>x.id===late.member!.id)?.points,0);
  await s.select(host,"off");await s.select(next,"skip");await s.select(watch,"skip");
  assert.deepEqual(board(host),first);
  const skip={type:"night",action:"skip",...s.command(host)};
  await s.wire(host,skip);await s.wire(host,skip);
  assert.equal(board(watch).index,2);assert.deepEqual(board(watch).standings,first.standings);
  assert.deepEqual(board(watch).rounds,[1]);
 }
 await s.run(host,"sprint",2);
 await s.run(host,"dash",3);
 await drop(r,s.g,late);
 if(playlist){
  // Drop the highest ID first. Restoring just the live sockets would now
  // give this driver's points to the next person in the same seat.
  const previous=r.room(s.g.room);
  const restarted=r.room(s.g.room,true);
  assert.notEqual(previous.obj,restarted.obj);assert.equal(previous.db,restarted.db);
 }
 const newcomer=await s.add();
 assert.equal(newcomer.member!.seat,late.member!.seat);
 assert.notEqual(newcomer.member!.id,late.member!.id);
 if(playlist){
  const rows=board(newcomer).standings;
  assert.deepEqual(rows,totals(s.peers,s.scores));
  assert(rows.find(x=>x.id===late.member!.id)?.away);
  assert.equal(rows.find(x=>x.id===newcomer.member!.id)?.points,0);
 }
 await drop(r,s.g,host);
 await c.to(c.now+14999);assert.equal(next.host,undefined);
 await c.to(c.now+2);assert.equal(next.host,next.member!.id);
 if(playlist){
  assert(board(next).standings.find(x=>x.id===host.member!.id)?.away);
  await s.select(next,"repeat");assert.equal(board(watch).index,3);
  await s.select(next,"repeat");assert.equal(board(watch).index,3);
 }
 // Replaying a slot preserves both recordings and the leavers' points.
 for(const i of [3,4,5])await s.run(next,"dash",i);
 if(playlist){await s.verify(watch);publicBoard(watch,s.peers)}
 s.scores.clear();await s.run(next,"dash",0);
 if(playlist){
  const fresh=board(watch);
  assert.deepEqual(fresh.rounds,[7]);
  const previous=fresh.standings.find(x=>x.id===newcomer.member!.id)!;
  assert(previous.points>0);
  await drop(r,s.g,newcomer);
  assert(board(watch).standings.find(x=>x.id===previous.id)?.away);
  const back=await s.add(newcomer.pass),{id,seat}=back.member!;
  assert.notEqual(id,previous.id);
  const rows=board(watch).standings;
  assert(!rows.some(x=>x.id===previous.id));
  assert.deepEqual(rows.find(x=>x.id===id),{id,seat,points:previous.points,away:false});
  assert.deepEqual(board(back),board(watch));publicBoard(watch,s.peers);
 }
 return Promise.all(s.records.map(async(t,i)=>{
  const saved=await r.tape(s.g,i+1);
  assert.deepEqual(saved,t);
  return {ticks:t.hashes.length,sha256:createHash("sha256").update(JSON.stringify(saved)).digest("hex")};
 }));
}

async function paired(r:Rig){
 const records=await custom(r,true);
 assert.deepEqual(await custom(r,false),records);
 console.log("Five scored rounds, one skip, one repeat, fresh night. Late join, seat reuse, restart, handoff, rejoin and spectator matched.");
 console.log("All seven tapes identical to single races, including every tick hash",records);
}
withRig(process.argv.includes("--full")?full:paired).catch(e=>{console.error(e);process.exitCode=1});
