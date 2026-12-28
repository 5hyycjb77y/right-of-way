// First Shift uses native poses and its own local receipts. No scene or browser is needed here.
import assert from "node:assert/strict";
import * as core from "../station9/working-site/core.js";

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
 press(service,"change");move(0);
 press(service,"recheck");
 assert.equal(s.revision,2);assert.equal(s.screen,true);
 assert.deepEqual(s.receipts.map((r:{stale:boolean})=>r.stale),[false,false,true]);
 press(service,"restore");assert.equal(s.receipts[3].status,"Blocked");assert.equal(s.travel,0);assert.equal(s.target,0);
 press(service,"limits");assert.equal(s.revision,3);assert.equal(s.screen,false);move(1);
 press(service,"done");
 assert.deepEqual(s.receipts.map((r:Record<string,unknown>)=>[r.id,r.status,r.sceneRevision,r.stale]),[
  ["arrival","Recorded",1,false],["handover","Recorded",1,false],
  ["service-1","Clear",1,true],["service-2","Blocked",2,true],
  ["service-3","Clear",3,false],["capacity","Not evaluated",3,false]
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
console.log("First Shift passed",id,"· six receipts, two stale · replay, refusals and isolated saves");
