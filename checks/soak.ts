import assert from "node:assert/strict";
import {readFileSync,appendFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {Key,Race} from "../prix/race";
import {survey,type Survey} from "../prix/course";
import {Grid} from "../net/race";
import {rules,version,type Frame,type Plan,type Keys} from "../net/protocol";
import {Match} from "../royale/match";
import {Driven,Input} from "../royale/driven";
import {Heat,Key as XKey} from "../works-xl/track";
import {Contraction} from "../works-xl/contraction";
import {digest} from "../spine/history";

export const modes=["gp-works-off","gp-works-on","gp-bell-off","gp-bell-on","grid-v1","grid-v2","classic","driven","xl-heat","xl-royale"] as const;
type Mode=typeof modes[number];
type Spec={mode:Mode,seed:number,inputs:number[]|Frame[],at:number,bit:number,seat:number,snapshot?:number};
type Run={hashes:string[],snap?:ReturnType<Grid["snapshot"]>,finished:boolean};
const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const grids=new Map<boolean,Survey>();
function fit(bell:boolean){let f=grids.get(bell);if(!f){f=survey(bell);grids.set(bell,f)}return f}
function rnd(seed:number,tag:number){let x=(seed^Math.imul(tag+1,0x9e3779b1))>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0}
const drive=(r:number)=>r%100<85?1:r%100<94?2:0;
const GRID=1800;
function spec(mode:Mode,seed:number):Spec{
 const rg=(i:number)=>rnd(seed,i);
 if(mode.startsWith("grid-")){
  const snapshot=1+rg(900)%10,seat=rg(901)%8;
  const inputs:Frame[]=Array.from({length:snapshot+200},(_,seq)=>({
   seq,idle:0,keys:Array.from({length:8},(_,s)=>{
    const k=rg(seq*31+s);
    const held=drive(k)|((k>>>8)%7===0?((k>>>12)&1?4:8):0);
    return [held|((k>>>16)%7===0?1<<(4+((k>>>24)%4===0?0:2+(k%3))):0),held,held] as Keys;
   })
  }));
  // Toggle one valid control bit in exactly one tick of one seat.
  return {mode,seed,snapshot,seat,inputs,at:rg(902)%(inputs.length*3-40),bit:[1,2,4,8,16,64,128,256][rg(903)%8]};
 }
 const gp=mode.startsWith("gp-"),n=gp?192:mode==="classic"?350:mode==="driven"?192:mode==="xl-heat"?384:384,seat=seed%8;
 const inputs=Array.from({length:n},(_,i)=>{
  const k=rg(i),hold=drive(rg(Math.floor(i/8)+n));
  if(gp)return hold|((k>>>8)%12===0?1<<[2,3,4,6,7,8,9,10,11,12,13,14][(k>>>16)%12]:0)
    |(mode.endsWith("-on")&&(k>>>12)%17===0?1<<(15+(k>>>24)%3):0);
  if(mode==="classic")return k%5===0?1<<((k>>>16)%5):0;
  if(mode==="driven")return hold|((k>>>12)%11===0?1<<(2+(k>>>24)%4):0);
  return hold|((k>>>8)%11===0?1<<(2+(k>>>24)%4):0);
 });
 const bits=gp?[1,2,4,8,16,64,128,256,512,1024,2048,4096,8192,16384,...(mode.endsWith("-on")?[32768,65536,131072]:[])]:mode==="classic"?[1,2,4,8,16]:[1,2,4,8,16,32];
 return {mode,seed,seat,inputs,at:(mode==="xl-heat"?165:0)+rg(900)%(n-64-(mode==="xl-heat"?165:0)),bit:bits[rg(901)%bits.length]};
}
function nums(label:string,...xs:number[]){for(const x of xs)if(!Number.isFinite(x))throw Error("Nonfinite "+label+": "+x)}
function raceState(r:Race){
 nums("race clock",r.tick,r.nextEntry);
 for(const s of r.signals)nums("race signal",s.due,s.until,s.ready,s.by);
 for(const q of r.runners)nums("rig",q.speed,q.mm,q.gate,q.route,q.pace,q.finish,q.held,q.penalty,q.verified,q.c.pose.x,q.c.pose.y,q.c.pose.h);
}
function royaleState(m:Match){
 nums("Royale clock",m.t,m.wave,m.active,m.winner);
 for(const c of m.crews){
  nums("Royale crew",c.score,c.total,c.arrive,c.box,c.out,c.release,c.estimate,c.entry);
  // Positive Infinity in last is the repo's explicit “no receipt yet” sentinel, not an integrated position.
  if(c.last!==Infinity)nums("Royale last receipt",c.last);
  if(c.trip)nums("Royale trip",c.trip.start,c.trip.end,c.trip.progress??0);
  if(c.job)nums("Royale job",c.job.end);
 }
}
function run(s:Spec,flip=false,from?:ReturnType<Grid["snapshot"]>,limit?:number):Run{
 const out:string[]=[],mode=s.mode;
 if(mode.startsWith("grid-")){
  const frames=s.inputs as Frame[],plan:Plan=mode==="grid-v2"?{version,rules,seed:s.seed,seats:[0,1,2,3,4,5,6,7],limit:GRID}:{version:"row-gp/1",seed:s.seed,seats:[0,1,2,3,4,5,6,7],limit:GRID};
  const r=new Grid(plan,fit(false));let snap:ReturnType<Grid["snapshot"]>|undefined;
  if(from)r.restore(from);
  for(let i=r.tick/3;i<frames.length&&out.length<(limit??Infinity)&&!r.done;i++){
   const f=flip&&i===Math.floor(s.at/3)?copy(frames[i]):frames[i];
   if(f!==frames[i])f.keys[s.seat][s.at%3]^=s.bit;
   out.push(...r.play(f));raceState(r);
   if(i+1===s.snapshot)snap=r.snapshot();
  }
  return {hashes:out,snap,finished:r.done};
 }
 const seed=s.seed,inputs=s.inputs as number[],take=(i:number)=>inputs[i]^(flip&&i===s.at?s.bit:0), seat=s.seat;
 if(mode.startsWith("gp-")){
  const bell=mode.includes("bell");
  const r=new Race({seed,bell,items:mode.endsWith("-on"),human:true,pick:["flatbed","tender","broom","reach","telehandler"][seed%5],round:1},fit(bell),"","last-gate");
  for(let i=0;i<inputs.length&&out.length<(limit??Infinity)&&!r.done;i++){r.step(take(i));r.sync();raceState(r);out.push(r.fingerprint())}
  return {hashes:out,finished:r.done};
 }
 if(mode==="classic"||mode==="driven"){
  const m=mode==="classic"?new Match(seed,[seat]):new Driven(seed,[seat]);
  for(let i=0;i<inputs.length&&out.length<(limit??Infinity)&&!m.finished;i++){
   const k=take(i);
   if(m instanceof Driven){
    for(const n of [Input.Left,Input.Right,Input.Cab,Input.Safe])if(k&n)m.order(seat,n);
    m.tick([k&3]);nums("Driven frame",m.frame,...m.throttle);
   }else{
    for(let n=0;n<5;n++)if(k&1<<n)m.choose(seat,n);
    m.step();
   }
   royaleState(m);out.push(m.hash());
  }
  return {hashes:out,finished:m.finished};
 }
 const x=mode==="xl-heat"?new Heat(seed%3,(seed>>>4)%8,{d17Trench:"off"},false):new Contraction({d17Trench:"off"},false,"walker",{seed});
 for(let i=0;i<inputs.length&&out.length<(limit??Infinity)&&!x.done;i++){
  x.step(take(i));nums("XL clock",x.tick);
  // XL has no production per-tick state hash. Measure a labelled check-only
  // state projection rather than overwrite or reinterpret its archive contract.
  if(x instanceof Heat){
   for(const d of x.drivers)nums("XL Heat",d.s,d.v,d.side,d.finish,d.index);
   out.push(digest([x.tick,x.drivers,x.events.length,x.events.at(-1)??null]));
  }else{
   for(const c of x.crews){const p=x.pos(c);nums("XL Contraction",p.x,p.y,c.s,c.score,c.out,c.board,c.claim)}
   out.push(digest([x.tick,x.wave,x.active,x.winner,x.crews,x.events.length,x.events.at(-1)??null]));
  }
 }
 return {hashes:out,finished:x.done};
}
function same(a:string[],b:string[],offset=0){
 const n=Math.min(a.length,b.length);for(let i=0;i<n;i++)if(a[i]!==b[i])return offset+i+1;
 return a.length===b.length?0:offset+n+1;
}
function reduce(s:Spec,tick:number){
 const x=copy(s);
 x.inputs=x.inputs.slice(0,s.mode.startsWith("grid-")?Math.ceil(tick/3):tick);
 return x;
}
function test(s:Spec){
 const a=run(s),b=run(s),json=run(copy(s));
 const repeat=same(a.hashes,b.hashes),round=same(a.hashes,json.hashes);
 const bad=repeat||round;
 if(bad)throw Object.assign(new Error(repeat?"Repeat differs":"JSON round trip differs"),{tick:bad,spec:reduce(s,bad)});
 let restored=0;
 if(s.snapshot){
  assert(a.snap);
  const after=run(s,false,copy(a.snap)),expected=a.hashes.slice(s.snapshot*3);
  assert.equal(expected.length,600,"uninterrupted snapshot suffix");
  restored=after.hashes.length;
  const tick=same(expected,after.hashes,s.snapshot*3);
  if(tick)throw Object.assign(new Error("Snapshot replay differs"),{tick,spec:reduce(s,tick)});
 }
 const until=s.mode.startsWith("grid-")?Math.ceil((s.at+41)/3)*3:s.at+41;
 const dif=run(s,true,undefined,until),sensitivity=same(a.hashes.slice(0,dif.hashes.length),dif.hashes);
 if(sensitivity&&sensitivity<=s.at)throw Object.assign(new Error("Diff precedes changed input"),{tick:sensitivity,spec:reduce(s,sensitivity)});
 return {mode:s.mode,seed:s.seed,ticks:a.hashes.length,finished:a.finished,snapshotTicks:restored,at:s.at,bit:s.bit,sensitivity:sensitivity||null,
  trace:createHash("sha256").update(a.hashes.join("")).digest("hex")};
}
function main(){
 if(process.argv[2]==="repro"){
  const s:Spec=JSON.parse(readFileSync(process.argv[3],"utf8")),a=run(s),b=run(s),json=run(copy(s)),
   restored=s.snapshot&&a.snap?run(s,false,copy(a.snap)):undefined;
  console.log(JSON.stringify({mode:s.mode,seed:s.seed,repeat:same(a.hashes,b.hashes),round:same(a.hashes,json.hashes),snapshot:restored?same(a.hashes.slice(s.snapshot!*3),restored.hashes,s.snapshot!*3):null}));
  return;
 }
 const [mode="all",start="3600",count="2000",ledger="checks/out/soak.jsonl",stride="1"]=process.argv.slice(2);
 assert(mode==="all"||(modes as readonly string[]).includes(mode),"unknown mode");
 assert([start,count,stride].every(x=>/^\d+$/.test(x))&&+count>0&&+stride>0);
 const done=new Set<string>();
 try{for(const line of readFileSync(ledger,"utf8").trim().split("\n")){
  if(!line)continue;
  const r=JSON.parse(line);const id=r.mode+":"+r.seed;assert(!done.has(id),"duplicate sealed row "+id);done.add(id);
 }}catch(e:any){if(e.code!=="ENOENT")throw e}
 const selected=mode==="all"?modes:[mode as Mode];
 for(let seed=+start;seed<+start+ +count;seed+=+stride)for(const m of selected){
  if(done.has(m+":"+seed))continue;
  const s=spec(m,seed);
  try{appendFileSync(ledger,JSON.stringify(test(s))+"\n")}catch(e:any){
   appendFileSync(ledger,JSON.stringify({mode:m,seed,failure:e.message,tick:e.tick??null,repro:e.spec??s})+"\n");
  }
 }
}
main();
