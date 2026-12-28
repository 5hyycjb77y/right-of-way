import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Scene} from "three";
import {installCreek} from "../station9/creek-play";
import {retention} from "../station9/ditch-retention";
import {shower,northRoad} from "../station9/job-weather";
import {key,visitWorld} from "../station9/drive-save";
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
assert.equal(bypass(.18),0);assert(bypass(.82)>2);
assert.deepEqual(front(540,540,1740),{cover:1,wet:0});
assert.deepEqual(front(1500,540,1740),{cover:1,wet:1});
assert.deepEqual(front(4500,540,1740),{cover:0,wet:0});
console.log("10 exact trip handoffs through tick",now,"including active wet well, channel, hill, stale/newer/blocked storage and cloud phase");
