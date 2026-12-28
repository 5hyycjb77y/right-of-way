import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Scene} from "three";
import {installCreek} from "../station9/creek-play";
import {retention} from "../station9/ditch-retention";
import {shower,northRoad} from "../station9/job-weather";
import {key,visitWorld} from "../station9/drive-save";
import {open as openTrip} from "./resume/open";
import {sha256Text} from "../station9/flood-engine/hash.mjs";
import {layouts} from "../station9/ternwater";
import {front} from "../station9/clouds";
import {bypass} from "../station9/crossing";

const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<main/>").window.document;
Object.assign(globalThis,{document:doc});
const plan=(i:number)=>shower(5308,i);
function stream(){
 return installCreek(new Scene(),doc.createElement("div"),{obstacles:[],person:()=>undefined},()=>[],plan,
  {pools:retention(false),update(){},dispose(){}},false);
}
const envelope=(t:object)=>{
 const body=JSON.stringify(t);
 return JSON.stringify({drive:1,sum:sha256Text(body),body});
};
const parked={tick:162,units:[{t:"pickup",c:{pose:{x:210,y:-365}}}],who:{who:2},ferry:{held:true}};
let raw:string|null=null,now=0;
const db={getItem:(k:string)=>{assert.equal(k,key);return raw},setItem:(k:string,v:string)=>{assert.equal(k,key);raw=v}};
const open=()=>visitWorld(()=>now,()=>db);
const blank=open()!;
assert(blank.attach(stream()));assert(blank.flush());
assert.equal(JSON.parse(JSON.parse(raw!).body).clockOnly,true);
const ref=stream();
assert(ref.pumps.arm(layouts[0],"west"));
raw=envelope({...parked,north:ref.save(),fair:0});
const weather=northRoad();
for(const tick of [1,539,540,907,1373,2280,3713,7201,8965,15123]){
 const visit=open()!,s=stream();
 assert.equal(visit.start,now);assert(visit.attach(s));
 assert.deepEqual(s.save(),ref.save());
 s.take({shared:true,raining:false,closed:false,tick(){},dispose(){}});
 while(now<tick){s.step(++now);visit.step()}
 ref.step(now);
 assert.equal(s.pumps.raining,weather(now).raining);
 assert.deepEqual(s.save(),ref.save());
 assert(visit.flush());
 const {fair,north,...rest}=JSON.parse(JSON.parse(raw!).body);
 assert.equal(fair,tick);assert.deepEqual(rest,parked);
 assert.deepEqual(north,JSON.parse(JSON.stringify(ref.save())));
 s.dispose();
}
assert(ref.north().sent>0);
const second=open()!;assert(second.attach(stream()));
raw="another tab";assert(!second.flush());assert.equal(raw,"another tab");
for(const bad of ["{",'{"drive":2}',envelope({fair:-1,units:[]}),envelope(parked)+"x"]){
 raw=bad;assert.equal(open(),undefined);assert.equal(raw,bad);
}
for(const bad of [{version:3},{...ref.save(),seed:42},{...ref.save(),hillSeal:"broken"}]){
 raw=envelope({...parked,fair:now,north:bad});const v=open()!;
 assert(!v.attach(stream()));assert(!v.flush());
}
assert.equal(visitWorld(()=>0,()=>{throw Error("blocked")}),undefined);
const lastHandoff=now;
// A receipt is part of the trip. A repaired lift alone carries no flour.
now=300;
raw=envelope({...parked,fair:now});
const first=open()!,weatherOnly={resume:()=>true,save:()=>({})};
assert(first.attach(weatherOnly));assert.equal(first.ridge.read().stock,4);
assert(first.ridge.receive(now));first.step();
assert.deepEqual(first.ridge.read(),{at:300,stock:7,kept:true});
const again=open()!;assert(again.attach(weatherOnly));assert(!again.ridge.receive(301));
now=600;again.step();assert.deepEqual(again.ridge.read(),first.ridge.read());
assert.deepEqual(JSON.parse(JSON.parse(raw).body),{...parked,fair:600,north:{},ridge:{version:1,at:300}});
for(const ridge of [{version:2,at:1},{version:1,at:601},{version:1,at:-1},null]){
 raw=envelope({...parked,fair:now,ridge});
 const v=open()!;assert(v.attach(weatherOnly));assert.equal(v.ridge.read().stock,null);
 assert(!v.ridge.receive(now));assert(v.flush());assert.deepEqual(JSON.parse(JSON.parse(raw).body).ridge,ridge);
}
raw=envelope({...parked,fair:now});
const noSpace=visitWorld(()=>now,()=>({...db,setItem(){throw Error("quota")}}))!;
assert(noSpace.attach(weatherOnly));assert(noSpace.ridge.receive(now));assert(!noSpace.flush());
assert(!noSpace.ridge.read().kept);assert.equal(JSON.parse(JSON.parse(raw).body).ridge,undefined);
const stale=open()!;assert(stale.attach(weatherOnly));raw="another tab";
assert(stale.ridge.receive(now));assert(!stale.flush());assert(!stale.ridge.read().kept);assert.equal(raw,"another tab");
// Walk-up service uses the full drive instead of a visit. Old repair flags
// are independent, including when a direct visit created a clock-only trip.
const disk=new Map([["row.xl.high-lift.1",JSON.stringify({version:1,repaired:true})]]);
const full=openTrip(disk);
assert.equal(full.drive.ridge.read().stock,4);
full.seat.fair=123;assert(full.drive.ridge.receive(123));full.leave();
const restored=openTrip(disk);
assert.deepEqual(restored.drive.ridge.read(),{at:123,stock:7,kept:true});
assert(!restored.drive.ridge.receive(124));restored.leave();
assert.equal(openTrip(disk).drive.ridge.read().at,123);
raw=null;
const direct=open()!;assert(direct.attach(weatherOnly));assert(direct.ridge.receive(now));assert(direct.flush());
disk.set(key,raw!);
assert.deepEqual(openTrip(disk).drive.ridge.read(),{at:now,stock:7,kept:true});
assert.equal(bypass(.18),0);assert(bypass(.82)>2);
assert.deepEqual(front(540,540,1740),{cover:1,wet:0});
assert.deepEqual(front(1500,540,1740),{cover:1,wet:1});
assert.deepEqual(front(4500,540,1740),{cover:0,wet:0});
console.log("10 exact trip handoffs through tick",lastHandoff,"including active wet well, channel, hill, stale/newer/blocked storage and cloud phase");
console.log("Ridge Bakery: shared save boundary, direct visit, walk-up, old repair, stale tab, failed write and duplicate delivery passed.");
