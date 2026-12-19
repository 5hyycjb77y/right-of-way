// Real room, hub, race, validation, SQLite and download. Only the transport,
// clock and room seed are local fixtures. No input or tape is patched.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {MatchRoom} from "../server/worker";
import {createLiveGame} from "../net/live";
import {replay} from "../net/game";
import {signature} from "../net/signature";
import type {CrewCall,Frame,Member,Plan,Tape} from "../net/protocol";
import {CallMutes,allowed,calls,reactions} from "../hype/model";
import {horn as playHorn,distance} from "../hype/horn";
import {relay} from "../hype/relay";

const crew=(seat:number,id:number):Member=>({id,seat,engine:"V8",signature:signature()});
function controls(){
 const pitches=new Set<number>();
 for(const rig of ["flatbed","tender","broom","reach","telehandler","mixer","walker","chair","loader"]){
  const levels:number[]=[];
  for(const metres of [0,35,140])playHorn(rig,metres,(hz,_,duration,gain)=>{
   assert(duration>0&&duration<.25);
   if(!levels.length)pitches.add(hz);
   levels.push(gain);
  });
  assert(levels[0]>levels[2]&&levels[2]>levels[4]&&levels[4]>0);
 }
 assert.equal(pitches.size,9);
 assert.equal(distance({rig:"tender",x:0,y:0},{rig:"flatbed",x:3,y:4,z:12}),13);
 const prefs=new CallMutes();
 assert.equal(new Set(calls).size,8);
 for(const id of [...calls,"horn"]){assert(allowed(id,false));assert(!allowed(id,true))}
 for(const id of reactions){assert(allowed(id,true));assert(!allowed(id,false))}
 const member=crew(1,2),watcher={member},horn={type:"hype",id:"horn"};
 assert(!relay(watcher,true,horn,0));
 assert(!relay({member:{...member,agent:true}},false,horn,0));
 assert.deepEqual(relay(watcher,true,{type:"hype",id:"gasp"},0),{type:"hype",id:"gasp",from:2,seat:-1});
 prefs.toggle(2);assert(!prefs.allows(2));assert(prefs.allows(3));
 prefs.all=true;assert(!prefs.allows(3));
 prefs.all=false;assert(!prefs.allows(2));prefs.toggle(2);assert(prefs.allows(2));
 const driver={member};
 assert(relay(driver,false,horn,0));assert(!relay(driver,false,horn,2999));
 assert(relay(driver,false,horn,3000));
}
async function run(noisy:boolean){
 const db=new DatabaseSync(":memory:"),sql={exec(q:string,...args:(number|string)[]){
  const rows=db.prepare(q).all(...args);return Object.assign(rows,{toArray:()=>rows});
 }};
 let now=Date.UTC(2026,0,1),timer:(()=>void)|undefined,delay=0;
 const original={now:Date.now,set:setTimeout,random:crypto.getRandomValues};
 const sockets=[0,1,-1].map((seat,i)=>{
  let saved:unknown={member:crew(seat,i+1),since:now,count:0};
  const heard:CrewCall[]=[],frames:Frame[]=[];
  return {plan:undefined as Plan|undefined,frames,heard,
   deserializeAttachment:()=>structuredClone(saved),serializeAttachment(x:unknown){saved=structuredClone(x)},
   send(s:string){
    const m=JSON.parse(s);
    if(m.type==="start")this.plan=m.plan;
    if(m.type==="frame")frames.push(m.frame);
    if(m.type==="hype")heard.push(m);
   },close(){assert.fail("Quiet refusal must not close a player")}};
 });
 const ctx={storage:{sql,async getAlarm(){return null},async setAlarm(){},async sync(){}},
  getWebSockets:()=>sockets,blockConcurrencyWhile:(fn:()=>Promise<void>)=>fn()} as unknown as DurableObjectState;
 try{
  Date.now=()=>now;
  globalThis.setTimeout=((cb:()=>void,ms:number)=>{timer=cb;delay=ms;return 0}) as unknown as typeof setTimeout;
  crypto.getRandomValues=((a:ArrayBufferView)=>{
   if(a instanceof Uint32Array&&a.length===1){a[0]=7802;return a}
   return original.random.call(crypto,a);
  }) as typeof crypto.getRandomValues;
  let room=new MatchRoom(ctx);
  const wire=(i:number,value:unknown)=>room.webSocketMessage(sockets[i] as unknown as WebSocket,JSON.stringify(value));
  const cue=(i:number,id:string)=>wire(i,{type:"hype",id});
  const heard=sockets[0].heard;
  if(noisy){
   for(const id of [0,1,null,false,["go"],{},"","hello","constructor","__proto__","GO","applause"])
    await wire(0,{type:"hype",id});
   for(const extra of [{text:"anything"},{seat:5},{from:4},{distance:1}])await wire(0,{type:"hype",id:"go",...extra});
   await wire(0,{type:"hype"});
   for(const id of [...calls,"horn"])await cue(2,id);
   assert.equal(heard.length,0);
   for(const id of ["go","nice","clean"])await cue(0,id);
   for(let i=0;i<100;i++)await cue(0,"thumbs");
   assert.equal(heard.length,3);
   room=new MatchRoom(ctx); // A hibernation wake must not refill the burst.
   await cue(1,"horn");await cue(1,"horn");
   for(const id of reactions)await cue(2,id);
   assert.equal(heard.length,7);
   assert.deepEqual(heard.at(-1),{type:"hype",from:3,seat:-1,id:"applause"});
   now+=1499;await cue(0,"gg");assert.equal(heard.length,7);
   now++;await cue(0,"gg");assert.equal(heard.length,8);
  }else now+=1500;
  await wire(0,{type:"start",format:"dash"});
  const game=createLiveGame(sockets[0].plan!),hashes:string[]=[];
  for(let seq=0;seq<240;seq++){
   for(const i of [0,1])await wire(i,{type:"input",seq,keys:[1,1,1]});
   if(noisy&&seq%10===0){
    await cue(0,"go");await cue(1,"horn");await cue(2,"cheer");await cue(2,"horn");
   }
   assert(timer);now+=delay;
   const runTimer=timer;timer=undefined;runTimer();
   await new Promise<void>(resolve=>setImmediate(resolve));
   const frame=sockets[0].frames[seq];assert.equal(frame.seq,seq);
   hashes.push(...game.play(frame));
   if(hashes.length%60===0)for(const i of [0,1])await wire(i,{type:"hash",end:hashes.length,hashes:hashes.slice(-60)});
  }
  if(noisy){
   assert(heard.length>10);
   assert(heard.every(c=>c.from!==3||allowed(c.id,true)));
   const before=heard.length;await cue(1,"again");await cue(1,"gg");
   assert(heard.length>before,"rematch lobby can call");
   for(const s of sockets)assert.deepEqual(s.heard,heard);
  }else assert.equal(heard.length,0);
  const raw=await (await room.fetch(new Request("http://localhost/room/example/tape?race=1"))).text();
  const tape:Tape=JSON.parse(raw);
  assert.equal(tape.reason,"finish");assert.deepEqual(tape.hashes,hashes);
  assert.equal(replay(tape).fingerprint(),game.fingerprint());
  assert(!/hype|bucket|hornAt/.test(raw));
  console.log(heard.length,"relays",hashes.length,"ticks",raw.length,"bytes",createHash("sha256").update(raw).digest("hex"));
  return raw;
 }finally{Date.now=original.now;globalThis.setTimeout=original.set;crypto.getRandomValues=original.random;db.close()}
}
async function main(){
 controls();
 const baseline=await run(false),withCalls=await run(true);
 assert.equal(withCalls,baseline);
 console.log("Relay, roles, mutes, bucket, horn cooldown, full tape bytes and every hash passed");
}
main().catch(e=>{console.error(e);process.exitCode=1});
