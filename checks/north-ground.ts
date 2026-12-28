// Exercise the four real rendered approaches, including both triangles of every cell.
// Run once with the default solo XL page and once with the optional weather job.
import "./xl-globals";
import "./free-drive-page";
import assert from "node:assert/strict";
import * as T from "three";
import {approaches} from "../station9/ditch-grade";
import {mountDitch} from "../station9/ditch-view";
import {surfaceAt,pose} from "../station9/site";
import {ground} from "../station9/creek-view";
import {finishedCrossing} from "../station9/crossing-view";
import {createUnit} from "../machines/free";
import {surveyPickup} from "../station9/survey-pickup.js";
import {pickupContacts} from "../machines/pickup";
import {floorAt} from "../station9/footing";
import {X} from "../station9/creek-grade";
const jobs=new URLSearchParams(location.search).get("weather")==="1";
for(const d of approaches(jobs)){
 const {bank,update}=mountDitch(new T.Group(),d),g=bank.geometry;
 const pos=g.getAttribute("position"),idx=g.getIndex()!;
 let tyres=0,feet=0,count=0,open=0;
 for(const wet of [0,.07]){
  update(wet,100);
  for(let i=0;i<idx.count;i+=3){
   const ids=[0,1,2].map(k=>idx.getX(i+k));
   const avg=(axis:"getX"|"getY"|"getZ")=>ids.reduce((sum,j)=>sum+pos[axis](j)/3,0);
   const x=avg("getX"),y=-avg("getZ"),z=avg("getY");
   if(Math.abs(x-X)<8.5||x<=-140)continue; // Bank exclusion and the overlying ring road.
   const foot=floorAt(x,y),wheel=surfaceAt(x,y);
   assert(wheel!==null);count++;
   tyres=Math.max(tyres,Math.abs(wheel-z));
   if(foot!==null){feet=Math.max(feet,Math.abs(foot-z));open++}
  }
 }
 console.log(d.id,{jobs,count,open,tyreErrorMm:tyres*1000,footErrorMm:feet*1000});
 assert(count>4000&&open>count*.8);
 assert(tyres<.000002&&feet<.000002);
}
// Project down on the actual drawn crossing. Avoid the arch's painted stripes.
for(const done of [false,true]){
 const scene=new T.Scene();scene.add(ground(done));if(done)finishedCrossing(scene);
 scene.updateMatrixWorld(true);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
 let n=0,worst=0;
 for(let x=X-33.91;x<X+34;x+=.51)for(const y of [5.34,6.19,8.24,9.8,10.2,12.34,13.73,14.68]){
  ray.set(new T.Vector3(x,.11,-y),down);
  const hit=ray.intersectObjects(scene.children,true)[0];
  assert(hit);const h=surfaceAt(x,y);assert(h!==null);assert.equal(h,floorAt(x,y));
  worst=Math.max(worst,Math.abs(hit.point.y-h));n++;
 }
 console.log({done,n,deckErrorMm:worst*1000});assert(worst<.000002);
}
// Inspect the batched mesh, not just the four samples that drove it.
const group=new T.Group(),u=createUnit("pickup",9),move=surveyPickup(group,surfaceAt);
const wheels=["RL","RR","FL","FR"].map(name=>group.getObjectByName("Wheel_"+name)!);
assert(wheels.every(Boolean));
const point=new T.Vector3();
let contacts=0,maxRigid=0,maxFlex=0,maxTread=0,travel=0;
const layer=u.c.def.layers[0],box=new T.Box3().setFromObject(group,true);
console.log("Unladen envelope",box.min.toArray(),box.max.toArray());
assert(box.min.x>=layer.x[0]/1000-1e-6&&box.max.x<=layer.x[1]/1000+1e-6);
assert(box.min.z>=layer.y[0]/1000-1e-6&&box.max.z<=layer.y[1]/1000+1e-6&&box.max.y<=layer.z[1]/1000);
function check(x:number,y:number,h:number){
 Object.assign(u.c.pose,{x:x*1000,y:y*1000,h});u.metres+=.071;u.c.steer=28*Math.sin(u.metres);
 const p=pose(u);assert(p.supported);group.position.set(x,p.z,-y);group.rotation.set(p.roll,p.h,p.pitch,"YZX");
 const flex=move(u);group.updateMatrixWorld(true);
 for(const [i,[f,l]] of pickupContacts.entries()){
  const z=surfaceAt(x+Math.cos(p.h)*f-Math.sin(p.h)*l,y+Math.sin(p.h)*f+Math.cos(p.h)*l)!;
  maxRigid=Math.max(maxRigid,Math.abs(z-point.set(f,0,-l).applyMatrix4(group.matrix).y));
  const wheel=wheels[i];
  maxFlex=Math.max(maxFlex,Math.abs(z-(wheel.getWorldPosition(point).y-.41*group.matrix.elements[5])));
  let low=Infinity;
  wheel.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   const a=o.geometry.getAttribute("position");
   for(let j=0;j<a.count;j++)low=Math.min(low,point.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld).y);
  });
  maxTread=Math.max(maxTread,Math.abs(z-low));travel=Math.max(travel,Math.abs(flex[i]));contacts++;
 }
}
for(let i=0;i<=60;i++){
 check(-137+i*.18,1.5+i*.08,24);
 check(-92-i*.14,18.5-i*.09,212);
 check(-136+i*.69,8.2,0);
 check(-92-i*.69,11.8,180);
}
console.log({contacts,maxRigid,maxFlex,maxTread,travel});
assert(maxRigid>.01&&travel>0&&travel<.16);
assert(maxFlex<.00001&&maxTread<.02);
