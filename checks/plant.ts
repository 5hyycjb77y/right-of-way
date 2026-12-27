import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {Scene,Mesh} from "three";
import {plantEnabled,plantHit,pads,structures,plantContacts,route,walkLoop,truckLane,paved} from "../station9/plant";
import {X,mouth} from "../station9/creek-grade";
import type {Site} from "../machines/free";
import type {Foot} from "../station9/footing";
const query="?map=works-xl&mode=solo&shift=free&start=plant";
Object.assign(globalThis,{location:{search:query}});
assert(plantEnabled());
for(const suffix of ["&plant=0","&creek=0","&weather=1"]){
 location.search=query+suffix;assert(!plantEnabled());
}
location.search=query;
const {site}=require("../station9/site") as typeof import("../station9/site");
const {practice}=require("../machines/free") as typeof import("../machines/free");
const {occupied}=require("../station9/job-bank") as typeof import("../station9/job-bank");
const {installCreek}=require("../station9/creek-play") as typeof import("../station9/creek-play");
const {cutWidth}=require("../station9/creek-view") as typeof import("../station9/creek-view");
const {Roll}=require("../station9/roll") as typeof import("../station9/roll");
const {tread,footing,floorAt}=require("../station9/footing") as typeof import("../station9/footing");
const {plantView}=require("../station9/plant-view") as typeof import("../station9/plant-view");
const {plants,species}=require("../station9/tree-solids") as typeof import("../station9/tree-solids");
const world=site(true,false,undefined,true,true,true);
const withYard=plants(false);location.search=query+"&plant=0";
const before=plants(false);location.search=query;
const absent=before.filter(b=>!withYard.some(t=>t.id===b.id));
assert(absent.every(t=>species[t.model].kind!=="trunk"&&paved(t.x,t.y)));
console.log("Paving omits",absent.length,"shrubs or ground plants, zero trunks");
function bounds(o:Site["obstacles"][number]){
 const e=(o.clearance??0)/1000;
 if(o.kind==="post")return {x:o.at[0]/1000,y:o.at[1]/1000,w:2*(e+o.radius/1000),d:2*(e+o.radius/1000),h:o.z[1]/1000,id:o.id};
 const a=(o.rotDeg??0)*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
 const w=(o.x[1]-o.x[0])/1000,d=(o.y[1]-o.y[0])/1000;
 return {x:(o.x[1]+o.x[0])/2000,y:(o.y[1]+o.y[0])/2000,w:w*c+d*s+2*e,d:w*s+d*c+2*e,h:o.z[1]/1000,id:o.id};
}
const existing=world.obstacles.map(bounds);
for(const [l,b,r,t] of [...pads,[-73,15,-38,49]]){
 const [gap,id]=existing.map(o=>[Math.hypot(Math.max(l-o.x-o.w/2,o.x-r-o.w/2,0),Math.max(b-o.y-o.d/2,o.y-t-o.d/2,0)),o.id] as const).sort((a,b)=>a[0]-b[0])[0];
 assert(gap>=1,id);assert(l>X+cutWidth&&b>=15&&t<470);
 console.log([l,b,r,t],"closest existing obstacle",id,gap.toFixed(3),"m, east of creek mesh by",l-X-cutWidth,"m");
}
for(const [i,b] of structures.entries()){
 assert(plantHit(b.x,b.n));
 for(const a of structures.slice(0,i))assert(Math.abs(b.x-a.x)>(a.w+b.w)/2||Math.abs(b.n-a.n)>(a.d+b.d)/2);
}
const {marks}=require("../station9/rides") as typeof import("../station9/rides");
for(const [type,m] of Object.entries(marks)){
 assert(pads.every(([l,b,r,t])=>m.x<l-8||m.x>r+8||m.y<b-8||m.y>t+8),type+" is parked on the yard");
 assert(Math.abs(m.x-X)>cutWidth+8||m.y>478,type+" is parked in the creek");
}
const [e,n]=route.at(-1)!;
assert(n<mouth&&Math.abs(e-X)<Math.min(95,1+.45*(mouth-n)));
assert(route.every(([x])=>x>X+cutWidth));
console.log("Separate outfall",e,n,"in inlet flare. Buried alignment is schematic.");
const {JSDOM}=createRequire(__filename)("jsdom");
const win=new JSDOM("<main></main>").window;
win.HTMLCanvasElement.prototype.getContext=()=>({fillRect(){},fillText(){}});
Object.assign(globalThis,{document:win.document});
const scene=new Scene(),model=plantView(scene);
let count=0;
scene.traverse(m=>{if(m instanceof Mesh){assert(!Array.isArray(m.material)&&!m.castShadow);count++}});
assert(count>0&&count<=20);console.log(count,"single-material meshes including signs and marker, no shadow pass");
world.obstacles.push(...plantContacts());
const stream=installCreek(scene,document.querySelector("main")!,{obstacles:world.obstacles,person:()=>undefined},()=>[],()=>({start:240,duration:1800}),{update(){},dispose(){}},false);
const ctrl={closed:true,raining:false,tick(){},dispose(){}};
assert(stream.take(ctrl));
const stop=(p:Foot)=>plantHit(p.x,p.y)||!!scene.userData.bankStops(p.x,p.y);
const legs=[[-22,10],[-56.9,10],...walkLoop,[-56.9,10],[-22,10]];
function visit(){
 for(let i=1;i<legs.length;i++){
  const [x,y]=legs[i-1],[u,v]=legs[i],dx=Math.sign(u-x),dy=Math.sign(v-y),len=Math.hypot(u-x,v-y);
  const chair=new Roll(),heading=Math.atan2(dy,dx);
  let p={x,y,z:floorAt(x,y)!},q=p;
  assert(p.z!==null);
  for(let j=0;j<32;j++)assert(chair.fits(p,j*Math.PI/16,footing,stop),"turn at "+[x,y]);
  for(let j=0;j<Math.round(len*20);j++){
   const next=tread(q,dx*.05,dy*.05,null,stop);assert(next,"walking "+[q.x,q.y]);q=next;
  }
  for(let j=0;j<len*60+80&&(p.x-x)*dx+(p.y-y)*dy<len;j++)p=chair.step(p,heading,dx,dy,false,footing,stop).pos;
  for(const a of [p,q])assert(Math.hypot(a.x-u,a.y-v)<.04,"leg "+i+" stopped at "+[a.x,a.y]);
 }
}
function drive(){
 const sim=practice(["flatbed","pumper"],world),u=sim.units[0];
 Object.assign(sim.units[1].c.pose,{x:220000,y:210000,h:0});
 const lane=truckLane.x,boxes=world.obstacles.map(bounds).filter(o=>o.x+o.w/2> -100&&o.x-o.w/2< -12&&o.y+o.d/2>0&&o.y-o.d/2<55);
 // 12 m radius swept path in 0.5 degree increments with the real truck layers.
 for(const side of [-1,1])for(let j=0;j<=180;j++){
  const a=j*Math.PI/360;
  Object.assign(u.c.pose,{x:1000*(lane+side*12*(1-Math.sin(a))),y:1000*(22-12*Math.cos(a)),h:90+side*(90-j/2)});
  for(const b of boxes)assert(!occupied([u],b),"turn contact "+b.id);
 }
 Object.assign(u.c.pose,{x:lane*1000,y:16000,h:90});
 for(let i=0;i<600&&u.c.pose.y<39000;i++)sim.step([{throttle:1},{}]);
 assert(u.c.pose.y>=39000,"flatbed in "+u.c.pose.y);
 u.c.v=0;
 for(let i=0;i<750&&u.c.pose.y>16000;i++)sim.step([{throttle:-1},{}]);
 assert(u.c.pose.y<=16000,"flatbed out "+u.c.pose.y);
}
for(const closed of [true,false]){
 ctrl.closed=closed;stream.step(closed?1:2);
 assert.equal(!!scene.userData.bankStops(-114,10),closed);
 visit();drive();
 console.log(closed?"Closed":"Open","east approach, complete loop and return on foot and in chair, two flatbed turn sweeps and live drive in/reverse out passed");
}
stream.dispose();model.dispose();assert.equal(scene.children.length,0);
console.log("Plant cleanup passed");
