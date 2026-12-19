import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {Race,order as compareOrder} from "../prix/race";
import {Grid} from "../net/race";
import {replay} from "../net/game";
import {engines,interval,lead as nativeLead,reportTicks,version,rules,type Keys,type Member,type Plan} from "../net/protocol";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

// Synthetic stress parameters from NET-WAN brief, not sourced network measurements.
// Base RTT and its jitter span are split over two independent directions; the
// ordered links can delay deliveries behind a previous message. Erasures model
// missing app bundles, not TCP dropping a WebSocket message. Hashes are reliable.
const profiles={
 clean:[0,0,0],wifi:[20,5,0],home:[40,15,.005],lte:[60,20,.01],poor:[120,60,.03],cross:[180,20,.005],
} as const;
type Profile=keyof typeof profiles|"mixed";
type Rule="idle"|"repeat"|"takeover";
const names:Profile[]=["wifi","home","lte","poor","cross","mixed"];
const controls=[0,1,2,3,4,5,6,7].map((seat):Member=>({id:seat+1,seat,engine:engines[0],signature:signature()}));
const quant=(a:number[])=>{a.sort((x,y)=>x-y);return a.length?[a[Math.ceil(a.length*.5)-1],a[Math.ceil(a.length*.95)-1]]:[]};
function draw(seed:number,seat:number,seq:number,channel:number){
 let x=(seed^Math.imul(seat+1,0x9e3779b1)^Math.imul(seq+2,0x85ebca77)^Math.imul(channel+1,0xc2b2ae3d))>>>0;
 x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
const profileOf=(p:Profile,seat:number)=>p==="mixed"?(seat<4?"home":seat<7?"lte":"poor"):p;
const sentAtZero=-1000; // MatchRoom's scheduled one-second countdown.
const finite=(n:number)=>Math.round(n*1e6)/1e6;
type Config={seed:number,p:Profile,lead:number,rule:Rule,control?:boolean,verify?:boolean,blackout?:boolean,fast?:boolean};
type Command={seat:number,seq:number,keys:Keys,sent:number,due:number,staged?:boolean};
type Report={seat:number,end:number,due:number};
type Delivery={seat:number,seq:number,due:number};
const choose=(grid:Grid,seat:number):Keys=>{
 const key=Race.prototype.bot.call(grid,grid.runners[seat]);
 // Same 1-shot first key and continuous low-four keys as the browser client.
 return [key,key&15,key&15];
};
const digest=(a:unknown)=>createHash("sha256").update(JSON.stringify(a)).digest("hex");
export function test(c:Config){
 assert([2,3,4].includes(c.lead));
 // Keep the idle and repeat experiments on the archived v1 deadlines.
 const plan:Plan={...(c.rule==="takeover"?{version,rules} as const:{version:"row-gp/1"} as const),seed:c.seed,seats:controls.map(m=>m.seat),limit:36000};
 const room=new Lockstep(plan,controls,controls);
 // Speed-only variant: retain every native step and deadline; use a dummy
 // well-formed consensus hash in each transport report. Preserve the true
 // final fingerprint and entire input tape digest. Not a desync stress test.
 const grid=room.race;assert(grid instanceof Grid);
 const nativeFingerprint=grid.fingerprint.bind(grid);
 if(c.fast){assert(!c.verify);room.race.fingerprint=()=> "0".repeat(64)}
 const copied=c.verify?controls.map(()=>new Grid(plan)):[];
 // The clients do not predict. With ordered authoritative broadcasts each
 // client's copy is exactly one previously observed prefix of this same tape.
 // Record the native bot's decision at those versions; --verify replays eight
 // real Grid copies and asserts equality for every decision and seen hash.
 const bot:Keys[][]=[], accepted=new Map<number,Command>(), latest:Keys[]=controls.map(()=>[0,0,0]);
 const stats=controls.map(m=>({seat:m.seat,idles:0,longest:0,run:0,arrived:0,late:0,lost:0,submitted:0,
  maxGap:0,lastSeen:sentAtZero,takeoverAt:null as number|null,lag:[] as number[]}));
 const burst=controls.map(()=>false), lastDown=controls.map(()=>Number.NEGATIVE_INFINITY),lastUp=lastDown.slice();
 const events:({type:"send"}&Delivery|{type:"input"}&Command|{type:"report"}&Report)[]=[];
 const covered=controls.map(()=>new Set<number>());
 let now=sentAtZero,frame=0,hashRecv=0,hashSent=0,futureBuffered=0,repeats=0,takeovers=0;
 const keyOf=(seat:number,n:number)=>8*n+seat;
 const delay=(s:number,n:number,way:number)=>{
  const [r,j]=profiles[profileOf(c.p,s)];
  const u=draw(c.seed,s,n,way);
  return c.control?0:(r+j*(2*u-1))/2;
 };
 const enqueue=(e:typeof events[number])=>{events.push(e);events.sort((a,b)=>b.due-a.due)};
 function send(seat:number,seq:number,view:number,t:number){
  if(seq*3>=plan.limit||room.ended)return;
  const s=stats[seat],keys=bot[view][seat];s.submitted++;
  if(c.verify)assert.deepEqual(choose(copied[seat],seat),keys);
  const p=profileOf(c.p,seat),u=draw(c.seed,seat,seq,5),v=draw(c.seed,seat,seq,6);
  let lose=u<profiles[p][2];
  if(p==="poor"){
   // Gilbert two-state erasure model: P(B->G)=.25, P(G->B)=.03*.25/.97,
   // stationary mean 3%, four consecutive 50ms bundles per bad episode on average.
   burst[seat]=burst[seat]?v>=.25:u<.03*.25/.97;lose=burst[seat];
  }
  if(!c.control&&(lose||blackout(seat,t))){s.lost++;return}
  const due=Math.max(t+delay(seat,seq,2),lastUp[seat]+.000001);
  lastUp[seat]=due;enqueue({type:"input",seat,seq,keys,sent:t,due});
 }
 const blackout=(seat:number,time:number)=>!!c.blackout&&seat===7&&time>=60000&&time<63000;
 function event(e:typeof events[number]){
  now=e.due;
  const s=stats[e.seat],m=controls[e.seat];
  if(e.type==="send"){
   send(e.seat,e.seq+c.lead,e.seq,now);
   if(c.verify)assert.deepEqual(copied[e.seat].play(room.tape.frames[e.seq]),room.tape.hashes.slice(e.seq*3,e.seq*3+3));
   if((e.seq+1)*3%reportTicks===0&&!blackout(e.seat,now)){
    hashSent++;
    const due=Math.max(now+delay(e.seat,e.seq,3),lastUp[e.seat]+.000001);
    lastUp[e.seat]=due;enqueue({type:"report",seat:e.seat,end:(e.seq+1)*3,due});
   }
  }else if(e.type==="input"){
   s.arrived++;s.maxGap=Math.max(s.maxGap,now-s.lastSeen);s.lastSeen=now;
   if(e.seq<frame){s.late++;assert(!room.input(m,e.seq,e.keys));return}
   if(s.takeoverAt!==null)return;
   const k=keyOf(e.seat,e.seq);assert(!accepted.has(k));
   // Only lead 4 can hit this. This check-only buffer represents widening the
   // browser/server window together. Stock lead 3 assertions must never use it.
   if(e.seq>=room.seq+nativeLead){assert.equal(c.lead,4);assert.equal(e.seq,room.seq+nativeLead);futureBuffered++;e.staged=true}
   else assert(room.input(m,e.seq,e.keys));
   accepted.set(k,e);
  }else{
   hashRecv++;
   if(room.seats.isAway(m)||covered[e.seat].has(e.end))return;
   covered[e.seat].add(e.end);
   const r=room.report(m,e.end,room.tape.hashes.slice(e.end-reportTicks,e.end));
   if(!room.ended)assert(r);
  }
 }
 bot.push(controls.map(m=>choose(grid,m.seat)));
 // The start message as well as subsequent frames incur downlink latency.
 // Prime lead packets synchronously as the real browser does on start.
 for(const {seat} of controls){
  const t=sentAtZero+delay(seat,-1,1);lastDown[seat]=t;
  for(let n=0;n<c.lead;n++)send(seat,n,0,t);
 }
 for(;!room.draining&&!room.ended;frame++){
  const deadline=frame*interval;
  while(events.length&&events.at(-1)!.due<deadline&&!room.ended)event(events.pop()!);
  if(room.ended)break;
  let missing=0;
  for(const {seat} of controls){
   const s=stats[seat],k=keyOf(seat,frame),note=accepted.get(k);
   if(note?.staged)assert(room.input(controls[seat],frame,note.keys));
   accepted.delete(k);
   const gap=deadline-s.lastSeen;
   s.maxGap=Math.max(s.maxGap,gap);
   if(s.takeoverAt!==null)continue;
   if(note){latest[seat]=note.keys;s.run=0;if(frame>=c.lead)s.lag.push(deadline-note.sent)}
   else{
    missing|=1<<seat;
    if(c.rule==="repeat"){assert(room.input(controls[seat],frame,latest[seat]));repeats++}
   }
  }
  const f=room.advance()!;assert.equal(f.seq,frame);
  if(c.rule==="idle")assert.equal(f.idle,missing);
  bot.push(controls.map(m=>choose(grid,m.seat)));
  for(const m of controls){
   const s=stats[m.seat];
   if(room.seats.isAway(m)){
    s.takeoverAt??=deadline;takeovers++;
    assert(!(f.idle&(1<<m.seat)));
   }else if(missing&(1<<m.seat)){s.idles++;s.longest=Math.max(s.longest,++s.run)}
  }
  for(const {seat} of controls){
   const due=Math.max(deadline+delay(seat,frame,1),lastDown[seat]+.000001);
   lastDown[seat]=due;enqueue({type:"send",seat,seq:frame,due});
  }
 }
 // Blackout removes uplink packets. The v2 referee owns all takeover
 // decisions, with no synthetic hash reports or reconnect during this trial.
 const endAt=(frame-1)*interval;
 while(events.length&&!room.ended&&events.at(-1)!.due<=endAt+2500)event(events.pop()!);
 if(!room.ended)room.stop("missing hash report");
 const order=grid.runners.slice().sort(compareOrder);
 if(c.control){assert.equal(stats.reduce((a,s)=>a+s.idles,0),0);assert.equal(room.tape.reason,"finish")}
 if(c.verify&&room.tape.reason==="finish")assert.equal(replay(room.tape).fingerprint(),room.race.fingerprint());
 const latency=quant(stats.flatMap(s=>s.lag)).map(finite);
 const messages=9+hashRecv+stats.reduce((a,s)=>a+s.arrived,0);
 return {seed:c.seed,profile:c.p,lead:c.lead,rule:c.rule,control:!!c.control,blackout:!!c.blackout,
  frames:room.seq,ticks:room.race.tick,reason:room.tape.reason,verified:!!c.verify,transportDiagnostic:!!c.fast,gates:grid.fit.gates.length,
  transfers:room.tape.transfers,assisted:room.tape.assisted,lead4Buffered:futureBuffered,repeats,takeovers,messages,billedEquivalent:finite(messages/20),hashSent,hashRecv,
  latency,order:order.map(r=>r.i),finish:order.map(r=>({seat:r.i,tick:r.finish,gate:r.gate,type:r.c.def.type})),
  seats:stats.map(({lag,run,lastSeen,...s})=>({...s,maxGap:finite(s.maxGap),latency:quant(lag).map(finite)})),
  final:nativeFingerprint(),tapeDigest:digest(room.tape.frames)};
}
const [method="sample",offset="0",count="1",selector]=process.argv.slice(2);
const stride=Number(process.env.STRIDE??1), armed=selector?selector.split(","):names;
for(let row=Number(offset);row<Number(offset)+Number(count)*stride;row+=stride){
 const seed=5308+row;
 // Same latent draws for the zero impairment control and every arm of each seed.
 for(const l of [3,2,4]){
  if(method==="blackout"&&l!==3)continue;
  const verify=method==="verify",fast=process.env.FAST==="1";
  console.log(JSON.stringify(test({seed,p:"mixed",lead:l,rule:"idle",control:true,verify,fast})));
  for(const p of armed){
   assert(names.includes(p as Profile));
   for(const rule of (method==="blackout"?["idle","takeover"]:method==="variants"?["repeat","takeover"]:["idle"]) as Rule[]){
    if(rule==="takeover"&&p!=="poor"&&p!=="mixed")continue;
    console.log(JSON.stringify(test({seed,p:p as Profile,lead:l,rule,verify,fast,blackout:method==="blackout"})));
   }
  }
 }
}
