// Trees past the fences and grass in the open fields. Looks only: no truck can reach a tree, and grass stops nothing.
import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {hasScenery,sceneryBytes} from "../web/scenery-src";
import {edges,segment,xl} from "../works-xl/track";
import {dome} from "./dome";
import {yard,site} from "./site";

export type Plant={art:string;x:number;y:number;yaw:number;scale:number};
/** Free drive's fences, in metres. Trees keep three metres past them; the turf runs 150 m further. */
export const fence={west:-651,east:651,north:471,south:-470};
type Kit="treeline"|"tree"|"grass";
const looks:Record<Kit,number>={treeline:3,tree:6,grass:4};

/** The same wood every time, from its own numbers. */
export function plants(low=false):Plant[]{
 let seed=602;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const out:Plant[]=[],put=(kit:Kit,x:number,y:number,yaw:number,scale:number)=>{
  const n=Math.floor(rand()*looks[kit]);out.push({art:kit+(n?"-"+(n+1):""),x,y,yaw,scale});
 };
 // Along each fence: a ragged front row of single trees, then two banks of wood behind it.
 const side=(from:number,to:number,at:(along:number,off:number)=>[number,number],turn:number)=>{
  for(const [row,off] of [[0,16],[1,31]] as const){
   if(low&&row)continue;
   for(let a=from+row*24;a<to-20;a+=47+rand()*8){const [x,y]=at(a+24,off+rand()*5);put("treeline",x,y,turn+(rand()<.5?Math.PI:0)+(rand()-.5)*.12,.82+rand()*.36)}
  }
  for(let a=from+4;a<to;a+=low?34:13+rand()*20){const [x,y]=at(a,6.5+rand()*5);put("tree",x,y,rand()*Math.PI*2,.6+rand()*.55)}
 };
 side(-690,690,(a,o)=>[a,fence.north+o],0);
 side(-415,480,(a,o)=>[fence.east+o,a],Math.PI/2);
 side(-415,480,(a,o)=>[fence.west-o,a],Math.PI/2);
 if(low)return out;
 const roads=Object.keys(edges).map(id=>segment(id,edges[id].a)),blocks=site().obstacles;
 const open=(x:number,y:number)=>{
  if(x>-10&&x<350&&y>-6&&y<125)return false; // Station 9, its yards and the ramp.
  if(Math.hypot(x-dome.x,y-dome.y)<185||x>430&&y<-380)return false;
  for(const {boundsM:{x:[l,r],y:[b,t]}} of xl.districts)if(x>l-3&&x<r+3&&y>b-3&&y<t+3)return false;
  for(const m of yard.machines){const [l,b,r,t]=m.area;if(x>l-5&&x<r+5&&y>b-5&&y<t+5)return false}
  for(const p of roads){
   const along=Math.max(0,Math.min(p.len,(x-p.x)*p.dx+(y-p.y)*p.dy));
   if(Math.hypot(x-p.x-p.dx*along,y-p.y-p.dy*along)<p.width/2+2.6)return false;
  }
  return !blocks.some(b=>b.kind==="box"&&x>b.x[0]/1000-9&&x<b.x[1]/1000+9&&y>b.y[0]/1000-9&&y<b.y[1]/1000+9);
 };
 // Clumps, not confetti. Most stand within sight of a road.
 for(let i=0;i<900;i++){
  const p=roads[Math.floor(rand()*roads.length)],along=rand()*p.len,off=(rand()<.5?-1:1)*(p.width/2+3+rand()**2*42);
  const cx=p.x+p.dx*along-p.dy*off,cy=p.y+p.dy*along+p.dx*off;
  for(let k=0;k<5;k++){const x=cx+(rand()-.5)*5,y=cy+(rand()-.5)*5,scale=.55+rand()*.6,yaw=rand()*6.28;if(open(x,y)&&Math.abs(x)<648&&y<468&&y>-428)put("grass",x,y,yaw,scale)}
 }
 return out;
}

/** One draw for each look of each plant. The models arrive after the world is up, and a missing one leaves bare turf. */
export function mountWoods(scene:T.Scene,low=false){
 const all=new T.Group();all.name="Woods";scene.add(all);
 const loader=new GLTFLoader(),spots=new Map<string,Plant[]>();
 for(const p of plants(low)){const list=spots.get(p.art);if(list)list.push(p);else spots.set(p.art,[p])}
 all.userData.ready=Promise.all([...spots].map(async([art,list])=>{
  // Single trees at the fence can be looked at. Everything else is seen from a distance or from above.
  const name="scenery/"+art+(art.startsWith("tree")&&!art.startsWith("treeline")&&!low?"":"-far")+".glb";
  if(!hasScenery(name))return;
  try{
   const {scene:root}=await loader.parseAsync((await sceneryBytes(name)).slice().buffer,"");
   root.updateMatrixWorld(true);
   const at=new T.Matrix4(),turn=new T.Quaternion(),up=new T.Vector3(0,1,0),here=new T.Vector3(),size=new T.Vector3();
   root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const m=o.material as T.MeshStandardMaterial;
    m.metalness=0;m.roughness=1;
    // The files carry their shading twice, in the picture and in the corners. This lifts them back to the light on our turf.
    if(art.startsWith("grass"))m.color.setRGB(4.4,4.1,3.4);else m.color.setScalar(art.startsWith("treeline")?2.6:1.7);
    if(m.map)m.map.anisotropy=4;
    if(m.name==="leaf"){
     m.alphaTest=.5;m.transparent=false;m.side=T.DoubleSide;
     // A leaf card catches the light the same from both sides. Flipped, half of every tree goes black.
     m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\nnormal=normalize(vNormal);")};
     m.customProgramCacheKey=()=>"woods-leaf";
    }
    const shape=o.geometry.clone().applyMatrix4(o.matrixWorld);
    // Blades lit from the side go black. Give them the ground's own light.
    if(art.startsWith("grass")){const n=shape.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,0,1,0)}
    const mesh=new T.InstancedMesh(shape,m,list.length);
    list.forEach((p,i)=>mesh.setMatrixAt(i,at.compose(here.set(p.x,-.02,-p.y),turn.setFromAxisAngle(up,p.yaw),size.setScalar(p.scale))));
    mesh.name=art;mesh.receiveShadow=false;mesh.castShadow=false;mesh.computeBoundingSphere();
    all.add(mesh);
   });
  }catch(e){console.warn("Woods left out "+art,e)}
 }));
 return all;
}
