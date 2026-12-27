// What climb.ts lets you climb. Plain steel in the kit's own sizes first, then Neon's models once they arrive. Nothing here is solid.
import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {flights,hoist,kit,routes} from "./climb-routes";
import type {Climb} from "./climb";
import {readPainted} from "../render/scenery";
import {hasScenery} from "../web/scenery-src";

const amber=0xffb727,steel=0x52707b,plate=0x7d8f96;
/** Middle east, north and up, then width, depth and height. A yaw turns it about its own middle. */
type Part=[number,number,number,number,number,number,number,number?];
/** How high the wing's bar hangs for somebody this tall: a full reach overhead. */
export const barAt=(height:number)=>1.05*height;
export function mountClimb(scene:T.Scene){
 const all=new T.Group();all.name="Climbing";scene.add(all);
 const block=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
 function batch(parts:Part[],to:T.Object3D,name:string){
  const mesh=new T.InstancedMesh(block,paint,parts.length),p=new T.Object3D();
  parts.forEach(([x,y,z,w,d,h,color,yaw=0],i)=>{p.position.set(x,z,-y);p.scale.set(w,h,d);p.rotation.y=yaw;p.updateMatrix();mesh.setMatrixAt(i,p.matrix);mesh.setColorAt(i,new T.Color(color))});
  mesh.name=name;mesh.computeBoundingSphere();to.add(mesh);return mesh;
 }
 // Keep the climbing surface independent of scenery swaps and LOD.
 const ladder:Part[]=[];
 for(const {a,sign,reach,pitch,count} of flights){
  const x=a.x+sign*reach,h=count*pitch;
  for(const side of [-1,1]){
   const y=a.y+side*.37;
   ladder.push([x,y,a.z+h/2,.065,.065,h+.08,steel]);
   for(const z of [a.z,a.z+h-1.5]){
    const post=-224+sign*1.6;
    ladder.push([(x+post)/2,y,z,.04+Math.abs(post-x),.06,.065,steel]);
   }
  }
  for(let n=0;n<=count;n++)ladder.push([x,a.y,a.z+n*pitch,.08,.74,.052,0xffce46]);
 }

 // The hoist's mast, with a cross tie every three metres.
 const {mastX,y:my,height}=hoist,mast:Part[]=[];
 for(const a of [-.35,.35])for(const b of [-.35,.35])mast.push([mastX+a,my+b,height/2+.8,.1,.1,height+1.6,amber]);
 for(let z=1.5;z<height+1;z+=3)for(const s of [-.35,.35])mast.push([mastX+s,my,z,.05,.6,.05,steel],[mastX,my+s,z,.6,.05,.05,steel]);
 const plainMast=batch(mast,all,"Hoist mast");
 // The landings at the top that the models do not have. A ladder comes up through the missing corner.
 const decks:Part[]=[],landing:Part[]=[],thick=kit["rest-deck"].floor,rail=kit["rest-deck"].rail;
 for(const {decks:[...own],kind} of routes)for(const d of own){
  if(!d.hole&&kind!=="hoist")continue;
  const c=Math.cos(d.yaw),s=Math.sin(d.yaw),w=d.width/2,l=d.depth/2,hole=d.hole??0;
  const put=(u0:number,u1:number,v0:number,v1:number,z:number,h:number,color:number)=>{const u=(u0+u1)/2,v=(v0+v1)/2;(hole?decks:landing).push([d.x+u*c-v*s,d.y+u*s+v*c,d.z+z,u1-u0,v1-v0,h,color,d.yaw])};
  put(-w,w-hole,-l,l,-thick/2-.005,thick,plate);if(hole)put(w-hole,w,-l,l-hole,-thick/2-.005,thick,plate);
  for(const z of [rail/2,rail]){
   put(-w,-w+.05,-l,l,z,.05,amber);put(w-.05,w,-l,l-hole,z,.05,amber);put(-w,w-hole,l-.05,l,z,.05,amber);
   if(hole)put(-w,w,-l,-l+.05,z,.05,amber);
  }
  for(const [u,v] of [[-w,-l],[w-.06,-l],[-w,l-.06],[w-hole-.06,l-.06]])put(u,u+.06,v,v+.06,rail/2,rail,amber);
 }
 const plainDecks=batch(decks,all,"Landings");
 // The hoist's landing has no opening in it, so a chair can turn there.
 const plainLanding=batch(landing,all,"Hoist landing");
 // The ring and the fixed ladder never move. Merge their indexed shapes
 // once, retaining the exact rung pitch and the original 32-sided rings.
 const fixed:T.BufferGeometry[]=[];
 function tint(g:T.BufferGeometry,c:number){
  const rgb=new T.Color(c),data=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<data.length;i+=3)rgb.toArray(data,i);
  g.setAttribute("color",new T.BufferAttribute(data,3));fixed.push(g)
 }
 for(const [x,y,z,w,d,h,c] of ladder)tint(new T.BoxGeometry(w,h,d).translate(x,z,-y),c);
 for(const {foot} of routes)tint(new T.RingGeometry(.52,.68,32).rotateX(-Math.PI/2)
  .translate(foot.x,foot.z+.045,-foot.y),0xffd23d);
 const paintAndSteel=new T.MeshLambertMaterial({vertexColors:true});
 // Preserve unlit yellow paint at night. Rungs and posts stay fully shaded.
 paintAndSteel.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
   "if(vColor.r>.99 && vColor.g>.625)outgoingLight=vColor.rgb;\n#include <opaque_fragment>");
 };
 const rings=new T.Mesh(mergeGeometries(fixed),paintAndSteel);
 rings.name="Climb here";all.add(rings);fixed.forEach(g=>g.dispose());
 // The car. Its floor sits in a pit, level with the ground. Both gates lift out of the way.
 const car=new T.Group(),{size:[w,d,h],floor,clear}=kit["hoist-car"];car.name="Hoist car";car.position.set(hoist.x,0,-hoist.y);all.add(car);
 const cage:Part[]=[[0,0,floor/2-.005,w,d,floor,plate],[0,0,h-.04,w,d,.08,amber]];
 for(const a of [-1,1]){for(const b of [-1,1])cage.push([a*(w/2-.04),b*(d/2-.04),h/2,.08,.08,h,amber]);for(const z of [.6,1.1,1.6])cage.push([a*(w/2-.03),0,z,.04,d-.1,.05,steel])}
 const plainCage=batch(cage,car,"Hoist cage");
 const slats=[0,1,2,3,4].map((i):Part=>[0,0,floor+.2+i*clear[1]/5,clear[0],.04,.07,steel]);
 let shut=0,gates:T.Object3D[]=[-1,1].map(s=>{const g=new T.Group();g.position.z=-s*(d/2-.02);car.add(g);batch(slats,g,s<0?"Hoist gate A":"Hoist gate B");return g});
 // The wing: a tarp over a bar, nose forward.
 const wing=new T.Group(),[span,,top]=kit.wing.size,bar=kit.wing.bar;wing.name="Tarp wing";wing.visible=false;all.add(wing);
 const nose=[.9,top-.2,0],tail=[-.45,top-.3,0],left=[-.8,top-.65,-span/2],right=[-.8,top-.65,span/2];
 const sail=new T.BufferGeometry();sail.setAttribute("position",new T.Float32BufferAttribute([nose,left,tail,nose,tail,right].flat(),3));sail.computeVertexNormals();
 wing.add(new T.Mesh(sail,new T.MeshLambertMaterial({color:0xff7a2f,side:T.DoubleSide})));
 const tube=(a:number[],b:number[])=>{const u=new T.Vector3(...a as [number,number,number]),v=new T.Vector3(...b as [number,number,number]),g=new T.CylinderGeometry(.022,.022,u.distanceTo(v),6);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().sub(u).normalize()));return g.translate((u.x+v.x)/2,(u.y+v.y)/2,(u.z+v.z)/2)};
 const hang=[.1,top-.25,0],grip=[[.1,bar,-.45],[.1,bar,.45]];
 wing.add(new T.Mesh(mergeGeometries([tube(nose,tail),tube(nose,left),tube(nose,right),tube(grip[0],grip[1]),tube(grip[0],hang),tube(grip[1],hang)])!,new T.MeshLambertMaterial({color:steel})));
 const lamp=new T.MeshLambertMaterial({color:0xffe9bf,emissive:0x6b5a36});
 const model=(art:string,accent:number)=>readPainted(art,lamp,accent);
 /** One draw for each material, however many there are. */
 const many=(root:T.Object3D,at:T.Matrix4[],name:string)=>{
  const out=new T.Group();out.name=name;
  root.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   const mesh=new T.InstancedMesh(o.geometry,o.material,at.length);at.forEach((m,i)=>mesh.setMatrixAt(i,new T.Matrix4().multiplyMatrices(m,o.matrixWorld)));
   mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();out.add(mesh);
  });
  return out;
 };
 const place=(x:number,y:number,z:number,yaw:number)=>new T.Matrix4().makeRotationY(yaw).setPosition(x,z,-y);
 async function dress(){
  if(!["hoist-mast","rest-deck","hoist-car","wing"].every(n=>hasScenery("scenery/"+n+".glb")))return;
  const [section,far,deck,cab,tarp]=await Promise.all([model("hoist-mast",amber),model("hoist-mast-far",amber),model("rest-deck",amber),model("hoist-car",amber),model("wing",0xff7a2f)]);
  // Sections stack every metre and a half with the rack facing the car.
  const tall=kit["hoist-mast"].size[2],stack=Array.from({length:Math.ceil((height+1.6)/tall)},(_,i)=>place(0,0,i*tall,Math.PI/2));
  const lod=new T.LOD();lod.name="Hoist mast";lod.position.set(mastX,0,-my);lod.addLevel(many(section,stack,"near"),0);lod.addLevel(many(far,stack,"far"),110);lod.addLevel(new T.Object3D(),900);
  all.add(lod);plainMast.removeFromParent();
  all.add(many(deck,routes.flatMap(r=>r.decks).filter(d=>d.hole).map(d=>place(d.x,d.y,d.z-thick,d.yaw)),"Landings"));plainDecks.removeFromParent();
  if(hasScenery("scenery/chair-deck.glb")){
   all.add(many(await model("chair-deck",amber),routes.filter(r=>r.kind==="hoist").flatMap(r=>r.decks).map(d=>place(d.x,d.y,d.z-thick,d.yaw)),"Hoist landing"));plainLanding.removeFromParent();
  }
  const a=cab.getObjectByName("gateA"),b=cab.getObjectByName("gateB");
  if(a&&b){car.add(cab);plainCage.removeFromParent();gates.forEach(g=>g.removeFromParent());gates=[a,b];shut=a.position.y}
  // It rests on two ropes tied to blocks. Up here those stay behind.
  tarp.traverse(o=>{if(o instanceof T.Mesh)o.geometry=above(o.geometry,1)});
  tarp.rotation.y=Math.PI/2;wing.clear();wing.add(tarp);
 }
 all.userData.ready=dress().catch(e=>console.warn("The climb kept its plain steel",e));
 /** Where the car, its gates and the wing are now. */
 return (climb:Climb,p:{x:number;y:number;z:number},heading:number,tall:number)=>{
  car.position.y=climb.car.modelZ;gates[0].position.y=shut+climb.car.gateA;gates[1].position.y=shut+climb.car.gateB;
  wing.visible=climb.phase==="wing";
  if(wing.visible){wing.position.set(p.x,p.z+barAt(tall)-kit.wing.bar,-p.y);wing.rotation.y=heading}
 };
}
/** The same shape without any separate piece that reaches below this height. */
function above(g:T.BufferGeometry,low:number){
 const p=g.getAttribute("position"),index=g.getIndex()!,ids=new Map<string,number>(),up:number[]=[],floor:number[]=[];
 const root=(i:number):number=>up[i]===i?i:up[i]=root(up[i]);
 const id=(i:number)=>{const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join();let n=ids.get(k);if(n===undefined){ids.set(k,n=up.length);up.push(n);floor.push(p.getY(i))}return n};
 const at=Array.from(index.array,id);
 for(let i=0;i<at.length;i++){const a=root(at[i]),b=root(at[i-i%3]);if(a!==b){up[a]=b;floor[b]=Math.min(floor[a],floor[b])}}
 const out=g.clone();out.setIndex(Array.from(index.array).filter((_,i)=>floor[root(at[i])]>=low));return out;
}
