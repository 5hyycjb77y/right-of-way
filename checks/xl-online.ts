// Run the Worker with local room admission, SQLite and a synthetic 50 ms clock.
// Each client consumes its own wire frames. Neither borrows the referee's hashes.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {Rig,Sock,Upgrade} from "./crew-night";
import {createGame,catchUp,replay} from "../net/game";
import {createLiveGame} from "../net/live";
import {reportTicks,interval} from "../net/protocol";
import {XLRoom} from "../works-xl/room";
import {pick,type Observation} from "../highlights/pick";
import {observe,roomLog,pickRoomHighlights} from "../highlights/room";
import {describe,type Play} from "../highlights/tape";

async function night(r:Rig){
 const g=await r.open(5304),c=r.clock,host=(await r.admit(g,g.host)).ws;
 const start={type:"start",format:"xl"};
 await r.wire(g,host,{type:"format",format:"xl"});
 await r.wire(g,host,start);
 assert(!host.messages.some(m=>m.type==="start"));
 const mate=(await r.admit(g,await r.redeem(g))).ws;
 await r.wire(g,host,start);
 const peers=[host,mate].map((ws,i)=>{
  const m=ws.messages.find(m=>m.type==="start")!;
  assert.equal(m.self!.seat,i);
  const game=(i?createLiveGame:createGame)(m.plan!);
  assert(game instanceof XLRoom);assert.equal(game.heat.drivers.length,8);
  return {ws,game,hashes:[] as string[],rows:[] as Observation[],old:[] as number[],last:0};
 });
 const t0=c.now;let watcher:Sock|undefined,view:XLRoom|undefined;
 for(let seq=0;seq<12000;seq++){
  if(seq===1205){
   watcher=(await r.admit(g,await r.redeem(g))).ws;
   const m=watcher.messages.find(m=>m.type==="start")!;
   assert.equal(m.self!.seat,-1);assert.equal(m.seq,seq);
   view=new XLRoom(peers[0].game.plan);
   assert(catchUp(view,{snapshot:m.snapshot!,frames:m.frames!,hash:m.hash}).matched);
   assert.equal(view.fingerprint(),peers[0].hashes.at(-1));
  }
  for(const [i,p] of peers.entries()){
   // Yield the lead under the first arch. The rest of the run is flat out.
   const s=p.game.heat.drivers[0].s,k=!i&&(seq<17||s>309&&s<311)?2:1;
   await r.wire(g,p.ws,{type:"input",seq,keys:[k,k,k]});
  }
  await c.to(t0+1000+seq*interval);
  for(const p of peers){
   const f=p.ws.messages.splice(0).find(m=>m.type==="frame")?.frame;
   assert(f);assert.equal(f.seq,seq);assert.equal(f.idle,0);
   p.hashes.push(...p.game.play(f));
   if(p.game.tick>p.last){observe(p.game,p.rows,p.old);p.last=p.game.tick}
   if(p.hashes.length%reportTicks===0)
    await r.wire(g,p.ws,{type:"hash",end:p.hashes.length,hashes:p.hashes.slice(-reportTicks)});
  }
  if(view&&watcher){
   const f=watcher.messages.find(m=>m.type==="frame")!.frame!;
   watcher.messages=watcher.messages.filter(m=>m.type!=="frame");
   assert.deepEqual(view.play(f),peers[0].hashes.slice(-3));
  }
  if(host.messages.some(m=>m.type==="end"))break;
 }
 const tape=await r.tape(g,1);
 assert.equal(tape.reason,"finish");assert(!tape.split);assert(!tape.unreported?.length);assert(!tape.assisted);
 const verified=pickRoomHighlights(tape),play=describe(verified[0]);
 assert.deepEqual(verified.map(x=>x.cue).sort(),["bridge-beat","freight-stop","gate-lead"]);
 for(const p of peers){
  assert.deepEqual(p.hashes,tape.hashes);
  assert.deepEqual(pick(roomLog(p.game,p.rows)),verified);
  const end=p.ws.messages.find(m=>m.type==="end") as {play?:Play}|undefined;
  assert.deepEqual(end?.play,play);
 }
 const final=replay(tape).fingerprint();
 assert.equal(view!.fingerprint(),final);
 assert.throws(()=>pickRoomHighlights({...tape,hashes:["bad",...tape.hashes.slice(1)]}),/differs/);
 assert.throws(()=>pickRoomHighlights({...tape,frames:tape.frames.slice(0,-1),hashes:tape.hashes.slice(0,-3)}));
 assert.equal(watcher!.messages.findLast(m=>m.type==="lobby")!.self!.seat,2);
 r.close(g,host);
 await new Promise<void>(ok=>setImmediate(ok));await c.to(c.now+15001);
 const lobby=mate.messages.findLast(m=>m.type==="lobby")!;
 assert.equal(lobby.host,lobby.self!.id);
 for(let n=0;n<100&&!mate.messages.some(m=>m.type==="promoted");n++)await new Promise<void>(ok=>setImmediate(ok));
 const ticket=mate.messages.find(m=>m.type==="promoted")!.ticket!;
 await r.wire(g,mate,start);assert(!mate.messages.some(m=>m.type==="start"));
 await r.wire(g,mate,{...start,round:lobby.round});
 const again=mate.messages.find(m=>m.type==="start")!;
 assert.equal(again.plan!.version,"row-xl/2");assert.equal(again.plan!.seats.length,2);
 assert.deepEqual(await r.tape({...g,host:ticket},1),tape);
 const result={seed:tape.plan.seed,drivers:2,bots:6,watchFrom:3615,hashes:tape.hashes.length,finish:peers[0].game.tick,
  final,play,verified:verified.map(describe),handoff:true,archive:true};
 console.log(JSON.stringify(result,null,2));
 writeFileSync("checks/out/xl-online.json",JSON.stringify(result,null,2)+"\n");
 writeFileSync("checks/out/xl-online.tape.gz",gzipSync(JSON.stringify(tape),{level:9}));
}
async function main(){
 const r=new Rig(),c=r.clock,now=Date.now,globals={setTimeout,clearTimeout,Response};
 Date.now=()=>c.now;globalThis.setTimeout=((cb:()=>void,ms=0)=>c.add(c.now+ms,cb)) as unknown as typeof setTimeout;
 globalThis.clearTimeout=((id:number)=>c.timers.delete(id)) as unknown as typeof clearTimeout;
 globalThis.Response=Upgrade as typeof Response;
 Object.assign(globalThis,{WebSocketPair:class{0=new Sock();1=new Sock()}});
 try{await night(r)}finally{Date.now=now;Object.assign(globalThis,globals);for(const {db} of r.slots.values())db.close()}
}
void main();
