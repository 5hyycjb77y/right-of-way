// Hibernation-wake shim. Only the clock, sockets and storage are fake.
// Exercise the DO's own membership checks, wire parser, hub, seal and download.
import assert from "node:assert/strict";
import {MatchRoom} from "../server/worker";
import {Grid} from "../net/race";
import {replay,catchUp,createGame,type CatchUp} from "../net/game";
import {roomStart} from "../net/client";
import {rollingLimit} from "../net/rolling";
import {signature} from "../net/signature";
import {engines,type Frame,type Member,type Tape} from "../net/protocol";
import {DatabaseSync} from "node:sqlite";

export async function toyRooms(){
 for(const format of ["prix","sprint","dash","rolling"] as const){
  const rolling=format==="rolling",toys=rolling?"toybox-2":"toybox-1";
  const base={seats:[0,1],limit:rolling?rollingLimit:format==="prix"?36000:format==="sprint"?1800:720};
  for(const on of [true,false]){
   const sockets=[0,1].map(seat=>{
    const member={id:seat+1,seat,signature:signature(),engine:"V8"};
    const received:{type:string,plan:Tape["plan"]}[]=[];
    return {deserializeAttachment:()=>({member,since:Date.now(),count:0}),send:(s:string)=>received.push(JSON.parse(s)),received};
   });
   const room=new MatchRoom({getWebSockets:()=>sockets,storage:{sql:{exec:()=>({toArray:()=>[]})},async sync(){}},
    blockConcurrencyWhile:(fn:()=>Promise<void>)=>fn()} as unknown as DurableObjectState);
   const start=roomStart(format,"fast",on);
   const wire=(msg:unknown)=>room.webSocketMessage(sockets[0] as unknown as WebSocket,JSON.stringify(msg));
   const realTimer=globalThis.setTimeout;
   try{
    globalThis.setTimeout=(()=>0) as unknown as typeof setTimeout;
    for(const invalid of ["unknown",rolling?"toybox-1":"toybox-2",null]){
     await wire({...start,toys:invalid});assert(sockets.every(s=>s.received.length===0));
    }
    await wire(start);
   }finally{globalThis.setTimeout=realTimer}
   const plans=sockets.map(s=>{assert.equal(s.received[0].type,"start");return s.received[0].plan});
   assert.deepEqual(plans[0],plans[1]);
   const {seed}=plans[0];assert.equal(seed,seed>>>0);
   assert.deepEqual(plans[0].seats,base.seats);assert.equal(plans[0].limit,base.limit);
   const rule=rolling?"orders":"flag";
   assert("rules" in plans[0]&&Reflect.get(plans[0].rules,rule)===(rolling?8:3600));
   if(!on){
    assert.equal(JSON.stringify(start),JSON.stringify({type:"start",format,bots:"fast"}));
    const expected=rolling?{...base,seed,version:"row-rolling/2",rules:{bots:"fast",orders:8}}:
     {...base,seed,version:"row-gp/3",rules:{items:"last-gate",bots:"fast",flag:3600}};
    assert.deepEqual(plans[0],expected);
    continue;
   }
   assert.equal(plans[0].version,rolling?"row-rolling/3":"row-gp/5");
   assert("rules" in plans[0]&&"toys" in plans[0].rules&&plans[0].rules.toys===toys);
   const [a,b]=plans.map(p=>createGame(p));
   for(let seq=0;seq<40;seq++){
    const frame:Frame={seq,keys:[[1,1,1],[1,1,1]],idle:0};
    assert.deepEqual(a.play(frame),b.play(frame));
   }
   const state=(game:typeof a)=>game instanceof Grid?game.toybox?.snapshot():game.match.toybox;
   assert(state(a));assert.deepEqual(state(a),state(b));
   console.log(format,plans[0].version,"two peers agree through tick",a.tick);
  }
 }
}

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
 let alarmAt:number|null=null;
 const ctx={storage:{sql,async getAlarm(){return alarmAt},async setAlarm(t:number){alarmAt=t},async sync(){synced=true}},getWebSockets:()=>sockets,blockConcurrencyWhile:(fn:()=>Promise<void>)=>fn()};
 const room=new MatchRoom(ctx as unknown as DurableObjectState);
 const wire=(i:number,value:unknown)=>room.webSocketMessage(sockets[i] as unknown as WebSocket,JSON.stringify(value));
 const realTimer=globalThis.setTimeout,realNow=Date.now;
 let now=Date.now();Date.now=()=>now;
 let run:(()=>void)|undefined,delay=0;
 try{
  globalThis.setTimeout=((cb:()=>void,ms:number)=>{run=cb;delay=ms;return 0}) as unknown as typeof setTimeout;
  await wire(1,{type:"start"});assert.equal(run,undefined);
  await wire(0,{type:"start",format:"dash"});
  assert(synced);
  assert.equal(run,undefined);assert.equal(alarmAt,now+8000);
  const fallback=async()=>{now+=8000;alarmAt=null;await room.alarm()};
  await wire(7,{type:"input",seq:0,keys:[-1,1,1]});
  const grids=sockets.map(({received})=>{
   const start=received.shift()!;assert.equal(start.type,"start");
   return new Grid(start.plan);
  });
  const hashes=grids.map(()=>[] as string[]);
  for(let seq=0;seq<(mixed?22:20);seq++){
   for(let i=0;i<8;i++){
    if(seq===3&&i===2||seq===21&&i===3)continue;
    if(seq===6&&i===4)await wire(i,{type:"input",seq:7,keys:[9,9,9]});
    if(seq===4&&i===2)await wire(i,{type:"input",seq:3,keys:[1,1,1]});
    await wire(i,{type:"input",seq,keys:[1,1,1]});
    if(seq===0&&i<7){
     assert.equal(run,undefined);
     // Exercise the bounded start with one driver still missing.
     if(mixed&&i===6){await fallback();assert.equal(typeof run,"function")}
    }
   }
   if(seq===0){
    assert.equal(typeof run,"function");
    assert(delay>0&&delay<=1000);
    const scheduled:(()=>void)|undefined=run;
    await fallback();assert.equal(run,scheduled);
   }
   const pulse=run as unknown as ()=>void;
   run=undefined;pulse();await new Promise<void>(resolve=>setImmediate(resolve));
   sockets.forEach(({received},i)=>{
    const {frame}=received.shift()!;assert.equal(frame.seq,seq);
    assert.equal(frame.idle,seq===3?4:seq===21?8:0);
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
   // A late receipt after the last checkpoint lives in the socket suffix.
   await wire(3,{type:"input",seq:21,keys:[9,9,9]});
   assert(sockets.every(s=>!s.received.length));
  }else for(const s of sockets)assert.equal(s.received.shift()!.reason,"desync");
  const live=await (await room.fetch(new Request("http://localhost/room/example/tape"))).json() as Tape;
  assert.equal(live.counters![2].idles,1);assert.equal(live.counters![2].late,1);
  assert.equal(live.counters![2].takeovers,Number(mixed));
  let ready:Promise<void>|undefined;
  const restored=new MatchRoom({...ctx,getWebSockets:()=>sockets.filter((_,i)=>i!==2),
   blockConcurrencyWhile:(fn:()=>Promise<void>)=>ready=fn()} as unknown as DurableObjectState);
  await ready;
  const tape=await (await restored.fetch(new Request("http://localhost/room/example/tape"))).json() as Tape;
  assert.deepEqual(tape.counters,live.counters);
  assert.equal(tape.reason,live.reason);
  if(mixed){
   assert.equal(tape.counters![3].late,1);
   assert.deepEqual(tape.frames[21].keys[3],[1,1,1]);
   assert.deepEqual(tape.resyncs,[{rule:"resync",id:7,seat:6,tick:39,signature:"0123456789abcdef",referee:signature(),snapshotTick:60,confirmTick:66,outcome:"confirmed"}]);
   assert.deepEqual(tape.transfers,[{rule:"takeover",id:3,seat:2,tick:67,reason:"hidden"}]);
   assert(tape.assisted);
   assert.equal(replay(tape).tick,66);
   (run as unknown as ()=>void)();await new Promise<void>(resolve=>setImmediate(resolve));
   const next=await (await restored.fetch(new Request("http://localhost/room/example/tape"))).json() as Tape;
   assert.equal(replay(next).tick,69);assert.deepEqual(next.frames.slice(0,22),live.frames);
   console.log("DO repair at 60 + 2 frames, only crew 7, SQLite recovery matched");
   return;
  }
  assert.equal(tape.split?.tick,39);
  assert.equal(tape.split.groups[1].clients[0].seat,6);
  assert.deepEqual(tape.hashes,hashes[0]);
  assert.equal(replay(tape).tick,60);
  console.log("DO wake, 8 sockets, split at 39, SQLite cold read and replay matched");
 }finally{globalThis.setTimeout=realTimer;Date.now=realNow;db.close()}
}
