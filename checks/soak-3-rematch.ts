/** Six Dash races through the real local room Worker/SQLite admission harness. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {Rig,Sock,Upgrade} from "./crew-night";
import {catchUp,createGame,replay,type RoomGame} from "../net/game";
import {lead,reportTicks,type Frame,type Member,type Plan,type Tape} from "../net/protocol";

type Passes=Awaited<ReturnType<Rig["open"]>>;
type Message={type:string;self?:Member;host?:number;round?:number;plan?:Plan;seq?:number;
 frame?:Frame;hash?:string;snapshot?:{tick:number};frames?:Frame[];reason?:string;ticket?:string;rematch?:boolean};
type Peer={ws:Sock;member?:Member;host?:number;round?:number;finished?:number;pass:string;
 game?:RoomGame;seq:number;hashes:string[];next:number;closed:boolean;rematch?:boolean;startCount:number;lateTick?:number};

const original={now:Date.now,set:setTimeout,clear:clearTimeout,Response,WebSocketPair:Reflect.get(globalThis,"WebSocketPair")};
const yieldSigning=()=>new Promise<void>(r=>original.set(r,5));
const digest=(t:Tape)=>createHash("sha256").update(JSON.stringify(t)).digest("hex");

async function add(r:Rig,g:Passes,pass:string,peers:Peer[]){
 const {ws}=await r.admit(g,pass);
 const p:Peer={ws,pass,seq:0,hashes:[],next:0,closed:false,startCount:0};
 peers.push(p);
 const send=(data:unknown)=>{
  const race=p.startCount;
  r.clock.add(r.clock.now,()=>{
   if(!p.closed&&p.startCount===race&&p.finished===undefined)return r.wire(g,ws,data);
  });
 };
 const drive=(seq:number)=>{
  // Different held inputs by seat and input sequence, but no special game inputs.
  const key=((seq+p.member!.seat)%12)<8?1:5;
  send({type:"input",seq,keys:[key,key,key]});
 };
 ws.receive=(m:Message)=>{
  if(m.type==="promoted"){p.pass=m.ticket!;return;}
  if(m.type==="lobby"){
   p.member=m.self;p.host=m.host;p.round=m.round;p.rematch=m.rematch;return;
  }
  if(m.type==="start"){
   p.startCount++;p.member=m.self;p.finished=undefined;p.game=createGame(m.plan!);
   p.seq=m.seq??0;p.next=0;p.hashes=[];
   if(m.snapshot){
    const c=catchUp(p.game,{snapshot:m.snapshot,frames:m.frames!,hash:m.hash});
    assert(c.matched,"late viewer catch-up differs");p.lateTick=p.game.tick;
   }
   if(p.member!.seat>=0)while(p.next<lead)drive(p.next++);
   return;
  }
  if(m.type==="end"){
   assert.equal(m.reason,"finish");p.finished=m.round;return;
  }
  if(m.type==="resync")throw Error("unexpected resync at client tick "+p.game?.tick);
  if(m.type!=="frame")return;
  const f=m.frame!;
  assert.equal(f.seq,p.seq++,"received frame sequence");
  const hashes=p.game!.play(f);
  if(p.member!.seat<0)return;
  p.hashes.push(...hashes);
  const tick=p.seq*3;
  if(tick%reportTicks===0)send({type:"hash",end:tick,hashes:p.hashes.splice(0)});
  while(p.next<=f.seq+lead)drive(p.next++);
 };
 for(const m of ws.messages.splice(0))ws.receive(m);
 return p;
}

async function main(){
 const r=new Rig(),c=r.clock,seed=7836,peers:Peer[]=[],sealed:Tape[]=[],rows:unknown[]=[];
 let round=0,step="setup",leader:Peer|undefined,departAtTick:number|undefined;
 Date.now=()=>c.now;
 globalThis.setTimeout=((cb:()=>void,ms=0)=>c.add(c.now+ms,cb)) as unknown as typeof setTimeout;
 globalThis.clearTimeout=((id:number)=>c.timers.delete(id)) as unknown as typeof clearTimeout;
 globalThis.Response=Upgrade as typeof Response;
 Object.assign(globalThis,{WebSocketPair:class{0=new Sock();1=new Sock()}});
 try{
  const g=await r.open(seed);
  const join=async(pass?:string)=>add(r,g,pass??await r.redeem(g),peers);
  const connected=()=>peers.filter(p=>!p.closed);
  const host=()=>connected().find(p=>p.member!==undefined&&p.host===p.member.id);
  leader=await join(g.host);
  await join();await join();
  for(round=1;round<=6;round++){
   step="initial roster";departAtTick=undefined;
   const t0=c.now,active=connected();
   const driver:Peer|undefined=leader;assert(driver);
   assert.equal(driver,host());
   assert.equal(active.length,3,"exactly three connected drivers at the start");
   const expected:number[]=[driver,...active.filter(p=>p!==driver)].map(p=>p.member!.seat);
   assert.equal(new Set(expected).size,3);
   assert(expected.every(s=>s>=0));
   const departingId:number=driver.member!.id,departingSeat:number=driver.member!.seat;
   const counts=active.map(p=>p.startCount);
   if(round>1){
    step="stale start refusal";
    await r.wire(g,driver.ws,{type:"start",format:"dash",bots:"fast"});
    await r.wire(g,driver.ws,{type:"start",format:"dash",bots:"fast",round:round-2});
    assert.deepEqual(active.map(p=>p.startCount),counts);
   }
   step="start";
   await r.wire(g,driver.ws,{type:"start",format:"dash",bots:"fast",round:driver.round});
   for(const [i,p] of active.entries()){
    assert.equal(p.startCount,counts[i]+1);
    assert.equal(p.game!.plan.seed,seed);
    assert.deepEqual(p.game!.plan.seats,expected);
   }
   step="join late and receive read-only catch-up";
   await c.to(t0+1850+round*50);
   const late=await join();
   assert.equal(late.member!.seat,-1);
   assert(late.lateTick!>0);
   assert.deepEqual(late.game!.plan.seats,expected);
   step="host closes mid-race";
   await c.to(t0+2500+round*50);
   departAtTick=driver.game!.tick+1;
   const departedAt=c.now;
   driver.closed=true;r.close(g,driver.ws);
   step="finish and exact replay";
   await c.to(t0+16000);
   const tape=await r.tape(g,round);
   assert.equal(tape.reason,"finish");
   assert.equal(tape.hashes.length,720);
   assert.equal(tape.plan.seed,seed);
   assert.deepEqual(tape.plan.seats,expected);
   assert.equal(tape.split,undefined);
   assert.equal(tape.unreported?.length??0,0);
   assert.equal(tape.resyncs?.length??0,0);
   assert.deepEqual(tape.transfers,[{rule:"takeover",tick:departAtTick,id:departingId,seat:departingSeat,reason:"close"}]);
   const final=replay(tape).fingerprint();
   assert.equal(tape.log.find(m=>m.id===late.member!.id)?.seat,-1,"late viewer tape stays a viewer");
   for(const p of connected()){
    assert.equal(p.finished,round);
    assert.equal(p.game!.fingerprint(),final);
   }
   assert.deepEqual(r.budget(),{daily:1,live:1});
   step="15-second host election and standby promotion";
   assert.equal(host(),undefined);
   assert.equal(late.rematch,true);
   assert(late.member!.seat>0,"standby seat must not consume the reserved host slot");
   await c.to(departedAt+14999);
   assert.equal(host(),undefined);
   const eligible=connected()[0]!,oldPass=eligible.pass;
   const countsBefore=connected().map(p=>p.startCount);
   await r.wire(g,eligible.ws,{type:"start",format:"dash",round});
   assert.deepEqual(connected().map(p=>p.startCount),countsBefore,"non-host cannot start early");
   await c.to(departedAt+15001);
   leader=host();
   assert(leader);
   assert.equal(leader,eligible,"oldest eligible driver becomes host");
   for(let i=0;i<120&&leader.pass===oldPass;i++)await yieldSigning();
   assert(leader.pass!==oldPass,"elected host gets a new host pass");
   assert.equal((await r.route("/api/rooms/"+g.room+"/invite","POST",driver.pass)).status,403,"departed host cannot issue invite");
   sealed.push(tape);
   rows.push({round,seed,startSeats:expected,ticks:tape.hashes.length,midRaceHostDepartedSeat:departingSeat,
    firstBotTick:departAtTick,lateWatchCatchupTick:late.lateTick,nextLobbyLateSeat:late.member!.seat,
    lobbyHandoffVerifiedAtMs:15001,nextHostSeat:leader.member!.seat,tapeSha256:digest(tape)});
  }
  step="older replay receipts";
  for(const [i,t] of sealed.entries())assert.deepEqual(await r.tape(g,i+1),t);
  assert.equal(digest(await r.tape(g)),digest(sealed.at(-1)!));
  assert.equal((await r.route("/room/"+g.room+"/tape?race=7","GET",g.host)).status,404);
  console.log(JSON.stringify({seed,rematches:5,rounds:rows,exactReplayTicks:sealed.reduce((n,t)=>n+t.hashes.length,0),
   reFetchedAllSixTapes:true,oneRoomAllocation:true},null,2));
 }catch(e){
  console.error(JSON.stringify({seed,round,step,lastHostTick:leader?.game?.tick,departAtTick,completed:rows}));
  throw e;
 }finally{
  Date.now=original.now;globalThis.setTimeout=original.set;globalThis.clearTimeout=original.clear;globalThis.Response=original.Response;
  Object.assign(globalThis,{WebSocketPair:original.WebSocketPair});
  for(const {db} of r.slots.values())db.close();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
