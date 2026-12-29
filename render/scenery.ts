import {trimVenue} from "./terrace";
import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {slots,type Place} from "../works-xl/scenery";
import {roll} from "../station9/hill-road";
import {hasScenery,sceneryBytes} from "../web/scenery-src";
import {arch,bits,blocks,gravel,pieces} from "../station9/props";

// Metres from the camera: fetch the close model, show it, and stop drawing the far one. The fog has hidden everything by the last.
const ask=170,close=110,gone=900;
type Model={root:T.Group;tints:Map<number,T.Material>};
const loader=new GLTFLoader();
/** One model from machines/scenery, with its materials set for a yard that has no reflections. */
export async function readModel(name:string,lamp:T.Material){
 const bytes=await sceneryBytes(name),{scene:root}=await loader.parseAsync(bytes.slice().buffer,"");
 root.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  const m=o.material as T.MeshStandardMaterial;
  if(m.name==="lamp"){m.dispose();o.material=lamp;return}
  // Bare metal would come out black.
  m.metalness=Math.min(m.metalness,.12);m.roughness=Math.max(m.roughness,.45);
  if(m.map)m.map.anisotropy=4;
  if(m.name==="leaf"){m.alphaTest=.5;m.transparent=false;m.side=T.DoubleSide}
 });
 if(/^scenery\/(stand|hall)(-|\.)/.test(name))trimVenue(root,name.startsWith("scenery/stand"),lamp);
 return root;
}
/** The same, ready to stand on its own: shadows on, and its accent parts painted. */
export async function readPainted(art:string,lamp:T.Material,accent:number){
 const root=await readModel("scenery/"+art+".glb",lamp);root.updateMatrixWorld(true);
 root.traverse(o=>{if(!(o instanceof T.Mesh))return;o.castShadow=o.receiveShadow=true;if(o.material.name==="accent")o.material.color.set(accent)});
 return root;
}

/** Real models over the map's boxes. Files arrive after the world is up, and a missing or broken one leaves its boxes standing. */
export function mountScenery(scene:T.Scene,fold:(id:string,keep:(i:number,count:number)=>boolean)=>void,low=false,/** Metres north for a machine this map keeps somewhere else than the race does. */ moved:Record<string,number>={},bind?:ReturnType<typeof import("../works-xl/scene").yardView>["bind"]){
 const all=new T.Group();all.name="Scenery";scene.add(all);
 // Every lamp shares one glass, there from the start so the hour finds it. It warms up at dusk.
 const lamp=new T.MeshStandardMaterial({color:0xe9e2cf,roughness:.4});lamp.name="glass";
 const wick=new T.Mesh(new T.BufferGeometry(),lamp);wick.visible=false;all.add(wick);
 const files=new Map<string,Promise<Model>>();
 const open=(name:string)=>{
  let file=files.get(name);
  if(!file)files.set(name,file=readModel(name,lamp).then(root=>({root,tints:new Map()})));
  return file;
 };
 // Mounts belong to the replacement, so a failed load leaves the original boxes alone.
 const steel=new T.MeshStandardMaterial({color:0x49545b,roughness:.8});
 const link=new T.BoxGeometry(1,.18,.22),roof=new T.BoxGeometry(16,.65,5.6);
 function copy(model:Model,p:Place,near:boolean){
  const root=model.root.clone();
  // The faceted wheels stop short of the rail plane. Lower only the bogies on the
  // detailed flat. Distant cars have baked wheels, so their cargo follows the deck.
  if(!near){
   if(p.art==="loco")root.position.y-=.06565;
   if(p.art==="flat-low"||p.art==="pipe-load"||p.art==="steel-load")root.position.y-=.05828;
  }
  // Bridge the metre between adjacent couplers on the positive X end of each low car.
  if(p.art==="flat-low"){
   const bar=new T.Mesh(link,steel);bar.name="Drawbar";bar.position.set(8,1,0);root.add(bar);
  }
  // The inner roof is at 22.35 m on both models. The cleaner and its rails start at 23 m.
  if(p.art==="glass-block"){
   const base=new T.Mesh(roof,steel);base.name="Cleaner support";base.position.set(0,22.675,-.7);root.add(base);
  }
  root.traverse(o=>{
   if(near&&p.art==="flat-low"&&(o.name==="bogieA"||o.name==="bogieB"))o.position.y-=.01091;
   const at=p.nodes?.[o.name];if(at)o.position.set(at[0],at[2],-at[1]);
   if(!(o instanceof T.Mesh))return;
   o.castShadow=near;o.receiveShadow=true;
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
  if(bind&&p.art==="crane"){
   // The reel and pallet share the hook transform, independent of mast LOD.
   // Keep the authored box load if this optional cargo fails to decode.
   try{
    const load=copy(await open("scenery/pallet-load"+(low?"-far":"")+".glb"),{art:"pallet-load",x:0,y:0,accent:0xb9472b},!low);
    const bounds=new T.Box3().setFromObject(load),size=bounds.getSize(new T.Vector3());
    if(Math.min(size.x,size.y,size.z)>0){
     const scale=new T.Vector3(2.54,.92,1.84).divide(size);
     load.scale.multiply(scale);
     load.position.copy(bounds.getCenter(new T.Vector3())).multiply(scale).negate();
     const cargo=new T.Group();cargo.name="Suspended pallet";cargo.add(load);
     for(const s of [-1,1]){
      const strap=new T.Mesh(new T.BoxGeometry(1.04,.046,.085),steel);
      strap.position.set(s*.48,.64,0);strap.rotation.z=-s*.36;cargo.add(strap);
     }
     lod.add(cargo);
    }
   }catch{ /* Box load remains registered to the hook. */ }
  }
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
 /** Many copies of a small thing, in one draw for each of its materials. */
 async function scatter(part:string){
  const {root}=await open("scenery/yard-bits.glb"),node=root.getObjectByName(part);if(!node)throw Error("no "+part);
  const mine=bits.filter(b=>b.part===part),up=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1),undo=new T.Matrix4();
  root.updateMatrixWorld(true);undo.makeTranslation(new T.Vector3().setFromMatrixPosition(node.matrixWorld).negate());
  const out:T.Object3D[]=[];
  node.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   const mesh=new T.InstancedMesh(o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(undo,o.matrixWorld)),o.material,mine.length);
   mine.forEach((b,i)=>mesh.setMatrixAt(i,new T.Matrix4().compose(new T.Vector3(b.x,b.z,-b.y),new T.Quaternion().setFromAxisAngle(up,b.yaw),one)));
   mesh.name=part;mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();out.push(mesh);
  });
  return out;
 }
 /** The plant yard has no boxes of its own under it. Without its models it shows plain ones, so nothing solid is ever invisible. */
 function plain(){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0xa9a18c}),blocks.length),m=new T.Matrix4();
  blocks.forEach((b,i)=>mesh.setMatrixAt(i,m.makeScale(b.r-b.l,b.hi-b.lo,b.t-b.b).setPosition((b.l+b.r)/2,(b.lo+b.hi)/2,-(b.b+b.t)/2)));
  mesh.name="Plant yard";mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();all.add(mesh);
 }
 // Worn gravel where the trucks turn at the plant, thinning out into the grass.
 {const c=document.createElement("canvas");c.width=c.height=512;const g=c.getContext("2d")!;
  let seed=77;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const [l,b,r,t]=gravel,w=r-l,d=t-b,px=(x:number)=>(x-l)/w*512,py=(y:number)=>(t-y)/d*512;
  for(let i=0;i<420;i++){
   // Heavy in the middle, ragged at the rim.
   const a=rand()*6.283,k=Math.sqrt(rand())*.8,x=256+Math.cos(a)*k*200,y=256+Math.sin(a)*k*200,s=40+rand()*46,f=g.createRadialGradient(x,y,0,x,y,s);
   f.addColorStop(0,"#99928438");f.addColorStop(1,"#99928400");g.fillStyle=f;g.fillRect(0,0,512,512);
  }
  g.globalCompositeOperation="source-atop";
  for(let i=0;i<26000;i++){const v=rand();g.fillStyle=v<.4?"#6f675a66":v<.75?"#c9bfa955":"#8b816f66";g.fillRect(rand()*512,rand()*512,1+rand()*1.6,1+rand()*1.6)}
  // Two wheel tracks from the road, under the arch and out.
  for(const s of [-1,1]){g.strokeStyle="#5f584c55";g.lineWidth=.7/w*512;g.beginPath();g.moveTo(px(arch.x+s),py(t));g.lineTo(px(arch.x+s),py(b+5));g.stroke()}
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const pad=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-1}));
  pad.rotation.x=-Math.PI/2;pad.position.set((l+r)/2,.006,-(b+t)/2);pad.receiveShadow=true;pad.name="Plant gravel";scene.add(pad)}
 const ready=(async()=>{
  try{
   if(!hasScenery("scenery/yard-bits.glb")||!pieces.every(p=>looks(p.art).length))throw Error("not in this build");
   const [big,small]=await Promise.all([Promise.all(pieces.map(stand)),Promise.all([...new Set(bits.map(b=>b.part))].map(scatter))]);
   all.add(...big,...small.flat());
  }catch{plain()}
  for(const s of slots){
   if(!s.places.every(p=>looks(p.art).length))continue;
   try{
    const models=await Promise.all(s.places.map(p=>stand({...p,y:p.y+(moved[s.id]??0),z:(p.z??0)+roll(p.x,p.y)})));
    bind?.(s.id,s.keep,models);
    all.add(...models);fold(s.id,bind&&s.id==="T07"?()=>false:s.keep);
   }catch(e){console.warn("Scenery "+s.id+" kept its boxes",e)}
  }
 })();
 all.userData.ready=ready;
 return all;
}
