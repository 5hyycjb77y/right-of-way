// SPDX-License-Identifier: Apache-2.0
// zsh checks/run.sh astra-weather
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import * as T from "three";
import {practice,createUnit} from "../machines/free";
import {freeChoices,type FreeRig} from "../machines/free-fleet";
import {mountHour} from "../station9/hour";
import {cabRadio} from "../station9/cab-radio";
import {site,spawn,surfaceAt} from "../station9/site";
import {ditches,halfBank,northRoad,installWeather,rollingLoss,softness,type Weather} from "../station9/job-weather";

const hz=60,seed=5308;
const wetQuery=new URLSearchParams("weather=1&seed="+seed);
const at=northRoad(seed);
function balanced(w:Weather){
 const surface=w.depthM.reduce((n,d)=>n+Math.round(d*1e9),0);
 assert.equal(surface+w.soakedUL+w.drainedUL,w.rainUL);
 for(const d of w.depthM)assert(d>=0&&d<.071,"water within the banks");
}
assert.deepEqual(at(0).depthM,[0,0,0]);
assert.equal(at(0).nextSeconds,9);
assert(!at(9*hz-1).raining);assert(at(9*hz).raining);
const wet=at(34*hz),peak=at(38*hz),after=at(50*hz),dry=at(110*hz);
assert(!peak.raining&&wet.raining);
assert(peak.depthM.every((d,i)=>d>wet.depthM[i]&&d>after.depthM[i]&&after.depthM[i]>0));
assert.deepEqual(dry.depthM,[0,0,0]);assert(dry.drainedUL>0);
assert.notDeepEqual(wet,northRoad(seed+1)(34*hz));
for(const w of [wet,peak,after,dry])balanced(w);
for(const t of [34,38,50,110])console.log("seed",seed,"s",t,"ditch mm",at(t*hz).depthM.map(d=>+(d*1000).toFixed(3)));

// One hour at 60 Hz, comparing exact water accounts after skips, as on restore.
const every=northRoad(seed),sparse=northRoad(seed);
let samples=0;
for(let t=0;t<=3600*hz;t++){
 const w=every(t);
 if(t%257===0||t%7200===0){
  assert.deepEqual(w,sparse(t));balanced(w);samples++;
 }
}
for(const t of [1901,0,2593,7200,2000,2000])assert.deepEqual(every(t),northRoad(seed)(t));
for(let i=0;i<1000;i++){
 const read=northRoad(i),high=read(35*hz),low=read(110*hz);
 balanced(high);balanced(low);
 assert(high.depthM.every(d=>d>.018));assert(low.depthM.every(d=>d===0));
}
console.log("PASS  1,000 seeds, 216,000 weather ticks,",samples,"seek comparisons, water balanced to the microlitre");

// JSDOM is already in the engine's Jest install. Keep it external to the esbuild check.
const {JSDOM}=createRequire(__filename)("jsdom");
const doc:Document=new JSDOM('<script id="row-assets" type="application/json">{"radio/tracks.json":"unused"}</script><div id="free"><nav></nav></div>').window.document;
Object.assign(globalThis,{document:doc,Audio:doc.defaultView!.Audio,matchMedia:()=>({matches:false})});
const root=doc.getElementById("free")!;
const radio=cabRadio(root);assert(radio);radio.toggle();
const song=root.querySelector("#radioBox p")!,before=song.textContent;
const scene=new T.Scene(),sky=new T.Mesh(new T.SphereGeometry(10),new T.ShaderMaterial()),sun=new T.DirectionalLight();
scene.fog=new T.FogExp2(0xdedede,.0031);scene.add(sky,sun);
const hour=mountHour({} as T.WebGLRenderer,scene,sky,sun),view={scene,hour};
let clock=0,visits=0;
const lot=()=>{visits++},skyTick=hour.tick;
scene.userData.lotStep=lot;
for(const query of ["","rain=1","weather=0","weather=yes"]){
 assert.equal(installWeather(view,root,()=>[],()=>clock,new URLSearchParams(query)),undefined);
 assert.equal(scene.userData.lotStep,lot);assert.equal(hour.tick,skyTick);
 assert(!scene.getObjectByName("North Road ditches"));assert(!root.querySelector("#cabForecast"));
}
const job=installWeather(view,root,()=>[],()=>clock,wetQuery)!;
assert.equal(installWeather(view,root,()=>[],()=>clock,wetQuery),undefined);
function paint(t:number,extra=false){
 clock=t;scene.userData.lotStep();hour.tick(t,extra);
 assert.equal(job.weather.raining,at(t).raining);
 return root.querySelector("#radioForecast")!.textContent!;
}
assert.match(paint(0),/Rain in 9 s/);
assert.match(paint(34*hz),/Clearing in 4 s/);
assert.equal(hour.rain,1);assert.equal(song.textContent,before);
const water=scene.getObjectByName("Verge water 1") as T.Mesh;
assert(water.visible);
const waterHeight=()=>water.geometry.getAttribute("position").getY(0);
const high=waterHeight();
assert(Math.abs(high-wet.depthM[0]-.002)<.00001);
assert.match(paint(50*hz),/draining/);assert.equal(hour.rain,0);
assert(water.visible&&waterHeight()<high);
assert.match(paint(110*hz),/Dry verges/);assert(!water.visible);
paint(119*hz,true);assert.equal(hour.rain,1,"manual cloudburst still lights the sky");
assert.equal(visits,5);
job.dispose();
const again=installWeather(view,root,()=>[],()=>clock,wetQuery)!;
job.dispose();
assert.equal(installWeather(view,root,()=>[],()=>clock,wetQuery),undefined);
again.dispose();
assert.equal(scene.userData.lotStep,lot);assert.equal(hour.tick,skyTick);
assert(!scene.getObjectByName("North Road ditches"));assert(!root.querySelector("#radioForecast"));
assert.equal(song.textContent,before);assert.equal(radio.state,"off");
console.log("PASS  off by default, real Hour + cabRadio in JSDOM, rising and receding water geometry, other storms preserved");

const world=site();
for(const {west,east} of ditches)for(let x=west;x<=east;x++)for(let y=-halfBank;y<=halfBank;y++){
 assert.equal(surfaceAt(x,y),0,"ditch on level ground");
 assert(!world.obstacles.some(o=>o.kind==="box"&&o.x[0]<=x*1000&&o.x[1]>=x*1000&&o.y[0]<=y*1000&&o.y[1]>=y*1000));
}
for(const {type} of freeChoices){
 const u=createUnit(type,0);Object.assign(u.c.pose,{x:33000,y:0,h:0});
 assert.equal(rollingLoss(u,wet),0);
 for(const speed of [-2000,2000]){
  u.c.v=speed;
  assert(rollingLoss(u,wet)>0&&rollingLoss(u,wet)<Math.abs(speed));
  assert.equal(rollingLoss(u,dry),0);
  u.c.pose.y=10000;assert.equal(rollingLoss(u,wet),0);u.c.pose.y=0;
 }
}
assert.equal(softness(73,0,wet),0,"crossing remains firm");
assert.equal(softness(73,53,wet),0,"bay remains firm");
assert.equal(softness(500,-549,wet),0,"quay remains firm");

// Identical throttle over three seconds. Use practice.step with the actual XL site,
// both rigs and the normal vehicle sweep. No radio assets in this second cab.
const offline=doc.createElement("div");
function run(type:FreeRig,start:number,y:number,direction:number,on=true){
 const game=spawn(practice([type,"pumper"],world)),u=game.units[0],x=direction>0?26:55;
 Object.assign(u.c.pose,{x:x*1000,y:y*1000,h:0});
 let t=start*hz;
 const hook=installWeather({scene,hour},offline,()=>game.units,()=>t,on?wetQuery:new URLSearchParams());
 for(let i=0;i<180;i++){
  ++t;scene.userData.lotStep();
  game.step([{throttle:direction},{}]);
 }
 if(hook){hour.tick(t);assert(offline.querySelector("#cabForecast")!.textContent!.includes("CAB RADIO"))}
 hook?.dispose();assert.equal(game.match.log.length,0);
 assert(Math.sign(u.c.v)===direction,"can still drive out");
 return {m:(u.c.pose.x/1000-x)*direction,speed:Math.abs(u.c.v)/1000,hash:game.hash()};
}
for(const direction of [1,-1]){
 const fraction=(type:FreeRig)=>{
  const a=run(type,31,0,direction,false),b=run(type,31,0,direction);
  assert.deepEqual(run(type,110,0,direction),a,"drainage restores the dry drive");
  assert.deepEqual(run(type,31,10,direction),run(type,31,10,direction,false),"asphalt unaffected");
  assert.deepEqual(run(type,31,0,direction),b,"same input and seed replay exactly");
  assert(b.m>0&&b.m<a.m&&b.speed<a.speed);
  console.log(type,direction>0?"forward":"reverse","dry m",a.m.toFixed(3),"wet m",b.m.toFixed(3),"retained %",(100*b.m/a.m).toFixed(1));
  return b.m/a.m;
 };
 assert(fraction("reach")<fraction("telehandler"));
}
console.log("PASS  all nine wheel sets, signed travel, repeatable XL drives, firm asphalt, dry recovery and offline radio text");
