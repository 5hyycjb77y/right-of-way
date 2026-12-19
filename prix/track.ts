import {courseItems} from "../items/visual";
import {courseProps} from "../props/visual";
import {courseToybox} from "../toybox/visual";
import * as T from "three";
import {effect} from "../render/provenance";
import {point} from "./course";
import type {Race} from "./race";

export function dressCourse(race:Race){
 const {gates,bell}=race.fit;
 const group=new T.Group(),paint=(color:number)=>new T.MeshBasicMaterial({color});
 const ink=paint(0x0a1723),gold=paint(0xffb22d),lime=paint(0x66ffce),white=paint(0xffffff),red=paint(0xff4324);
 const unitBox=new T.BoxGeometry(1,1,1);
 const staticBatches=new Map<T.Material,T.Matrix4[]>();
 const tmpPos=new T.Vector3(),tmpScale=new T.Vector3(),tmpQuat=new T.Quaternion(),tmpAxis=new T.Vector3(0,1,0);
 const tmpLocal=new T.Matrix4(),tmpParent=new T.Matrix4();

 function pushStatic(parentMat:T.Matrix4|null,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,rotY=0){
  tmpPos.set(x,y,z);tmpScale.set(w,h,d);
  if(rotY)tmpQuat.setFromAxisAngle(tmpAxis,rotY);else tmpQuat.identity();
  const m=new T.Matrix4().compose(tmpPos,tmpQuat,tmpScale);
  if(parentMat)m.premultiply(parentMat);
  let list=staticBatches.get(mat);
  if(!list){list=[];staticBatches.set(mat,list)}
  list.push(m);
 }
 function block(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){
  const mesh=new T.Mesh(unitBox,mat);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);effect(mesh,"yard-dressing");return mesh;
 }
 function makeBatch(parent:T.Group,items:Array<[number,number,number,number,number,number]>,mat:T.Material){
  const mesh=new T.InstancedMesh(unitBox,mat,items.length);
  for(let i=0;i<items.length;i++){
   const [x,y,z,w,h,d]=items[i]!;
   tmpPos.set(x,y,z);tmpScale.set(w,h,d);tmpQuat.identity();
   tmpLocal.compose(tmpPos,tmpQuat,tmpScale);
   mesh.setMatrixAt(i,tmpLocal);
  }
  mesh.instanceMatrix.needsUpdate=true;
  mesh.frustumCulled=false;
  effect(mesh,"yard-dressing");parent.add(mesh);return mesh;
 }
 const titlePlane=new T.PlaneGeometry(10,1.25);
 function title(text:string,mat:T.Material){
  const c=document.createElement("canvas");c.width=1024;c.height=128;
  const g=c.getContext("2d")!;g.fillStyle="#0b1822";g.fillRect(0,0,1024,128);
  g.fillStyle=mat===gold?"#ffba45":"#80ffdd";g.font="italic 1000 80px Helvetica";g.textAlign="center";g.fillText(text.toUpperCase(),512,93,970);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const plane=new T.Mesh(titlePlane,new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
  plane.rotation.y=-Math.PI/2;plane.position.set(-.23,6.55,0);effect(plane,"yard-dressing");return plane;
 }
 const poles:T.Mesh[]=[];
 for(const [index,g] of gates.entries()){
  const p=g.routes[0].end,arch=new T.Group();group.add(arch);
  arch.position.set(p.x/1000,0,-p.y/1000);arch.rotation.y=p.h*Math.PI/180;
  arch.updateMatrix();tmpParent.copy(arch.matrix);
  const colour=[2,bell?4:6,10].includes(index)?gold:lime;
  for(const s of [-1,1]){
   pushStatic(tmpParent,0,3,s*5.6,.4,6,.4,ink);
   for(let j=0;j<5;j++)pushStatic(tmpParent,0,j+1,s*5.6,.43,.42,.43,colour);
  }
  const beam=block(arch,0,6.55,0,.42,1.4,11.7,colour);poles.push(beam);
  arch.add(title((index+1)+" / "+g.name,colour));
  for(let j=-5;j<=5;j++)pushStatic(tmpParent,0,.045,j,.55,.045,.995,j%2?white:ink);
  for(const path of g.routes){
   const outer=index!==0&&path!==g.routes[0];
   const dashMat=outer?gold:lime;
   for(let d=5000;d<path.length;d+=8500){
    const q=point(path,d);
    pushStatic(null,q.x/1000,.055,-q.y/1000,2.9,.04,.19,dashMat,q.h*Math.PI/180);
   }
  }
  for(const o of g.solids)if(o.kind==="box"){
   const w=(o.x[1]-o.x[0])/1000,h=(o.z[1]-o.z[0])/1000,d=(o.y[1]-o.y[0])/1000;
   tmpPos.set((o.x[1]+o.x[0])/2000,o.z[0]/1000+h/2,-(o.y[1]+o.y[0])/2000);
   tmpQuat.setFromAxisAngle(tmpAxis,(o.rotDeg??0)*Math.PI/180);
   tmpScale.set(1,1,1);
   tmpParent.compose(tmpPos,tmpQuat,tmpScale);
   pushStatic(tmpParent,0,0,0,w,h,d,ink);
   for(let n=0;n<6;n++)pushStatic(tmpParent,0,h*(n/6-.46),0,w+.02,h/13,d+.02,gold);
  }
 }
 const arms=(bell?[[16,10,180],[114,150,0],[-74,150,0]]:[[-22,10,0],[-50,-150,0],[35,150,180]]).map(([x,y,h])=>{
  const stand=new T.Group();group.add(stand);stand.position.set(x,0,-y);stand.rotation.y=h*Math.PI/180;
  stand.updateMatrix();tmpParent.copy(stand.matrix);
  const lamp=block(stand,0,5.9,5.5,.9,.9,.9,lime);
  pushStatic(tmpParent,0,2.7,5.5,.3,5.4,.3,ink);
  const bar=block(stand,0,1.5,0,.35,.45,9,red);
  const freight=new T.Group(),shutter=new T.Group();stand.add(freight,shutter);
  if(x===114||x===-50){
   const fInk:Array<[number,number,number,number,number,number]>=[];
   const fGold:Array<[number,number,number,number,number,number]>=[];
   const fRed:Array<[number,number,number,number,number,number]>=[];
   for(let j=0;j<=2;j++){
    fInk.push([0,1.65,j*8,2.55,3.2,7.7]);
    for(let k=0;k<8;k++)(j===0?fGold:fRed).push([0,1.75,j*8+k-3.5,2.63,2.75,.9]);
   }
   makeBatch(freight,fInk,ink);makeBatch(freight,fGold,gold);makeBatch(freight,fRed,red);
  }
  if(x===-74||x===35){
   const sGold:Array<[number,number,number,number,number,number]>=[];
   const sInk:Array<[number,number,number,number,number,number]>=[];
   for(let k=0;k<8;k++)(k%2?sGold:sInk).push([0,k*.39,0,.35,.36,9.8]);
   makeBatch(shutter,sGold,gold);makeBatch(shutter,sInk,ink);
  }
  return {lamp,bar,freight,shutter};
 });
 for(const [mat,matrices] of staticBatches){
  const inst=new T.InstancedMesh(unitBox,mat,matrices.length);
  for(let i=0;i<matrices.length;i++)inst.setMatrixAt(i,matrices[i]!);
  inst.instanceMatrix.needsUpdate=true;
  inst.frustumCulled=false;
  effect(inst,"yard-dressing");
  group.add(inst);
 }
 const items=race.items&&courseItems(race,group);
 const props=race.props&&courseProps(race.props,group);
 const toybox=race.toybox&&courseToybox(race,group);
 return {group,update(follow:number){
  items?.();
  props?.();
  toybox?.();
  const driver=race.runners[follow];
  poles.forEach((p,i)=>p.material=i===driver.gate?white:i<driver.gate?ink:gold);
  arms.forEach(({lamp,bar,freight,shutter},i)=>{
   const s=race.signals[i],t=race.tick,closed=race.shut(i);
   lamp.material=closed?red:race.held(i)?gold:lime;
   bar.visible=closed;
   freight.visible=shutter.visible=bar.visible;
   freight.position.z=7-14*(t-s.due)/840;
   shutter.position.y=.32+Math.max(0,1-Math.min(t-s.due,s.until-t)/45)*3;
  });
 }};
}
