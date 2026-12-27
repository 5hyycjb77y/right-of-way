import "./xl-globals";
import assert from "node:assert/strict";
import {northJob,tasks,rainAt} from "../station9/crossing";
import {bad,creek,low,high,type Settings} from "../station9/creek";
import {installCreek} from "../station9/creek-play";
import {Roll} from "../station9/roll";
import {floorAt,tread} from "../station9/footing";
import {site} from "../station9/site";
import {practice} from "../machines/free";
import {Scene} from "three";
import {createRequire} from "node:module";
function play(wait:number,tide:number,boost=false){
 const c=creek(),s:Settings={soak:25,sea:tide,boards:true,large:false,blocked:false};
 const w=northJob(c,s);
 const book=()=>{const b=c.books();assert.equal(b.input+b.tide,b.soil+b.channel+b.out+b.verge);assert.notEqual(w.live,"Offline")};
 const tick=()=>{w.tick();book();assert(w.elapsed<480);if(w.isolated()&&!w.failed&&w.gate===0)assert.equal(c.flow[bad],w.dam.rate)};
 assert(!w.started);w.act();w.act();assert(!w.busy);w.pause();tick();assert.equal(w.elapsed,0);w.pause();
 for(let i=0;i<tasks.length;i++){
  const t=tasks[i];assert.equal(t,w.task());assert.equal(w.index,i);assert(w.closed);
  if(t.id==="scoop2"){w.inspect();assert(w.miss);assert.equal(w.count(),2);assert(!w.isolated())}
  if(t.id==="pick"){
   assert(w.isolated());assert.equal(w.count(),4);assert.equal(w.live,"Temporary span");
   if(boost)w.pump();
   let warning=false;
   for(let j=0;j<wait*60&&!w.failed;j++){tick();if(w.stage>=w.dam.crest*.62&&!w.failed)warning=true}
   if(w.failed){assert(w.stage>=w.dam.crest-.05);assert(w.closed);assert(w.raining);assert(w.dam.pumped>0);
    const before=c.books().out;for(let k=0;k<620;k++)tick();assert(c.books().out>before);assert.equal(w.index,i);
    assert(warning);console.log("Breach after warning",w.elapsed,w.stage,w.dam.pumped,c.books());return false}
  }
  w.align();for(let j=0;w.auto&&j<310;j++)tick();
  assert(w.distance()<.01);w.act();assert(w.busy);w.act();
  while(w.busy)tick();
  if(t.id==="third")assert.equal(w.gate,1/3);
  if(t.id==="two")assert.equal(w.gate,2/3);
 }
 assert(w.done()&&!w.closed&&s.large);assert.equal(w.gate,1);assert.equal(w.dam.rate,0);assert(w.dam.pumped>0);assert.equal(w.count(),4);
 console.log("Open",w.elapsed,w.dam.pumped,c.books());return true;
}
assert(play(0,low));assert(play(0,high,true));assert(!play(rainAt+70,low));assert(!play(rainAt+70,high,true));
// A real site obstacle, walker stop and chair stop share the closure.
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<main></main>").window.document;
Object.assign(globalThis,{document:doc});
const scene=new Scene(),world=site(),start=world.obstacles.length;
let person:{x:number;y:number}|undefined={x:-114,y:10},released=false,opened=0;
const parked=practice(["flatbed","pumper"],world);
Object.assign(parked.units[0].c.pose,{x:-114000,y:10000,h:0});
Object.assign(parked.units[1].c.pose,{x:230000,y:340000,h:0});
const stream=installCreek(scene,doc.querySelector("main"),{obstacles:world.obstacles,person:()=>person},()=>parked.units,()=>({start:240,duration:1800}),{update(){},openSpan(){opened++},dispose(){}},false);
const level=northJob(stream.c,stream.s);
const control={get closed(){return level.closed},raining:false,tick(){level.tick()},dispose(){released=true}};
assert(!stream.take(control));person=undefined;assert(!stream.take(control));
parked.units[0].c.pose.x=-103000;person={x:-114,y:10};assert(!stream.take(control));
person={x:-123.8,y:7};assert(stream.take(control));assert.equal(opened,1);assert(!stream.take(control));
const blocked=(p:{x:number;y:number})=>!!scene.userData.bankStops(p.x,p.y);
function traverse(pass:boolean){
 const sim=practice(["flatbed","pumper"],world),u=sim.units[0];
 Object.assign(u.c.pose,{x:-132000,y:10000,h:0});Object.assign(sim.units[1].c.pose,{x:220000,y:210000,h:0});
 for(let j=0;j<480&&u.c.pose.x< -100000;j++)sim.step([{throttle:1},{}]);
 assert.equal(u.c.pose.x> -104000,pass);
 for(const dir of [-1,1])for(const y of [7.5,10,12.5]){
  const chair=new Roll(),h=dir>0?0:Math.PI;
  let a={x:-114-dir*12,y,z:0},b=a;
  for(let k=0;k<1300;k++)a=chair.step(a,h,dir,0,false,p=>floorAt(p.x,p.y),blocked).pos;
  for(let k=0;k<520;k++)b=tread(b,.05*dir,0,null,blocked)??b;
  for(const p of [a,b])assert.equal((p.x+114)*dir>8,pass);
 }
 console.log(pass?"Open":"Closed","chair and walk 3 offsets × 2 directions, flatbed E",u.c.pose.x/1000);
}
traverse(false);
let tick=0;
level.act();
for(const t of tasks){
 level.align();while(level.auto)stream.step(++tick);
 level.act();while(level.busy)stream.step(++tick);
 if(t.id==="remove")traverse(false);
}
assert(level.done());traverse(true);
stream.dispose();assert.equal(world.obstacles.length,start);assert(released);assert(!scene.userData.bankStops);
console.log("Occupancy interlock, full shift, cleanup passed");
