import assert from "node:assert/strict";
import {createGame,replay} from "../net/game";
import {assistance,roomPlan,type Member,type Keys,type Plan,type Tape} from "../net/protocol";
import {Grid} from "../net/race";
import {Rolling,rollingLimit} from "../net/rolling";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";
import {Match} from "../royale/match";
import {Driven} from "../royale/driven";
import {Heat} from "../works-xl/track";
import {Contraction} from "../works-xl/contraction";
import {digest} from "../spine/history";
import {Race} from "../prix/race";
import {survey} from "../prix/course";

const clone=<T>(a:T):T=>JSON.parse(JSON.stringify(a));
const cases=["gp-v1","gp-v2","gp-v3","gp-toys","rolling-v1","rolling-v2","rolling-toys","classic","driven","xl-heat","xl-royale"] as const;
const allCases=[...cases,"xl-heat-watch","solo-works-off","solo-works-on","solo-bell-off","solo-bell-on"] as const;
type Case=typeof allCases[number];
const patterns=["zero","bursts","orders","away"] as const;
type Pattern=typeof patterns[number];
const gpOrders=[4,8,16,64,128,256],rollingOrders=[4,8,16,32];
const seats=Array.from({length:8},(_,i)=>i);
const member=(seat:number):Member=>({seat,id:seat+1,engine:"V8",signature:signature()});
function random(seed:number,x:number){
 let i=(seed^Math.imul(x+1,0x9e3779b1))>>>0;
 i=Math.imul(i^(i>>>16),0x85ebca6b)>>>0;
 return (i^(i>>>13))>>>0;
}
function finite(n:unknown,label:string,path:string[]=[]):number{
 if(typeof n==="number"&&!Number.isFinite(n)){
  // The existing unbanked Royale receipt uses this one sentinel.
  if(n===Infinity&&path.length===3&&path[0]==="crews"&&path[2]==="last")return 1;
  throw Error("nonfinite "+label+" "+path.join(".")+" "+String(n));
 }
 if(!n||typeof n!=="object")return 0;
 return Object.entries(n).reduce((sum,[key,value])=>sum+finite(value,label,[...path,key]),0);
}
function matchState(m:Match){return {t:m.t,wave:m.wave,active:m.active,winner:m.winner,crews:m.crews}}
function probe(m:Grid|Rolling){
 if(m instanceof Rolling)return finite(matchState(m.match),"rolling");
 return finite({tick:m.tick,runners:m.runners.map(r=>({speed:r.speed,mm:r.mm,gate:r.gate,route:r.route,pace:r.pace,finish:r.finish,held:r.held,penalty:r.penalty,verified:r.verified,
  pose:r.c.pose})),signals:m.signals},"gp");
}
function key(seed:number,frame:number,seat:number,n:number,rolling:boolean,pattern:Pattern):number {
 if(pattern==="zero")return 0;
 const orders=rolling?rollingOrders:gpOrders;
 if(pattern==="orders"&&frame===12&&n===0)return 1|orders.reduce((m,k)=>m|k,0);
 const noise=random(seed,frame*24+seat*3+n);
 return ((pattern==="bursts"&&frame%31>=18)?(noise%9===0?2:0):1)|((noise%23===0&&n===0)?orders[noise%orders.length]:0);
}
function plan(kind:Case,seed:number):Plan{
 const rolling=kind.startsWith("rolling"),p={seed,seats:seats.slice(),limit:rolling?rollingLimit:36000};
 if(kind==="gp-v1")return {...p,version:"row-gp/1"};
 const bots=kind==="gp-v2"||kind==="rolling-v1"?undefined:"fast";
 return roomPlan(rolling,p,bots,kind.endsWith("toys")?(rolling?"toybox-2":"toybox-1"):undefined);
}
function runRoom(kind:Case,seed:number,pattern:Pattern,window?:number,late=false){
 const mark=(stage:string,seq:number)=>{if(process.env.ROW_SOAK_PROGRESS==="1"&&seq%100===0)
  console.error(JSON.stringify({kind,seed,pattern,stage,seq}));};
 const p=plan(kind,seed),roster=seats.map(member),room=new Lockstep(p,roster,roster);
 const rolling=kind.startsWith("rolling"),supportsAway=p.version!=="row-gp/1";
 const tokens=roster.map(m=>room.seats.issue(m)!);
 const away=pattern==="away"&&supportsAway,returnAt=70;
 const snapAt=window?19+random(seed,19)%44:late?1000+random(seed,19)%1000:37+random(seed,19)%67;
 let saved:ReturnType<typeof room.race.snapshot>|undefined,numericSentinelSamples=0,ordersAccepted=0;
 while(!room.ended&&(window===undefined||room.seq*3<window)){
  const seq=room.seq;
  mark("live-before",seq);
  if(seq===snapAt)saved=clone(room.race.snapshot());
  if(away&&seq===27)for(const m of roster)room.away(m,"close");
  if(away&&seq===returnAt-2)for(const [i,m] of roster.entries())
   assert.equal(room.resume(m.id,m.seat,tokens[i],m.signature)?.at,returnAt);
  if(!away||seq<27||seq>=returnAt)for(const m of roster){
   const input=[0,1,2].map(n=>key(seed,seq,m.seat,n,rolling,pattern)) as Keys;
   assert(room.input(m,seq,input),p.version+" seat input "+m.seat+" seq "+seq);
   if(pattern==="orders"&&seq===12)ordersAccepted++;
  }
  assert(room.advance(),p.version+" tick advances at "+seq);
  if(seq%60===0)numericSentinelSamples+=probe(room.race as Grid|Rolling);
  const end=room.seq*3;
  if(end%60===0)for(const m of roster)
   if(room.seats.owes(m,end))assert(room.report(m,end,room.tape.hashes.slice(-60)),p.version+" report "+end);
  assert(room.seq<=p.limit/3,"declared room horizon exceeded");
 }
 if(window===undefined){
  assert.equal(room.tape.reason,"finish");
  assert(room.race.done||room.race.tick===p.limit,"native terminal or explicit limit required");
 } else assert.equal(room.seq*3,window,"bounded sample reached its declared window");
 if(pattern==="orders")assert.equal(ordersAccepted,8);
 if(away){
  const expected=roster.flatMap(m=>[
   {id:m.id,seat:m.seat,rule:"takeover",tick:82,reason:"close"},
   {id:m.id,seat:m.seat,rule:"handback",tick:211},
  ]);
  const by=(a:{tick:number;seat:number},b:{tick:number;seat:number})=>a.tick-b.tick||a.seat-b.seat;
  assert.deepEqual(room.tape.transfers.slice().sort(by),expected.sort(by));
  const awayTicks=room.tape.awayTicks??assistance(p.seats,room.tape.transfers,room.seq*3).awayTicks;
  assert(roster.every(m=>awayTicks[m.seat]===129),"all eight seats were away for 129 ticks");
 }
 const tape:Tape=clone(room.tape),live=room.race.fingerprint(),serialized=replay(tape);
 mark("json-after",0);
 assert.equal(serialized.tick,room.race.tick);
 assert.equal(serialized.fingerprint(),live);
 assert(saved,"seeded snapshot was reached");
 const continued=createGame(tape.plan);continued.restore(saved);
 const snapFrame=saved.tick/3;
 assert(Number.isInteger(snapFrame));
 for(let i=snapFrame;i<tape.frames.length;i++){
  mark("snapshot-before",i);
  assert.deepEqual(continued.play(clone(tape.frames[i])),tape.hashes.slice(i*3,i*3+3),"restore suffix tick "+(3*i+1));
 }
 assert.equal(continued.fingerprint(),live);
 return {kind,version:p.version,plan:p,seed,pattern,ticks:room.race.tick,snapshotTick:saved.tick,
  replayTicks:tape.hashes.length,suffixTicks:tape.hashes.length-saved.tick,transfers:tape.transfers?.length,ordersAccepted,
  numericSentinelSamples,finish:window?"bounded sample":room.race.done?"native":"plan limit",receipt:live};
}
function runSolo(kind:Case,seed:number,pattern:Pattern){
 if(kind.startsWith("solo-")){
  const bell=kind.includes("-bell-"),items=kind.endsWith("-on"),course=survey(bell);
  const make=()=>new Race({seed,round:1,pick:"flatbed",human:false,bell,items,bots:"fast"},course,"","last-gate");
  const a=make(),trace:string[]=[],inputs:number[]=[];
  for(let i=0;!a.done&&i<36000;i++){
   // All eight drivers use the native bots; keyboard stream is explicitly idle.
   inputs.push(0);a.step(0);a.sync();
   if(i%60===0)finite(a.runners.map(r=>({pose:r.c.pose,speed:r.speed,mm:r.mm,gate:r.gate})),kind);
   trace.push(a.fingerprint());
  }
  const b=make();
  for(const [i,k] of clone(inputs).entries()){b.step(k);b.sync();assert.equal(b.fingerprint(),trace[i],"solo GP replay at "+(i+1))}
  assert.equal(b.done,a.done);assert.deepEqual(b.events,a.events);
  return {kind,seed,pattern:"native bots, idle keyboard",ticks:inputs.length,replayTicks:inputs.length,
   finish:a.done?"native":"harness cap",receipt:a.fingerprint(),finishers:a.runners.filter(r=>r.finish>0).length};
 }
 if(kind==="classic"||kind==="driven"){
  const inputSeat=pattern==="orders"?seats:[seed%8],m=kind==="classic"?new Match(seed,inputSeat.slice()):new Driven(seed,inputSeat.slice());
  const trace:string[]=[];let ticks=0;
  const produce=(i:number)=>inputSeat.map(s=>[key(seed,i,s,0,true,pattern),(random(seed,i*8+s)%5)] as const);
  function step(match:Match,inputs:ReadonlyArray<readonly[number,number]>){
   if(match instanceof Driven){for(const [j,[k]] of inputs.entries())for(const o of rollingOrders)if(k&o)match.order(inputSeat[j],o);
    match.tick(inputs.map(([k])=>k&3));
   }else{for(const [j,[k,order]] of inputs.entries())if(k&60)match.choose(inputSeat[j],order);match.step();}
  }
  const inputs=[];
  for(;!m.finished&&ticks<20000;ticks++){
   const row=produce(ticks);inputs.push(row);step(m,row);
   if(ticks%60===0)finite(matchState(m),kind);
   trace.push(m.hash());
  }
  assert(m.finished,kind+" did not finish");
  const b=kind==="classic"?new Match(seed,inputSeat.slice()):new Driven(seed,inputSeat.slice());
  for(const [i,row] of clone(inputs).entries()){step(b,row);assert.equal(b.hash(),trace[i],"JSON replay at "+(i+1))}
  assert(b.finished);
  return {kind,seed,pattern,ticks,replayTicks:ticks,finish:"native",receipt:trace.at(-1)};
 }
 const make=()=>kind.startsWith("xl-heat")?new Heat(seed%3,(seed>>>4)%8,{d17Trench:"off"},kind==="xl-heat-watch"):
  new Contraction({d17Trench:"off"},false,"walker",{seed});
 const state=(m:ReturnType<typeof make>)=>m instanceof Heat?{tick:m.tick,drivers:m.drivers,events:m.events.length,event:m.events.at(-1)??null}:
  {tick:m.tick,crew:m.crews.map(c=>({s:c.s,score:c.score,out:c.out,board:c.board,claim:c.claim,pos:m.pos(c)})),
   wave:m.wave,active:m.active,winner:m.winner,events:m.events.length,event:m.events.at(-1)??null};
 const a=make(),trace:string[]=[],inputs:number[]=[];
 while(!a.done&&a.tick<36000&&inputs.length<36000){
  const k=key(seed,inputs.length,0,0,true,pattern)&15;inputs.push(k);a.step(k);
  const p=state(a);if(inputs.length%60===0)finite(p,kind);trace.push(digest(p));
 }
 const b=make();
 for(const [i,key] of clone(inputs).entries()){b.step(key);assert.equal(digest(state(b)),trace[i],"XL JSON check projection at "+(i+1))}
 assert.equal(b.done,a.done);assert.deepEqual(b.events,a.events);
 return {kind,seed,pattern,ticks:inputs.length,replayTicks:inputs.length,finish:a.done?"native":"harness cap",
  ...(!a.done?{terminationFinding:"native terminal condition not met by tick 36000",
   lead:a instanceof Heat?{progress:a.drivers[0].s,finishTick:a.drivers[0].finish}:null}:{}),
  receipt:trace.at(-1),receiptKind:"check-only projection"};
}
function main(){
 const [k="all",start="8000",count="1",pattern="cycle",snapshot="early"]=process.argv.slice(2);
 const selected=(k==="all"||k==="sweep"?cases:k.split(",")) as Case[];
 assert(selected.length&&selected.every(x=>allCases.includes(x)));
 assert(/^[0-9]+$/.test(start)&&/^[0-9]+$/.test(count)&&+start>=8000&&+count>0&&+start+ +count<=10000);
 assert(pattern==="cycle"||patterns.includes(pattern as Pattern));
 assert(snapshot==="early"||snapshot==="late");
 for(let seed=+start;seed<+start+ +count;seed++)for(const kind of k==="sweep"?[cases[(seed-8000)%7]]:selected){
  const p=pattern==="cycle"?patterns[(seed-8000)%patterns.length]:pattern as Pattern;
  try{
   const r=kind.startsWith("gp-")||kind.startsWith("rolling-")?runRoom(kind,seed,p,k==="sweep"?240:undefined,snapshot==="late"):runSolo(kind,seed,p);
   console.log(JSON.stringify(r));
  }catch(error){
   const e=error as Error;
   console.log(JSON.stringify({kind,seed,pattern:p,failure:e.message}));
   process.exitCode=1;
  }
 }
}
main();
