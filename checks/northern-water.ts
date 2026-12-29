// zsh heavy.sh zsh checks/run.sh northern-water
import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {creek,low} from "../station9/creek";
import {installCreek} from "../station9/creek-play";
import {retention} from "../station9/ditch-retention";
import {elapsed,northernWater,seal} from "../station9/northern-water";
import {waterSlice} from "../station9/ternwater";
import {open} from "./resume/open";
import {key} from "../station9/drive-save";
import {rationalRunoff} from "../../../moves-answer/packages/bim-pack-civil/src/runoff";
import {fromCanonical} from "../../../moves-answer/packages/bim-units/src/index";
import kernel from "../station9/northern-routing.json";

Object.assign(globalThis,{location:{search:"?map=works-xl&shift=free&mode=solo"}});
const hills=require("../station9/headwaters"),grade=require("../station9/creek-grade");
const {derive}=require("./northern-terrain.mjs");
const {kernel:actual,summary}=derive(hills,grade);
assert.deepEqual(actual,kernel);
console.log("Live terrain",summary.totalCells,summary.capturedM2,summary.lagS);

// A full, non-circular reference timeline, independent of queue wrap and
// checkpoint layout. Compare every second, including the following storm.
const h=northernWater(),plain=creek(),river=creek();
const opts={soak:25,sea:low,blocked:true,boards:true,large:false};
const due=new Float64Array(7200);
let prior=0,peak=0,at=0,first=-1,last=0,above=0,base=0;
for(let t=0;t<due.length;t++){
 const wet=t<600||t>=3600&&t<4200;
 plain.step(1,wet,opts);river.step(1,wet,opts,undefined,h);
 const a=plain.books(),b=river.books(),r=h.books();
 const rain=Math.round(((a.input-a.initial-(t+1)*75000000)/1222000))*kernel.areaM2;
 assert.equal(r.rain,rain);
 const net=rain-Math.floor(rain/4),diff=net-prior;
 prior=net;
 if(diff){
  const each=Math.floor(diff/kernel.areaM2);
  let rest=diff%kernel.areaM2;
  for(const [lag,area] of kernel.travelSecondsAndAreaM2){
   const plus=Math.min(rest,area);rest-=plus;
   due[t+30+lag]+=each*area+plus;
  }
 }
 assert.equal(r.rate,due[t]);
 assert.equal(b.input-a.input,r.sent);
 assert.equal(a.input+r.rain+b.tide,b.out+b.verge+b.channel+b.soil+r.loss+r.detained+r.moving);
 if(t<32)assert.deepEqual(plain.depth,river.depth);
 if(t<3600){
  above=Math.max(above,river.depth[3]);base=Math.max(base,plain.depth[3]);
  if(r.rate>peak){peak=r.rate;at=t}
  if(r.rate){if(first<0)first=t;last=t}
 }
 if(t===2399)assert.equal(r.moving+r.detained,56998486851);
 if(t===5999)assert.equal(r.moving+r.detained,56998475960);
 if(t===3599){
  assert.deepEqual([first,at,last,peak,r.sent,r.moving,r.detained],[32,1583,2863,1173103016,1693894670943,0,0]);
  // Civil's constant intensity gives net source volume, not arrival timing.
  const q=rationalRunoff(.75,fromCanonical("rainfall_intensity",8483333/600/1e9),fromCanonical("area",kernel.areaM2));
  assert(Math.abs(q*600*1e9-r.sent)<1);
  assert(above>base);
  console.log({first,at,last,peak,above,base,sourceM3s:q,...r});
 }
}
assert.equal(h.books().sent,3387789341885);

const plan=(i:number)=>({start:(8+i%5)*60,duration:(28+i%7)*60});
let seconds=0;
for(let s=0;s<35*7200;s+=6){
 assert.equal(elapsed(s,plan),seconds);
 seconds+=waterSlice(s,plan).seconds;
}
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<main></main>").window.document;
function make(roof=true){
 return installCreek({userData:{}} as any,doc.createElement("div"),{obstacles:[],person:()=>undefined},()=>[],plan,
  {pools:retention(false),update(){},dispose(){}},false,5308,roof);
}
const disk=new Map<string,string>(),d=open(disk),a=make();
d.drive.attachNorth(a);
d.seat.fair=1703;a.step(1703);d.leave();
assert(a.north().detained>0&&a.north().moving>0&&a.north().sent>0);
const raw=disk.get(key)!,e=open(new Map(disk)),b=make();e.drive.attachNorth(b);
assert.deepEqual(a.save(),b.save());
console.log("Trip bytes",Buffer.byteLength(raw),"in-flight checkpoint",b.north());
for(let tick=1704;tick<=21900;tick+=6){
 if(tick===5352)a.s.soak=b.s.soak=81;
 a.step(tick);b.step(tick);
 assert.deepEqual(b.north(),a.north());assert.deepEqual(b.c.save(),a.c.save());
 if(tick%1200===0)assert.deepEqual(b.save(),a.save());
}
const snap=a.save();
for(const damage of [(v:any)=>v.hill.next++,(v:any)=>v.hill.model="other",(v:any)=>v.hill.travel[9]++,
 (v:any)=>v.ledger.northernUl++,(v:any)=>v.hill.carry=100,(v:any)=>v.hill.hold.pop()]){
 const bad=structuredClone(snap);damage(bad);bad.hillSeal=seal(bad.hill,bad.seed,bad.seen);
 const empty=make(),before=empty.save();assert(!empty.resume(bad,snap.seen));assert.deepEqual(empty.save(),before);
}
const changed=structuredClone(snap);changed.hill.travel.reverse();
assert(!make().resume(changed,snap.seen));
// A v1 record predates the roof. A v4 ledger with a v1 label must be rejected.
const wrong=make();wrong.s.soak=100;wrong.step(4200);
const relabelled:any=wrong.save();relabelled.version=1;delete relabelled.hill;delete relabelled.hillSeal;
const guarded=make(),untouched=guarded.save();assert(!guarded.resume(relabelled,4200));assert.deepEqual(guarded.save(),untouched);
const old=make(false);old.s.soak=100;old.step(4200);
const v1:any=old.save();v1.version=1;delete v1.hill;delete v1.hillSeal;
const upgrade=make(false);assert(upgrade.resume(v1,4200));assert.deepEqual(upgrade.c.save(),old.c.save());
assert(guarded.resume(v1,4200));assert.equal(guarded.save().version,4);assert.equal(guarded.north().rain,0);
assert.equal(upgrade.north().rain,0);upgrade.s.soak=25;upgrade.step(7200);assert.equal(upgrade.north().sent,0);
upgrade.step(9000);assert(upgrade.north().sent>0);
console.log("Every arrival, all nine reaches, soak change, 35 clocks, corruption checks and old trip passed.");
