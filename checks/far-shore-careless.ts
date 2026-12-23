// Forty careless drives of 25 s each from places along the street: random gas and steering, into every wall. About a minute.
// rc.sh <you> far-shore-careless [runs]   --fault=hole takes a metre-wide strip out of the road, for the check only, and must turn it red.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stage} from "./klitsa-trip";
import {wheelContacts} from "../station9/tracks";
import {inside,hillHeight} from "../station9/inlet";
import type {Step} from "./trip/session";
const marks=JSON.parse(readFileSync("checks/trip/shore-marks.json","utf8")),tape=JSON.parse(readFileSync("checks/trip/shore.json","utf8")) as Step[],fault=process.argv.includes("--fault=hole");
const s=stage(true,true),u=s.truck,wheels=wheelContacts("flatbed"),runs=Number(process.argv.find(a=>/^\d+$/.test(a))??40);Object.assign(u.c.pose,{x:500000,y:-536000,h:-90});
const ground=(x:number,n:number)=>inside(x,n,0)&&!(fault&&Math.abs(n+830)<.5),at=(x:number,n:number)=>"E "+x.toFixed(2)+" N "+n.toFixed(2);
// Follow the recorded drive and keep a place to start from every so often.
const from=marks.west+260,to=marks.lookout+1500,gap=Math.floor((to-from)/runs),saves:any[]=[];let n=0;
for(const [k,g,t] of tape)for(let i=0;i<k&&n<=to;i++){if(n>=from&&(n-from)%gap===0)saves.push(s.berth.save());s.step(g,t);n++}
let seed=11;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
let ticks=0,jump=0;const bad:string[]=[],met=new Map<string,number>(),seen=new Set<string>();
for(let run=0;run<runs;run++){
 s.berth.load(saves[run],u);let gas=1,turn=0,left=0,px=s.p().x,pn=s.p().y;
 for(let t=0;t<1500;t++){
  if(!left--){gas=rand()<.62?1:rand()<.8?-1:0;turn=rand()<.42?0:rand()<.5?1:-1;left=20+rand()*170}
  s.step(gas as any,turn as any);ticks++;const p=s.p(),here="run "+run+" tick "+t+" ";jump=Math.max(jump,Math.hypot(p.x-px,p.y-pn));px=p.x;pn=p.y;
  if(!Number.isFinite(p.x+p.y+p.z)||p.x<370||p.x>540||p.y<-900||p.y>-500){bad.push(here+"ran away");break}
  if(!s.berth.current){
   if(!p.supported)bad.push(here+"not held up at "+at(p.x,p.y));
   if(p.y< -700&&p.x<490)for(const [f,l] of wheels){const x=p.x+Math.cos(p.h)*f-Math.sin(p.h)*l,m=p.y+Math.sin(p.h)*f+Math.cos(p.h)*l;if(!ground(x,m))bad.push(here+"a wheel off the ground at "+at(x,m));else if(Math.abs(hillHeight(x,m)-p.z)>1.2)bad.push(here+"a wheel far above or below at "+at(x,m))}
  }
  seen.add(Math.floor(p.x/4)+","+Math.floor(p.y/4));const m=/Malahat \/ (.*?)( \d+)?$/.exec(u.notice??"");if(m)met.set(m[1],(met.get(m[1])??0)+1);
 }
 // Wherever that ended, some three seconds of gas and steering must still move it a metre.
 const p=s.p(),end=s.berth.save();let best=0;for(const g of [1,-1])for(const t of [0,1,-1]){s.berth.load(end,u);const a=s.p();for(let i=0;i<180;i++)s.step(g as any,t as any);const b=s.p();best=Math.max(best,Math.hypot(a.x-b.x,a.y-b.y))}
 if(best<1)bad.push("run "+run+" ends trapped at "+at(p.x,p.y)+", heading "+(p.h*180/Math.PI).toFixed(0));
}
console.log((bad.length?"RED  ":"ok   ")+runs+" careless drives, "+ticks+" ticks over "+seen.size+" patches of 4 m: "+(bad[0]??"every wheel on the ground on every tick, never trapped")+(bad.length>1?" and "+(bad.length-1)+" more":"")+". Largest move in a tick "+(1000*jump).toFixed(0)+" mm. Stopped by: "+[...met.keys()].join(", "));
assert.ok(met.size>4,"it met the walls");assert.deepEqual(bad.slice(0,3),[]);assert.ok(jump<.2);console.log("No holes.");
