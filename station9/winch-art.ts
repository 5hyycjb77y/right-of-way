// North Road's CR01 field pair. Rendering follows the original 108-tick haul.
// No model timers, interaction volumes, water ownership or new save fields.
import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {sceneryBytes} from "../web/scenery-src";
import {X,invert} from "./creek-grade";

type Solid=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
function part(root:T.Group,name:string):Solid{
 const p=root.getObjectByName(name);
 if(!(p instanceof T.Mesh)||!(p.material instanceof T.MeshStandardMaterial)||
    !p.material.metalnessMap||p.material.metalnessMap.channel!==1||!p.geometry.hasAttribute("uv1"))
  throw Error("Unexpected CR01 part "+name);
 // This outdoor renderer has no reflection probe. Keep the authored lookup on
 // UV1 while leaving a diffuse contribution on the metallic cable and collars.
 p.material.metalness=.52;
 p.castShadow=p.receiveShadow=true;
 return p;
}
const up=new T.Vector3(0,1,0);
export function bindWinch(base:T.Vector3,winch:T.Group,tether:T.Group){
 const group=new T.Group();group.name="CR01 · North Road";
 const drum=part(winch,"Drum"),crank=part(winch,"Crank"),link=part(tether,"Link");
 part(winch,"Frame");
 if(!drum.position.equals(crank.position)||Math.abs(drum.position.y-.684)>1e-6)
  throw Error("CR01 winding axis");
 winch.rotation.y=2.16;
 winch.position.y=.93-drum.position.y;
 // Carry the footing into the existing sloped bank. Only the buried skirt
 // extends below the authored base. It is deliberately inside its footprint.
 const curb=new T.Mesh(new T.BoxGeometry(1.02,.76,.91),new T.MeshLambertMaterial({color:0x787975}));
 curb.position.y=-.625;winch.add(curb);
 group.add(winch,tether);

 // The first 60 indices form the straight, capped six-sided lead. Everything
 // else stays rigid: eye, thimble and loop. Keep both material/UV channels.
 const geometry=link.geometry,pos=geometry.getAttribute("position"),idx=geometry.index;
 if(!idx||idx.count!==684||pos.count!==240)throw Error("CR01 tether layout");
 for(let i=0;i<idx.count;i++)if((idx.getX(i)<26)!==(i<60))throw Error("Mixed rope and eye");
 const centre=(i:number)=>new T.Vector3().fromBufferAttribute(pos,i)
   .add(new T.Vector3().fromBufferAttribute(pos,i+7)).multiplyScalar(.5);
 const head=centre(0),end=centre(13),span=end.clone().sub(head),length=span.length();
 if(Math.abs(length-1.7)>.01)throw Error("CR01 lead length");
 const line=geometry.clone();
 line.setIndex(new T.BufferAttribute(idx.array.slice(0,60),1));
 line.translate(-head.x,-head.y,-head.z);
 line.applyQuaternion(new T.Quaternion().setFromUnitVectors(span.normalize(),up));
 // Unreferenced loop vertices would give the stretched lead a huge bound.
 line.boundingSphere=new T.Sphere(new T.Vector3(0,length/2,0),length/2+.02);
 geometry.setDrawRange(60,idx.count-60);
 const lead=new T.Mesh(line,link.material);lead.name="CR01 · paying line";
 lead.receiveShadow=true;group.add(lead);
 winch.updateMatrix();
 const outlet=new T.Vector3(0,.859,0).applyMatrix4(winch.matrix);
 lead.position.copy(outlet);
 const endpoint=new T.Vector3(),delta=new T.Vector3();
 // Fourth trunk in creek-view, measured along its local X axis. Bind in
 // unrotated jam space, then use the live group transform, including rise.
 const yaw=.342,ring=new T.Vector3(-1.98,-.038,0);
 const log=new T.Vector3(X+.2*Math.sin(3)+1.33*Math.cos(yaw),invert(16)+.78+.35,-17.53-1.33*Math.sin(yaw));
 link.position.copy(ring).multiplyScalar(-1);
 tether.scale.setScalar(1.58);
 function pose(angle:number,jam:T.Group,connected:boolean){
  crank.rotation.z=drum.rotation.z=angle;
  lead.visible=tether.visible=connected;
  if(!connected)return;
  jam.updateMatrix();
  tether.position.copy(log).applyMatrix4(jam.matrix).sub(base);
  tether.rotation.y=jam.rotation.y+yaw-Math.PI/2;
  tether.updateMatrix();
  endpoint.copy(end).sub(ring).applyMatrix4(tether.matrix);
  delta.subVectors(endpoint,outlet);
  lead.scale.y=delta.length()/length;
  lead.quaternion.setFromUnitVectors(up,delta.normalize());
 }
 return {group,pose};
}
export function releaseFinish(o:T.Object3D){
 const maps=new Set<T.Texture>();
 o.traverse(p=>{if(p instanceof T.Mesh&&p.material instanceof T.MeshStandardMaterial){
  if(p.material.metalnessMap)maps.add(p.material.metalnessMap);
  if(p.material.roughnessMap)maps.add(p.material.roughnessMap);
 }});
 for(const map of maps){
  const image=map.image;
  map.dispose();
  if(typeof ImageBitmap!=="undefined"&&image instanceof ImageBitmap)image.close();
 }
}
export async function loadWinch(base:T.Vector3){
 const loader=new GLTFLoader();
 const both=await Promise.allSettled(["winch","tether"].map(async name=>{
  const bytes=await sceneryBytes("scenery/"+name+"-field.glb");
  return (await loader.parseAsync(bytes.slice().buffer,"")).scene;
 }));
 const [a,b]=both;
 try{
  if(a.status==="fulfilled"&&b.status==="fulfilled")return bindWinch(base,a.value,b.value);
  throw Error("CR01 field art unavailable");
 }catch(e){
  for(const r of both)if(r.status==="fulfilled"){
   releaseFinish(r.value);
   r.value.traverse(p=>{if(p instanceof T.Mesh){p.geometry.dispose();p.material.dispose()}});
  }
  throw e;
 }
}
