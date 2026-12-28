// zsh heavy.sh zsh checks/run.sh retention-drive
import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {open,edit} from "./resume/open";
import {key} from "../station9/drive-save";
import {retention} from "../station9/ditch-retention";
import {installCreek} from "../station9/creek-play";
import {high} from "../station9/creek";
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<main></main>").window.document;
const site=()=>({userData:{}} as any);
function stream(){
 const pools=retention(false);
 const c=installCreek(site(),doc.body,{obstacles:[],person:()=>undefined},()=>[],()=>({start:540,duration:1800}),
  {pools,update(){},dispose(){}},false);
 return {c,pools};
}
const disk=new Map<string,string>(),old=open(disk);
old.leave();
const play=(disk:Map<string,string>)=>{
 const d=open(disk),{c,pools}=stream();
 d.drive.attachNorth(c);
 return {d,c,pools};
};
const a=play(disk);
a.c.s.soak=78;a.c.s.boards=false;a.c.s.sea=high;
a.d.seat.fair=6603;a.c.step(6603);
assert(a.pools.total()>0);a.pools.select(1);
a.d.leave();
const raw=disk.get(key)!,b=play(new Map(disk));
assert.equal(b.d.seat.fair,6603);
assert.deepEqual(a.c.save(),b.c.save());assert.equal(b.pools.pump,1);
for(let t=6604;t<=10100;t++){
 a.c.step(t);b.c.step(t);
 if(t%6===0)assert.deepEqual(a.c.save(),b.c.save());
}
for(const change of [(p:any)=>p.seed++,(p:any)=>p.seen+=6,(p:any)=>p.ledger.pools.model="other",(p:any)=>p.ledger.input++]){
 const other=edit(new Map(disk),v=>change(v.north)),bad=play(other);
 assert.equal(bad.pools.total(),0);assert.equal(bad.d.seat.fair,6603);
 assert(bad.d.said.some(x=>x.includes("North Road water")));
}
const next=edit(new Map(disk),v=>v.north.version++),kept=next.get(key),future=play(next);
future.d.leave();assert.equal(next.get(key),kept);assert.equal(future.d.drive.status,"newer");
const first=play(disk),second=play(disk);
first.pools.select(-1);first.d.drive.flush();assert.notEqual(disk.get(key),raw);
const one=disk.get(key);
second.c.step(6900);second.d.drive.flush();assert.equal(second.d.drive.status,"taken");assert.equal(disk.get(key),one);
console.log("Older drive, non-aligned clock, user settings, second shower, foreign and future records, stale tab passed.");
