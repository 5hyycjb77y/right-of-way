import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {slots,type Place} from "../works-xl/scenery";
import {hasScenery,sceneryBytes} from "../web/scenery-src";

// Metres from the camera: fetch the close model, show it, and stop drawing the far one. The fog has hidden everything by the last.
const ask=170,close=110,gone=900;
type Model={root:T.Group;tints:Map<number,T.Material>};

/** Real models over the map's boxes. Files arrive after the world is up, and a missing or broken one leaves its boxes standing. */
export function mountScenery(scene:T.Scene,fold:(id:string,keep:(i:number,count:number)=>boolean)=>void,low=false){
 const all=new T.Group();all.name="Scenery";scene.add(all);
 // Every lamp shares one glass, there from the start so the hour finds it. It warms up at dusk.
 const lamp=new T.MeshStandardMaterial({color:0xe9e2cf,roughness:.4});lamp.name="glass";
 const wick=new T.Mesh(new T.BufferGeometry(),lamp);wick.visible=false;all.add(wick);
 const files=new Map<string,Promise<Model>>(),loader=new GLTFLoader();
 const open=(name:string)=>{
  let file=files.get(name);
  if(!file)files.set(name,file=sceneryBytes(name).then(async bytes=>{
   const {scene:root}=await loader.parseAsync(bytes.slice().buffer,"");
   root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const m=o.material as T.MeshStandardMaterial;
    if(m.name==="lamp"){m.dispose();o.material=lamp;return}
    // The yard has no reflections, so bare metal would come out black.
    m.metalness=Math.min(m.metalness,.12);m.roughness=Math.max(m.roughness,.45);
    if(m.map)m.map.anisotropy=4;
    if(m.name==="leaf"){m.alphaTest=.5;m.transparent=false;m.side=T.DoubleSide}
   });
   return {root,tints:new Map()};
  }));
  return file;
 };
 function copy(model:Model,p:Place,shadow:boolean){
  const root=model.root.clone();
  root.traverse(o=>{
   const at=p.nodes?.[o.name];if(at)o.position.set(at[0],at[2],-at[1]);
   if(!(o instanceof T.Mesh))return;
   o.castShadow=shadow;o.receiveShadow=true;
   if(o.material.name!=="accent"||p.accent===undefined)return;
   let tint=model.tints.get(p.accent);
   if(!tint){tint=o.material.clone() as T.MeshStandardMaterial;(tint as T.MeshStandardMaterial).color.set(p.accent);model.tints.set(p.accent,tint)}
   o.material=tint;
  });
  return root;
 }
 const eye=new T.Vector3();
 /** Looks of the same thing: hall, hall-2, hall-3. */
 const looks=(art:string)=>[art,...[2,3,4,5,6].map(n=>art+"-"+n)].filter(n=>hasScenery("scenery/"+n+"-far.glb"));
 let turn=0;
 async function stand(p:Place){
  const all=looks(p.art),art=all[turn++%all.length];
  const far=copy(await open("scenery/"+art+"-far.glb"),p,false);
  const lod=new T.LOD();lod.name=p.art;
  lod.position.set(p.x,p.z??0,-p.y);lod.rotation.y=p.yaw??0;lod.scale.setScalar(p.scale??1);
  lod.addLevel(far,0);lod.addLevel(new T.Object3D(),gone);
  let asked=low;
  far.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   o.onBeforeRender=(_r,_s,camera)=>{
    if(asked||eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(lod.position)>ask)return;
    asked=true;
    open("scenery/"+art+".glb").then(m=>{lod.levels[0].distance=close;lod.addLevel(copy(m,p,true),0)},()=>{});
   };
  });
  return lod;
 }
 const ready=(async()=>{
  for(const s of slots){
   if(!s.places.every(p=>looks(p.art).length))continue;
   try{
    const models=await Promise.all(s.places.map(stand));
    all.add(...models);fold(s.id,s.keep);
   }catch(e){console.warn("Scenery "+s.id+" kept its boxes",e)}
  }
 })();
 all.userData.ready=ready;
 return all;
}
