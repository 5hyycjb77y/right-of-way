// Hibernation-wake shim. Only the clock, sockets and storage are fake.
// Exercise the DO's own membership checks, wire parser, hub, seal and download.
import assert from "node:assert/strict";
import {MatchRoom} from "../server/worker";
import {Grid} from "../net/race";
import {replay,catchUp,type CatchUp} from "../net/game";
import {signature} from "../net/signature";
import {engines,type Frame,type Member,type Tape} from "../net/protocol";
import {DatabaseSync} from "node:sqlite";

export async function wakeRoom(mixed=false){
 const db=new DatabaseSync(":memory:");
 const sql={exec(query:string,...args:(number|string)[]){
  const rows=db.prepare(query).all(...args);
  return Object.assign(rows,{toArray:()=>rows});
 }};
 const sockets=Array.from({length:8},(_,seat)=>{
  const member:Member={id:seat+1,seat,engine:engines[seat%3],signature:mixed&&seat===6?"0123456789abcdef":signature()};
  const state={member,since:Date.now(),count:0};
  const received:({type:string,frame:Frame,plan:Tape["plan"],reason:string}&CatchUp)[]=[];
  return {close(){},deserializeAttachment:()=>state,send:(s:string)=>received.push(JSON.parse(s)),received};
 });
 let synced=false;
 const ctx={storage:{sql,async sync(){synced=true}},getWebSockets:()=>sockets,blockConcurrencyWhile:(fn:()=>Promise<void>)=>fn()};
 const room=new MatchRoom(ctx as unknown as DurableObjectState);
 const wire=(i:number,value:unknown)=>room.webSocketMessage(sockets[i] as unknown as WebSocket,JSON.stringify(value));
 const realTimer=globalThis.setTimeout;
 let run:(()=>void)|undefined,delay=0;
 try{
  globalThis.setTimeout=((cb:()=>void,ms:number)=>{run=cb;delay=ms;return 0}) as unknown as typeof setTimeout;
  await wire(1,{type:"start"});assert.equal(run,undefined);
  await wire(0,{type:"start",format:"dash"});
  assert(synced);
  const fallback=run as unknown as ()=>void;
  assert.equal(typeof fallback,"function");
  assert.equal(delay,8000);
  await wire(7,{type:"input",seq:0,keys:[-1,1,1]});
  const grids=sockets.map(({received})=>{
   const start=received.shift()!;assert.equal(start.type,"start");
   return new Grid(start.plan);
  });
  const hashes=grids.map(()=>[] as string[]);
  for(let seq=0;seq<(mixed?22:20);seq++){
   for(let i=0;i<8;i++){
    if(seq===3&&i===2)continue;
    if(seq===6&&i===4)await wire(i,{type:"input",seq:7,keys:[9,9,9]});
    if(seq===4&&i===2)await wire(i,{type:"input",seq:3,keys:[1,1,1]});
    await wire(i,{type:"input",seq,keys:[1,1,1]});
    if(seq===0&&i<7){
     assert.equal(run,fallback);
     // Exercise the bounded start with one driver still missing.
     if(mixed&&i===6){fallback();assert.notEqual(run,fallback)}
    }
   }
   if(seq===0){
    assert.notEqual(run,fallback);
    assert(delay>0&&delay<=1000);
    const scheduled:(()=>void)|undefined=run;
    fallback();assert.equal(run,scheduled);
   }
   const pulse=run as unknown as ()=>void;
   run=undefined;pulse();await new Promise<void>(resolve=>setImmediate(resolve));
   sockets.forEach(({received},i)=>{
    const {frame}=received.shift()!;assert.equal(frame.seq,seq);
    assert.equal(frame.idle,seq===3?4:0);
    if(seq===7)assert.deepEqual(frame.keys[4],[9,9,9]);
    if(i===6&&seq===12)frame.keys[i][2]=2;
    hashes[i].push(...grids[i].play(frame));
   });
  }
  for(const [i,h] of hashes.entries())await wire(i,{type:"hash",end:60,hashes:h.slice(0,60)});
  if(mixed){
   const msg=sockets[6].received.shift()!;
   assert.equal(msg.type,"resync");assert.equal(msg.snapshot.tick,60);
   assert.equal(msg.frames.length,2);assert(catchUp(grids[6],msg).matched);
   assert.equal(grids[6].fingerprint(),grids[0].fingerprint());
   await wire(6,{type:"confirm",tick:66,hash:grids[6].fingerprint()});
   await wire(2,{type:"away"});
   assert(sockets.every(s=>!s.received.length));
  }else for(const s of sockets)assert.equal(s.received.shift()!.reason,"desync");
  const live=await room.fetch(new Request("http://localhost/room/example/tape")).json() as Tape;
  assert.equal(live.counters![2].idles,1);assert.equal(live.counters![2].late,1);
  assert.equal(live.counters![2].takeovers,Number(mixed));
  let ready:Promise<void>|undefined;
  const restored=new MatchRoom({...ctx,getWebSockets:()=>sockets.filter((_,i)=>i!==2),
   blockConcurrencyWhile:(fn:()=>Promise<void>)=>ready=fn()} as unknown as DurableObjectState);
  await ready;
  const tape=await restored.fetch(new Request("http://localhost/room/example/tape")).json() as Tape;
  assert.deepEqual(tape.counters,live.counters);
  assert.equal(tape.reason,live.reason);
  if(mixed){
   assert.deepEqual(tape.resyncs,[{rule:"resync",id:7,seat:6,tick:39,signature:"0123456789abcdef",referee:signature(),snapshotTick:60,confirmTick:66,outcome:"confirmed"}]);
   assert.deepEqual(tape.transfers,[{rule:"takeover",id:3,seat:2,tick:67,reason:"hidden"}]);
   assert(tape.assisted);
   assert.equal(replay(tape).tick,66);
   (run as unknown as ()=>void)();await new Promise<void>(resolve=>setImmediate(resolve));
   const next=await restored.fetch(new Request("http://localhost/room/example/tape")).json() as Tape;
   assert.equal(replay(next).tick,69);assert.deepEqual(next.frames.slice(0,22),live.frames);
   console.log("DO repair at 60 + 2 frames, only crew 7, SQLite recovery matched");
   return;
  }
  assert.equal(tape.split?.tick,39);
  assert.equal(tape.split.groups[1].clients[0].seat,6);
  assert.deepEqual(tape.hashes,hashes[0]);
  assert.equal(replay(tape).tick,60);
  console.log("DO wake, 8 sockets, split at 39, SQLite cold read and replay matched");
 }finally{globalThis.setTimeout=realTimer;db.close()}
}
