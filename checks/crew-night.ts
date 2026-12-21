/** CREW-8 local rehearsal. All traffic remains in a synthetic local Node fixture. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import worker,{BudgetGate,MatchRoom} from "../server/worker";
import type {Env} from "../server/budget";
import {connectRoom} from "../net/client";
import {InputWindow} from "../net/input-window";
import {createGame,catchUp,replay,type RoomGame} from "../net/game";
import {DemoGame} from "../modes/demo-day/game";
import {interval,lead,reportTicks,roomVersion,type Member,type Frame,type Tape} from "../net/protocol";
import {signature} from "../net/signature";
type Message={type:string;ticket?:string;invite?:string;round?:number;self?:Member;host?:number;plan?:Tape["plan"];frame?:Frame;seq?:number;at?:number;token?:string;snapshot?:{tick:number};frames?:Frame[];hash?:string;reason?:string};
type Passes={room:string;host:string;crew:string;spectator:string};
const ORIGIN="https://crew.test",SIG=signature(),real={now:Date.now,set:setTimeout,clear:clearTimeout,Response};
const yieldIo=()=>new Promise<void>(r=>setImmediate(r));
class Sock{
 attachment:unknown;closed?:string;closedAt?:number;messages:Message[]=[];receive?:(m:Message)=>void;bytes=0;
 send(raw:string){this.bytes+=Buffer.byteLength(raw);const m=JSON.parse(raw) as Message;if(this.receive)this.receive(m);else this.messages.push(m)}
 serializeAttachment(data:unknown){this.attachment=structuredClone(data)}
 deserializeAttachment(){return structuredClone(this.attachment)}
 close(_code?:number,msg=""){this.closed=msg;this.closedAt??=Date.now()}
}
class Upgrade extends real.Response{
 private upgrade:boolean;
 constructor(body?:BodyInit|null,init?:ResponseInit){super(body,init?.status===101?{status:200,headers:init.headers}:init);this.upgrade=init?.status===101}
 override get status(){return this.upgrade?101:super.status}
}
class Clock{
 now=Date.UTC(2026,0,10,9);next=0;
 timers=new Map<number,{at:number;job:()=>unknown}>();alarms=new Map<MatchRoom,number>();
 add(at:number,job:()=>unknown){const id=++this.next;this.timers.set(id,{at,job});return id}
 async to(end:number){
  for(;;){
   const a=[...this.alarms].sort((x,y)=>x[1]-y[1])[0],t=[...this.timers].sort((x,y)=>x[1].at-y[1].at||x[0]-y[0])[0];
   const next=Math.min(a?.[1]??Infinity,t?.[1].at??Infinity);
   if(next>end)break;
   this.now=Math.max(this.now,next);
   if(a&&a[1]<=(t?.[1].at??Infinity)){this.alarms.delete(a[0]);await a[0].alarm()}
   else {this.timers.delete(t[0]);await t[1].job()}
   await yieldIo();
  }
  this.now=end;
 }
}
class Rig{
 clock=new Clock();
 slots=new Map<string,{obj:MatchRoom;db:DatabaseSync;sockets:Sock[]}>();
 stores=new Map<string,unknown>();env:Env;
 constructor(){
  const transaction={get:async(k:string)=>structuredClone(this.stores.get(k)),put:async(k:string,v:unknown)=>{this.stores.set(k,structuredClone(v))}};
  const ns=(f:(id:string)=>{fetch(r:Request):unknown})=>({idFromName:(id:string)=>id,get:(id:string)=>({fetch:(r:string|Request,init?:RequestInit)=>f(id).fetch(typeof r==="string"?new Request(r,init):r)})});
  this.env={ROOM_LOCAL:"1",API_RATE:{limit:async()=>({success:true})},ROOMS:ns(id=>this.room(id).obj),
   BUDGET:ns(()=>gate),ASSETS:{fetch(){throw Error("no browser/asset requests")}}} as unknown as Env;
  const gate=new BudgetGate({storage:{transaction:async(fn:(x:typeof transaction)=>unknown)=>fn(transaction)}} as unknown as DurableObjectState,this.env);
 }
 room(id:string,restart=false){
  const old=this.slots.get(id);
  if(old&&!restart)return old;
  if(old)this.clock.alarms.delete(old.obj);
  const db=old?.db??new DatabaseSync(":memory:"),sockets:Sock[]=old?.sockets??[];let obj:MatchRoom;
  const storage={sql:{exec(q:string,...args:(string|number)[]){const rows=db.prepare(q).all(...args);return Object.assign(rows,{toArray:()=>rows})}},
   sync:async()=>{},getAlarm:async()=>this.clock.alarms.get(obj)??null,setAlarm:async(ms:number)=>{this.clock.alarms.set(obj,ms)},
   deleteAlarm:async()=>{this.clock.alarms.delete(obj)},
   deleteAll:async()=>db.exec("DROP TABLE IF EXISTS tape; DROP TABLE IF EXISTS transfers; DROP TABLE IF EXISTS recovery; DROP TABLE IF EXISTS races")};
  obj=new MatchRoom({storage,acceptWebSocket:(s:Sock)=>sockets.push(s),getWebSockets:()=>sockets.filter(x=>x.closed===undefined),
   blockConcurrencyWhile:(f:()=>Promise<void>)=>f()} as unknown as DurableObjectState,this.env);
  const slot={obj,db,sockets};this.slots.set(id,slot);return slot;
 }
 async route(path:string,method="GET",ticket?:string){
  const h=new Headers({Origin:ORIGIN});if(ticket)h.set("Authorization","Bearer "+ticket);
  const u=new URL(path,ORIGIN);
  if(u.pathname.startsWith("/room/")&&!u.pathname.endsWith("/tape")){h.set("Upgrade","websocket");h.set("Sec-WebSocket-Protocol","row.v1")}
  return worker.fetch(new Request(u,{method,headers:h}),this.env);
 }
 async open(seed=7505){
  // Only the room seed is fixed. Tickets go through normal local admission.
  const original=crypto.getRandomValues,call=original.bind(crypto);
  crypto.getRandomValues=((a:ArrayBufferView)=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a}return call(a)}) as typeof original;
  try{
   const r=await this.route("/api/rooms","POST");assert.equal(r.status,200);
   return await r.json() as Passes;
  }finally{crypto.getRandomValues=original}
 }
 async redeem(g:Passes){
  const r=await this.route("/api/rooms/"+g.room+"/redeem?v="+roomVersion,"POST",g.crew);
  assert.equal(r.status,200);return (await r.json() as {ticket:string}).ticket;
 }
 async admit(g:Passes,pass:string,resume=false){
  const before=performance.now(),clock=this.clock.now;
  const q=new URLSearchParams({v:roomVersion,sig:SIG});if(resume)q.set("resume","1");
  const r=await this.route("/room/"+g.room+"?"+q,"GET",pass);assert.equal(r.status,101);
  return {ws:this.room(g.room).sockets.at(-1)!,joinHandlerMs:performance.now()-before,joinVirtualMs:this.clock.now-clock};
 }
 async wire(g:Passes,s:Sock,data:unknown){const raw=JSON.stringify(data);await this.room(g.room).obj.webSocketMessage(s as unknown as WebSocket,raw);return Buffer.byteLength(raw)}
 close(g:Passes,s:Sock){this.room(g.room).obj.webSocketClose(s as unknown as WebSocket)}
 async tape(g:Passes,round?:number){const r=await this.route("/room/"+g.room+"/tape"+(round?"?race="+round:""),"GET",g.host);assert.equal(r.status,200);return await r.json() as Tape}
 rows(g:Passes){const db=this.room(g.room).db;return Object.fromEntries(["tape","transfers","recovery"].map(t=>[t,db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)?Number(db.prepare("SELECT count(*) n FROM "+t).get()!.n):0]))}
 budget(){const s=this.stores.get("budget") as {count:number;live:Record<string,unknown>}|undefined;return {daily:s?.count??0,live:Object.keys(s?.live??{}).length}}
}
type Peer={lobby?:Message;round?:number;invite?:string;ws:Sock;pass:string;member?:Member;host?:number;game?:RoomGame;token?:string;seq:number;next:number;epoch:number;connected:boolean;lag:boolean;hash:string[];first?:number;end?:string;start?:number;discarded:number;catchup?:number;down:number;up:number;delay:number[];joinHandlerMs:number;joinVirtualMs:number};
function bind(r:Rig,g:Passes,p:Peer,started:()=>number){
 const c=r.clock;
 let timing=new InputWindow();
 const send=async(m:unknown)=>{p.up+=await r.wire(g,p.ws,m)};
 const drive=(seq:number,delay:number)=>{
  const epoch=p.epoch,before=c.now;
  c.add(before+delay,async()=>{if(p.connected&&p.epoch===epoch&&p.ws.closed===undefined){p.delay.push(c.now-before);await send({type:"input",seq,keys:[1,1,1]})}});
 };
 p.ws.receive=m=>{
  if(m.type==="promoted"){p.pass=m.ticket!;p.invite=m.invite;return}
  if(m.type==="lobby"){p.lobby=m;p.round=m.round;p.member=m.self;p.host=m.host;return}
  if(m.type==="start"){
   timing=new InputWindow();
   p.end=undefined;p.member=m.self;p.token=m.token??p.token;p.start=c.now;
   const t=performance.now();p.game=m.plan?.version==="row-demo/1"?new DemoGame(m.plan):createGame(m.plan!);p.seq=m.seq??0;p.hash=[];p.next=m.at??1;
   if(m.snapshot){
    const v=catchUp(p.game,{snapshot:m.snapshot,frames:m.frames!,hash:m.hash});assert(v.matched);
    const n=(p.seq*3)%reportTicks;p.hash=n?v.suffix.slice(-n):[];
    p.catchup=performance.now()-t;
   }
   if(p.member!.seat>=0){if(!m.snapshot)drive(0,0);else if(m.at!==undefined)drive(m.at,0)}
   return;
  }
  if(m.type==="end"){p.end=m.reason;return}
  if(m.type==="resync")throw Error("unexpected peer resync");
  if(m.type!=="frame"||!p.game)return;
  p.first??=c.now-started();const f=m.frame!;
  assert.equal(f.seq,p.seq++);const h=p.game.play(f);const seat=p.member!.seat;if(seat<0)return;
  p.hash.push(...h);if(f.idle&(1<<seat))p.discarded+=3;
  if((p.seq*3)%reportTicks===0){
   const hashes=p.hash.splice(0),end=p.seq*3;
   if(hashes.length===reportTicks)c.add(c.now,()=>send({type:"hash",end,hashes}));
  }
  // The original incident delays only outbound inputs. Exercise the same
  // missed-frame feedback as the client, without inventing ping samples.
  const target=baseline?f.seq+lead:timing.target(f,seat);
  while(p.next<=target){
   const seq=p.next++,delay=p.lag?Math.ceil((c.now+75+(seq*47+seat*19)%126)/50)*50-c.now:0;
   drive(seq,delay);
  }
 };
 for(const m of p.ws.messages.splice(0))p.ws.receive(m);
}
async function join(r:Rig,g:Passes,pass:string,started:()=>number,lag=false){
 const a=await r.admit(g,pass),p:Peer={...a,pass,seq:0,next:0,epoch:0,connected:true,lag,hash:[],discarded:0,down:0,up:0,delay:[]};bind(r,g,p,started);return p;
}
async function drop(r:Rig,g:Passes,p:Peer,hidden=false){p.connected=false;p.epoch++;if(hidden)await r.wire(g,p.ws,{type:"away"});else r.close(g,p.ws)}
async function resume(r:Rig,g:Passes,p:Peer,started:()=>number){
 const m=p.member!,token=p.token!;p.down+=p.ws.bytes;p.ws=(await r.admit(g,p.pass,true)).ws;
 assert(p.ws.messages.some(m=>m.type==="identify"));p.connected=true;p.epoch++;
 bind(r,g,p,started);await r.wire(g,p.ws,{type:"resume",id:m.id,seat:m.seat,token});
 assert.equal(p.member?.id,m.id);assert(p.catchup!==undefined);assert.equal(p.ws.closed,undefined);
}
async function start(r:Rig,g:Passes,p:Peer,seed:number,format:string){
 await r.wire(g,p.ws,{type:"start",format,bots:"fast",round:p.round});
 assert.equal(p.game?.plan.seed,seed);
}
const tapeSha256=(t:Tape)=>createHash("sha256").update(JSON.stringify(t)).digest("hex");
// Keep counting missed deadlines even when the referee filled in the keys.
function gaps(t:Tape,seat:number){
 const i=t.plan.seats.indexOf(seat);assert(i>=0);
 let idleFrames=0,neutralFrames=0,run=0,neutral=0,longest=0,longestNeutral=0;
 for(const f of t.frames){
  if(f.idle&(1<<seat)){
   idleFrames++;longest=Math.max(longest,++run);
   if(f.keys[i].every(k=>k===0)){
    neutralFrames++;longestNeutral=Math.max(longestNeutral,++neutral);
   }else neutral=0;
  }else run=neutral=0;
 }
 return {idleFrames,longestIdleMs:longest*interval,neutralFrames,longestNeutralMs:longestNeutral*interval};
}
// Use the shipping guest client. Both directions are FIFO. The requested
// leg delays are crew-phone's, with client callbacks batched every 60 ms
// on the impaired link. Queueing and scheduling add to the 150–400 ms RTT.
const jitter=[75,75,75,75,85,100,130,175,200,155,110,80,75,75,75,75,90,110,150,180,125,80,75,75];
// The same test on 2ce9579 (--only=delay --baseline), full local tapes
// including counters, and missed deadlines with the throttled guest.
// Full room tapes include the v6 steering plan. Check all 720 frame hashes separately.
const samples=[
 {seed:7501,phase:0,idle:171,local:"fa16f24158913bc34f4517406a7c15c81438506e6a1ff1bd10c2e1f347382a84"},
 {seed:7508,phase:7,idle:150,local:"4b16ee6c33842ce937400495d72ae77a36a06da1c5b5c585183eb5f2f147671c"}
];
const baseline=process.argv.includes("--baseline");
if(baseline)assert.equal(roomVersion,"row-room/1");
async function phone(r:Rig,{seed,phase,idle,local}:typeof samples[number],profile:"local"|"jitter"|"recovery"){
 const c=r.clock,g=await r.open(seed),epoch=c.now,host=await join(r,g,g.host,()=>epoch);
 const ticket=await r.redeem(g),{ws}=await r.admit(g,ticket);
 const sent:number[]=[];
 let down=epoch,up=epoch,half=0,frame=-1,maxLead=0,finalLead=0,end:string|undefined;
 class Socket{
  static OPEN=1;
  readyState=Socket.OPEN;
  onopen!:()=>void;
  onmessage!:(e:{data:string})=>void;
  constructor(url:URL){
   assert.equal(url.searchParams.get("v"),roomVersion);
   c.add(c.now,()=>{
    this.onopen();
    ws.receive=m=>{
     const seq=m.frame?.seq;
     const delay=seq!==undefined&&(profile==="jitter"||profile==="recovery"&&seq<60)?jitter[(seq+phase)%jitter.length]:0;
     const due=c.now+delay;
     down=Math.max(down,delay?epoch+Math.ceil((due-epoch)/60)*60:due);
     c.add(down,()=>{
      if(seq!==undefined){frame=seq;half=delay}
      this.onmessage({data:JSON.stringify(m)});
     });
    };
    for(const m of ws.messages.splice(0))ws.receive(m);
   });
  }
  send(raw:string){
   const msg=JSON.parse(raw);
   if(msg.type==="input"){
    sent.push(msg.seq);finalLead=msg.seq-frame;maxLead=Math.max(maxLead,finalLead);
   }
   up=Math.max(up,c.now+half);
   c.add(up,()=>r.wire(g,ws,msg));
  }
  close(){this.readyState=3}
 }
 const saved={WebSocket:globalThis.WebSocket,location:globalThis.location,document:globalThis.document,window:globalThis.window,performance};
 Object.assign(globalThis,{WebSocket:Socket,location:new URL(ORIGIN),document:new EventTarget(),window:new EventTarget(),performance:{now:()=>c.now-epoch}});
 try{
  const guest=connectRoom(g.room,ticket,()=>1|(Math.floor((c.now-epoch)/550)%2?4:8),{
   lobby(){},start(){},frame(){},end(result){end=result.reason}
  });
  await yieldIo();await c.to(epoch);
  await start(r,g,host,seed,"dash");await c.to(epoch+17500);
  const t=await r.tape(g),stats=guest.stats(),seat=t.plan.seats[1];
  assert.equal(ws.closed,undefined);assert.equal(end,"finish");assert.equal(t.reason,"finish");
  assert(!t.split);assert.deepEqual(t.transfers,[]);assert.equal(t.hashes.length,720);
  assert.equal(host.end,"finish");assert.equal(host.game!.fingerprint(),replay(t).fingerprint());
  assert.deepEqual(stats.hashes,t.hashes);assert.equal(stats.seat,seat);
  const lost=gaps(t,seat),sha=tapeSha256(t);
  assert.equal(lost.idleFrames,stats.idles);assert.equal(gaps(t,host.member!.seat).idleFrames,0);
  if(!baseline||profile==="local")assert.deepEqual(sent,t.frames.map(f=>f.seq));
  if(profile==="local"){assert.equal(lost.idleFrames,0);assert.equal(maxLead,lead);assert.equal(sha,local)}
  else if(profile==="recovery"){assert(maxLead>lead);assert.equal(finalLead,lead)}
  else if(baseline)assert.equal(lost.idleFrames,idle);
  else{
   assert(maxLead>lead&&maxLead<=8);
   assert(lost.idleFrames*4<idle,`Seed ${seed} missed ${lost.idleFrames} deadlines, baseline ${idle}`);
  }
  return {seed,profile,frames:t.frames.length,...lost,late:t.counters![seat].late,
   takeovers:t.transfers!.length,maxLead,finalLead,matchedHashes:stats.hashes.length,tapeSha256:sha};
 }finally{Object.assign(globalThis,saved)}
}
async function delay(r:Rig,quick=false){
 const rows=[];
 for(const sample of quick?samples.slice(0,1):samples)rows.push(await phone(r,sample,"local"),await phone(r,sample,"jitter"));
 if(!quick&&!baseline)rows.push(await phone(r,samples[0],"recovery"));
 return rows;
}
async function night(r:Rig){
 const c=r.clock,seed=7501,g=await r.open(seed),at=c.now;
 let epoch=at;const begin=()=>epoch;
 const host=await join(r,g,g.host,begin);
 const a=await join(r,g,await r.redeem(g),begin),b=await join(r,g,await r.redeem(g),begin);
 await drop(r,g,host);await yieldIo();
 await c.to(at+14999);assert.equal(a.host,undefined);
 await r.wire(g,a.ws,{type:"start",format:"dash"});assert(!a.game);
 await c.to(at+15001);assert.equal(a.host,a.member!.id);
 // The Worker signs asynchronously. Observe delivery, not a guessed wall delay.
 for(let i=0;i<100&&!a.invite;i++)await yieldIo();
 assert.equal(a.invite===g.crew,true);
 const old=await join(r,g,g.host,begin);assert.equal(old.member?.seat,0);assert.equal(old.host,a.member!.id);
 const api="/api/rooms/"+g.room;
 if(!baseline)assert.equal((await r.route(api+"/redeem?v=row-room/1","POST",g.crew)).status,426);
 assert.equal((await r.route(api+"/invite","POST",g.host)).status,403);
 await r.wire(g,old.ws,{type:"start",format:"dash"});assert(!old.game);
 const extra=await join(r,g,await r.redeem(g),begin);
 assert.equal((await r.route(api+"/kick?id="+extra.member!.id,"POST",a.pass)).status,204);
 assert.equal(extra.ws.closed,"Seat removed");
 const peers=[a,b,old],records:Tape[]=[];
 for(let round=1;round<=4;round++){
  epoch=c.now;const leader=round<=2?a:b;
  await start(r,g,leader,seed,"dash");assert.equal(leader.start,epoch);
  if(round===1){
   await c.to(epoch+1800);
   const late=await join(r,g,await r.redeem(g),begin);assert.equal(late.member!.seat,-1);peers.push(late);
  }
  if(round===2){await c.to(epoch+1950);await drop(r,g,a)}
  await c.to(epoch+17500);
  const tape=await r.tape(g,round);assert.equal(tape.reason,"finish");assert(!tape.split);
  assert.equal(tape.hashes.length,720);assert.equal(tape.plan.seed,seed);
  assert.equal(tape.plan.seats.length,round===2?4:3);
  const final=replay(tape).fingerprint();
  for(const p of peers.filter(p=>p.connected)){
   assert.equal(p.end,"finish");assert.equal(p.game!.fingerprint(),final);
  }
  if(round===1)assert.equal(peers[3].member!.seat,3);
  if(round===2){assert(tape.transfers?.some(t=>t.rule==="takeover"&&t.seat===1));assert.equal(b.host,b.member!.id)}
  assert.deepEqual(r.budget(),{daily:1,live:1});records.push(tape);
 }
 for(const [i,tape] of records.entries())assert.deepEqual(await r.tape(g,i+1),tape);
 assert.equal((await r.route(api+"/invite","POST",b.pass)).status,200);
 assert.equal((await r.route(api+"/redeem","POST",g.crew)).status,403);
 await c.to(c.now+301000);
 assert.deepEqual(r.budget(),{daily:1,live:0});
 assert(!r.room(g.room).db.prepare("SELECT 1 FROM sqlite_master WHERE name='races'").get());
 return {rounds:records.length,ticks:records.map(t=>t.hashes.length),handoffMs:15000,latePromoted:true,oldHostDemoted:true,midRaceDrop:true,archivesMatched:true,allocationReleased:true};
}
async function game(r:Rig,seed:number,mode:string,incident=false){
 const c=r.clock,g=await r.open(seed),joined=c.now;let epoch=joined;const begin=()=>epoch;
 const peers:Peer[]=[];
 for(let i=0;i<(incident?8:mode==="dash"?2:3);i++){
  if(incident)await c.to(joined+Math.floor(90_000*i/7));
  const peer=await join(r,g,i===0?g.host:await r.redeem(g),begin,i===5);assert.equal(peer.member?.seat,i);peers.push(peer);
 }
 const ninth=incident?await join(r,g,await r.redeem(g),begin):undefined,late=incident?await r.redeem(g):undefined;
 if(ninth)assert.equal(ninth.member?.seat,-1);
 epoch=c.now;const t=performance.now();await start(r,g,peers[0],seed,mode);const startHandlerMs=performance.now()-t;
 if(incident){
  c.add(epoch+1500,async()=>{for(const p of peers.slice(0,3))await drop(r,g,p)});
  c.add(epoch+5000,()=>drop(r,g,peers[4],true));
  c.add(epoch+6000,async()=>{const p=await join(r,g,late!,begin);assert.equal(p.member?.seat,-1);peers.push(p)});
  c.add(epoch+8000,()=>drop(r,g,peers[6]));c.add(epoch+9000,()=>drop(r,g,peers[7]));
  c.add(epoch+28000,()=>resume(r,g,peers[6],begin));c.add(epoch+45000,()=>resume(r,g,peers[4],begin));
 }
 let ms=0;const limit=peers[0].game!.plan.limit*1000/60+12000;
 while(!peers.some(p=>p.end)&&ms<limit){ms+=1000;await c.to(epoch+ms)}
 const tape=await r.tape(g);assert.equal(tape.reason,"finish");assert(!tape.split);assert.equal(tape.unreported?.length??0,0);
 const final=replay(tape),clients=[...peers,...(ninth?[ninth]:[])];
 const live=clients.filter(p=>p.connected&&p.seq===tape.frames.length);assert(live.length>=2);
 for(const p of live)assert.equal(p.game!.fingerprint(),final.fingerprint());
 // A stale Start without a round cannot accidentally replay an old command.
 const control=incident?peers[3]:peers[0],before=control.start;
 await r.wire(g,control.ws,{type:"start",format:mode==="rolling"?"prix":"rolling",bots:"fast"});await c.to(c.now+250);
 const same=await r.tape(g);assert.equal(same.plan.seed,seed);assert.equal(same.frames.length,tape.frames.length);assert.equal(control.start,before);
 if(incident){
  for(const i of [0,1,2,4,6,7])assert(tape.transfers?.some(x=>x.rule==="takeover"&&x.seat===i));
  for(const i of [4,6])assert(tape.transfers?.some(x=>x.rule==="handback"&&x.seat===i));
 }
 return {seed,mode,finish:tape.reason,ticks:tape.hashes.length,matchingConnected:live.length,ms,startHandlerMs,tapeSha256:tapeSha256(tape),
  gaps:tape.plan.seats.map(seat=>({seat,...gaps(tape,seat)})),
  rows:r.rows(g),ninthAtEntry:incident?-1:null,lateAtEntry:incident?-1:null,staleStartIgnored:true,transfers:tape.transfers,
  clients:clients.map(p=>{const d=p.delay.sort((x,y)=>x-y);const q=(f:number)=>d.length?Math.round(d[Math.floor(d.length*f)]*0.06):null;
   return {seat:p.member?.seat,firstVirtualMs:p.first,joinVirtualMs:p.joinVirtualMs,joinHandlerMs:p.joinHandlerMs,catchUpLocalMs:p.catchup,idleTicks:p.discarded,
    inputFlightTicksP50:q(.5),inputFlightTicksP95:q(.95),incomingBps:Math.round((p.ws.bytes+p.down)*1000/ms),outgoingBps:Math.round(p.up*1000/ms),closed:p.ws.closed};})};
}
async function lobby(r:Rig,seedLabel:number,mode:"drop"|"idle"|"empty"){
 const c=r.clock,at=c.now,g=await r.open(),h=await join(r,g,g.host,()=>at),p=await join(r,g,await r.redeem(g),()=>at);
 if(mode==="drop"){await drop(r,g,h);await r.wire(g,p.ws,{type:"start",format:"prix",bots:"fast"});assert(!p.game)}
 if(mode==="empty"){await drop(r,g,h);await drop(r,g,p)}
 await yieldIo();
 const b=r.budget(),alarm=c.alarms.get(r.room(g.room).obj);assert(alarm!==undefined);await c.to(at+301000);
 const a=r.budget(),rows=r.rows(g);assert.equal(a.live,b.live-1);assert.equal(a.daily,b.daily);assert.deepEqual(rows,{tape:0,transfers:0,recovery:0});
 return {seedLabel,mode,hostShown:p.host,start:Boolean(p.game),close:p.ws.closed,closedAtMs:p.ws.closedAt===undefined?null:p.ws.closedAt-at,firstAlarmMs:alarm-at,before:b,after:a,rows};
}
async function withRig(run:(r:Rig)=>Promise<void>){
 const r=new Rig(),c=r.clock;
 Date.now=()=>c.now;globalThis.setTimeout=((cb:()=>void,ms=0)=>c.add(c.now+ms,cb)) as unknown as typeof setTimeout;
 globalThis.clearTimeout=((id:number)=>c.timers.delete(id)) as unknown as typeof clearTimeout;
 globalThis.Response=Upgrade as typeof Response;
 Object.assign(globalThis,{WebSocketPair:class{0=new Sock();1=new Sock()}});
 try{await run(r)}
 finally{Date.now=real.now;globalThis.setTimeout=real.set;globalThis.clearTimeout=real.clear;globalThis.Response=real.Response;for(const {db} of r.slots.values())db.close()}
}
async function main(r:Rig){
  const which=process.argv.find(x=>x.startsWith("--only="))?.slice(7)??"quick";
  const rows=which==="delay"?await delay(r):
   which==="quick"?[await night(r),await lobby(r,7506,"idle"),await lobby(r,7507,"empty"),...await delay(r,true)]:
   which==="lobby"?[await lobby(r,7505,"drop"),await lobby(r,7506,"idle"),await lobby(r,7507,"empty")]:
   [await (which==="incident"?game(r,7500,"prix",true):which==="rolling-a"?game(r,7502,"rolling"):which==="prix-b"?game(r,7503,"prix"):which==="rolling-b"?game(r,7504,"rolling"):game(r,7501,"dash"))];
  const data=JSON.stringify(rows,null,2)+"\n",p=process.argv.find(x=>x.startsWith("--ledger="))?.slice(9);
  if(p)writeFileSync(p,gzipSync(data));console.log(data);
}
export {Rig,Sock,Upgrade,withRig,join,drop,type Peer};
if(/(?:^|\/)crew-night\.(?:cjs|ts)$/.test(process.argv[1]))withRig(main).catch(e=>{console.error(e);process.exitCode=1});
