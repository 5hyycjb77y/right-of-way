import {hasScenery} from "../web/scenery-src";
import {yardFrame} from "./yard-frame-view";
import * as T from "three";
import {readPainted} from "../render/scenery";
import type {dressing} from "./neon";

export async function dress(scene:T.Scene,layout:ReturnType<typeof dressing>,low:boolean){
 const group=new T.Group(),lamp=new T.MeshStandardMaterial({color:0xffebb0});
 group.name="Neon";scene.add(group);
 const cache=new Map<string,Promise<T.Group>>();
 function get(id:string){
  if(!cache.has(id))cache.set(id,readPainted(id,lamp,0xffb531));
  return cache.get(id)!;
 }
 await Promise.all(layout.pieces.map(async p=>{
  const lod=new T.LOD();
  lod.position.set(p.x,p.z,-p.y);lod.rotation.y=p.turn*Math.PI/2;lod.scale.z=p.stretch;
  lod.name=p.art;
  if(p.pose){
   const axis=new T.Vector3();
   const half=p.pose().z;
   p.draw=q=>{
    lod.position.set(q.x,q.z,-q.y);
    lod.quaternion.setFromAxisAngle(axis.set(-Math.sin(q.axis),0,-Math.cos(q.axis)),q.angle);
    lod.rotateY(q.roll);lod.translateY(-half);
   };
   p.draw(p.pose());
  }
  if(p.art==="scaffold"||p.art==="bleacher"){
   lod.addLevel(yardFrame(p.art==="scaffold"),0);lod.addLevel(new T.Group(),600);group.add(lod);return;
  }
  const far=(await get(p.art+"-far")).clone();
  lod.addLevel(far,0);lod.addLevel(new T.Group(),600);group.add(lod);
  if(!low&&hasScenery("scenery/"+p.art+".glb")){
   const update=lod.update.bind(lod);
   lod.update=camera=>{
    update(camera);
    if(camera.position.distanceTo(lod.position)>140)return;
    lod.update=update;
    get(p.art).then(model=>{lod.levels[0].distance=95;lod.addLevel(model.clone(),0)},()=>{});
   };
  }
 }));
}
