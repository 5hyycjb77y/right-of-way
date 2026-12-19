import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {PerformanceObserver,performance} from "node:perf_hooks";
import {setTimeout as sleep,setImmediate as turn} from "node:timers/promises";
import {Race, type Runner} from "../prix/race";
import { Driven,Input } from "../royale/driven";
import {R} from "../royale/rules";
import {Lockstep} from "../server/lockstep";
import {roomPlan,reportTicks,type Keys,type Member} from "../net/protocol";
import {signature} from "../net/signature";

const importsReadyMs=performance.now();
const seats=Array.from({length:8},(_,i)=>i);
const elapsed=(t:number)=>performance.now()-t;
const ms=()=>performance.now();
const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
let sig: string;
const membersFor=()=>members??=(sig=signature(),seats.map(seat=>({id:seat+1,seat,signature:sig,engine:"V8"})));
let members:Member[]|undefined;
function drivenInputs(d:Driven){
 const n=d.frame;
 if(n%480===60)d.order(Math.floor(n/480)%8,Input.Right);
 if(n%1260===120)d.order(Math.floor(n/1260)%8,Input.Cab);
 return seats.map(i=>(n+i*17)%660>=642?Input.Brake:Input.Gas);
}
// In the check-only experiment, sample after advancing exactly one live tick,
// including a terminal tick if a future version finishes off-boundary.
function observe(d:Driven){return d.finished || d.frame % R.driven.hz===0 ? d.hash() : undefined;}
function nativeDriven(seed:number,every=false){
 const d=new Driven(seed,seats);
 let ticks=0,obs=0;
 return {pulse(skipObservation=false){
  if(d.finished)return; d.tick(drivenInputs(d)); ticks++;
  // The room-capacity estimate is strictly for the offline diagnostic, not
  // the production Rolling transport's three per-tick hashes.
  if(!skipObservation && (every ? d.hash() !== undefined : observe(d)!==undefined))obs++;
 },cold(){
  const t=ms();this.pulse();const tickMs=elapsed(t);
  const s=ms(),snap=JSON.stringify(d);const snapshotMs=elapsed(s);
  const e=ms();const first=d.hash();assert(/^[a-f0-9]{64}$/.test(first));const reportMs=elapsed(e);
  return {tickMs,snapshotMs,reportMs,first,snapshotBytes:Buffer.byteLength(snap),ticks,obs};
 }};
}
function gp(seed:number){
 const members=membersFor();
 const room=new Lockstep(roomPlan(false,{seed,seats,limit:36000},"fast"),members,members);
 function step(){
  if(room.ended||room.draining)return;
  const seq=room.seq;
  const race=room.race as Race;
  const keys=race.runners.map((q:Runner)=>{const k=Race.prototype.bot.call(race,q);return [k,k&15,k&15] as Keys});
  for(let i=0;i<members.length;i++)assert(room.input(members[i],seq,keys[i]));
  assert(room.advance());
 }
 function report(){
  const end=room.seq*3,h=room.tape.hashes.slice(-reportTicks);
  for(const m of members)assert(room.report(m,end,h));
 }
 return {pulse(_skipObservation=false){
  if(room.ended||room.draining)return;
  step();
  if(room.seq%20===0){room.race.snapshot();report();}
 },cold(){
  const t=ms();step();const tickMs=elapsed(t);
  const s=ms();const snap=room.race.snapshot();const snapshotMs=elapsed(s);
  const w=ms();while(room.seq<20)step();const reportWindowFillMs=elapsed(w);
  const e=ms();report();const reportMs=elapsed(e);
  return {tickMs,snapshotMs,reportMs,reportWindowFillMs,first:room.tape.hashes.at(-1),snapshotBytes:Buffer.byteLength(JSON.stringify(snap))};
 }};
}
function par(seed:number,kind:string){
 const a=new Driven(seed,seats),b=new Driven(seed,seats);
 const start=ms(),receipts=[a.hash()]; assert.equal(b.hash(),receipts[0]);
 let trueEvery=1,ticks=0,sparse=1;
 while(!a.finished||!b.finished){
  assert.equal(a.frame,b.frame);assert.equal(a.finished,b.finished);
  if(++ticks>R.end*R.driven.hz+180)throw Error("Driven match exceeded full-match bound");
  a.tick(drivenInputs(a));b.tick(drivenInputs(b));
  // Exact branch uses the original harness's every-tick observation. The
  // boundary control is explicitly labelled: it cannot replace that arm.
  const lhs=kind==="every"||ticks%60===0||a.finished?a.hash():undefined;
  if(lhs!==undefined)trueEvery++;
  const rhs=observe(b);
  if(rhs!==undefined){
   assert.equal(rhs,lhs,"Boundary hash differs, frame "+b.frame);receipts.push(rhs);sparse++;
  }
  if(kind==="every"&&lhs===undefined)throw Error("Skipped dense observation");
  assert.equal(a.frame,b.frame);
 }
 assert.equal(receipts.at(-1),a.hash());
 assert.equal(a.hash(),b.hash());
 const result=(d:Driven)=>JSON.stringify({winner:d.winner,log:d.log,crews:d.crews,frame:d.frame,t:d.t,finished:d.finished});
 const A=result(a),B=result(b);
 assert.equal(A,B);
 return {seed,kind,ticks,winner:a.winner,digest:receipts.at(-1),receiptCount:receipts.length,
  receiptBytesSha:hash(JSON.stringify(receipts)),resultBytesSha:hash(A),denseHashCount:trueEvery,boundaryHashCount:sparse,ms:elapsed(start)};
}
const print=(o:unknown)=>console.log(JSON.stringify(o));
const [job,mode,c,d,e]=process.argv.slice(2);
const init=()=>mode==="gp"?gp:mode==="driven"?nativeDriven:mode==="driven-every"?(seed:number)=>nativeDriven(seed,true):undefined;
async function main(){
 if(job==="parity"){
  assert(mode==="every"||mode==="boundary-control");
  const first=+c,count=+d,stride=+(e??1);
  for(let i=0;i<count;i++)print(par(first+i*stride,mode));
 }else if(job==="cold"){
  const factory=init(); assert(factory);
  const began=ms(),room=factory(+c),createMs=elapsed(began);
  print({job,mode,node:process.version,seed:+c,importsReadyMs,createMs,...room.cold(),readyToReportMs:elapsed(began)});
 }else if(job==="pulse"){
  const factory=init();assert(factory);
  const prewarm=+(e??40),n=+c,steps=+d,period=mode==="gp"?50:1000/60,threshold=50;
  assert([1,4,8,16].includes(n) && Number.isSafeInteger(steps)&&steps>0&&Number.isSafeInteger(prewarm)&&prewarm>=0);
  const rooms=Array.from({length:n},(_,i)=>factory(5308+i));
  const work:number[]=[],cpu:number[]=[],late:number[]=[],gc:{at:number,ms:number,kind:number}[]=[];
  const observer=new PerformanceObserver(list=>{
   for(const v of list.getEntries())gc.push({at:v.startTime,ms:v.duration,kind:(v as unknown as {detail:{kind:number}}).detail.kind});
  });observer.observe({entryTypes:["gc"]});
  for(let k=0;k<prewarm;k++)for(const room of rooms)room.pulse(k<prewarm-40);
  await turn();gc.length=0;
  const start=ms()+30;let scheduleMisses=0,deadlineMisses=0;
  for(let k=0;k<steps;k++){
   const due=start+k*period,delay=due-ms();
   if(delay>=1)await sleep(delay);
   else await turn();
   const began=ms();late.push(Math.max(0,began-due));if(began-due>period)scheduleMisses++;
   const cpuStart=process.threadCpuUsage();
   for(const room of rooms)room.pulse();
   const used=process.threadCpuUsage(cpuStart);cpu.push((used.user+used.system)/1000);
   if(ms()>due+period)deadlineMisses++;
   work.push(elapsed(began));
  }
  await turn();
  observer.disconnect();
  print({job,mode,rooms:n,period,threshold,prewarm,work,cpu,late,gc:gc.filter(p=>p.at>=start),scheduleMisses,deadlineMisses,
   totalMs:elapsed(start),meanWorkMs:sum(work)/work.length,over50:work.filter(x=>x>threshold).length});
 }else assert.fail("usage: cold | pulse | parity");
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
