import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { commissioning,createBeacon,createPour,createTimeTrial,createYardTag,trialLeaderboards,
 type Basis,type CrewInfo,type EventData,type MatchEvent,type Mode,type Clock,type BeaconBoard } from "../modes";
import { capture,initialBeacon } from "./reference/beacon-oracle";
import { PADS,PICKUP,type Match,type CrewState } from "./reference/oracle-game";

const A="amber",B="teal",R=7;
const crew=[{id:"a",team:A,machine:"tender"},{id:"b",team:B,machine:"tender"}];
const swap=(c:CrewInfo[])=>c.map(x=>({...x,team:x.team===A?B:A}));
const event=(seq:number,tick:number,data:EventData,basis:Basis="game rule"):MatchEvent=>({...data,seq,tick,basis});
const expectedBases=["certified","sampled","game rule","pending"];
let count=0;
function check(name:string,fn:()=>void){fn();count++;console.log("PASS",name);}
function immutable<T>(o:T):T {
 if(o&&typeof o==="object") {
  for(const v of Object.values(o))immutable(v);
  Object.freeze(o);
 }
 return o;
}
function checkJson<T>(s:T) { assert.deepEqual(JSON.parse(JSON.stringify(s)),s); return s; }
function digest(o:unknown):string {return createHash("sha256").update(JSON.stringify(o)).digest("hex");}
function trace<S extends Clock>(m:Mode<S>,c:CrewInfo[],es:readonly MatchEvent[],end?:number) {
 let s=checkJson(m.init(R,c));
 const hashes=[digest(s)];
 for(const e of es){
  const prior=digest(s); s=checkJson(m.onEvent(immutable(s),immutable(e)));
  assert.equal(hashes[hashes.length-1],prior); hashes.push(digest(s));
 }
 if(end!==undefined) {s=checkJson(m.onTick!(immutable(s),end));hashes.push(digest(s));}
 return {s,hashes};
}
function proof<S extends Clock>(m:Mode<S>,c:CrewInfo[],es:readonly MatchEvent[],end?:number) {
 const a=trace(m,c,es,end),b=trace(m,c,es,end);
 assert.deepEqual(a.hashes,b.hashes);
 assert(m.rules().length>0 && m.rules().every(r=>expectedBases.includes(r.basis)&&r.rule.length>0));
 return a.s;
}
function mirror<S>(mode:Mode<S>, a:S,b:S) {
 const ar=mode.score(a),br=mode.score(b);
 assert.equal(ar[A],br[B]); assert.equal(ar[B],br[A]);
 const aa=mode.result(a),bb=mode.result(b);
 assert.equal(aa.over,bb.over);assert.equal(aa.draw,bb.draw);
 if(aa.winner===A)assert.equal(bb.winner,B);
 else if(aa.winner===B)assert.equal(bb.winner,A);
}
const board:BeaconBoard={pickup:PICKUP,pads:{[A]:PADS[0]!,[B]:PADS[1]!}};
const beacon=createBeacon(board);
function frame(i:number,tick:number,x=-1500,v=0,hold=0,balanced=false){
 const af={id:"a",x,y:0,h:0,v,holdUntil:hold},bf={id:"b",x:balanced?1500:100000,y:0,h:180,v:0,holdUntil:0};
 return event(i,tick,{kind:"beacon-frame",crews:[af,bf]});
}
function scoreBeacon(n:number){return Array.from({length:n},(_,i)=>{
 const base=i*44;
 return [...Array.from({length:43},(_,j)=>frame(base+j,base+j)),frame(base+43,base+43,-10500)];
 }).flat();}
check("Beacon v0.2 reference on all 132 frames: score, tie RNG, token, dwell, lock and mirror",()=>{
 const m:Match={tick:0,rng:R,crews:crew.map((c,i):CrewState=>({id:c.id,team:i,def:{type:c.machine},pose:{x:0,y:0,h:0},v:0,holdUntil:0,carrying:false})),
  scores:[0,0],state:{beacon:initialBeacon()},log:[]};
 let s=beacon.init(R,crew);
 const es=scoreBeacon(3);
 for(const e of es) {
  assert(e.kind==="beacon-frame");
  m.tick=e.tick; for(const f of e.crews){const c=m.crews.find(x=>x.id===f.id)!;c.pose={x:f.x,y:f.y,h:f.h};c.v=f.v;c.holdUntil=f.holdUntil;}
  capture(m);s=checkJson(beacon.onEvent(s,e));
  assert.deepEqual(s.token,m.state.beacon);
  assert.equal(s.rng,m.rng); assert.deepEqual(Object.values(beacon.score(s)),m.scores);
 }
 assert.equal(beacon.result(s).winner,A);
 const b=proof(beacon,swap(crew),es.map(e=>e.kind==="beacon-frame"?{...e,
  crews:e.crews.map(c=>c.id==="a"&&c.x===-10500?{...c,x:7500}:c)}:e));
 mirror(beacon,s,b);
 // Check both exact reference and new reducer on an equal-distance pickup and held drop.
 const n:Match={...m,tick:0,rng:R,state:{beacon:initialBeacon()},log:[],scores:[0,0],crews:m.crews.map(c=>({...c,carrying:false}))};
 let t=beacon.init(R,crew);
 for(let j=0;j<44;j++){
  const e=frame(j,j,-1500,0,0,true); assert(e.kind==="beacon-frame");
  const frames=j===43?e.crews.map(f=>({...f,holdUntil:50})):e.crews;
  n.tick=j;for(const f of frames){const c=n.crews.find(x=>x.id===f.id)!;c.pose={x:f.x,y:f.y,h:f.h};c.v=f.v;c.holdUntil=f.holdUntil;}
  capture(n); t=beacon.onEvent(t,{...e,crews:frames});assert.deepEqual(t.token,n.state.beacon);assert.equal(t.rng,n.rng);
 }
 assert.equal(t.token.carrier,null);assert.equal(Object.values(t.token.lock)[0],163);
});
check("Beacon controls: exact speed threshold, gap, hold drop, buzzer and optional overtime",()=>{
 const es=scoreBeacon(1),mut=es.map((e,i)=>i===20?frame(i,i,-1500,1500):e);
 assert.equal(beacon.score(proof(beacon,crew,es))[A],1);
 assert.equal(beacon.score(proof(beacon,crew,mut))[A],0);
 assert.equal(beacon.score(proof(beacon,crew,es.filter(e=>e.tick!==20)))[A],0);
 const held=[...es.slice(0,43),frame(43,43,-10500,0,60)];
 const s=proof(beacon,crew,held,18000);
 assert(s.end?.draw);assert.equal(s.token.lock.a,163); assert.equal(beacon.score(s)[A],0);
 const o=createBeacon(board,{overtimeTicks:5400});
 assert.equal(o.result(proof(o,crew,[],18000)).over,false);
 assert(o.result(proof(o,crew,[],23400)).draw);
 assert.equal(beacon.result(proof(beacon,crew,es,18000)).winner,A);
});
const classic=createYardTag("classic"),infection=createYardTag("infection");
const tagged=(i:number,tick:number,by:string,victim:string,transmission=.5,basis:Basis="game rule") =>
 event(i,tick,{kind:"tag",by,victim,method:"laser",transmission},basis);
check("Yard Tag Classic: two-second role lock, no sampled or subthreshold score, mirrored buzzer",()=>{
 const c=crew.map(x=>({...x,role:x.id==="a"?"surveyor" as const:"runner" as const}));
 const es=[tagged(0,1,"a","b",.5,"sampled"),tagged(1,2,"a","b",.49999),tagged(2,3,"a","b"),tagged(3,122,"b","a"),tagged(4,123,"b","a")];
 const s=proof(classic,c,es);
 assert.deepEqual(classic.score(s),{[A]:1,[B]:1});
 const good=proof(classic,c,es.slice(0,4),14400),bad=proof(classic,c,[...es.slice(0,2),tagged(2,3,"a","b",.49)],16200);
 assert.equal(classic.result(good).winner,A);assert(classic.result(bad).draw);
 mirror(classic,good,proof(classic,swap(c),es.slice(0,4),14400));
});
check("Yard Tag Infection: both hunters and conversion; a mutated tag lets one runner survive",()=>{
 const c=[{id:"c",team:A,machine:"broom",role:"surveyor" as const},{...crew[0]!,role:"surveyor" as const},
  {...crew[1]!,role:"runner" as const},{id:"d",team:B,machine:"flatbed",role:"runner" as const}];
 const es=[tagged(0,1,"a","b"),tagged(1,2,"b","d")];
 const done=proof(infection,c,es,14400),mut=proof(infection,c,es.slice(0,1),14400);
 assert.equal(infection.result(done).winner,"surveyors");assert.equal(infection.result(mut).winner,B);
 assert.deepEqual(infection.score(done),{[A]:1,[B]:1});
 mirror(infection,done,proof(infection,swap(c),es,14400));
});
const pour=(i:number,tick:number,who:string, id="p"+i, v=8,basis:Basis="certified")=>
 event(i,tick,{kind:"pour",crew:who,pourId:id,volumeM3:v,receipt:"w-"+i},basis);
check("The Pour: mirrored offense/defense, 24 m³ leg, no duplicate/pending/partial score, overtime swap",()=>{
 const p=createPour(A),q=createPour(B);
 const es=[pour(0,1,"b"),pour(1,2,"a"),pour(2,3,"a","p1"),pour(3,4,"a","pending",8,"pending"),
  pour(4,5,"a","short",7.99),pour(5,6,"a"),pour(6,7,"a"),pour(7,8,"a"),pour(8,10801,"b")];
 const s=proof(p,crew,es,21600),mut=proof(p,crew,es.filter(e=>e.seq!==5),21600);
 assert.deepEqual(p.score(s),{[A]:3,[B]:1}); assert.equal(s.volumes[A],24);
 assert.deepEqual(p.score(mut),{[A]:3,[B]:1}); // cap lets the replacement pour through
 const severe=proof(p,crew,[...es.slice(0,5),pour(8,10801,"b")],25200);
 assert(p.result(severe).draw && p.result(s).winner===A);
 mirror(p,s,proof(q,swap(crew),es,21600));
 const tied=[pour(0,1,"a"),pour(1,10801,"b"),pour(2,21601,"a"),pour(3,23401,"b")];
 assert(p.result(proof(p,crew,tied,25200)).draw);
 assert.equal(p.result(proof(p,crew,tied.slice(0,3),25200)).winner,A);
 assert.equal(p.result(proof(p,crew,tied.slice(0,3),23400)).over,false);
});
check("Commissioning: four available stamps, pending dependencies can't win, receipt mutation and rename",()=>{
 const c=crew.map(x=>({...x,team:A}));
 const items=["hand-crank","breakers","low-bridge","crane-pick","step-free","photo-eye","emergency-lighting","cut-door"] as const;
 const es=items.map((item,i)=>event(i,i+1,{kind:"commission",crew:"a",item,receipt:"ok-"+i},
  item==="hand-crank"||item==="photo-eye"?"game rule":"certified"));
 const s=proof(commissioning,c,es,18000),mut=proof(commissioning,c,es.map(x=>x.seq===2?{...x,basis:"pending"}:x),18000);
 assert.equal(commissioning.score(s)[A],4);assert.equal(commissioning.score(mut)[A],3);
 assert(s.end?.over && s.end.winner===undefined);
 assert.equal(commissioning.score(proof(commissioning,swap(c),es,18000))[B],4);
 assert.equal(commissioning.score(proof(commissioning,c,es.filter(e=>e.kind==="commission"&&["breakers","step-free","cut-door","emergency-lighting"].includes(e.item))))[A],0);
});
const trial=createTimeTrial(5);
function course(omitScan=false,margin=60):MatchEvent[]{
 const es:MatchEvent[]=[];
 const add=(t:number,d:EventData)=>es.push(event(es.length,t,d,"certified"));
 for(let i=1;i<=10;i++) {
  const t=i*10;
  for(const id of ["a","b"]){
   add(t,{kind:"travel",crew:id,fromTick:t-10,verdict:id==="b"&&i===2?"blocked":"clear",marginMm:margin,firstContact:"jamb",receipt:"travel"});
   if(i===5&&!omitScan)add(t,{kind:"mast-scan",crew:id,gate:5,parked:true,receipt:"mast"});
   add(t,{kind:"gate",crew:id,gate:i,receipt:"gate"});
  }
 }
 for(const id of ["a","b"]){
  const last=es.findLast(e=>e.kind==="travel"&&e.crew===id)!;
  add(101,{kind:"path-verified",crew:id,lastMotionSeq:last.seq,receipt:"independent checker"});
 }
 return es;
}
check("Time Trial: ten gates, verified coverage, 60 mm inclusive, parked mast, three-second touch and mirror",()=>{
 const es=course(),s=proof(trial,crew,es,10800);
 assert.equal(trial.result(s).winner,A);
 const rows=trialLeaderboards(s).tender!;
 assert.deepEqual(rows.map(x=>x.ticks),[100,280]); assert.deepEqual(s.runs.b!.contacts.map(x=>x.id),["jamb"]);
 const wait=proof(trial,crew,es.slice(0,-2),10800);
 assert.equal(trial.result(wait).reason,"no verified finish");assert.deepEqual(trial.score(wait),{[A]:0,[B]:0});
 assert.equal(trial.result(proof(trial,crew,course(true),10800)).winner,undefined);
 assert.equal(trial.result(proof(trial,crew,course(false,59.99),10800)).winner,undefined);
 mirror(trial,s,proof(trial,swap(crew),es,10800));
 const mixed=proof(trial,crew.map((x,i)=>i?{...x,machine:"broom"}:x),es,10800);
 assert.equal(trial.result(mixed).winner,undefined);assert.deepEqual(Object.keys(trialLeaderboards(mixed)),["broom","tender"]);
});
check("Replayed/old ordinals and post-end input are inert; JSON round-trip and deterministic hashes applied above",()=>{
 const a=proof(beacon,crew,scoreBeacon(3));
 assert.equal(beacon.onTick!(a,99999),a);assert.equal(beacon.onEvent(a,frame(999,999)),a);
 const p=createPour(A),ev=pour(0,1,"a");const s=p.onEvent(p.init(R,crew),ev);
 assert.equal(p.onEvent(s,ev),s);
 console.log("Terminal fixture SHA-256",digest(a));
});
console.log("D11",count,"check groups passed");
