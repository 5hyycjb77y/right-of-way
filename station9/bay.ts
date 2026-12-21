import * as T from "three";
import {gunzipSync} from "three/examples/jsm/libs/fflate.module.js";
import {finish} from "./facade";
import model from "./c44.json";
import {projectFloor} from "./floor-light";
export function buildBay(scene:T.Scene,ao:T.Texture){
 const root=new T.Group();root.name="station9-c44";root.position.set(49.43,0,-43);scene.add(root);
 const bytes=Uint8Array.from(atob(model.gzip),c=>c.charCodeAt(0));
 const batches=JSON.parse(new TextDecoder().decode(gunzipSync(bytes)));
 for(const key of Object.keys(batches)){
  const {p,i}=batches[key],g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(p.map((n:number)=>n/10000),3));g.setIndex(i);
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:Number(key),flatShading:true,side:T.DoubleSide,roughness:.77}));
  finish(g,mesh.material,Number(key));
  // C44 concrete includes other levels. Project only the ground receiver.
  if(Number(key)===0xa9a79e){
   projectFloor(g);mesh.material.aoMap=ao;mesh.material.aoMapIntensity=.85;
  }
  mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
 }
 return root;
}
