import "./xl-globals";
import assert from "node:assert/strict";
import {northRoad,type Action} from "../station9/job-weather";
import {bankState,fixtures,spills,barrier,touches,installBank} from "../station9/job-bank";
import {practice} from "../machines/free";
import {site} from "../station9/site";
import * as T from "three";
import {createRequire} from "node:module";
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<div id='bank'></div>").window.document;
Object.assign(globalThis,{document:doc});
const log:Action[]=[{tick:2040,kind:"open"},{tick:2490,kind:"close"},{tick:2520,kind:"take"},{tick:2650,kind:"west"},{tick:2820,kind:"take"},{tick:3000,kind:"east"}];
for(const seed of [0,1,5308,17171,4294967295]){
 const live=northRoad(seed,log);
 for(let t=0;t<=15000;t+=6){
  const w=live(t);
  assert.equal(w.depthM.reduce((n,h)=>n+Math.round(h*1e9),0)+w.drainedUL+w.soakedUL+(w.tailUL??0),w.rainUL);
  if(t%534===0||t%7200===7194){
   assert.deepEqual(w,northRoad(seed,log)(t));
   if(t%7200===7194)assert.equal(w.depthM[0]+(w.tailUL??0),0);
  }
 }
 for(const t of [1476,2028,2454,9990,0])assert.deepEqual(live(t),northRoad(seed,log)(t));
}
console.log("PASS 12505 water steps and random seeks, integer microlitres");
let tick=0,p={x:22,y:1.1};
const scene=new T.Scene(),world=site(),root=doc.getElementById("bank");
const events:Action[]=[],start=world.obstacles.length;
const bank=installBank(scene,root,{obstacles:world.obstacles,person:()=>p},()=>tick,()=>[],events,5308);
assert(!scene.userData.bankStops(22,1.1));assert(scene.userData.bankStops(22,.65));
const read=northRoad(5308,events);
for(const a of log){
 tick=a.tick;
 p=a.kind==="take"?{x:27,y:4.2}:a.kind==="west"||a.kind==="east"?{x:fixtures[a.kind].x,y:3.1}:{x:22,y:1.1};
 bank.step(read(tick));root.querySelector("button").click();
}
assert.deepEqual(events,log);assert(scene.userData.bankStops(34,2));assert(scene.userData.bankStops(36,2));
assert(!spills(northRoad()(2280),bankState(events,3000)));
bank.dispose();assert.equal(world.obstacles.length,start);
console.log("PASS actual panel actions, wheel approach and bag solids");
function drive(open:boolean){
 const world=site(),g=practice(["flatbed","pumper"],world),u=g.units[0];
 Object.assign(u.c.pose,{x:21000,y:8000,h:0});Object.assign(g.units[1].c.pose,{x:200000,y:200000,h:0});
 const timeline=open?log:[],read=northRoad(5308,timeline);
 const panel=installBank(scene,root,{obstacles:world.obstacles,person:()=>undefined},()=>tick,()=>g.units,timeline,5308);
 for(let t=1800;t<=2700;t++){
  tick=t;const w=read(t);panel.step(w);
  g.step([{throttle:u.c.pose.x<46000?1:0},{}]);
  if(t%60===0)console.log(t,open?"wheel":"control",w.depthM[0].toFixed(4),w.tailUL??0,u.c.pose.x,u.notice);
 }
 panel.dispose();return u.c.pose.x;
}
assert(drive(false)<27000);assert(drive(true)>40000);
console.log("PASS crossing unlocked");
for(const k of ["gate","west","east","stock"] as const){
 const w=site(),q=fixtures[k],b=barrier("Barrier "+k,q);w.obstacles.push(b);
 const g=practice(["flatbed","pumper"],w),u=g.units[0];
 Object.assign(u.c.pose,{x:q.x*1000,y:-14000,h:90});Object.assign(g.units[1].c.pose,{x:200000,y:200000,h:0});
 for(let t=0;t<210;t++)g.step([{throttle:1},{}]);
 assert(u.notice.includes("Barrier "+k),u.notice);
 assert(u.c.pose.y+6340<=(q.y-q.d/2)*1000);
 console.log(k,u.notice,u.c.pose.y);
}
import {Roll} from "../station9/roll";
import {floorAt} from "../station9/footing";
import {occupied} from "../station9/job-bank";
const truck=practice(["flatbed","pumper"],site()).units[0];
for(const [y,which] of [[13350,false],[13100,true]] as const){
 Object.assign(truck.c.pose,{x:30000,y,h:0});assert.equal(occupied([truck],fixtures.road),which);
}
for(const k of ["gate","west","east"] as const){
 const chair=new Roll(),q=fixtures[k];let p={x:q.x,y:6,z:0},heading=-Math.PI/2;
 let grate=false;
 for(let i=0;i<220;i++){
  const next=chair.step(p,heading,0,-1,false,a=>floorAt(a.x,a.y),a=>touches(q,a.x,a.y));
  p=next.pos;heading=next.heading;
  if(Math.abs(p.y-4.3)<.1)grate=true;
 }
 assert(grate&&p.y>q.y+.3&&p.y<q.y+2.3);
 console.log("Chair crossed approach and stopped at",k,p);
}
