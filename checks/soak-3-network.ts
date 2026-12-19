/** SOAK-3: virtual-time shipping clients + actual Room Worker and SQLite; no sockets leave memory. */
import assert from "node:assert/strict";
import {connectRoom} from "../net/client";
import {replay} from "../net/game";
import {interval,lead,maxLead,type Tape} from "../net/protocol";
import {Rig,Sock,Upgrade} from "./crew-night";

type Packet={type:string;seq?:number;frame?:{seq:number};keys?:number[]};
type Profile={name:string;drivers:number;seed:number;delay:number;jitter:number;retryPercent:number;events:boolean;asymmetric?:boolean};
const cases:Profile[]=[
 {name:"clean",drivers:2,seed:8310,delay:0,jitter:0,retryPercent:0,events:false},
 {name:"2-short-pause",drivers:2,seed:8312,delay:0,jitter:0,retryPercent:0,events:true},
 {name:"3-low",drivers:3,seed:8313,delay:30,jitter:15,retryPercent:1,events:true},
 {name:"4-regional",drivers:4,seed:8314,delay:80,jitter:35,retryPercent:2,events:true},
 {name:"5-variable",drivers:5,seed:8315,delay:130,jitter:55,retryPercent:3,events:true},
 {name:"6-distant",drivers:6,seed:8316,delay:200,jitter:75,retryPercent:4,events:true},
 {name:"7-600-rtt",drivers:7,seed:8317,delay:300,jitter:40,retryPercent:5,events:true},
 {name:"8-600-up",drivers:8,seed:8318,delay:600,jitter:55,retryPercent:5,events:true,asymmetric:true},
];
const original={now:Date.now,set:setTimeout,clear:clearTimeout,Response,WebSocket:globalThis.WebSocket,
 WebSocketPair:Reflect.get(globalThis,"WebSocketPair"),performance:globalThis.performance,
 location:globalThis.location,document:globalThis.document,window:globalThis.window};
const io=()=>new Promise<void>(r=>setImmediate(r));
const keyFor=(i:number)=>[1,5,9,2,6,10,4,8][i]!;
async function test(profile:Profile){
 const rig=new Rig(),clock=rig.clock;
 const clients:ReturnType<typeof connectRoom>[]=[];
 const links:Socket[][]=Array.from({length:profile.drivers},()=>[]);
 const seat:Array<number|undefined>=[],lobby:Array<boolean>=[],ends:Array<string|undefined>=[],leadValues:number[][]=links.map(()=>[]);
 const receipts=links.map(()=>new Map<number,number[]>());
 const forced=links.map(()=>0),retries=links.map(()=>0),opens=links.map(()=>0),suppressed=links.map(()=>0),frames=links.map(()=>-1);
 let creating=-1,epoch=Infinity,room:Awaited<ReturnType<Rig["open"]>>;
 const byTicket=new Map<string,number>();
 const virtual=()=>clock.now-epoch;
 function impaired(i:number,serial:number,up:boolean){
  if(!i||virtual()<0||virtual()>=4500)return 0;
  const base=profile.asymmetric?up?profile.delay:0:profile.delay;
  if(!base&&!profile.jitter&&!profile.retryPercent)return 0;
  const jitter=(serial*53+i*19+(up?29:61))%(profile.jitter+1);
  // Per-peer contiguous runs of 1–5 delayed deliveries out of each 100.
  // The transport is FIFO; model loss as retransmit delay, not missing frames.
  const affected=(serial+13*i+(up?7:33))%100<profile.retryPercent;
  if(affected)retries[i]++;
  return Math.min(600,base+jitter)+(affected?(profile.asymmetric?550:140):0);
 }
 class Socket {
  static OPEN=1; static CLOSED=3;
  readyState=0;
  onopen?:()=>void;
  onmessage?:(e:{data:string})=>void;
  onclose?:(e:{code:number;reason:string})=>void;
  private s?:Sock;
  private i:number;
  private up=0;private down=0;private us=0;private ds=0;
  constructor(address:URL,protocols:string[]){
   const pass=protocols[1]!.slice("row.auth.".length);
   this.i=byTicket.get(pass)??creating;
   assert(this.i>=0&&this.i<profile.drivers);
   links[this.i]!.push(this);
   clock.add(clock.now,async()=>{
    if(this.readyState===Socket.CLOSED)return;
    this.s=(await rig.admit(room,pass,address.searchParams.has("resume"))).ws;
    opens[this.i]++;
    this.readyState=Socket.OPEN;
    const nativeClose=this.s.close.bind(this.s);
    this.s.close=(code?:number,reason?:string)=>{
     nativeClose(code,reason);
     if(this.readyState!==Socket.OPEN)return;
     this.down=Math.max(this.down,clock.now+impaired(this.i,this.ds++,false));
     clock.add(this.down,()=>{
      if(this.readyState!==Socket.OPEN)return;
      this.readyState=Socket.CLOSED;
      this.onclose?.({code:code??1000,reason:reason??""});
     });
    };
    this.onopen?.();
    this.s.receive=(message)=>{
     const p=message as Packet;
     this.down=Math.max(this.down,clock.now+impaired(this.i,this.ds++,false));
     clock.add(this.down,()=>{
      if(this.readyState!==Socket.OPEN)return;
      if(p.frame)frames[this.i]=p.frame.seq;
      if(p.type==="start"&&p.seq!==undefined)frames[this.i]=p.seq-1;
      this.onmessage?.({data:JSON.stringify(message)});
     });
    };
    for(const p of this.s.messages.splice(0))this.s.receive(p);
   });
  }
  send(raw:string){
   const p=JSON.parse(raw) as Packet,i=this.i,t=virtual();
   // The stalled senders still receive and report frames. Only input emission pauses.
   if(p.type==="input"&&profile.events&&(
      (i===1&&t>=2400&&t<3800)||(i===2&&t>=1900&&t<3900))){
    suppressed[i]++;return;
   }
   if(p.type==="input"){
    const ahead=p.seq!-frames[i]!;
    leadValues[i]!.push(ahead);
    receipts[i]!.set(p.seq!,p.keys!);
   }
   this.up=Math.max(this.up,clock.now+impaired(i,this.us++,true));
   clock.add(this.up,async()=>{
    if(this.readyState===Socket.OPEN&&this.s&&!this.s.closed)await rig.wire(room,this.s,p);
   });
  }
  disconnect(){
   if(this.readyState!==Socket.OPEN||!this.s)return;
   forced[this.i]++;
   this.readyState=Socket.CLOSED;
   rig.close(room,this.s);
   this.onclose?.({code:1006,reason:""});
  }
  close(){
   if(this.readyState===Socket.CLOSED)return;
   this.readyState=Socket.CLOSED;
   if(this.s&&!this.s.closed)rig.close(room,this.s);
  }
 }
 Object.assign(globalThis,{WebSocket:Socket,WebSocketPair:class{0=new Sock();1=new Sock()},
  Response:Upgrade,location:new URL("https://crew.test"),document:new EventTarget(),window:new EventTarget(),
  performance:{now:()=>clock.now}});
 Date.now=()=>clock.now;
 globalThis.setTimeout=((cb:()=>void,ms=0)=>clock.add(clock.now+ms,cb)) as unknown as typeof setTimeout;
 globalThis.clearTimeout=((id:number)=>clock.timers.delete(id)) as unknown as typeof clearTimeout;
 try{
  room=await rig.open(profile.seed);
  // Admit in deterministic order. Admission itself is not faulted.
  for(let i=0;i<profile.drivers;i++){
   const ticket=i===0?room.host:await rig.redeem(room);
   byTicket.set(ticket,i);creating=i;
   clients.push(connectRoom(room.room,ticket,()=>keyFor(i),{
    lobby(info){lobby[i]=true;if(info.self.seat>=0)seat[i]=info.self.seat},
    start(me){seat[i]=me.seat},frame(){},end(x){ends[i]=x.reason},
   }));
   for(let j=0;j<15&&!lobby[i];j++){await io();await clock.to(clock.now);}
   assert(lobby[i],`seat ${i}: no lobby`);
  }
  assert.deepEqual(seat,Array.from({length:profile.drivers},(_,i)=>i));
  epoch=clock.now;
  clients[0]!.start("dash","fast",false);
  if(profile.events&&profile.drivers>=4){
   for(const t of [5200,5700,6200]){
    clock.add(epoch+t,()=>{
     for(let i=3;i<links.length;i++)links[i]!.at(-1)?.disconnect();
    });
   }
  }
  await clock.to(epoch+19_000);
  const t=await rig.tape(room);
  const authority=replay(t);
  const transfers=t.transfers??[];
  const unauthorized=transfers.filter(x=>x.rule==="takeover"&&(x.seat===0||x.seat>=3&&x.reason!=="close"||!profile.events));
  const perSeat=t.plan.seats.map((s,j)=>{
   const final=clients[s]!.stats();
   const hashes=final.hashes;
   // Sparse catch-up prefixes are unavailable on a resumed client; every
   // observed digest must still match at its exact tick.
   const mismatch=hashes.findIndex((v,i)=>v!==undefined&&v!==t.hashes[i]);
   const changes=transfers.filter(x=>x.seat===s);
   let bot=false,cursor=0,lastFresh=-Infinity,held=0,strayTick:number|null=null,staleTick:number|null=null,holdTick:number|null=null;
   for(const f of t.frames){
    const tick=f.seq*3+1;
    for(;cursor<changes.length&&changes[cursor]!.tick===tick;cursor++){
     bot=changes[cursor]!.rule==="takeover";
     lastFresh=-Infinity;
    }
    if(bot)continue; // Archived bot keys are real choices, not all zero.
    const keys=f.keys[j]!;
    if(keys.some(k=>k!==0&&k!==keyFor(s)))strayTick??=tick;
    if(f.idle&(1<<s)){
     const expected=f.seq-lastFresh<=4?held:0;
     if(keys.some(k=>k!==expected))holdTick??=tick;
    }else{
     if(!receipts[s]!.has(f.seq))staleTick??=tick;
     lastFresh=f.seq;held=keys[2]!;
    }
   }
   const last=leadValues[s]!.slice(-20);
   const firstUnder=t.frames.find(f=>!!(f.idle&(1<<s)))?.seq;
   return {seat:s,opened:opens[s],forced:forced[s],retransmits:retries[s],suppressed:suppressed[s],idles:t.counters?.[s]?.idles,
    late:t.counters?.[s]?.late,firstIdleTick:firstUnder===undefined?null:3*firstUnder+1,maxLead:Math.max(0,...leadValues[s]!),tailLead:last.length?Math.max(...last):null,
    end:ends[s]??null,localTick:final.tick,observedHashes:hashes.filter(v=>v!==undefined).length,
    mismatchTick:mismatch<0?null:mismatch+1,strayTick,staleTick,holdTick};
  });
  return {profile:profile.name,drivers:profile.drivers,seed:profile.seed,oneWayNominalMs:profile.delay,burstPercent:profile.retryPercent,
   reason:t.reason,ticks:t.hashes.length,replayTick:authority.tick,splitTick:t.split?.tick??null,unreported:t.unreported?.map(m=>m.seat)??[],
   unauthorized,transfers,perSeat};
 }finally{
  Object.assign(globalThis,{WebSocket:original.WebSocket,WebSocketPair:original.WebSocketPair,Response:original.Response,
   location:original.location,document:original.document,window:original.window,performance:original.performance});
  Date.now=original.now;globalThis.setTimeout=original.set;globalThis.clearTimeout=original.clear;
  for(const {db} of rig.slots.values())db.close();
 }
}
async function main(){
 const selected=process.argv[2];
 for(const p of cases.filter(k=>!selected||selected===k.name)){
  try{
   const row=await test(p);console.log(JSON.stringify(row));
   assert.equal(row.reason,"finish",p.name);
   assert.equal(row.replayTick,row.ticks,p.name);
   assert.equal(row.splitTick,null,p.name);
   assert.deepEqual(row.unreported,[],p.name);
   assert.deepEqual(row.unauthorized,[],p.name);
   for(const peer of row.perSeat){
    assert.equal(peer.localTick,row.ticks,`${p.name} seat ${peer.seat}`);
    assert.equal(peer.end,"finish");
    assert(peer.maxLead<=maxLead);
    assert.equal(peer.mismatchTick,null);
    assert.equal(peer.strayTick,null);
    assert.equal(peer.staleTick,null);
    assert.equal(peer.holdTick,null);
    if(peer.forced)assert.equal(peer.opened,peer.forced+1);
   }
   if(p.name==="clean"||p.name==="2-short-pause")assert.deepEqual(row.transfers,[]);
  }
  catch(e){console.log(JSON.stringify({profile:p.name,drivers:p.drivers,seed:p.seed,error:String(e)}));process.exitCode=1}
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
