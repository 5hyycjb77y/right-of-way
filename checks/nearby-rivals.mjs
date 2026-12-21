import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {withChrome} from "./web.mjs";

const lib=resolve("../../moves-answer/node_modules");
const {buildSync}=createRequire(resolve(lib,"_resolver.js"))("esbuild");
const source=buildSync({nodePaths:[lib],write:false,bundle:true,format:"iife",target:"es2022",
 stdin:{resolveDir:process.cwd(),contents:`
 import {xlPlan} from "./net/protocol";
 import {XLRoom} from "./works-xl/room";
 import {scene} from "./works-xl/scene";
 import {mountRoom} from "./works-xl/room-view";
 const room=new XLRoom(xlPlan(5308,[0,1])),heat=room.heat;
 const canvas=document.createElement("canvas");
 canvas.style.cssText="width:960px;height:540px";document.body.append(canvas);
 const draw=scene(canvas,true);
 const samples=[];
 function sample(){
   const hash=room.fingerprint();
   const views=[0,1].map(i=>{
     draw(heat,i);
     return {ids:draw.nearbyRivals(),triangles:draw.stats().triangles};
   });
   if(room.fingerprint()!==hash)throw Error("Render changed the room");
   return views;
 }
 const before=sample();
 const step=heat.step.bind(heat);
 heat.step=(...args)=>{
   step(...args);
   if([3722,6065,13698,16964].includes(room.tick))samples.push({tick:room.tick,views:sample()});
 };
 for(let seq=0;room.tick<16964;seq++)room.play({seq,keys:[[1,1,1],[1,1,1]],idle:0});
 // Same camera, same tick, same released field. Moving one rival directly on
 // top of the followed truck must not reduce submitted triangle count.
 const a=heat.drivers[0],b=heat.drivers[1];
 Object.assign(b,{s:a.s,index:a.index,side:a.side});
 const overlap=sample();
 b.side=a.side+6;
 const apart=sample();
 draw.dispose();canvas.remove();
 const labels=[];
 for(const seat of [0,1,-1]){
   b.side=a.side;
   const ui=mountRoom(room,seat,"low");
   const text=()=>document.querySelector("#xl .nearby").textContent;
   const hash=room.fingerprint();ui.draw();
   const label=text();
   if(seat<0)document.getElementById("xlFollow").click();
   const switched=text();
   if(hash!==room.fingerprint())throw Error("HUD changed the room");
   b.side=a.side+6;ui.draw();
   labels.push({seat,label,switched,away:text()});
   ui.close();
 }
 window.probe={before,samples,overlap,apart,labels};
 `}}).outputFiles[0].text;

await withChrome(async({evaluate})=>{
 const {before,samples,overlap,apart,labels}=await evaluate(source+"\nwindow.probe");
 // Seed 5308 releases driver index 4 at tick zero. The other seven wait.
 for(const view of before)assert.deepEqual(view.ids,[4]);
 assert.deepEqual(samples.map(s=>s.tick),[3722,6065,13698,16964]);
 for(const {tick,views} of samples)for(const i of [0,1]){
  assert(views[i].ids.includes(1-i),"missing rival at "+tick+" seat "+i);
  assert(views[i].triangles>0);
 }
 assert.equal(overlap[0].triangles,apart[0].triangles);
 for(const {seat,label,switched,away} of labels){
  const id=seat===1?"1":"2";
  assert(label.includes(id)&&label.endsWith(" nearby"));
  if(seat<0)assert(switched.includes("1"));
  assert(!away.includes(seat===0?"2":"1"));
 }
 console.log("Both chases, slot grace, four native ticks, mesh counts, watch switch and cue clearing passed",JSON.stringify(labels));
});
