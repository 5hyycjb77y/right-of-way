import {neon} from "./site";
// A metre-scale broad phase. Only the exact triangle, never the bounds of
// a whole building, can block its entrance. The map uses XYZ up, Three Y up.
import * as T from "three";
import {setSceneHit,type Hit} from "./solid";
import type {Unit} from "../machines/free";

const cell=(x:number)=>Math.floor(x/3);
type Face={l:number;r:number;b:number;t:number;lo:number;hi:number;triangle:T.Triangle};
export class Surfaces{
 private interiors=new Map<number,{local:T.Matrix4;box:T.Box3}[]>();
 private centre=new T.Vector3();
 private bins=new Map<number,Face[]>();
 private query=new T.Box3();
 private point=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 private put(p:T.Vector3[],hall:boolean){
  const [a,b,c]=p,lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y);
  if(hi<.27&&a.z<430||lo>65)return;
  // Walkable treads have separate support rules. Their horizontal faces
  // and short risers must not turn a flight into a run of walls.
  if(hall&&hi-lo<.24&&lo<4.1)return;
  const x=Math.min(a.x,b.x,c.x),X=Math.max(a.x,b.x,c.x);
  const y=-Math.max(a.z,b.z,c.z),Y=-Math.min(a.z,b.z,c.z);
  if(x>652||X< -652||Y< -800||y>472)return;
  const f={l:x,r:X,b:y,t:Y,lo,hi,triangle:new T.Triangle().set(a,b,c)};
  for(let u=cell(x);u<=cell(X);u++)for(let v=cell(y);v<=cell(Y);v++){
   const k=u*4096+v;let bin=this.bins.get(k);if(!bin)this.bins.set(k,bin=[]);bin.push(f);
  }
 }
 add(mesh:T.Mesh,hall=false){
  const g=mesh.geometry,p=g.getAttribute("position"),idx=g.index;if(!p)return;
  const inst=mesh instanceof T.InstancedMesh?mesh:null,m=new T.Matrix4(),at=new T.Matrix4();
  if(!g.boundingBox)g.computeBoundingBox();
  const box=new T.Box3();
  for(let i=0;i<(inst?.count??1);i++){
   if(inst){inst.getMatrixAt(i,at);m.multiplyMatrices(mesh.matrixWorld,at)}else m.copy(mesh.matrixWorld);
   box.copy(g.boundingBox!).applyMatrix4(m);
   if(box.max.y<.27&&box.max.z<430||box.min.y>65)continue;
   // A load or a cab exit can start wholly inside a box without
   // crossing a triangle. Test the centre in the source volume as well.
   if(g.type==="BoxGeometry"&&box.max.x-box.min.x>.45&&box.max.z-box.min.z>.45&&m.determinant()!==0){
    const shape={local:m.clone().invert(),box:g.boundingBox!};
    for(let u=cell(box.min.x);u<=cell(box.max.x);u++)for(let v=cell(-box.max.z);v<=cell(-box.min.z);v++){
     const key=u*4096+v;let bin=this.interiors.get(key);if(!bin)this.interiors.set(key,bin=[]);bin.push(shape);
    }
   }
   for(let j=0;j<(idx?.count??p.count);j+=3){
    for(let h=0;h<3;h++)this.point[h].fromBufferAttribute(p,idx?idx.getX(j+h):j+h).applyMatrix4(m);
    this.put(this.point,hall);
   }
  }
 }
 hit:Hit=(x,y,lo,hi,r)=>{
  const bodies=this.interiors.get(cell(x)*4096+cell(y));
  if(bodies)for(const s of bodies)if(s.box.containsPoint(this.centre.set(x,(lo+hi)/2,-y).applyMatrix4(s.local)))return true;
  const q=this.query;q.min.set(x-r,lo,-y-r);q.max.set(x+r,hi,-y+r);
  for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(y-r);j<=cell(y+r);j++){
   const bin=this.bins.get(i*4096+j);if(!bin)continue;
   for(const f of bin){
    if(f.lo>=hi||f.hi<=lo||x+r<f.l||x-r>f.r||y+r<f.b||y-r>f.t)continue;
    if(q.intersectsTriangle(f.triangle))return true;
   }
  }
  return false;
 };
}

export function mountSolids(world:T.Scene,units:readonly Unit[]){
 const map=new Surfaces(),art=world.getObjectByName("Scenery");
 world.updateMatrixWorld(true);
 const props=world.getObjectByName("scatter-props-root");
 for(const root of world.children){
  const hall=root.name==="station9-c44",inlet=root.name==="Chester Inlet";
  if(!hall&&!inlet&&root.name!=="Chester path"&&root.name!=="Open Astrodome"&&!root.getObjectByName("approach-markers-root"))continue;
  root.traverseVisible(o=>{
   if(!(o instanceof T.Mesh)||o.name==="Chester path paving"||Array.isArray(o.material))return;
   // The inlet's terrain and vegetation have their own support/list. Keep
   // rock, posts and quay structures. Do not infer trunks from old foliage.
   if(inlet&&(!(o instanceof T.InstancedMesh)||o.geometry.type==="ConeGeometry"||o.geometry.type==="CylinderGeometry"))return;
   map.add(o,hall);
  });
 }
 // Static XL boxes fold only once all the replacement assets are loaded.
 // Use the distant geometry for both detail levels so zoom cannot close a door.
 const addYard=()=>{
  world.updateMatrixWorld(true);
  for(const o of world.children)if(o instanceof T.InstancedMesh&&o.geometry.type==="BoxGeometry"&&!o.name)map.add(o);
  art?.traverse(o=>{
   if(!(o instanceof T.Mesh))return;
   for(let a:T.Object3D|null=o;a&&a!==art;a=a.parent)
    if(a.parent instanceof T.LOD&&a!==a.parent.levels.at(-2)?.object)return;
   map.add(o);
  });
 };
 if(art?.userData.ready)art.userData.ready.then(addYard);else addYard();
 const matrix=new T.Matrix4();
 const cache=new WeakMap<T.InstancedMesh,{version:number;boxes:T.Box3[]}>();
 setSceneHit((x,y,lo,hi,r)=>{
  if(neon.touches(x,y,lo,hi,r))return true;
  if(map.hit(x,y,lo,hi,r))return true;
  for(const o of props?.children??[]){
   if(!(o instanceof T.InstancedMesh))continue;
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
   let batch=cache.get(o);
   if(!batch||batch.version!==o.instanceMatrix.version||batch.boxes.length!==o.count){
    const boxes=batch?.boxes??[];boxes.length=o.count;
    for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld);
     (boxes[i]??=new T.Box3()).copy(o.geometry.boundingBox!).applyMatrix4(matrix);
    }
    cache.set(o,batch={version:o.instanceMatrix.version,boxes});
   }
   for(const box of batch.boxes){
    if(box.min.y<hi&&box.max.y>lo&&x+r>box.min.x&&x-r<box.max.x&&-y+r>box.min.z&&-y-r<box.max.z)return true;
   }
  }
  // Ordinary walking already uses the live rig/cab portals. In flight, test
  // every articulated layer at its present height, even above the cab.
  if(r>.6)for(const {c} of units){
   const dx=x-c.pose.x/1000,dy=y-c.pose.y/1000;
   if(Math.abs(dx)>45||Math.abs(dy)>45)continue;
   const h=c.pose.h*Math.PI/180,u=dx*Math.cos(h)+dy*Math.sin(h),v=dy*Math.cos(h)-dx*Math.sin(h);
   for(const l of c.def.layers)if(lo<l.z[1]/1000&&hi>l.z[0]/1000&&u+r>l.x[0]/1000&&u-r<l.x[1]/1000&&v+r>l.y[0]/1000&&v-r<l.y[1]/1000)return true;
  }
  return false;
 });
 return map;
}
