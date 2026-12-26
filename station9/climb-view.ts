// Plain steel for what climb.ts lets you climb, in the kit's own sizes, until there is art for it. Nothing here is solid.
import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {hoist,kit,routes} from "./climb-routes";
import type {Climb} from "./climb";

const amber=0xffb727,steel=0x52707b,plate=0x7d8f96;
/** Middle east, north and up, then width, depth and height. A yaw turns it about its own middle. */
type Part=[number,number,number,number,number,number,number,number?];
export function mountClimb(scene:T.Scene){
 const all=new T.Group();all.name="Climbing";scene.add(all);
 const block=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
 function batch(parts:Part[],to:T.Object3D,name:string){
  const mesh=new T.InstancedMesh(block,paint,parts.length),p=new T.Object3D();
  parts.forEach(([x,y,z,w,d,h,color,yaw=0],i)=>{p.position.set(x,z,-y);p.scale.set(w,h,d);p.rotation.y=yaw;p.updateMatrix();mesh.setMatrixAt(i,p.matrix);mesh.setColorAt(i,new T.Color(color))});
  mesh.name=name;mesh.computeBoundingSphere();to.add(mesh);return mesh;
 }
 // The hoist's mast, with a cross tie every three metres.
 const {mastX,y:my,height}=hoist,mast:Part[]=[];
 for(const a of [-.35,.35])for(const b of [-.35,.35])mast.push([mastX+a,my+b,height/2+.8,.1,.1,height+1.6,amber]);
 for(let z=1.5;z<height+1;z+=3)for(const s of [-.35,.35])mast.push([mastX+s,my,z,.05,.6,.05,steel],[mastX,my+s,z,.6,.05,.05,steel]);
 batch(mast,all,"Hoist mast");
 // The landings at the top that the models do not have. A ladder comes up through the missing corner.
 const decks:Part[]=[],thick=kit["rest-deck"].floor,rail=kit["rest-deck"].rail;
 for(const {decks:[...own],kind} of routes)for(const d of own){
  if(!d.hole&&kind!=="hoist")continue;
  const c=Math.cos(d.yaw),s=Math.sin(d.yaw),w=d.width/2,l=d.depth/2,hole=d.hole??0;
  const put=(u0:number,u1:number,v0:number,v1:number,z:number,h:number,color:number)=>{const u=(u0+u1)/2,v=(v0+v1)/2;decks.push([d.x+u*c-v*s,d.y+u*s+v*c,d.z+z,u1-u0,v1-v0,h,color,d.yaw])};
  put(-w,w-hole,-l,l,-thick/2-.005,thick,plate);if(hole)put(w-hole,w,-l,l-hole,-thick/2-.005,thick,plate);
  for(const z of [rail/2,rail]){
   put(-w,-w+.05,-l,l,z,.05,amber);put(w-.05,w,-l,l-hole,z,.05,amber);put(-w,w-hole,l-.05,l,z,.05,amber);
   if(hole)put(-w,w,-l,-l+.05,z,.05,amber);
  }
  for(const [u,v] of [[-w,-l],[w-.06,-l],[-w,l-.06],[w-hole-.06,l-.06]])put(u,u+.06,v,v+.06,rail/2,rail,amber);
 }
 batch(decks,all,"Landings");
 // A yellow ring on the ground says where to press C.
 const rings=new T.InstancedMesh(new T.RingGeometry(.52,.68,32),new T.MeshBasicMaterial({color:0xffd23d}),routes.length),q=new T.Object3D();q.rotation.x=-Math.PI/2;
 routes.forEach(({foot},i)=>{q.position.set(foot.x,foot.z+.045,-foot.y);q.updateMatrix();rings.setMatrixAt(i,q.matrix)});
 rings.name="Climb here";rings.computeBoundingSphere();all.add(rings);
 // The car. Its floor sits in a pit, level with the ground. Both gates lift out of the way.
 const car=new T.Group(),{size:[w,d,h],floor,clear}=kit["hoist-car"];car.name="Hoist car";car.position.set(hoist.x,0,-hoist.y);all.add(car);
 const cage:Part[]=[[0,0,floor/2-.005,w,d,floor,plate],[0,0,h-.04,w,d,.08,amber]];
 for(const a of [-1,1]){for(const b of [-1,1])cage.push([a*(w/2-.04),b*(d/2-.04),h/2,.08,.08,h,amber]);for(const z of [.6,1.1,1.6])cage.push([a*(w/2-.03),0,z,.04,d-.1,.05,steel])}
 batch(cage,car,"Hoist cage");
 const slats=[0,1,2,3,4].map((i):Part=>[0,0,floor+.2+i*clear[1]/5,clear[0],.04,.07,steel]);
 const gates=[-1,1].map(s=>{const g=new T.Group();g.position.z=-s*(d/2-.02);car.add(g);batch(slats,g,s<0?"Hoist gate A":"Hoist gate B");return g});
 // The wing: a tarp over a bar, nose forward.
 const wing=new T.Group(),[span,,top]=kit.wing.size,bar=kit.wing.bar;wing.name="Tarp wing";wing.visible=false;all.add(wing);
 const nose=[.9,top-.2,0],tail=[-.45,top-.3,0],left=[-.8,top-.65,-span/2],right=[-.8,top-.65,span/2];
 const sail=new T.BufferGeometry();sail.setAttribute("position",new T.Float32BufferAttribute([nose,left,tail,nose,tail,right].flat(),3));sail.computeVertexNormals();
 wing.add(new T.Mesh(sail,new T.MeshLambertMaterial({color:0xff7a2f,side:T.DoubleSide})));
 const tube=(a:number[],b:number[])=>{const u=new T.Vector3(...a as [number,number,number]),v=new T.Vector3(...b as [number,number,number]),g=new T.CylinderGeometry(.022,.022,u.distanceTo(v),6);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().sub(u).normalize()));return g.translate((u.x+v.x)/2,(u.y+v.y)/2,(u.z+v.z)/2)};
 const hang=[.1,top-.25,0],grip=[[.1,bar,-.45],[.1,bar,.45]];
 wing.add(new T.Mesh(mergeGeometries([tube(nose,tail),tube(nose,left),tube(nose,right),tube(grip[0],grip[1]),tube(grip[0],hang),tube(grip[1],hang)])!,new T.MeshLambertMaterial({color:steel})));
 /** Where the car, its gates and the wing are now. */
 return (climb:Climb,p:{x:number;y:number;z:number},heading:number)=>{
  car.position.y=climb.car.modelZ;gates[0].position.y=climb.car.gateA;gates[1].position.y=climb.car.gateB;
  wing.visible=climb.phase==="wing";
  if(wing.visible){wing.position.set(p.x,p.z,-p.y);wing.rotation.y=heading}
 };
}
