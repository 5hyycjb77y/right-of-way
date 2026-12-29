// zsh heavy.sh zsh checks/run.sh culvert-call
import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Scene} from "three";
import {installCreek} from "../station9/creek-play";
import {retention} from "../station9/ditch-retention";
import {shower} from "../station9/job-weather";
import {atWinch,culvertCall} from "../station9/culvert-call";
import {culvertWork} from "../station9/culvert-view";
import {visitWorld,key} from "../station9/drive-save";
import {sha256Text} from "../station9/flood-engine/hash.mjs";

const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<main/>").window.document as Document;
const plan=(i:number)=>shower(5308,i),begin=plan(0).start;
const open=(service=true)=>{
 const scene=new Scene(),root=doc.createElement("div"),host={obstacles:[],person:()=>undefined};
 const stream=installCreek(scene,root,host,()=>[],plan,{pools:retention(false),update(){},dispose(){}},false,5308,true,service);
 return {root,stream,scene,host};
};
const snap=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const place={x:culvertWork.x,y:culvertWork.y,climb:"ground",lift:0,seated:0};
const {root,stream:s,scene}=open();
const p=place;
assert(!scene.userData.bankStops(p.x,p.y));
assert(!scene.userData.bankStops(p.x-.48,p.y));
s.step(begin);assert(!s.s.blocked);assert.equal(s.save().jam,undefined);
s.step(begin+6);assert(s.s.blocked);assert(s.canClear());assert.equal(s.save().jam,true);
const old=snap(s.save()),initial=s.mark();
const lab=root.querySelector<HTMLButtonElement>("#northJam")!;
lab.click();assert(s.s.blocked,"no remote action on the live service");
let foot:typeof p|undefined,flushes=0,faces=0;
s.actions.saveTrip=()=>{flushes++;return "Trip saved"};
const call=culvertCall(root,s,()=>foot,()=>faces++);
const b=root.querySelector<HTMLButtonElement>("#clearCulvert")!;
call.draw();assert(b.hidden&&!call.pull());
foot=p;call.draw();assert(!b.hidden);
for(const invalid of [{...p,x:p.x+1.601},{...p,lift:.05},{...p,climb:"ladder"},{...p,seated:1},undefined]){
 foot=invalid;b.click();assert(!call.pull());assert(s.s.blocked);
}
foot=p;
for(const mode of ["clean","paused","servicing","northWork","bay-open","plantSurvey","ternOpen"]){
 root.classList.add(mode);b.click();assert(s.s.blocked);root.classList.remove(mode);
}
root.dataset.tray="drive";assert(!call.pull());delete root.dataset.tray;
assert.equal(flushes,0);assert.equal(faces,0);assert(atWinch(p));
s.step(1860);const closed=snap(s.save()),pre=s.c.books();
b.click();assert(!s.s.blocked&&s.serviced&&b.hidden);
assert.equal(flushes,1);assert.equal(faces,1);assert.equal(s.save().jam,false);
assert.notEqual(s.mark(),initial);assert.deepEqual(s.c.books(),pre);
assert.deepEqual(s.save().ledger,closed.ledger,"work never moves water by itself");
b.click();assert.equal(flushes,1);assert(!call.pull());
const saved=snap(s.save()),control=open().stream;
assert(control.resume(closed,1860));assert(control.canClear());
const again=open().stream;assert(again.resume(saved,1860));
assert(!again.canClear()&&again.serviced);assert.deepEqual(again.save(),s.save());
for(const tick of [1866,2070,3000,7200,9000,14400]){
 for(const live of [control,s,again]){
  live.step(tick);const v=live.c.books();
  assert.equal(v.input+v.tide,v.out+v.channel+v.verge+v.soil+v.roof!);
 }
 assert.deepEqual(again.save(),s.save());assert(!again.canClear());assert(control.s.blocked);
 if(tick===2070){
  assert(s.c.flow[3]>control.c.flow[3]&&s.c.depth[3]<control.c.depth[3]&&s.c.depth[4]>control.c.depth[4]);
  console.log("At 2070, still jammed and cleared",JSON.stringify([control,s].map(t=>[t.c.depth[3],t.c.depth[4],t.c.flow[3]])));
 }
}
// On the next storm, a visit borrows the same north record, never a second chance to clear it.
let now=1860;
const body=JSON.stringify({fair:now,north:saved,units:[{t:"flatbed"}]});
let raw=JSON.stringify({drive:1,sum:sha256Text(body),body});
const db={getItem:(k:string)=>{assert.equal(k,key);return raw},setItem:(k:string,v:string)=>{assert.equal(k,key);raw=v}};
for(const at of [2070,7200,9000,14400]){
 const visit=visitWorld(()=>now,()=>db)!,x=open().stream;
 assert(visit.attach(x));now=at;x.step(now);assert(visit.flush());assert(x.serviced&&!x.s.blocked);
 const a=JSON.parse(JSON.parse(raw).body);assert.equal(a.north.jam,false);assert.equal(a.units[0].t,"flatbed");x.dispose();
}
const future=open().stream;assert(!future.resume({...closed,jam:"yes"} as any,1860));
const span=open().stream;span.restore({water(){},dispose(){}});
assert(span.resume(old,begin+6));span.step(2000);assert(span.s.large&&!span.s.blocked&&!span.canClear());
const work=open().stream;work.step(600);assert(work.take({closed:true,raining:true,tick(){},dispose(){}}));
assert(!work.clearCulvert());
const dig=open();dig.stream.step(600);dig.root.querySelectorAll("button")[3].click();
assert(dig.stream.excavated&&!dig.stream.clearCulvert());dig.root.querySelectorAll("button")[3].click();
assert(dig.stream.s.large&&!dig.stream.clearCulvert());
const legacy=open(false).stream;legacy.step(300);const migrated=open().stream;assert(migrated.resume(legacy.save(),300));
migrated.step(600);assert(migrated.canClear());
console.log("PASS one on-foot clear, same water, two storms, four visits, old trip, arch, excavation and stale controls.");
