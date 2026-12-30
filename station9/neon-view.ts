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
 // The four corrugated sections and two terminals meet edge to edge.
 // Switch their profiles together, even while the near assets are streaming.
 const rail=layout.pieces.filter(p=>p.art==="guardrail"||p.art==="guardrail-end");
 async function assembly(){
  if(!rail.length)return;
  const lod=new T.LOD();lod.name="guardrail-run";
  for(const p of rail)lod.position.add(new T.Vector3(p.x,p.z,-p.y));
  lod.position.divideScalar(rail.length);
  const tier=async(suffix:string)=>{
   const level=new T.Group();
   await Promise.all(rail.map(async p=>{
    // The half-turn reverses the original lateral offset. The dedicated
    // eastern mesh compensates for that without mirroring the shared cache.
    const art=p.art==="guardrail-end"&&p.turn===2?"guardrail-east":p.art;
    const model=(await get(art+suffix)).clone();model.name=art+suffix;
    model.position.set(p.x,p.z,-p.y).sub(lod.position);
    model.rotation.y=p.turn*Math.PI/2;model.scale.z=p.stretch;level.add(model);
   }));
   return level;
  };
  lod.addLevel(await tier("-far"),0);lod.addLevel(new T.Group(),600);group.add(lod);
  if(low)return;
  const update=lod.update.bind(lod);
  lod.update=camera=>{
   update(camera);
   if(camera.position.distanceTo(lod.position)>140)return;
   lod.update=update;
   tier("").then(close=>{
    lod.levels[0].distance=95;lod.levels[0].hysteresis=.04;
    lod.addLevel(close,0);
   },()=>{}); // A failed fetch leaves the complete far assembly intact.
  };
 }
 await Promise.all([assembly(),...layout.pieces.filter(p=>!rail.includes(p)).map(async p=>{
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
 })]);
}
