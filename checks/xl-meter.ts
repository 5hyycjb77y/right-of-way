// zsh checks/run.sh xl-meter prix  or  zsh checks/run.sh xl-meter xl
// A synthetic clock drives the real room, including input and receipt parsing,
// frame fanout and SQLite checkpoints. The sockets are sinks. No peer CPU.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {writeFileSync} from "node:fs";
import {MatchRoom} from "../server/worker";
import type {Lockstep} from "../server/lockstep";
import {signature} from "../net/signature";

const cpu=()=>{const t=process.cpuUsage();return t.system+t.user};
async function trial(format:string){
 const db=new DatabaseSync(":memory:"),sig=signature(),now=Date.now;
 let time=now(),writes=0,bytes=0;
 const sockets=Array.from({length:8},(_,seat)=>{
  let data:unknown={member:{id:seat+1,seat,engine:"V8",signature:sig},since:time,count:0};
  return {deserializeAttachment:()=>data,serializeAttachment:(v:unknown)=>{data=structuredClone(v)},
   send:(s:string)=>bytes+=Buffer.byteLength(s),close(){throw Error("unexpected close")}};
 });
 const sql={exec(q:string,...args:(string|number)[]){
  if(q.startsWith("INSERT"))writes++;
  const rows=db.prepare(q).all(...args);return Object.assign(rows,{toArray:()=>rows});
 }};
 const ctx={storage:{sql,sync:async()=>{}},getWebSockets:()=>sockets,blockConcurrencyWhile:(f:()=>Promise<void>)=>f()};
 const room=new MatchRoom(ctx as unknown as DurableObjectState);
 const local=room as unknown as {match:Lockstep;life:{seed:number};schedule():void;pulse(t:number):Promise<void>};
 local.life.seed=5308;local.schedule=()=>{};
 const wire=(i:number,data:object)=>room.webSocketMessage(sockets[i] as unknown as WebSocket,JSON.stringify(data));
 try{
  Date.now=()=>time;
  const cold=cpu();
  await wire(0,{type:"start",format,bots:"steady"});
  const startUs=cpu()-cold,game=local.match,windows:number[]=[];
  assert(game);
  const begin=cpu();let last=begin;
  while(!game.ended&&game.seq<12000){
   const seq=game.seq;time+=50;
   for(let i=0;i<8;i++)await wire(i,{type:"input",seq,keys:[1,1,1]});
   await local.pulse(time);
   assert.equal(game.seq,seq+1);
   if(game.seq%20===0){
    const hashes=game.tape.hashes.slice(-60);
    for(let i=0;i<8;i++)await wire(i,{type:"hash",end:game.seq*3,hashes});
    const t=cpu();windows.push((t-last)/60);last=t;
    if(format==="prix"&&game.seq===1200)break;
   }
  }
  const totalUs=cpu()-begin,ticks=game.seq*3,first3600=windows.slice(0,60).reduce((a,b)=>a+b)/60;
  if(format==="xl")assert.equal(game.tape.reason,"finish");
  assert(!game.tape.split);
  windows.sort((a,b)=>a-b);
  const result={format,seed:5308,drivers:8,ticks,startUs,totalUs,usPerTick:totalUs/ticks,first3600,
   medianUs:windows[Math.floor(windows.length/2)],p95Us:windows[Math.ceil(windows.length*.95)-1],
   writes,bytes,final:game.tape.hashes.at(-1)};
  console.log(JSON.stringify(result));writeFileSync("checks/out/xl-meter-"+format+".json",JSON.stringify(result,null,2)+"\n");
 }finally{Date.now=now;db.close()}
}
void trial(process.argv[2]??"xl");
