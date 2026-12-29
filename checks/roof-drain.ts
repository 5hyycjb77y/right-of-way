// zsh heavy.sh zsh checks/run.sh roof-drain
import "./xl-globals";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {Scene} from "three";
import {creek,low} from "../station9/creek";
import {installCreek} from "../station9/creek-play";
import {approaches,survey} from "../station9/ditch-grade";
import {retention} from "../station9/ditch-retention";
import {roofSite,roofDrain} from "../station9/roof-drain";
import {shower} from "../station9/job-weather";
import {key,visitWorld} from "../station9/drive-save";
import {sha256Text} from "../station9/flood-engine/hash.mjs";
import {elapsed} from "../station9/northern-water";
import {fascia} from "../station9/plant";

const digest=createHash("sha256").update(readFileSync("station9/roof-hydraulics.ts")).digest("hex");
assert.equal(digest,"89eda5bb3ace5ee69aa47cea75719043fca7f78ee71160fa793be7d16d68b8f1");
assert.deepEqual(roofSite.deck,fascia(5));assert.equal(roofSite.areaMM2,55_924_000);
const tin=survey(approaches(false).find(d=>d.id===roofSite.ditch)!);
const p=tin.points[roofSite.low];
assert.equal(p.easting,roofSite.east);assert.equal(p.northing,roofSite.north);
assert(Math.abs(tin.floor(p.easting,p.northing)-roofSite.bed)<1e-9);
const cfg={soak:100,sea:low,blocked:false,boards:true,large:true};
const pools=retention(false),c=creek(pools,true),control=creek(retention(false));
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const sum=(v:number[])=>v.reduce((a,b)=>a+b,0);
const pipe:number[]=[];let previous=0,first=-1,firstEdge=-1,firstRelease=-1;
for(let t=0;t<4800;t++){
 const wet=t%2400<600;
 c.step(1,wet,cfg);control.step(1,wet,cfg);
 const b=c.books(),old=control.books(),a=c.roof!.save();
 assert.equal(b.input,old.input);assert.equal(old.soil-b.soil,a.rain);
 assert.equal(b.input+b.tide,b.out+b.channel+b.soil+b.verge+b.roof!);
 assert.equal(a.rain,a.held+a.pending+a.received);
 assert.equal(a.pending,sum(a.flight));assert.equal(a.held+a.scupper+a.edge,a.rain);
 const released=a.scupper+a.edge-previous;previous+=released;pipe.push(released);
 assert.equal(a.delivered,pipe[t-12]??0);
 if(firstRelease<0&&released)firstRelease=t;
 if(firstEdge<0&&a.edge)firstEdge=t;
 if(first<0&&a.received)first=t;
 if(t===599){
  // Independent exact area partition, including the sub-µL remainder.
  assert.equal(a.rain,474421914);assert.equal(a.areaCarry,692000);
  assert.equal(a.held,335544000);
 }
 if(t===647){
  assert(a.delivered>0&&a.pending>0);assert.equal(a.captured,2405070);
  assert.equal(pools.total(),a.captured);
  assert.equal(pools.banks[3].cells.find(p=>p.low===1263)!.held,a.captured);
  assert.equal(control.books().verge,0);assert(c.ditch[3]>0);
  assert.equal(a.received-a.captured,b.channel+b.out+b.verge-pools.total()-old.channel-old.out-(b.tide-old.tide));
 }
}
assert.equal(first,firstRelease+12);
assert(firstRelease>0&&firstEdge>first&&firstEdge<600);
console.log("Surveyed pocket 1263, 100% ground soak control and 4800 balanced seconds",{firstRelease,first,firstEdge});
const doc=new (createRequire(__filename)("jsdom").JSDOM)("<main/>").window.document;
const plan=(i:number)=>shower(5308,i);
const stream=(connected=true,jobs=false)=>installCreek(new Scene(),doc.createElement("div"),{obstacles:[],person:()=>undefined},()=>[],plan,
 {pools:retention(jobs),update(){},dispose(){}},false,5308,connected);
const ref=stream();let resumed=stream(),cuts=0;
for(const tick of [1,538,540,550,942,955,980,1001,1347,1602,1968,2279,2280,2281,2424,2772,4000,7199,7200,8357,9681,14400]){
 ref.step(tick);resumed.step(tick);
 const snapshot=clone(resumed.save());
 assert.equal(snapshot.version,4);assert.deepEqual(snapshot,clone(ref.save()));
 const a=snapshot.ledger.roof!;assert.equal(a.second,elapsed(snapshot.seen,plan));
 if(tick===2424){
  assert(a.delivered>0&&a.pending>0&&a.received>0);
  console.log("At reopen",JSON.stringify(a));
  for(const corrupt of [
   (x:any)=>x.ledger.roof.received++,(x:any)=>x.ledger.roof.second++,(x:any)=>x.ledger.roof.flight[0]++,
   (x:any)=>x.ledger.roof.through--,(x:any)=>x.ledger.roof.awaiting+=" ",(x:any)=>x.ledger.roof.model="stale",
   (x:any)=>delete x.ledger.roof,(x:any)=>x.version=3,(x:any)=>x.ledger.pools.held[3][7]--,
   (x:any)=>x.roofSeal="other",(x:any)=>x.ledger.roof.flight.reverse()
  ]){
   const bad=clone(snapshot),test=stream(),before=test.save();corrupt(bad);
   assert(!test.resume(bad,tick));assert.deepEqual(test.save(),before);test.dispose();
  }
  const wrong=stream(true,true);assert(!wrong.resume(snapshot,tick));wrong.dispose();
 }
 resumed.dispose();resumed=stream();assert(resumed.resume(snapshot,tick));cuts++;
 assert.deepEqual(resumed.save(),ref.save());
 const r=resumed.c.roof!,before=clone(resumed.save());
 if(a.awaiting){
  assert.equal(r.receive(a.awaiting).status,"duplicate");
  for(const [index,value] of [[0,"other"],[1,a.start+1],[2,a.through+1],[2,a.through-1],[3,a.delivered+1]] as const){
   const wrong=JSON.parse(a.awaiting);wrong[index]=value;assert.equal(r.receive(JSON.stringify(wrong)).status,"refused");
  }
 }
 snapshot.ledger.roof!.flight[0]++;r.save().flight[0]++;snapshot.ledger.pools!.held[3][7]++;
 assert.deepEqual(clone(resumed.save()),before);
}
const prior=stream(false);prior.step(1607);const v3=clone(prior.save());assert.equal(v3.version,3);
const up=stream();assert(up.resume(v3,1607));assert.equal(up.c.roof!.save().rain,0);assert.equal(up.c.roof!.save().start,elapsed(1602,plan));
assert.deepEqual(up.c.books(),{...prior.c.books(),roof:0});up.step(1740);assert(up.c.roof!.save().rain>0);
// Save a real world visit with a parked trip, then discard both ends. Every
// fresh visit rehydrates the receiver as well as the pending source bytes.
const initial=stream();initial.step(1968);let t=1968;
const body=JSON.stringify({fair:t,north:initial.save(),units:[{t:"flatbed"}]});
let raw=JSON.stringify({drive:1,sum:sha256Text(body),body});
const disk={getItem:(k:string)=>{assert.equal(k,key);return raw},setItem:(k:string,s:string)=>{assert.equal(k,key);raw=s}};
for(const end of [1968,1974,2280,2424,2424,2520,7199,9600]){
 const v=visitWorld(()=>t,()=>disk)!,s=stream();assert(v.attach(s));assert.deepEqual(s.save(),initial.save());
 t=end;s.step(t);initial.step(t);assert(v.flush());s.dispose();
 const a=JSON.parse(JSON.parse(raw).body);assert.equal(a.units[0].t,"flatbed");assert.deepEqual(a.north,clone(initial.save()));
}
const r=roofDrain(retention(false)),unchanged=r.save();assert.throws(()=>r.step(-1));assert.deepEqual(r.save(),unchanged);
console.log("Roof and receiver passed",cuts,"paired restarts, strict retries, migration, corruption, eight page visits and two storms.");
