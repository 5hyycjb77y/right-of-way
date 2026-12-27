// SPDX-License-Identifier: Apache-2.0
// Cull complete ranges of static artwork. Keep vertices, materials, instance colours and draw order.
import * as T from "three";
type Range={box:T.Box3;start:number;end:number;inside:boolean};
type Batch=T.InstancedMesh<T.BoxGeometry,T.Material>;
function ranges(n:number,stride:number,extend:(bounds:T.Box3,i:number)=>void){
 const list:Range[]=[];
 for(let start=0;start<n;start+=stride){
  const box=new T.Box3(),end=Math.min(n,start+stride);
  for(let i=start;i<end;i++)extend(box,i);
  list.push({box:box.expandByScalar(.05),start,end,inside:true});
 }
 return list;
}
function changed(list:Range[],f:T.Frustum){
 let dirty=false;
 for(const item of list){
  const inside=f.intersectsBox(item.box);
  if(item.inside!==inside){dirty=true;item.inside=inside}
 }
 return dirty;
}
function blocks(src:Batch){
 const n=src.count,out=new T.InstancedMesh(src.geometry,src.material,n);
 const mat=new T.Matrix4(),box=new T.Box3();
 src.geometry.computeBoundingBox();
 const matrix=src.instanceMatrix,color=src.instanceColor;
 const version=[src.instanceMatrix.version,src.instanceColor!.version];
 const spans=ranges(n,4,(bounds,i)=>{
  src.getMatrixAt(i,mat);
  box.copy(src.geometry.boundingBox!).applyMatrix4(mat);bounds.union(box);
 });
 out.setColorAt(0,new T.Color());
 let first=true;
 return {out,dispose:()=>out.dispose(),valid:()=>src.geometry===out.geometry&&src.material===out.material&&src.instanceMatrix===matrix&&src.instanceColor===color&&n===src.count&&version[0]===src.instanceMatrix.version&&version[1]===src.instanceColor?.version,
 update(f:T.Frustum){
  if(!changed(spans,f)&&!first)return;
  first=false;let at=0;
  for(const {inside,start,end} of spans)if(inside){
   out.instanceMatrix.array.set(src.instanceMatrix.array.subarray(start*16,end*16),at*16);
   out.instanceColor!.array.set(src.instanceColor!.array.subarray(start*3,end*3),at*3);
   at+=end-start;
  }
  out.count=at;out.instanceColor!.needsUpdate=out.instanceMatrix.needsUpdate=true;
 }};
}
function terrain(src:T.Mesh){
 const g=src.geometry,idx=g.index!,p=g.getAttribute("position"),v=new T.Vector3();
 const version=idx.version,positionVersion=(p as T.BufferAttribute).version;
 const spans=ranges(idx.count,3*32,(bounds,i)=>bounds.expandByPoint(v.fromBufferAttribute(p,idx.getX(i))));
 const geo=new T.BufferGeometry();
 for(const key in g.attributes)geo.setAttribute(key,g.attributes[key]);
 geo.setIndex(idx.clone());const out=new T.Mesh(geo,src.material);
 return {out,dispose:()=>{for(const key in geo.attributes)geo.deleteAttribute(key);geo.dispose()},
 valid:()=>src.material===out.material&&g.drawRange.start===0&&g.drawRange.count>=idx.count&&src.geometry===g&&g.index===idx&&idx.version===version&&g.getAttribute("position")===p&&(p as T.BufferAttribute).version===positionVersion,
 update(f:T.Frustum){
  if(!changed(spans,f))return;
  let at=0;
  for(const {inside,start,end} of spans)if(inside){
   geo.index!.array.set(idx.array.subarray(start,end),at);at+=end-start;
  }
  geo.setDrawRange(0,at);geo.index!.needsUpdate=true;
 }};
}

// Install after view.ready(). Fall back to normal rendering after any batch rebuild.
const active=new WeakSet<T.Scene>();
export function installFrameTiles(scene:T.Scene){
 if(active.has(scene))throw Error("XL tiles already active");
 const jobs:{src:T.Mesh;proxy:ReturnType<typeof blocks>|ReturnType<typeof terrain>;mask:number|null}[]=[];
 const found:T.Mesh[]=[];
 scene.traverse(o=>{if(o instanceof T.Mesh)found.push(o)});
 for(const src of found){
  const g=src.geometry;
  if(Array.isArray(src.material)||src.material.transparent||src.children.length||!src.visible)continue;
  const parent=src.parent;
  let proxy;
  if(parent?.name==="Chester Inlet"&&g.index&&g.attributes.lane&&g.index.count>300000&&!g.groups.length&&
     g.drawRange.start===0&&g.drawRange.count>=g.index.count)proxy=terrain(src);
  else if(src instanceof T.InstancedMesh&&g.type==="BoxGeometry"&&src.instanceColor&&
    (parent===scene&&!src.frustumCulled&&src.count>=5000||parent?.name==="Open Astrodome"&&src.count>=1500||parent?.name==="Chester Inlet"&&src.count>=512))proxy=blocks(src as Batch);
  if(!proxy)continue;
  const {out}=proxy;
  out.name="XL visible ranges";out.visible=false;out.frustumCulled=false;out.renderOrder=src.renderOrder;
  out.receiveShadow=src.receiveShadow;out.raycast=()=>{};
  jobs.push({src,proxy,mask:null});src.add(out);
 }
 const prev=scene.onBeforeRender,after=scene.onAfterRender,clip=new T.Matrix4(),local=new T.Matrix4(),f=new T.Frustum();
 function reset(){for(const j of jobs)if(j.mask!==null){j.src.layers.mask=j.mask;j.proxy.out.visible=false;j.mask=null}}
 const controls={enabled:true,count:jobs.length,dispose(){
  if(scene.onBeforeRender!==render||scene.onAfterRender!==end)return false;
  scene.onBeforeRender=prev;scene.onAfterRender=after;reset();active.delete(scene);
  for(const {src,proxy} of jobs){src.remove(proxy.out);proxy.dispose()}
  return true;
 }};
 const end:typeof after=function(...args){reset();after.apply(scene,args)};
 const render:typeof prev=function(renderer,s,camera,...rest){
  reset();prev.call(scene,renderer,s,camera,...rest);
  if(!controls.enabled||renderer.shadowMap.enabled||renderer.xr?.isPresenting||(camera as T.ArrayCamera).isArrayCamera)return;
  clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  for(const j of jobs){
   const {src,proxy}=j;
   if(!src.visible||!proxy.valid())continue;
   local.multiplyMatrices(clip,src.matrixWorld);f.setFromProjectionMatrix(local,camera.coordinateSystem);
   proxy.update(f);j.mask=src.layers.mask;proxy.out.layers.mask=j.mask;proxy.out.visible=true;src.layers.disableAll();
  }
 };
 scene.onBeforeRender=render;scene.onAfterRender=end;active.add(scene);
 return controls;
}
