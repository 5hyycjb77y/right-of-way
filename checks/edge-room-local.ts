import assert from "node:assert/strict";
import process from "node:process";
import {DatabaseSync} from "node:sqlite";
import {MatchRoom} from "../server/worker";
import {type Lockstep} from "../server/lockstep";
import {signature} from "../net/signature";
import {Race} from "../prix/race";
import {type Member,type Tape} from "../net/protocol";
import {replay} from "../net/race";
const cpu=()=>{const a=process.threadCpuUsage();return a.user+a.system};
const us=()=>performance.now()*1000;
async function trial(heads:number){
 type T={pulses:number[],inputBatches:number[],reports:number[]};
 const s:T={pulses:[],inputBatches:[],reports:[]};
 const db=new DatabaseSync(":memory:"),sig=signature();
 let sent=0,sentBytes=0,write=0,inbound=0,t=0,frames=0;
 const sql={exec(query:string,...args:(number|string)[]){
  if(query.startsWith("INSERT"))write++;
  const rows=db.prepare(query).all(...args);return Object.assign(rows,{toArray:()=>rows});
 }};
 const prefix=Date.now();
 const sockets=Array.from({length:heads},(_,i)=>{
  const member:Member={id:i+1,seat:i<8?i:-1,engine:"V8",signature:sig};
  const state={member,since:prefix,count:0};
  return {close(){},deserializeAttachment:()=>state,send:(x:string)=>{sent++;sentBytes+=Buffer.byteLength(x)}};
 });
 const ctx={storage:{sql},getWebSockets:()=>sockets,blockConcurrencyWhile:(f:()=>Promise<void>)=>f()};
 const room=new MatchRoom(ctx as unknown as DurableObjectState);
 const local=room as unknown as {match:Lockstep,pulse:(due:number)=>Promise<void>};
 const now=Date.now,timer=globalThis.setTimeout;
 const wire=(i:number,v:unknown)=>{inbound++;return room.webSocketMessage(sockets[i] as unknown as WebSocket,JSON.stringify(v))};
 try{
  // Accelerate time only; use the real room's parser, membership, timers and
  // durable-row loop. ws.send is a byte counter rather than real transport.
  Date.now=()=>prefix+t;
  globalThis.setTimeout=((_:()=>void)=>0) as unknown as typeof setTimeout;
  const c0=cpu(),w0=us();
  await wire(0,{type:"start",format:"prix"});
  const coldStartCpuUs=cpu()-c0,startupWallUs=us()-w0,match=local.match;
  const start=cpu();
  for(let seq=0;seq<12000&&!match.ended&&!match.draining;seq++){
   t=1000+seq*50;
   const k=match.race.runners.map(r=>Race.prototype.bot.call(match.race,r));
   let w=us();
   for(let i=0;i<8;i++)await wire(i,{type:"input",seq,keys:[k[i],k[i]&15,k[i]&15]});
   s.inputBatches.push(us()-w);
   w=us();await local.pulse(prefix+t);s.pulses.push(us()-w);frames++;
   if(match.seq!==seq+1)throw Error("Room pulse did not advance");
   if(match.seq%20===0){
    const hashes=match.tape.hashes.slice(-60),end=match.seq*3;
    w=us();for(let i=0;i<8;i++)await wire(i,{type:"hash",end,hashes});s.reports.push(us()-w);
   }
  }
  const measuredCpuUs=cpu()-start;
  assert(match.ended&&match.tape.reason==="finish"&&!match.tape.assisted);
  const x=match.race.runners.filter(r=>r.finish).length;
  assert.equal(x,8);assert.equal(frames*3,match.tape.hashes.length);
  const tape=await room.fetch(new Request("http://localhost/room/example/tape")).json() as Tape;
  assert.equal(replay(tape).fingerprint(),match.race.fingerprint());
  const summary=Object.fromEntries(Object.entries(s).map(([k,v])=>{
   v.sort((a,b)=>a-b);return [k,{n:v.length,p50Us:v[Math.ceil(v.length*.5)-1],p95Us:v[Math.ceil(v.length*.95)-1],maxUs:v.at(-1)}];
  }));
  return {peers:heads,drivers:8,ticks:frames*3,write,inbound,sent,sentBytes,measuredCpuUs,startupCpuUs:coldStartCpuUs,startupWallUs,
   reasons:tape.reason,final:match.tape.hashes.at(-1),finishers:x,summary};
 }finally{Date.now=now;globalThis.setTimeout=timer;db.close()}
}
(async()=>{for(const p of [8,24,8])console.log(JSON.stringify(await trial(p)))})().catch(e=>{console.error(e);process.exitCode=1});
