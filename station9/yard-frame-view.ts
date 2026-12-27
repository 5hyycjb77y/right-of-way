import * as T from "three";
import {steps,frame,grand} from "./yard-frame";
// One batch per movable tower or grandstand. Keep the small phone view identical.
export function yardFrame(scaffold:boolean){
 const transforms:T.Matrix4[]=[],colors:T.Color[]=[];
 const steel=0x5b7078,light=0xc7d0d2,paint=0xe99c27,timber=0x96623c;
 function part(x:number,y:number,z:number,w:number,d:number,h:number,color:number,angle=0){
  transforms.push(new T.Matrix4().makeRotationX(angle).scale(new T.Vector3(w,h,d)).setPosition(x,z,-y));
  colors.push(new T.Color(color));
 }
 if(scaffold){
  const {half,depth,mid,side,deck}=frame;
  for(const s of [-1,1]){
   const x=s*(half-side/2);
   for(const a of [-1,1]){
    part(x,a*(depth-.055),3.65,.088,.088,7.3,light);
    part(x,a*(depth-.055),.055,side,side,.11,steel);
    part(x,a*(depth-.055),1.1,side,side,.18,paint);
   }
   // Bracing stays on the outer edges. Two through aisles remain clear.
   for(const h of [1.05,3.1,5.1]){
    for(const a of [-1,1])part(x,0,h,.048,.055,2.39,steel,a*.61);
    part(x,0,h-.91,.07,1.53,.07,steel);
   }
   for(const h of [6.7,7.25])part(x,0,h,.065,1.51,.075,paint);
  }
  for(const y of [-depth+.05,0,depth-.05])part(0,y,deck/2,mid,.1,deck,steel);
  for(const h of [.15,1.1,2.03])part(0,0,h,mid,2*depth,.09,paint);
  for(const z of [deck,4.1,6.1]){
   part(0,0,z,2*half,2*depth,.1,timber);
   for(const s of [-1,1])part(0,s*(depth-.04),z,2*half,.08,.12,paint);
  }
  for(const y of [-.72,.72]){
   for(const h of [6.7,7.25])part(0,y,h,2*half,.08,.08,paint);
   for(const s of [-1,1])for(const h of [3.1,5.1]){
    transforms.push(new T.Matrix4().makeRotationZ(s*.767).scale(new T.Vector3(.045,2.7,.045)).setPosition(0,h,-y));
    colors.push(new T.Color(steel));
   }
  }
 }else{
  const {width,aisle,back}=grand;
  for(const s of steps){
   const d=s.end-s.v,y=(s.v+s.end)/2;
   part(0,y,s.top/2,aisle,d,s.top,steel);
   part(0,s.v+.035,s.top-.012,aisle,.07,.024,paint);
   if(s.bench)for(const sign of [-1,1]){
    const w=(width-aisle)/2,x=sign*(aisle+w)/2,l=Math.min(.68,back-s.v);
    part(x,s.v+l/2,s.top/2,w,l,s.top,steel);
    for(let i=0;i<2;i++)part(x,s.v+i*.157+.08,s.top-.02,w,.15,.055,timber);
    part(x,s.v+.01,s.top-.024,w,.028,.05,light);
   }
  }
  for(const x of [-2.94,-1,1,2.94])part(x,back-.05,1.2,.08,.08,2.4,light);
  for(const h of [2.02,2.38])part(0,back-.045,h,6,.09,.09,paint);
 }
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),transforms.length);
 transforms.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,colors[i])});
 mesh.computeBoundingSphere();return mesh;
}
