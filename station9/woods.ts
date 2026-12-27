// Dot's CC0 coast woods. One atlas and one indexed batch per detail level.
// A moving camera rewrites only the visible triangle list, never positions.
import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {hasScenery,sceneryBytes} from "../web/scenery-src";
import {planting as woodland,lightWoods,species} from "./tree-solids";
import {creekEnabled} from "./creek-grade";
import {bankPlants} from "./creek-life";
import {hillPlants} from "./headwaters-trees";
export {plants,type Plant} from "./tree-solids";
export const fence={west:-651,east:651,north:471,south:-470};
const atlasId="57bd2e4ab9ab5956353c1ebbcc37665a1fe6fb2c3154df42f55b76802ecac09a";
type Part={shape:T.BufferGeometry;leaf:boolean};
async function unpack(lod:string){
 const bytes=await sceneryBytes("woods/"+lod+".bin");
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),loader=new GLTFLoader();
 let offset=0;
 const models=species.map(async({art})=>{
  const length=data.getUint32(offset+8,true),chunk=bytes.slice(offset,offset+length);
  offset+=length;
  const gltf=await loader.parseAsync(chunk.buffer,"");
  const expected=art+(lod==="far"?"-far":"");
  if(gltf.parser.json.extras.dotSharedAtlas.sha256!==atlasId||![art,expected].includes(gltf.parser.json.nodes[0].name))
   throw Error("Wrong vegetation pack for "+expected);
  const parts:Part[]=[];gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   parts.push({shape:o.geometry.applyMatrix4(o.matrixWorld),leaf:o.material.name==="leaf"});
   o.material.dispose();
  });
  return parts;
 });
 if(offset!==bytes.length)throw Error("Incomplete vegetation pack");
 return Promise.all(models);
}
async function picture(){
 const bytes=await sceneryBytes("woods/atlas.png");
 const url=URL.createObjectURL(new Blob([bytes.slice().buffer],{type:"image/png"}));
 try{
  const t=await new T.TextureLoader().loadAsync(url);
  t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=false;
  t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
 }finally{URL.revokeObjectURL(url)}
}
function batch(models:Part[][],mat:T.Material,name:string,planting:typeof woodland){
 let vertices=0,total=0;
 for(const p of planting)for(const {shape} of models[p.model]){
  vertices+=shape.attributes.position.count;total+=shape.index!.count;
 }
 const xyz=new Float32Array(vertices*3),normals=new Float32Array(vertices*3);
 const tex=new Float32Array(vertices*2),wind=new Float32Array(vertices);
 const full=new Uint32Array(total),visible=new T.BufferAttribute(new Uint32Array(total),1).setUsage(T.DynamicDrawUsage);
 const ranges=new Uint32Array(planting.length+1);
 let v=0,t=0;
 for(const [i,p] of planting.entries()){
  ranges[i]=t;
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
  for(const {shape,leaf} of models[p.model]){
   const {position:a,normal:n,uv,color}=shape.attributes,idx=shape.index!;
   for(let k=0;k<idx.count;k++)full[t++]=v+idx.getX(k);
   for(let k=0;k<a.count;k++,v++){
    // Fold the flat crown cards very slightly around the trunk.
    const curl=leaf?.075*Math.sin(a.getY(k)*3.65+a.getX(k)*4.1+a.getZ(k)*3.4):0;
    xyz[v*3]=p.x+c*a.getX(k)+s*a.getZ(k)+curl*n.getX(k);xyz[v*3+1]=p.bottom+a.getY(k)-.018;
    xyz[v*3+2]=-p.y-s*a.getX(k)+c*a.getZ(k)+curl*n.getZ(k);
    normals[v*3]=c*n.getX(k)+s*n.getZ(k);normals[v*3+1]=n.getY(k);
    normals[v*3+2]=c*n.getZ(k)-s*n.getX(k);
    tex[v*2]=uv.getX(k);tex[v*2+1]=uv.getY(k);
    // COLOR_0 drives only the leaf material. Finish includes all wood.
    if(leaf&&color)wind[v]=color.getX(k)**2*(species[p.model].height>2?.23:.064);
   }
  }
 }
 ranges[planting.length]=t;
 const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(xyz,3));
 g.setAttribute("normal",new T.BufferAttribute(normals,3));g.setAttribute("uv",new T.BufferAttribute(tex,2));
 g.setAttribute("sway",new T.BufferAttribute(wind,1));g.setIndex(visible);g.setDrawRange(0,0);
 const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.frustumCulled=false;
 let count=0;
 return {mesh,add(i:number){
  const end=ranges[i+1];for(let j=ranges[i];j<end;j++)visible.array[count++]=full[j];
 },flush(){
  g.setDrawRange(0,count);mesh.visible=count>0;
  if(count){visible.clearUpdateRanges();visible.addUpdateRange(0,count);visible.needsUpdate=true}
  count=0;
 }};
}
// Plain visible stand-ins only for a disconnected map. Never leave an
// invisible collider if the web server cannot supply a geometry transport.
function fallback(root:T.Group,planting:typeof woodland){
 const set=planting.filter(p=>species[p.model].kind!=="soft"),m=new T.InstancedMesh(
  new T.CylinderGeometry(.76,1,1,6),new T.MeshLambertMaterial(),set.length);
 const matrix=new T.Matrix4();
 set.forEach((p,i)=>{
  const a=species[p.model];m.setMatrixAt(i,matrix.makeScale(a.radius,a.height,a.radius).setPosition(p.x,p.bottom+a.height/2,-p.y));
  m.setColorAt(i,new T.Color(a.kind==="bush"?0x465d39:0x594639));
 });root.add(m);
}
export function mountWoods(scene:T.Scene,low=false){
 const all=new T.Group();all.name="Woods";scene.add(all);
 const farOnly=low||lightWoods;
 const planting=creekEnabled()?woodland.concat(bankPlants(species,farOnly),hillPlants(farOnly)):woodland;
 all.userData.ready=(async()=>{
  if(!hasScenery("woods/atlas.png")){fallback(all,planting);return}
  const [map,farParts,nearParts]=await Promise.all([picture(),unpack("far"),farOnly?undefined:unpack("near")]);
  const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.5});
  const clock={value:0},still=matchMedia("(prefers-reduced-motion: reduce)").matches;
  mat.onBeforeCompile=shader=>{
   shader.uniforms.windAt=clock;
   shader.vertexShader="attribute float sway;uniform float windAt;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
    if(sway>0.){
     float phase=dot(position.xz,vec2(.043,.027));
     transformed.x+=sway*sin(windAt*1.31+phase)*(.64+.36*sin(windAt*.43+phase*.5));
     transformed.z+=sway*.43*cos(windAt*1.7+phase);
    }`);
  };
  const far=batch(farParts,mat,"Far coast",planting),near=nearParts&&batch(nearParts,mat,"Near coast",planting);
  all.add(far.mesh);if(near)all.add(near.mesh);
  const close=new Uint8Array(planting.length),prev=scene.onBeforeRender;
  const clip=new T.Matrix4(),f=new T.Frustum(),sphere=new T.Sphere();
  scene.onBeforeRender=function(renderer,s,camera,...rest){
   prev.call(scene,renderer,s,camera,...rest);
   if(!all.visible)return;
   if(!still)clock.value=performance.now()*.001;
   const pos=camera.position;
   clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   f.setFromProjectionMatrix(clip,camera.coordinateSystem);
   for(let i=0;i<planting.length;i++){
    const p=planting[i],a=species[p.model],h=Math.max(a.height,a.extent*2);
    const d=(p.x-pos.x)**2+(p.y+pos.z)**2+(p.bottom-pos.y)**2;
    if(d>(h>3?(farOnly?190:345):(farOnly?60:105))**2)continue;
    sphere.center.set(p.x,p.bottom+h*.5,-p.y);sphere.radius=h*.73+1;
    if(!f.intersectsSphere(sphere))continue;
    close[i]=near&&d<(close[i]?30:25)**2?1:0;
    (close[i]?near!:far).add(i);
   }
   far.flush();near?.flush();
  };
  all.userData.count=planting.length;
 })().catch(e=>{console.warn("Offline woods",e);fallback(all,planting)});
 return all;
}
