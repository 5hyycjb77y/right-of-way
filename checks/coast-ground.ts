// Both edges of every coast panel, followed by a complete recorded drive.
// Use the same tape as checks/coast.mjs. Its inputs came from the shared
// pursuit driver, starting parked on the perimeter and stopping on gravel.
import "./xl-globals";
import "./free-drive-page";
import assert from "node:assert/strict";
import * as T from "three";
import {coastRoad,paved} from "../station9/paving";
import {surfaceAt,pose,site} from "../station9/site";
import {floorAt} from "../station9/footing";
import {practice} from "../machines/free";
import {quick} from "../machines/boost";
import {pickupContacts} from "../machines/pickup";
import {surveyPickup} from "../station9/survey-pickup.js";
import tape from "./trip/coast-pickup.json";

const {points,faces,sample}=coastRoad;
assert.equal(points.length,480);assert.equal(faces.length,714);
assert.equal(sample(491,-450),null);assert.equal(sample(509,-450),null);
assert.equal(sample(500,-536),-4.5);
assert.equal(sample(500,-537),null);
assert(Math.abs(paved(350.989,-244.632)-.034)<.001);
let probes=0,open=0,worst=0;
for(const {a,b,c} of faces){
 const v=[a,b,c].map(i=>points[i]);
 // Sample near all three sides and inside each triangle on the mesh.
 for(const w of [[1,1,1],[1,499,500],[499,1,500],[499,500,1]]){
  const at=(k:"easting"|"northing"|"elevation")=>v.reduce((s,p,i)=>s+w[i]*p[k],0)/(w[0]+w[1]+w[2]);
  const x=at("easting"),y=at("northing"),z=at("elevation");
  const h=sample(x,y);assert(h!==null);assert(Math.abs(h-z)<1e-8);
  const wheel=surfaceAt(x,y),boot=floorAt(x,y);assert(wheel!==null);probes++;
  // The overlay of the older cross street can be higher than the gravel.
  assert(wheel>=z-1e-7);
  if(boot!==null){open++;worst=Math.max(worst,Math.abs(boot-wheel))}
 }
}
assert(open>.98*probes&&worst<.00001);
for(const side of [-1,1]){
 for(let i=0;i<=150;i++){
  const x=500+side*(6+i/100),h=.034-.025*i/150;
  assert(Math.abs(paved(x,-406)-h)<1e-8);
  assert(Math.abs(surfaceAt(x,-406)!-h)<1e-8);
  assert(Math.abs(floorAt(x,-406)!-h)<1e-8);
 }
}
console.log({probes,open,worst});
const game=practice(["pickup"],site(true,false,undefined,true,true),undefined,quick);
const u=game.units[0];Object.assign(u.c.pose,{x:345000,y:-222000,h:-90});
const group=new T.Group(),move=surveyPickup(group,surfaceAt);
const wheels=["RL","RR","FL","FR"].map(name=>group.getObjectByName("Wheel_"+name)!);
assert(wheels.every(Boolean));
const point=new T.Vector3();
let contacts=0,maxRigid=0,maxFlex=0,maxTread=0,travel=0;
let split=0;
for(const [ticks,throttle,steer] of tape){
 assert(Number.isInteger(ticks)&&ticks>0&&[-1,0,1].includes(throttle)&&[-1,0,1].includes(steer));
 for(let tick=0;tick<ticks;tick++){
  game.step([{throttle,steer}]);assert(!u.notice);
  const p=pose(u);assert(p.supported);group.position.set(p.x,p.z,-p.y);group.rotation.set(p.roll,p.h,p.pitch,"YZX");
  const {x,y}=p;
  const left=x-Math.sin(p.h)*.87,right=x+Math.sin(p.h)*.87;
  if(y< -445&&right<494&&right>492.5&&left>494)split++;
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
}
console.log({ticks:game.match.tick,metres:u.metres,contacts,split,maxRigid,maxFlex,maxTread,travel,stop:pose(u)});
assert.equal(contacts,5148);assert(split>30);assert.equal(u.c.v,0);
assert(Math.abs(pose(u).x-493.628)<.002&&Math.abs(pose(u).y+484.298)<.002);
assert(travel>0&&travel<.16&&maxFlex<.00001&&maxTread<.02);
