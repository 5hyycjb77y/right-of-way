import * as T from "three";
import {finish} from "./facade";
import {c44} from "./c44";
import {projectFloor} from "./floor-light";
export function buildBay(scene:T.Scene,ao:T.Texture){
 const root=new T.Group();root.name="station9-c44";root.position.set(49.43,0,-43);scene.add(root);
 for(const {color,p,i} of c44()){
  // C44 room doors, facing the apparatus floor. Fold the reveals and
  // hardware into the existing coloured shell, keeping the floor UVs intact.
  function part(c:number,x:number,y:number,z:number,w:number,d:number,h:number){
   if(color!==c)return;
   const q=new T.BoxGeometry(w,h,d),base=p.length/3;
   q.translate(x-49.43,z,43-y);
   for(const value of Array.from(q.attributes.position.array))p.push(Math.round(value*10000));
   for(const index of Array.from(q.index!.array))i.push(base+index);
   q.dispose()
  }
  for(const x of [69.748,71.79,74.167,76.208]){
   for(const s of [-1,1])part(0xa4bbc3,x+s*.553,63.855,1.109,.079,.168,2.218);
   part(0x334652,x,63.853,2.291,1.19,.164,.259);
   part(0xf0e6cc,x,63.765,2.291,.617,.029,.146);
   part(0x255566,x,63.88,1.07,.978,.087,2.101);
   part(0x334652,x,63.817,1.531,.598,.054,.739);
   part(0x4e8197,x,63.787,1.531,.506,.023,.652);
   part(0xa4bbc3,x,63.817,.227,.897,.046,.257);
   part(0xa4bbc3,x+.376,63.812,1.014,.092,.114,.191);
   part(0xf0e6cc,x+.293,63.739,1.014,.215,.069,.046);
   for(const h of [.256,1.025,1.912])part(0x334652,x-.496,63.79,h,.049,.049,.133);
  }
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
