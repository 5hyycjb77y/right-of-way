import assert from "node:assert/strict";
import {commissioning,createBeacon,createPour,createTimeTrial,createYardTag,type Clock,type CrewInfo,type Mode} from "../modes";
const sides=Array.from({length:8},(_,i):CrewInfo=>({id:"rig-"+i,team:"side-"+i%2,machine:"flatbed"}));
const coop=sides.map(c=>({...c,team:"crew"}));
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const beacon={pickup:{x:0,y:0,r:1000},pads:{"side-0":{x:5000,y:0,half:1000},"side-1":{x:-5000,y:0,half:1000}}};
let boundaryReads=0;
function check<S extends Clock>(mode:Mode<S>,seed:number,crews:CrewInfo[],end:number){
 const original=mode.init(seed,crews);
 const split=61+(seed*73)%Math.max(1,end-122);
 const advance=mode.onTick!;
 let a=advance(original,split),b=clone(a);
 for(const tick of [end-1,end,end+1]){
  a=advance(a,tick);b=advance(b,tick);
  assert.deepEqual(a,b,mode.id+" JSON reducer at "+tick);
  assert.equal(mode.result(a).over,tick>=end,mode.id+" deadline at "+tick);
  assert(Object.values(mode.score(a)).every(Number.isFinite));
  boundaryReads++;
 }
}
const [start="8000",count="2000"]=process.argv.slice(2);
assert(Number.isInteger(+start)&&Number.isInteger(+count)&&+start>=8000&&+count>0&&+start+ +count<=10000);
let checked=0;
for(let seed=+start;seed<+start+ +count;seed++){
 check(createBeacon(beacon),seed,sides,18000);
 check(createBeacon(beacon,{overtimeTicks:3600}),seed,sides,21600);
 check(createYardTag("classic"),seed,sides,16200);
 check(createYardTag("infection"),seed,sides,14400);
 check(createPour(),seed,sides,25200);
 check(commissioning,seed,coop,18000);
 check(createTimeTrial(5),seed,sides,10800);
 checked+=7;
}
console.log(JSON.stringify({start:+start,count:+count,checks:checked,boundaryReads,scope:"zero-event mode reducer and seeded JSON continuation (not installed 60 Hz gameplay)"}));
