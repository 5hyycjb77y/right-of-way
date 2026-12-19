import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {Race,order as compareOrder} from "../prix/race";
import {Grid} from "../net/race";
import {replay,catchUp,type CatchUp} from "../net/game";
import {InputWindow} from "../net/input-window";
import {interval,lead,reportTicks,version,rules,type Keys,type Member,type Plan,type AwayReason} from "../net/protocol";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

const profiles={wifi:[20,5,0],home:[40,15,.005],lte:[60,20,.01],poor:[120,60,.03],cross:[180,20,.005]} as const;
type Profile=keyof typeof profiles|"mixed";
type Incident="none"|"phone"|"switch"|"drop";
type Mode="wan"|"phone"|"threshold";
const names:Profile[]=["wifi","home","lte","poor","cross","mixed"];
const members:Member[]=Array.from({length:8},(_,seat)=>({id:seat+1,seat,engine:"V8",signature:signature()}));
const threshold=Number(process.env.WAN2_SILENCE??1500);
const strict=process.env.WAN2_STRICT==="1";
assert([2,3,4].includes(lead));assert([1000,1500,2500,4000].includes(threshold));
const sentAtZero=-1000;
const q=(a:number[])=>{a.sort((x,y)=>x-y);return a.length?[a[Math.ceil(a.length*.5)-1],a[Math.ceil(a.length*.95)-1]].map(x=>Math.round(x*1e6)/1e6):[]};
function draw(seed:number,seat:number,seq:number,channel:number){
 let x=(seed^Math.imul(seat+1,0x9e3779b1)^Math.imul(seq+2,0x85ebca77)^Math.imul(channel+1,0xc2b2ae3d))>>>0;
 x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
const profileOf=(p:Profile,seat:number)=>p==="mixed"?(seat<4?"home":seat<7?"lte":"poor"):p;
const choose=(grid:Grid,seat:number):Keys=>{const key=Race.prototype.bot.call(grid,grid.runners[seat]);return [key,key&15,key&15]};
type Config={seed:number,p:Profile,incident:Incident,clean?:boolean};
type E={seat:number,t:number,epoch?:number}&(
 {kind:"start",seq:number,at:number,catch?:CatchUp}|{kind:"frame"|"hash",seq:number}|
 {kind:"input",seq:number,keys:Keys,sent:number}|{kind:"leave",reason:AwayReason}|
 {kind:"life"|"restore"|"rejoin"|"resume"});
export function trial(c:Config){
 const plan:Plan={seed:c.seed,seats:members.map(m=>m.seat),version,rules,limit:36000};
 const room=new Lockstep(plan,members,members);
 const grid=room.race;
 assert(grid instanceof Grid);
 const token=members.map(m=>room.seats.issue(m)!);
 const fingerprint=room.race.fingerprint.bind(room.race);
 // Bulk measures native Seats, timing, Grid moves, recorded inputs and final
 // state, not mixed-engine disagreement. Strict controls use real hashes
 // independently on eight clients and run complete native tape replay.
 if(!strict)room.race.fingerprint=()=> "0".repeat(64);
 const copies=strict?members.map(()=>new Grid(plan)):[];
 const diagnostics=members.map(()=>({epoch:0,connected:true,available:true,opened:false,first:0,next:0,
  up:-Infinity,down:-Infinity,pending:new Map<number,number>(),hashes:[] as string[],
  lag:[] as number[],idles:0,accepted:0,late:0,lost:0}));
 const timing=members.map(()=>new InputWindow());
 const bot:Keys[][]=[members.map(m=>choose(grid,m.seat))];
 // Reconnect skips sends. Keep a lane's latent erasure chain keyed by sequence,
 // so the next command sees the same network realization as its paired arm.
 const poor=members.map(m=>{
  if(profileOf(c.p,m.seat)!=="poor")return;
  let bad=false;const a=new Uint8Array(12000);
  for(let seq=0;seq<a.length;seq++){
   const u=draw(c.seed,m.seat,seq,5),v=draw(c.seed,m.seat,seq,6);
   bad=bad?v>=.25:u<.03*.25/.97;a[seq]=Number(bad);
  }
  return a;
 });
 let latest={snapshot:room.race.snapshot(),seq:0};
 const events:E[]=[];
 const put=(e:E)=>{events.push(e);events.sort((a,b)=>b.t-a.t)};
 let resumeIn=0,returns=0,refused=0,hashIn=0,inputIn=0,leaveIn=0,catchFrames=0,catchBytes=0,
    accepted=0,late=0,blindControl=false,seenTransfers=0,controlledTicks=0;
 const seat=Math.floor(draw(c.seed,0,0,9)*8),at=30000+Math.floor(draw(c.seed,seat,0,10)*3400)*50;
 const dur=c.incident==="phone"?5000+Math.round(draw(c.seed,seat,0,11)*25000):c.incident==="switch"?3000+Math.round(draw(c.seed,seat,0,11)*5000):0;
 const rtt=(s:number,n:number,way:number)=>{
  const [r,j]=profiles[profileOf(c.p,s)];
  return c.clean?0:(r+j*(2*draw(c.seed,s,n,way)-1))/2;
 };
 const down=(s:number,n:number,t:number,way=1)=>{
  const z=diagnostics[s],due=Math.max(t+rtt(s,n,way),z.down+.000001);z.down=due;return due;
 };
 const up=(s:number,n:number,t:number,way:number)=>{
  const z=diagnostics[s],due=Math.max(t+rtt(s,n,way),z.up+.000001);z.up=due;return due;
 };
 function requestResume(s:number,t:number){
  const z=diagnostics[s];if(!z.available||z.connected)return;
  put({kind:"rejoin",seat:s,t,epoch:z.epoch});
 }
 function send(s:number,seq:number,view:number,t:number){
  const z=diagnostics[s];if(seq<z.first||seq>=12000||room.ended)return;
  const keys=bot[view][s];assert(keys);if(strict)assert.deepEqual(choose(copies[s],s),keys);
  const p=profileOf(c.p,s),lose=p==="poor"?!!poor[s]![seq]:draw(c.seed,s,seq,5)<profiles[p][2];
  if(!c.clean&&lose){z.lost++;return}
  put({kind:"input",seat:s,seq,keys,sent:t,t:up(s,seq,t,2),epoch:z.epoch});
 }
 function transfer(t:number){
  while(seenTransfers<room.tape.transfers.length){
   const tr=room.tape.transfers[seenTransfers++];
   if(tr.rule==="takeover"){
    const z=diagnostics[tr.seat],wasConnected=z.connected;
    z.epoch++;z.connected=false;z.opened=false;z.pending.clear();
    // Worker closes a silent client's socket, then the browser waits 150ms on
    // its first onclose reconnect if available; no security scenario modeled.
    if(wasConnected&&z.available&&tr.reason!=="repair")
     requestResume(tr.seat,t+rtt(tr.seat,room.seq,7)+150);
   }
  }
 }
 for(const {seat:s} of members)put({kind:"start",seat:s,t:down(s,-1,sentAtZero),seq:0,at:0,epoch:0});
 if(c.incident!=="none")put({kind:"life",seat,t:at});
 function event(e:E){
  const s=e.seat,t=e.t,z=diagnostics[s],m=members[s];
  if(e.epoch!==undefined&&e.epoch!==z.epoch)return;
  switch(e.kind){
   case "life":{
    z.available=false;z.opened=false;
    if(c.incident==="phone"||c.incident==="drop")put({kind:"leave",seat:s,t:t+rtt(s,room.seq,2),reason:c.incident==="phone"?"hidden":"close",epoch:z.epoch});
    if(c.incident!=="drop")put({kind:"restore",seat:s,t:t+dur});
    break;
   }
   case "restore":
    z.available=true;
    // During a radio switch, application delivery stopped; the reconnect
    // replaces the stale connection even if the referee hasn't timed it out.
    z.connected=false;z.opened=false;z.epoch++;
    requestResume(s,t);break;
   case "leave":
    if(e.reason==="hidden")leaveIn++;
    room.away(m,e.reason);transfer(t);break;
   case "rejoin":
    if(!z.available||z.connected)break;
    z.up=z.down=-Infinity;
    // TCP/TLS establishment excluded; model identify downlink and token answer uplink.
    put({kind:"resume",seat:s,t:t+rtt(s,room.seq,8)+rtt(s,room.seq,9),epoch:z.epoch});break;
   case "resume":{
    if(!z.available||z.connected)break;
    resumeIn++;
    const b=room.resume(m.id,s,token[s],m.signature);
    if(!b){refused++;break}
    assert.equal(b.member,m);returns++;z.connected=true;
    const data={snapshot:latest.snapshot,frames:room.tape.frames.slice(latest.seq),hash:room.tape.hashes.at(-1)};
    catchFrames+=data.frames.length;catchBytes+=Buffer.byteLength(JSON.stringify(data));
    put({kind:"start",seat:s,t:down(s,room.seq,t,10),epoch:z.epoch,seq:room.seq,at:b.at,catch:data});
    break;
   }
   case "start":{
    if(!z.connected||!z.available)break;
    z.first=e.at;z.opened=true;timing[s]=new InputWindow();
    if(strict&&e.catch){
     const {matched,suffix}=catchUp(copies[s],e.catch);assert(matched);
     z.hashes.length=e.seq*3-suffix.length;z.hashes.push(...suffix);
    }
    for(z.next=e.at;z.next<e.seq+lead;z.next++)send(s,z.next,e.seq,t);
    break;
   }
   case "frame":{
    if(!z.connected||!z.opened||!z.available)break;
    const target=timing[s].target(room.tape.frames[e.seq],s);
    while(z.next<=target)send(s,z.next++,e.seq,t);
    const f=room.tape.frames[e.seq],start=e.seq*3,end=start+3;
    if(strict){
     const h=copies[s].play(f);assert.deepEqual(h,room.tape.hashes.slice(start,end));
     z.hashes.push(...h);
    }
    if(end>z.first*3&&end%reportTicks===0)
     put({kind:"hash",seat:s,t:up(s,e.seq,t,3),epoch:z.epoch,seq:end});
    break;
   }
   case "input":{
    if(!z.connected||!z.available)break;
    inputIn++;
    if(room.input(m,e.seq,e.keys)){z.pending.set(e.seq,e.sent);z.accepted++;accepted++}
    else if(e.seq<room.seq){late++;z.late++}
    break;
   }
   case "hash":{
    if(!z.connected||!z.available)break;
    hashIn++;
    const h=(strict?z.hashes:room.tape.hashes).slice(e.seq-reportTicks,e.seq);
    room.report(m,e.seq,h);transfer(t);break;
   }
  }
 }
 for(;!room.draining&&!room.ended;){
  const seq=room.seq,deadline=seq*interval;
  while(events.length&&!room.ended&&events.at(-1)!.t<deadline)event(events.pop()!);
  if(room.ended)break;
  const f=room.advance();assert.equal(f?.seq,seq);
  // Worker publishes the frame first, then detaches an away socket. It can't
  // own any later inputs on that socket, even if this last frame arrives.
  for(const m of members){
   const z=diagnostics[m.seat],t=z.pending.get(seq);z.pending.delete(seq);
   const idle=(f!.idle&(1<<m.seat))!==0;
   if(idle)z.idles++;
   if(t!==undefined&&!idle&&!room.seats.isAway(m)&&t>=0)z.lag.push(deadline-t);
   if(z.connected)put({kind:"frame",seat:m.seat,t:down(m.seat,seq,deadline),epoch:z.epoch,seq});
  }
  transfer(deadline);
  bot.push(members.map(m=>choose(grid,m.seat)));
  if(room.seq%20===0)latest={snapshot:room.race.snapshot(),seq:room.seq};
 }
 const endAt=(room.seq-1)*interval;
 while(events.length&&!room.ended&&events.at(-1)!.t<=endAt+2500)event(events.pop()!);
 if(!room.ended)room.drainTimeout();
 const t=room.tape,finish=grid.runners.slice().sort(compareOrder).map(r=>[r.i,r.finish,r.gate]);
 controlledTicks=Object.values(t.awayTicks??{}).reduce((x,y)=>x+y,0);
 blindControl=controlledTicks===t.frames.length*3*8;
 if(c.clean&&c.incident==="none"){assert.equal(t.reason,"finish");assert.equal(t.assisted,false)}
 if(strict){assert.equal(replay(t).fingerprint(),fingerprint());assert(token.every(x=>!JSON.stringify(t).includes(x)))}
 return {seed:c.seed,p:c.p,lead,threshold,strict,incident:c.incident,clean:!!c.clean,seat:c.incident==="none"?null:seat,
  start:c.incident==="none"?null:at,tSpan:dur,reason:t.reason,frames:t.frames.length,finished:finish.filter(r=>r[1]>0&&r[2]===grid.fit.gates.length).length,
  order:finish.map(r=>r[0]),finish,assisted:t.assisted,away:membAway(t.awayTicks),transfers:t.transfers.length,
  transitionReasons:Object.fromEntries(["silent","close","hidden","repair"].map(reason=>[reason,t.transfers.filter(x=>x.rule==="takeover"&&x.reason===reason).length])),
  allBot:t.awayTicks?members.every(m=>t.awayTicks![m.seat]>0)&&controlledTicks/t.frames.length/3/8>.95:false,
  blindControl,latency:q(diagnostics.flatMap(z=>z.lag)),late,accepted,idle:diagnostics.reduce((a,z)=>a+z.idles,0),
  inputs:inputIn,reports:hashIn,resumes:resumeIn,returns,refused,catchFrames,catchBytes,
  appIn:9+inputIn+hashIn+resumeIn+leaveIn,final:fingerprint(),tape:createHash("sha256").update(JSON.stringify(t.frames)).digest("hex")};
}
const membAway=(away:Record<number,number>|undefined)=>members.map(m=>away?.[m.seat]??0);
const [mode="wan",offset="0",count="1",selector]=process.argv.slice(2);
assert(["wan","phone","threshold"].includes(mode));
const requested=selector?selector.split(",") as Profile[]:mode==="wan"?names:["poor","mixed"];
for(let row=Number(offset);row<Number(offset)+Number(count);row++){
 const seed=5308+row;
 if(mode!=="threshold"||threshold===1500)console.log(JSON.stringify(trial({seed,p:"mixed",incident:"none",clean:true})));
 for(const p of requested){
  assert(names.includes(p));
  const cases:Incident[]=mode==="wan"?["none"]:mode==="phone"?["none","phone","switch","drop"]:["none","switch"];
  for(const incident of cases)
   console.log(JSON.stringify(trial({seed,p,incident})));
 }
}
