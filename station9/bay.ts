import * as T from "three";
import {finish} from "./facade";
import {c44} from "./c44";
import {projectFloor} from "./floor-light";
export function buildBay(scene:T.Scene,ao:T.Texture){
 const root=new T.Group();root.name="station9-c44";root.position.set(49.43,0,-43);scene.add(root);
 for(const {color,p,i} of c44()){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(p.map(n=>n/10000),3));g.setIndex(i);
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color,flatShading:true,side:T.DoubleSide,roughness:.77}));
  finish(g,mesh.material,color);
  // C44 concrete includes other levels. Project only the ground receiver.
  if(color===0xa9a79e){
   projectFloor(g);mesh.material.aoMap=ao;mesh.material.aoMapIntensity=.85;
  }
  mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
 }
 return root;
}
