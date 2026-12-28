import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import {heroFile} from "../web/family-src";
import {bindActor} from "./actor";

// Leave 0–3 (family), 4–9 (crew) and 10 (locker) alone in existing drives.
export const firstHero=11;
export const looks=["Hero","High-vis","Night","Mara"];
export const isHero=(i:number)=>Number.isInteger(i)&&i>=firstHero&&i<firstHero+looks.length;
const manner={step:.82,toe:.08,track:1.02,sway:.013,bounce:.014,lean:.040,arm:.54,bend:.32,roll:.036,twist:.10,out:.15,nod:.015};
export async function wardrobe(low:boolean){
 const loader=new GLTFLoader();
 // The shared distant model has one face. Keep Mara's own close model
 // for the picker and walk camera, including the low-detail setting.
 const names=low?["Mara"]:looks;
 const [far,...near]=await Promise.all(["hero-far",...names.map(n=>n.toLowerCase())].map(async name=>
  (await loader.parseAsync((await heroFile(name)).slice().buffer,"")).scene));
 return (k:number)=>{
  const distant=clone(far) as T.Group;
  const index=names.indexOf(looks[k]);
  const body=index<0?distant:clone(near[index]) as T.Group;
  const actor=bindActor(firstHero+k,body,body.children[0].name,manner);
  actor.figure.name="Worker · "+looks[k];
  if(index>=0){
   actor.figure.add(distant);distant.visible=false;
  }
  distant.traverse(o=>{
   if(!(o instanceof T.SkinnedMesh))return;
   o.frustumCulled=false;o.castShadow=o.receiveShadow=true;
   // The supplied skins have the same rest pose. Drive both from the same
   // live bones, including whichever boot is currently planted.
   if(index>=0)o.skeleton.bones=o.skeleton.bones.map(b=>body.getObjectByName(b.name) as T.Bone);
   if(o.material.name==="accent"&&k){
    o.material=o.material.clone();
    if(k===1)o.material.color.setRGB(.78,.98,.021);
    if(k===2)o.material.color.setRGB(.016,.024,.036);
    if(k===3)o.material.color.setRGB(.91,.055,.027);
   }
  });
  const at=new T.Vector3();
  return Object.assign(actor,{detail(camera:T.Camera){
   if(index<0)return;
   const far=actor.figure.getWorldPosition(at).distanceTo(camera.position)>(distant.visible?7:8);
   distant.visible=far;body.visible=!far;
  }});
 };
}

import type {FreeRig} from "../machines/free-fleet";
import {partBoxes,responseHardware} from "../machines/spec";

// Footwell origin in the rendered model's frame, metres forward, left and up.
// The yard loaders have offset cabs. Collision layers are whole-body on those rigs.
export const footwell:Record<FreeRig,[number,number,number]>={
 pickup:[2.24,-.44,.68],
 flatbed:[5.14,.54,.86],tender:[6.28,.72,1.59],broom:[5.08,.61,2.06],
 reach:[1.79,1.06,2.02],telehandler:[1.02,.61,.84],mixer:[3.61,.65,1.73],
 ambulance:[3.07,.48,.53],pumper:[5.64,.64,1.36],hazmat:[6.28,.57,1.41]
};
export function driver(){
 const seat=new T.Group(),pivot=new T.Vector3(...partBoxes("pumper").cab[0]).multiplyScalar(.001);
 return (actor:import("./actor").Actor&{detail(camera:T.Camera):void},truck:T.Group,t:FreeRig,tilt:number,camera:T.Camera)=>{
  const a=actor.figure;
  if(seat.parent!==truck)truck.add(seat);
  if(a.parent!==seat){
   seat.add(a);a.visible=true;a.position.set(0,0,0);a.rotation.set(0,Math.PI/2,0);
   actor.reset();actor.sit({height:.46,reach:.39},1);actor.pose(()=>0);
  }
  const [x,l,h]=footwell[t];
  seat.rotation.z=t==="pumper"?-tilt*responseHardware.tilt[0]*Math.PI/180:0;
  seat.position.set(x,h,-l).sub(pivot).applyQuaternion(seat.quaternion).add(pivot);
  actor.detail(camera);
 };
}
