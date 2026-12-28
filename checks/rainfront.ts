// zsh heavy.sh zsh checks/run.sh rainfront
import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Scene} from "three";
import {northernWater,seal,elapsed} from "../station9/northern-water";
import {retention} from "../station9/ditch-retention";
import {installCreek} from "../station9/creek-play";
import {areas,creek,low} from "../station9/creek";
import {shower} from "../station9/job-weather";
import {waterSlice} from "../station9/ternwater";
import {position,stations,rainField,isWet} from "../station9/rainfront";
import bands from "../station9/rain-bands.json";
import {rationalRunoff} from "../../../moves-answer/packages/bim-pack-civil/src/runoff";
import {fromCanonical} from "../../../moves-answer/packages/bim-units/src/index";

const plan=(i:number)=>shower(5308,i);
const doc=new (createRequire(__filename)("jsdom").JSDOM)("<main/>").window.document;
function open(){
 return installCreek(new Scene(),doc.createElement("div"),{obstacles:[],person:()=>undefined},()=>[],plan,
  {pools:retention(false),update(){},dispose(){}},false);
}
const offsets=[-59,-85,-111,-137,-41,-24,-14,0,8,16,26,43,47];
const stationArea=[...bands.map(b=>b.area),...areas];
const sum=(v:number[])=>v.reduce((s,n)=>s+n,0);
assert.equal(stations.length,13);
assert.equal(sum(stationArea),1488231);
const river=open(),uniform=creek(retention(false)),legacy=northernWater();
river.s.soak=0;
const opts={soak:0,blocked:false,sea:low,boards:true,large:false};
// Independent linear timeline. A uniform one-square-metre native gauge
// provides the pulse. Schedule each donor cell by its own arrival lag.
const due=new Float64Array(7800),reference=creek(),pulse:number[]=[];
let prev=0;
for(let second=0;second<1200;second++){
 reference.step(1,true,opts);
 const {input,initial}=reference.books();
 const v=(input-initial-(second+1)*75000000)/sum(areas);
 pulse.push(v-prev);prev=v;
}
let migrated:ReturnType<typeof open>|undefined;
let hillGross=0,townGross=0,sent=0,first=-1;
for(let cycle=0;cycle<2;cycle++){
 const p=plan(cycle),on=cycle*2400+Math.floor(p.start*1800/(7200-p.duration));
 for(let k=0;k<600;k++)for(let i=0;i<bands.length;i++){
  const t=on+offsets[i]+k+30;
  for(const [lag,m2] of bands[i].bins)due[t+lag]+=m2*pulse[cycle*600+k];
 }
 for(let tick=cycle*7200;tick<(cycle+1)*7200;tick+=6){
  const {wet,seconds}=waterSlice(tick,plan),time=elapsed(tick,plan);
  const age=position(tick,plan);
  for(let i=0;i<13;i++){
   const k=time-on-offsets[i];
   assert.equal(isWet(age,stations[i]),k>=0&&k<600);
   for(let j=0;j<seconds;j++)if(k+j>=0&&k+j<600){
    const volume=stationArea[i]*pulse[cycle*600+k+j];
    if(i<4)hillGross+=volume;else townGross+=volume;
   }
  }
  for(let t=time;t<time+seconds;t++){sent+=due[t];if(first<0&&sent)first=t}
  river.step(tick+6);uniform.step(seconds,wet,opts,undefined,legacy);
  const h=river.north(),c=river.c.books();
  assert.equal(h.rain,hillGross);assert.equal(h.sent,sent);
  assert.equal(h.rate,due[time+seconds-1]);
  assert.equal(c.input-c.initial-(time+seconds)*75000000-sent,townGross);
  assert.equal(hillGross+townGross+c.initial+(time+seconds)*75000000+c.tide,
   c.out+c.channel+c.verge+c.soil+h.detained+h.moving+h.loss);
  if(tick===1500){
   // The actual v2 shape with undelivered water on the old travel curve.
   const v2=legacy.save(),up=open(),at=tick+6;
   assert(up.resume({version:2,seed:5308,seen:at,soak:0,boards:true,sea:low,ledger:uniform.save(),hill:v2,hillSeal:seal(v2,5308,at)},at));
   assert(!up.moving(at));assert(up.moving(7200));
   const u=open();assert(u.resume(up.save(),at));
   u.step(7200);up.step(7200);assert.deepEqual(u.save(),up.save());
   migrated=up;
  }
 }
 assert.equal(legacy.books().rain,hillGross);
 assert.equal(uniform.books().input-legacy.books().sent,river.c.books().input-sent);
 if(!cycle){
  assert.deepEqual(migrated!.c.save(),uniform.save());
  assert.deepEqual(migrated!.north(),legacy.books());
  migrated!.step(7500);assert(migrated!.north().rain>hillGross);
  assert.equal(first,on-59+30+2);
  console.log({firstArrival:first,roadOnset:on,hillGross,townGross,sent});
 }
}
const s=open();s.step(480);
assert(s.north().sent>0);assert.equal(s.pools!.total(),0);
const saved=s.save(),copy=open();
for(const bad of [(a:typeof saved)=>a.field.carry[0]+=.001,(a:typeof saved)=>a.field.from=7200,
 (a:typeof saved)=>a.field.model="other",(a:typeof saved)=>a.hill.layers![0][0]++]){
 const broken=structuredClone(saved);bad(broken);assert(!copy.resume(broken,480));
}
assert(copy.resume(saved,480));
for(const tick of [539,540,1440,2250,2280,3400,7200,9900,14400]){
 if(tick===2250)s.s.soak=copy.s.soak=67;
 s.step(tick);copy.step(tick);assert.deepEqual(s.save(),copy.save());
}
const full=open();full.step(3300);
const q=sum(bands.map(b=>rationalRunoff(.75,fromCanonical("rainfall_intensity",sum(pulse.slice(0,600))/600/1e9),fromCanonical("area",b.area))));
assert(Math.abs(q*600*1e9-(full.north().rain-full.north().loss))<1);
for(let i=0;i<35;i++){
 const schedule=()=>({start:(8+i%5)*60,duration:(28+Math.floor(i/5))*60});
 const f=rainField(),on=Math.floor(schedule().start*1800/(7200-schedule().duration));
 const total=stations.map(()=>0);
 for(let t=0;t<2400;t++){
  const age=t-on,z=f.sample(age,50.9/3.6,pulse[age]&&age<600?pulse[age]:0);
  [...z.hills,...z.town].forEach((v,j)=>{total[j]+=v;assert.equal(v>0,t>=on+offsets[j]&&t<on+offsets[j]+600)});
 }
 assert(total.every(v=>v===8483333));
}
console.log("35 storm shapes, 13 gauges, two exact arrival histories, old trip, restart, corruption, changed soak and Civil volume passed.");
