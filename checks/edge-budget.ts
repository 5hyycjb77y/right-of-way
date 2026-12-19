import assert from "node:assert/strict";
import process from "node:process";
import {readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Session} from "node:inspector";
import {Grid} from "../net/race";
import {compare,reportTicks,rules,version,type Frame,type Keys,type Member,type Plan,type Tape} from "../net/protocol";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";
import {Race,type Runner} from "../prix/race";
import {survey} from "../prix/course";
import {Items} from "../items/dispatch";
import {Driven,Input} from "../royale/driven";
import {R} from "../royale/rules";

const seats=Array.from({length:8},(_,i)=>i);
const sig=signature();
const members:Member[]=seats.map(seat=>({seat,id:seat+1,engine:"V8",signature:sig}));
const plan=(seed:number,limit=36000):Plan=>({version,rules,seed,seats,limit});
const keys=(r:Grid)=>r.runners.map(q=>{
 const k=Race.prototype.bot.call(r,q);return [k,k&15,k&15] as Keys;
});
const fit=survey(false);
const cpu=()=>{const t=process.threadCpuUsage();return t.user+t.system};
let sink:unknown;
type Times=Record<string,{cpu:number[],wall:number[]}>;
const wall=()=>performance.now()*1000;
function sample<T>(t:Times,k:string,f:()=>T):T{
 const ac=cpu(),aw=wall();const result=f();const w=wall()-aw,c=cpu()-ac;
 const x=t[k]??={cpu:[],wall:[]};x.cpu.push(c);x.wall.push(w);return result;
}
function summary(t:Times){
 return Object.fromEntries(Object.entries(t).map(([k,v])=>{
  const a=v.wall.slice().sort((x,y)=>x-y);
  const percentile=(p:number)=>a[Math.ceil(a.length*p)-1];
  const sum=a.reduce((n,i)=>n+i,0);
  return [k,{n:a.length,p50Us:percentile(.5),p95Us:percentile(.95),maxUs:a.at(-1),wallSumUs:sum,sumUs:v.cpu.reduce((x,y)=>x+y,0)}];
 }));
}
// No production changes: immediately after injecting the native item evaluator
// in this one fixture, Grid steps/records normally (local workload proxy only).
function enableItems(r:Grid){r.items=new Items(r,"last-gate");return r}
function gp(seed:number,items:boolean,limit=36000){
 const a=cpu(),room=new Lockstep(plan(seed,limit),members,members);
 if(items)enableItems(room.race);
 const r=room.race,t:Times={};let logicalSnapshots=0;
 const plain=r.play;
 r.play=function(frame:Frame){return sample(t,"gridPlay",()=>plain.call(this,frame))};
 const startupUs=cpu()-a,begin=cpu(),beginWall=wall();
 while(!room.ended&&!room.draining){
  const seq=room.seq,k=keys(r);
  sample(t,"eightInputs",()=>members.forEach((m,i)=>assert(room.input(m,seq,k[i]))));
  const frame=sample(t,"advance",()=>room.advance());
  assert(frame);
  if(room.seq%20===0){
   sample(t,"snapshot",()=>{sink=r.snapshot()});logicalSnapshots++;
  }
  const tick=room.seq*3;
  if(tick%60===0){
   const hashes=room.tape.hashes.slice(-60);
   sample(t,"reportWindowEight",()=>members.forEach(m=>assert(room.report(m,tick,hashes))));
  }
 }
 assert.equal(room.tape.reason,"finish");if(limit===36000)assert.equal(r.runners.filter(x=>x.finish>0).length,8);
 const loopUs=cpu()-begin,loopWallUs=wall()-beginWall;
 const totals=summary(t);
 assert.equal(room.tape.assisted,false);
 const proof={finishers:r.runners.filter(x=>x.finish>0).length,final:room.tape.hashes.at(-1),
  logEvents:r.events.length,reloads:r.events.filter(e=>e.kind==="reload").length,walls:r.events.filter(e=>e.kind==="wall").length,
  hits:r.events.filter(e=>e.kind==="tag").length};
 return {mode:items?"gp-items-proxy":"gp-stock",seed,items,authoritativeTicks:room.tape.hashes.length,
  physicsTicks:r.tick,logicalSnapshots,startupUs,loopUs,loopWallUs,proof,
  stageUs:totals.advance.sumUs+totals.eightInputs.sumUs+(totals.snapshot?.sumUs??0)+(totals.reportWindowEight?.sumUs??0),totals};
}

function gpMicro(seed:number,items:boolean){
 const r=new Grid(plan(seed),fit),rest=new Grid(plan(seed),fit);
 if(items)enableItems(r);
 const t:Times={};
 // Exercise early, middle and late live poses, not a single frozen spawn.
 for(let n=0;n<8400&&!r.done;n++){
  r.play({seq:n,keys:keys(r),idle:0});
  if(n%59!==58)continue;
  sample(t,"fingerprint",()=>{for(let i=0;i<32;i++)sink=r.fingerprint()});
  const s=r.snapshot();
  sample(t,"snapshot",()=>{for(let i=0;i<32;i++)sink=r.snapshot()});
  if(!items){
   const decoded=JSON.parse(JSON.stringify(s));
   sample(t,"restore",()=>{for(let i=0;i<32;i++)rest.restore(decoded)});
   assert.equal(rest.fingerprint(),r.fingerprint());
  }
 }
 return {mode:items?"micro-items":"micro-stock",seed,operationsPerSample:32,totals:summary(t)};
}
function driveKeys(d:Driven){
 const n=d.frame;
 // Steady pedal pressure, plus timestamped menu/route actions. In measured
 // all-seat mode every crew intentionally uses the player input seam.
 if(n%480===60)d.order(Math.floor(n/480)%8,Input.Right);
 if(n%1260===120)d.order(Math.floor(n/1260)%8,Input.Cab);
 return Array.from({length:8},(_,i)=>((n+i*17)%660>=642?Input.Brake:Input.Gas));
}
function driven(seed:number,each:boolean,cap=R.end*60+180){
 const startup=cpu(),d=new Driven(seed,seats),startupUs=cpu()-startup,t:Times={},points:string[]=[];
 const a=cpu(),beginWall=wall();let spentTicks=0;
 while(!d.finished&&spentTicks<cap){
  const input=driveKeys(d);
  sample(t,"drivenTick",()=>d.tick(input));
  spentTicks++;
  const boundary=spentTicks%60===0||d.finished;
  if(each||boundary){
   const h=sample(t,"matchHash",()=>d.hash());
   if(boundary)points.push(h);
  }
 }
 const loopUs=cpu()-a,loopWallUs=wall()-beginWall;
 const totals=summary(t);
 return {mode:each?"driven-every-tick":"driven-boundary-only",seed,spentTicks,finished:d.finished,seconds:d.t,
  hashes:totals.matchHash?.n??0,startupUs,loopUs,loopWallUs,stageUs:totals.drivenTick.sumUs+(totals.matchHash?.sumUs??0),
  proof:{winner:d.winner,logEvents:d.log.length,knockouts:d.crews.filter(c=>c.ko).length,checkpointCount:points.length,final:points.at(-1)},points,totals};
}

function encodeFanout(frame:Frame,n:number,once:boolean){
 const value={type:"frame",frame};
 if(once){const one=JSON.stringify(value);return Array(n).fill(one) as string[]}
 return Array.from({length:n},()=>JSON.stringify(value));
}
// Front-door predicate only for already-identical ordinary observations;
// every other state goes through the exact current compare function.
function compareIdentical(first:number,expected:string[],reports:Map<Member,string[]>,referee:string){
 for(const [,hashes] of reports){
  for(let i=0;i<reportTicks;i++){
   if(hashes[i]!==expected[first+i])return compare(first,expected,reports,referee);
  }
 }
 return undefined;
}
function comparePrototypes(){
 const p=plan(5308,120),stock=new Grid(p,fit),control=new Grid(p,fit);
 const original:string[]=[],other:string[]=[];
 for(let seq=0;seq<40;seq++){
  const a:Frame={seq,keys:seats.map(()=>[1,1,1]),idle:0};
  const b:Frame={...a,keys:seats.map((i)=>seq===30&&i===0?[2,2,2]:[1,1,1])};
  original.push(...stock.play(a));other.push(...control.play(b));
 }
 const t:Times={};
 const stable=original.slice(60),changed=other.slice(60);
 assert.notDeepEqual(changed,stable);
 for(let n=0;n<30;n++){
  for(let peers=0;peers<=members.length;peers++){
   const reports=new Map<Member,string[]>(members.slice(0,peers).map(m=>[m,stable]));
   for(const k of ["plain","identical"] as const)
    sample(t,k,()=>{for(let i=0;i<64;i++)sink=(k==="plain"?compare:compareIdentical)(60,original,reports,sig)});
   assert.equal(compareIdentical(60,original,reports,sig),undefined);
   if(!peers)continue;
   for(const s of [sig,"0000000000000000"]){
    const m=members[peers-1];reports.delete(m);reports.set({...m,signature:s},changed);
    assert.deepEqual(compareIdentical(60,original,reports,sig),compare(60,original,reports,sig));
    for(const k of ["plainFallback","identicalFallback"] as const)
     sample(t,k,()=>{for(let i=0;i<64;i++)sink=(k==="plainFallback"?compare:compareIdentical)(60,original,reports,sig)});
   }
  }
 }
 return {label:"check-only known-identical report fast path",parityControls:{equal:270,nonidentical:480},operationsPerSample:64,totals:summary(t)};
}
class SyncPoseGrid extends Grid{
 // Use a cache ONLY inside this check's sync -> fingerprint micro span. Do
 // not shortcut a hash, or recompute/change any selected fields or bytes.
 private matchingTick=-1;
 private synced=false;
 override sync(){
   super.sync();this.matchingTick=this.tick;this.synced=true;
 }
 override step(input=0){
   this.synced=false;super.step(input);
 }
 override restore(s:ReturnType<Grid["snapshot"]>){
   super.restore(s);this.synced=false;
 }
 override pose(r:Runner){
   return this.synced&&this.matchingTick===this.tick?r.c.pose:super.pose(r);
 }
 override play(frame:Frame){
  try{return super.play(frame)}finally{this.synced=false}
 }
}
function prototypes(seed:number){
 const p=plan(seed),pairs=[
  ["stock",new Grid(p,fit),new SyncPoseGrid(p,fit)],
  ["items-proxy",enableItems(new Grid(p,fit)),enableItems(new SyncPoseGrid(p,fit))]
 ] as const;
 return pairs.map(([mode,base,work])=>{
  const t:Times={};
  let compared=0,last="";
  // Exercise the real path through finish; alternate benchmark order per frame.
  for(let seq=0;seq<12000&&!base.done;seq++){
   const frame:Frame={seq,keys:keys(base),idle:0};
   const go=(name:string,g:Grid)=>sample(t,name,()=>g.play(frame));
   let a:string[],b:string[];
   if(seq%2){a=go("original",base);b=go("poseReuse",work)}
   else{b=go("poseReuse",work);a=go("original",base)}
   assert.deepEqual(b,a);compared+=a.length;last=a[2];
   if(seq%97===0){
    assert.equal(work.fingerprint(),base.fingerprint());assert.deepEqual(work.snapshot(),base.snapshot());
    for(const n of [8,24]){
     const run=(once:boolean)=>sample(t,`fanout-${n}-${once?"once":"repeat"}`,()=>{
      let x:string[]=[]; for(let i=0;i<64;i++)x=encodeFanout(frame,n,once);return x;
     });
     assert.deepEqual(run(true),run(false));
    }
   }
  }
  return {mode,seed,comparedTicks:compared,finished:base.done,last,fanoutFramesPerSample:64,totals:summary(t)};
 });
}
function tapePrototypes(){
 const names=["checks/fixtures/net-original-v1.json.gz","checks/fixtures/net-add1-v1.json.gz","checks/out/net2/away.json"];
 return names.map(file=>{
  const raw=readFileSync(file),tape:Tape=JSON.parse((file.endsWith(".gz")?gunzipSync(raw):raw).toString());
  const race=new SyncPoseGrid(tape.plan);
  let a=0;
  for(const f of tape.frames)for(const h of race.play(f)){
   assert.equal(h,tape.hashes[a],`Archive parity at tick ${a+1}`);a++;
  }
  assert.equal(a,tape.hashes.length);
  return {file,ticks:a,final:tape.hashes.at(-1)};
 });
}
const emit=(v:unknown)=>console.log(JSON.stringify(v));
const suite=process.argv[2]??"suite";
async function main(){
 if(suite==="profile-run"){
  const mode=process.argv[3];
  assert(["gp","items","driven"].includes(mode));
  if(mode==="driven")emit(driven(384,true));
  else emit(gp(5308,mode==="items"));
 }else if(suite==="profile"){
  const mode=process.argv[3],dest=process.argv[4];
  assert(dest&&["gp","items","driven","prototype"].includes(mode));
  if(mode==="driven")driven(384,false,300);
  else gp(5308,mode==="items",120);
  const s=new Session();s.connect();
  const post=(name:string,args?:any)=>new Promise<any>((ok,fail)=>s.post(name,args??{},(e,v)=>e?fail(e):ok(v)));
  await post("Profiler.enable");await post("Profiler.setSamplingInterval",{interval:1000});await post("Profiler.start");
  if(mode==="driven")emit(driven(384,true));
  else if(mode==="prototype")emit(prototypes(5308));
  else emit(gp(5308,mode==="items"));
  const {profile}=await post("Profiler.stop");s.disconnect();
  // All call-frame URLs are synthetic and regional filesystem neutral.
  for(const n of profile.nodes){
   const u=n.callFrame.url;
   if(u.endsWith("/edge-budget.cjs"))n.callFrame.url="edge-budget.cjs";
   else if(!u.startsWith("node:"))n.callFrame.url=u.split("/").at(-1);
  }
  writeFileSync(dest,JSON.stringify(profile));
 }else if(suite==="proto-tapes"){
  emit(tapePrototypes());
 }else if(suite==="micro"){
  for(const items of [false,true])emit(gpMicro(5308,items));
 }else if(suite==="prototype"){
  emit(prototypes(5308));emit(comparePrototypes());
 }else if(suite==="suite"){
  const warm=gp(5308,false,120);
  // The item evaluator can intern lazy proof evidence on first use. Keep one
  // cold-item observation separately and do not fold it into the warm median.
  emit({mode:"warmup",gpStartupUs:warm.startupUs,rssBytes:process.memoryUsage().rss,node:process.version});
  const empty:Times={};for(let i=0;i<4096;i++)sample(empty,"emptyTimer",()=>{});
  emit({mode:"warmup",timer:summary(empty)});
  emit({...gp(5308,true),mode:"warmup",label:"cold-item-first-match"});
  for(let i=0;i<3;i++){
   const seed=5308+i;
   for(const item of i%2?[true,false]:[false,true])emit(gp(seed,item));
   const d=[driven(384+i,Boolean(i%2)),driven(384+i,!Boolean(i%2))];
   assert.deepEqual(d[0].points,d[1].points);
   for(const {points,...row} of d)emit(row);
  }
 }else throw Error("Unknown edge-budget command");
}
main().catch(e=>{console.error(e);process.exitCode=1});
