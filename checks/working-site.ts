// First Shift uses native poses and its own local receipts. No scene or browser is needed here.
import assert from "node:assert/strict";
import "./load-checks";
import * as core from "../station9/working-site/core.js";

import {order} from "../station9/working-site/moves.js";
for(const side of [-1,1]){
 const early=order(side,'held'),late=order(side,'restore');
 assert.deepEqual([early.obstacle,early.hitMm,early.travel,early.screen],['cassette',1175,.5,false]);
 assert.deepEqual([late.obstacle,late.hitMm,late.travel,late.screen],['screen',850,0,true]);
 assert.notEqual(early.key,late.key);
 assert.equal(order(side,'change').travel,0);
 assert.equal(order(side,'open').screen,false);
 assert.equal(order(side,'limits').travel,1);
}
assert.equal(order(0,'half'),null);
const clear=()=>0;
const far=Object.freeze([{kind:"box",id:"far",x:[1000,2000],y:[1000,2000],rotDeg:17}]);
const site=core.chooseSite(clear,far);
assert(site.ok,site.reason);
assert.deepEqual(core.chooseSite(clear,far),site);
const {id,points:p}=site;
const covered={kind:"box",id:"covered",x:[-630000,-575000],y:[345000,405000]};
for(const unavailable of [
 core.chooseSite(clear,[]),core.chooseSite(clear,[covered]),core.chooseSite(clear,[{kind:"opaque"}]),
 core.chooseSite(clear,[{...covered,x:[0,NaN]}]),core.chooseSite(clear,[{...covered,y:[5,0]}]),
 core.chooseSite(()=>NaN,far),core.chooseSite(()=>{throw Error("no surface")},far),
 core.chooseSite((x:number,y:number)=>x+y,far)
])assert.equal(unavailable.ok,false,"unsafe or unknown shoulder accepted");

type State=ReturnType<typeof core.fresh>;
type Point={e:number;n:number;u:number};
const cab=Object.freeze({rightUnit:true,follow:0,paused:false,captured:false,ready:true,
 highLift:{phase:"free",accepted:false},walking:false,speed:0,truck:p.arrival,foot:null});
const foot=(point:Point)=>({...cab,walking:true,foot:point});
const service=foot(p.service);
const foreign=new Map([["row.xl.drive.1","parked"],["row.xl.high-lift.1","repaired"],["row.xl.crossing.1","span"]]);
const disk=new Map(foreign);
const store={
 getItem:(k:string)=>disk.get(k)??null,
 setItem:(k:string,v:string)=>{disk.set(k,v)},
 removeItem:(k:string)=>{disk.delete(k)}
};
function refused(s:State,run:()=>unknown){
 const before=structuredClone(s);
 assert.equal(run(),false,"unexpected acceptance at "+s.phase);
 assert.deepEqual(s,before,"refusal mutated "+s.phase);
}
const idle=core.fresh(id),firstToken=core.actionToken(idle);
const preempt=[{rightUnit:false},{follow:1},{paused:true},{captured:true},{ready:false},
 {paused:undefined},{captured:undefined},{highLift:null},{highLift:{phase:"free",accepted:true}},
 {highLift:{phase:"up",accepted:true}}];
for(const miss of [...preempt,{walking:true},{walking:undefined},{speed:.451},{speed:-.451},{speed:NaN},
 {truck:null},{truck:{...p.arrival,n:Infinity}},{truck:{...p.arrival,e:p.arrival.e+3.81}},
 {truck:{...p.arrival,u:p.arrival.u+2.01}}]){
 const changed={...cab,...miss};
 assert(!core.view(idle,changed,site).canAct);
 refused(idle,()=>core.act(idle,changed,site,firstToken));
}
refused(idle,()=>core.act(idle,cab,site,undefined));
refused(idle,()=>core.act(idle,cab,{...site,id:"another-stop"},firstToken));
refused(idle,()=>core.act(idle,cab,core.chooseSite(clear,[]),firstToken));

// Repeat the same walk, once uninterrupted and once reopening at every step and in transit.
function play(start:State,reopen:boolean){
 let s=start;
 function checkpoint(){
  assert(core.validate(s,id),s.phase);
  if(!reopen)return;
  assert(core.save(store,s,id));
  const restored=core.load(store,id).state;
  assert.deepEqual(restored,s);
  s=restored;
 }
 function press(frame:typeof cab|ReturnType<typeof foot>,next:string){
  const v=core.view(s,frame,site);
  assert(v.canAct&&v.action,s.phase);
  assert(core.act(s,frame,site,v.actionToken));
  assert.equal(s.phase,next);
  refused(s,()=>core.act(s,frame,site,v.actionToken));
  checkpoint();
 }
 function move(target:number){
  assert.equal(s.target,target);
  for(const stop of preempt){
   const frame={...service,...stop};
   refused(s,()=>core.tick(s,.1,frame,site));
   refused(s,()=>core.act(s,frame,site,core.actionToken(s)));
  }
  for(const dt of [-1,NaN,Infinity])refused(s,()=>core.tick(s,dt,service,site));
  const from=s.travel;
  assert(core.tick(s,100,service,site));
  assert(Math.abs(s.travel-from)<=.14000001,"unbounded frame advanced cassette");
  assert(!core.view(s,service,site).canAct);
  refused(s,()=>core.act(s,service,site,core.actionToken(s)));
  checkpoint();
  for(let i=0;i<12;i++){
   core.tick(s,.1,service,site);
   assert(s.travel>=Math.min(from,target)&&s.travel<=Math.max(from,target),"cassette overshot");
  }
  assert.equal(s.travel,target);
  checkpoint();
 }
 function screen(to:number){
  assert.equal(Number(s.screen),to);
  const start=s.panel;
  for(const miss of preempt)refused(s,()=>core.tick(s,.1,{...service,...miss},site));
  assert(core.tick(s,30,service,site));
  assert(Math.abs(s.panel-start)<=.100001);assert.equal(s.travel,0);
  assert(!core.view(s,service,site).canAct);
  refused(s,()=>core.act(s,service,site,core.actionToken(s)));
  checkpoint();
  for(let i=0;i<12;i++)core.tick(s,.1,service,site);
  assert.equal(s.panel,to);assert.equal(s.travel,0);checkpoint();
 }
 function old(){
  const v:any=structuredClone(s);
  for(const k of ['basis','hitMm','panel','transfer','load'])delete v[k];
  v.schema=1;v.pin='west-loop-level-slide-1';return v;
 }
 function migrate(v:any){
  const raw=JSON.stringify(v),loaded=core.load({getItem:()=>raw},id);
  assert.equal(loaded.raw,raw);
  assert(!loaded.protected);assert(core.validate(loaded.state,id));return loaded.state;
 }
 press(cab,"exit");
 for(const miss of [cab,{...cab,walking:true},foot({...p.arrival,e:p.arrival.e+2.81}),
  foot({...p.arrival,u:p.arrival.u+1.51}),{...foot(p.arrival),ready:false}])
  refused(s,()=>core.tick(s,.1,miss,site));
 assert(core.tick(s,.1,foot(p.arrival),site));
 assert.equal(s.phase,"lift");checkpoint();
 refused(s,()=>core.act(s,foot(p.receive),site,core.actionToken(s)));
 press(foot(p.load),"carry");assert.equal(s.cargo,"carried");
 refused(s,()=>core.act(s,foot(p.load),site,core.actionToken(s)));
 refused(s,()=>core.act(s,foot({...p.load,n:p.load.n+2.25}),site,core.actionToken(s)));
 press(foot(p.receive),"service");assert.equal(s.cargo,"receiving");
 refused(s,()=>core.act(s,foot(p.receive),site,core.actionToken(s)));
 press(service,"return");move(1);
 const returning={...old(),phase:'change',target:0};
 for(const travel of [0,.1,.5,.51,1]){
  const r=migrate({...returning,travel});
  assert.equal(r.travel,travel);assert.equal(r.phase,travel>.5?'half':'change');
 }
 press(service,"half");move(.5);
 const prior=JSON.stringify(s);press(service,"held");
 assert.equal(s.hitMm,1175);assert.equal(s.travel,.5);assert.equal(s.panel,0);
 assert.equal(s.screen,false);assert.equal(s.revision,1);assert.equal(s.receipts.length,3);
 refused(s,()=>core.tick(s,.1,service,site));
 for(const patch of [{basis:null},{basis:order(-site.side,'held').key},{panel:.01},{hitMm:850},{travel:.499},{phase:'half'}])
  assert(!core.validate({...s,...patch},id));
 if(reopen){
  const latest=store.getItem(core.SAVE_KEY);
  assert(!core.save(store,s,id,prior));assert.equal(store.getItem(core.SAVE_KEY),latest);
 }
 press(service,"change");move(0);
 press(service,"recheck");screen(1);
 assert.equal(s.revision,2);assert.equal(s.screen,true);
 assert.deepEqual(s.receipts.map((r:{stale:boolean})=>r.stale),[false,false,true]);
 press(service,"restore");assert.equal(s.receipts[3].status,"Blocked");assert.equal(s.travel,0);assert.equal(s.target,0);
 assert.equal(s.hitMm,850);assert.equal(s.panel,1);
 assert.deepEqual(migrate(old()),s);
 press(service,"open");screen(0);
 press(service,"limits");assert.equal(s.revision,3);assert.equal(s.screen,false);move(1);
 // Both old formats still open, including the historical unknown. A completed
 // old shift must never gain an on-site load test by migration alone.
 const previous:any=structuredClone(s);
 delete previous.load;delete previous.transfer;
 previous.schema=2;previous.pin='west-loop-order-2/'+core.PIN.split('/').at(-1);
 assert.deepEqual(migrate(previous),s);
 const historical={id:'capacity',status:'Not evaluated',reason:'No rated load path, carrier, traction or bearing evidence.',
  witness:'Capacity unknown',dependency:'capacity',sceneRevision:3,stale:false,scope:'West Loop'};
 const done2={...previous,phase:'done',receipts:[...previous.receipts,historical]};
 const done1={...old(),phase:'done',receipts:done2.receipts};
 const before=migrate(done2);
 assert.deepEqual(migrate(done1),before);assert.equal(before.load,null);
 assert.deepEqual(before.receipts.at(-1),historical);
 for(const change of [{pin:'other'},{load:{}},{transfer:.4},{phase:'balanced'},{receipts:s.receipts}]){
  const rec=JSON.stringify({...done2,...change});
  assert(core.load({getItem:()=>rec},id).protected);
 }
 press(service,'over');
 assert.equal(s.load.verdict,'short');assert.equal(s.transfer,0);
 assert.equal(s.receipts[5].status,'Blocked');
 for(const miss of [...preempt,{foot:p.receive},{walking:false}]){
  refused(s,()=>core.trim(s,{...service,...miss},site,core.actionToken(s),0));
 }
 for(const slot of [3,2,-3,NaN])refused(s,()=>core.trim(s,service,site,core.actionToken(s),slot));
 const stale=core.actionToken(s);
 for(const slot of [1,0,-1,-2,2]){
  assert(core.trim(s,service,site,core.actionToken(s),slot));checkpoint();
  assert.equal(s.phase,Math.abs(slot)===2?'over':'balanced');
  assert.equal(s.load.slot,slot);assert.equal(s.transfer,0);
  if(slot!==2)refused(s,()=>core.act(s,service,site,stale));
 }
 press(service,'balanced');
 assert.equal(s.load.offsetMm,0);assert.equal(s.load.limitN,4500);
 const wrong=core.actionToken(s);
 assert(core.trim(s,service,site,wrong,1));refused(s,()=>core.act(s,service,site,wrong));
 const alternative=structuredClone(s);
 assert(core.act(alternative,service,site,core.actionToken(alternative)));
 for(let i=0;i<32;i++)core.tick(alternative,.1,service,site);
 assert.equal(alternative.phase,'done');assert.equal(alternative.load.limitN,4160);
 assert.equal(alternative.receipts[6].key,alternative.load.key);
 assert(core.validate(alternative,id));
 assert(core.trim(s,service,site,core.actionToken(s),0));
 press(service,'transfer');
 for(const miss of preempt)refused(s,()=>core.tick(s,.1,{...service,...miss},site));
 refused(s,()=>core.trim(s,service,site,core.actionToken(s),1));
 for(let i=0;i<13;i++)assert(core.tick(s,.1,service,site));
 assert(s.transfer>.4&&s.transfer<.5);assert.equal(s.receipts.length,6);checkpoint();
 for(const patch of [{load:null},{phase:'done'},{transfer:1},{transfer:-.5},{transfer:Infinity}])
  assert(!core.validate({...s,...patch},id));
 for(let i=0;i<20;i++)core.tick(s,.1,service,site);
 assert.equal(s.phase,'done');assert.equal(s.transfer,1);checkpoint();
 assert.deepEqual(s.receipts.map((r:Record<string,unknown>)=>[r.id,r.status,r.sceneRevision,r.stale]),[
  ["arrival","Recorded",1,false],["handover","Recorded",1,false],
  ["service-1","Clear",1,true],["service-2","Blocked",2,true],
  ["service-3","Clear",3,false],["capacity-test","Blocked",3,false],["capacity","Transferred",3,false]
 ]);
 assert(s.receipts.every((r:{scope:string})=>r.scope==="West Loop"));
 refused(s,()=>core.act(s,service,site,core.actionToken(s)));
 refused(s,()=>core.tick(s,.1,service,site));
 return s;
}

const complete=play(idle,false);
const restart=core.reset(store,id);
assert.notEqual(core.actionToken(restart),firstToken);
refused(restart,()=>core.act(restart,cab,site,firstToken));
const replay=play(restart,true);
assert.deepEqual({...replay,epoch:complete.epoch},complete);
assert.deepEqual(core.load(store,id).state,replay);
assert.equal(core.reset(store,id).phase,"idle");assert.deepEqual(disk,foreign);

// A damaged job may neither advance directly nor become a completed job on reopen.
const corrupt:Array<(s:State)=>void>=[
 s=>s.load.limitN++,s=>s.load.farN--,s=>s.load.key='stale',s=>s.load.aboveKey='other',
 s=>s.load.slot=2,s=>s.load=null,s=>s.transfer=.5,s=>s.receipts[6].key='stale',
 s=>s.basis='other-order',s=>s.panel=1,s=>s.hitMm=850,
 s=>s.receipts[0].reason="approved",s=>s.pin="wrong",s=>s.siteId="wrong",s=>s.schema=99,s=>s.approved=true,s=>s.revision=2,
 s=>s.phase="idle",s=>s.travel=0,s=>s.target=0,s=>s.screen=true,s=>s.cargo="truck",
 s=>s.receipts.pop(),s=>s.receipts[2].dependency="arrival",s=>s.receipts[2].stale=false,
 s=>s.receipts[3].status="Recorded",s=>s.receipts[0].approved=true,
 s=>s.receipts[5].scope="Native clearance",s=>s.receipts[5].status="Certified"
];
for(const damage of corrupt){
 const s=structuredClone(complete);damage(s);
 assert(!core.validate(s,id));assert(!core.save(store,s,id));assert.deepEqual(disk,foreign);
 refused(s,()=>core.tick(s,.1,service,site));
 refused(s,()=>core.act(s,service,site,core.actionToken(s)));
 store.setItem(core.SAVE_KEY,JSON.stringify(s));
 const restored=core.load(store,id).state;
 assert.equal(restored.phase,"idle");assert.deepEqual(restored.receipts,[]);
 assert(!core.save(store,complete,id));
 core.reset(store,id);
 assert.equal(store.getItem(core.SAVE_KEY),JSON.stringify(s),"preserve unrecognized records");
 disk.delete(core.SAVE_KEY);assert.deepEqual(disk,foreign);
}
store.setItem(core.SAVE_KEY,"{");
assert.equal(core.load(store,id).state.phase,"idle");
const denied=()=>{throw Error("storage unavailable")};
const blocked={getItem:denied,setItem:denied,removeItem:denied};
assert(!core.save(blocked,complete,id));assert.equal(core.load(blocked,id).state.phase,"idle");
assert.equal(core.reset(blocked,id).phase,"idle");
console.log("First Shift passed",id,"· seven receipts, two stale · five load positions, overlap restart, both old formats and refusals");
