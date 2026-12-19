import * as T from "three";
import {effect} from "../render/provenance";
import type {RaceProps} from "./race";
import type {Kind} from "./layout";
import {fallTicks} from "./physics";

// Local metres, with the origin at each load's centre. The tower uses an
// inner-foot hinge. All sites share three draw calls, including their trim.
const ink=0x182a38,steel=0x94afbc,yellow=0xffb925,white=0xfff4d0,orange=0xff521b;
type Draw=(shape:number,colour:number,x:number,y:number,z:number,w:number,h:number,d:number,roll?:number,pitch?:number)=>void;
function model(kind:Kind,index:number,draw:Draw){
 const box=draw.bind(null,0);
 if(kind==="cones"){
  box(ink,0,-.32,0,.4,.06,.4);
  draw(2,orange,0,.015,0,.33,.63,.33);
  draw(2,white,0,.076,0,.226,.14,.226);
 }else if(kind==="pallets"){
  for(const x of [-.51,0,.51])box(0x926239,x,-.008,0,.14,.115,1);
  for(let n=-2;n<=2;n++)box(n%2?0xe3ad62:0xffca7d,0,.067,n*.21,1.2,.05,.16);
  for(const z of [-.42,.42])box(0xb87c42,0,-.076,z,1.2,.033,.16);
 }else if(kind==="barrels"){
  draw(1,index%3?0x167da9:0xe84924,0,0,0,.56,.87,.56);
  for(const y of [-.42,-.17,.17,.42])draw(1,Math.abs(y)>.4?ink:white,0,y,0,.58,.043,.58);
  draw(1,steel,.12,.44,0,.08,.014,.08);
 }else if(kind==="containers"){
  const red=index%2===0;
  box(red?0xbe4325:0x147885,0,0,0,2.96,1.5,1.58);
  for(const side of [-1,1]){
   for(let i=-6;i<=6;i++)box(red?0xe46539:0x21aab0,i*.21,0,side*.8,.09,1.4,.05);
   for(const z of [-.47,.47])box(steel,side*1.49,0,z,.04,1.48,.05);
   for(const y of [-.72,.72])box(ink,0,y,side*.77,3,.1,.11);
   box(white,-.8,.29,side*.832,.77,.36,.02);
   for(let j=0;j<3;j++)box(ink,-1+j*.18,.29,side*.85,.1,.28,.022,-.28);
  }
 }else{
  for(const x of [-.92,.92])for(const z of [-.68,.68]){
   box(ink,x,-3.57,z,.23,.16,.22);
   box(steel,x,0,z,.092,7.26,.092);
   for(const y of [-3.2,-1.35,.85,2.7])box(yellow,x,y,z,.145,.22,.145);
  }
  for(const y of [-2.43,-.23,1.97]){
   for(const s of [-1,1]){
    box(steel,0,y,s*.68,2.82,.067,.063,s*.86);
    box(steel,s*.92,y,0,.065,2.49,.068,0,s*.58);
   }
  }
  for(const y of [-1.4,.86,2.88]){
   box(ink,0,y,0,1.98,.14,1.52);
   box(yellow,0,y+.06,0,2.02,.083,1.54);
   for(const s of [-1,1]){
    box(yellow,s*.97,y,0,.09,.24,1.55);
    for(let n=-2;n<=2;n++)box(ink,s*1.022,y,n*.29,.02,.24,.135,0,-.44);
   }
  }
  for(const s of [-1,1])for(const y of [3.2,3.6]){
   box(yellow,0,y,s*.68,1.94,.065,.065);
   box(yellow,s*.92,y,0,.065,.065,1.4);
  }
  for(const s of [-1,1]){
   box(ink,s*.955,-.12,0,.09,1.17,1.37);
   for(const j of [-1,1])box(orange,s*1.02,-.12,0,.06,1.31,.19,0,j*.78);
  }
 }
}
export function courseProps(yard:RaceProps,parent:T.Group){
 const batches=[new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,12),new T.CylinderGeometry(.10,.5,1,12)]
  .map(geo=>({geo,colors:[] as number[],mesh:null as T.InstancedMesh|null}));
 const temp=new T.Object3D(),matrix=new T.Matrix4(),zero=new T.Matrix4().makeScale(0,0,0);
 const sites=yard.spots.map(s=>{
  const anchor=new T.Object3D();
  anchor.position.set(s.x/1000,0,-s.y/1000);anchor.rotation.y=s.heading*Math.PI/180;anchor.updateMatrix();
  const loads=s.bodies.map((b,i)=>{
   const parts:{batch:typeof batches[number],id:number,local:T.Matrix4}[]=[];
   model(b.kind,i,(shape,c,x,y,z,w,h,d,r=0,p=0)=>{
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(p,0,r);temp.updateMatrix();
    const batch=batches[shape];
    parts.push({batch,id:batch.colors.push(c)-1,local:temp.matrix.clone()});
   });
   return {b,parts};
  });
  return {s,loads,anchor,previous:""};
 });
 const mat=new T.MeshLambertMaterial();
 for(const batch of batches){
  const m=batch.mesh=effect(new T.InstancedMesh(batch.geo,mat,batch.colors.length),"yard-dressing");
  m.frustumCulled=false;m.castShadow=m.receiveShadow=true;
  batch.colors.forEach((color,i)=>m.setColorAt(i,new T.Color(color)));parent.add(m);
 }
 const hinge=new T.Matrix4(),offset=new T.Matrix4(),world=new T.Matrix4();
 temp.scale.set(1,1,1);
 return function update(){
  let changed=false;
  for(const site of sites){
   const {s,anchor,loads}=site;
   const stamp=[s.hits,s.active,s.cleared,s.fall].join();
   if(!s.active&&stamp===site.previous)continue;
   changed=true;site.previous=stamp;
   for(const {b,parts} of loads){
    if(b.kind==="scaffold"){
     // Give the striking machine room to pass under the first slow lean.
     const t=Math.min(1,s.fall/(fallTicks-10)),bounce=Math.max(0,1-Math.abs(s.fall-(fallTicks-5))/5);
     const angle=s.side*(t*t*t*Math.PI/2-bounce*.055);
     world.copy(anchor.matrix).multiply(offset.makeTranslation(0,0,s.side*.77))
      .multiply(hinge.makeRotationX(angle)).multiply(offset.makeTranslation(0,3.65,-s.side*.77));
    }else{
     temp.position.set(b.x/1000,b.z/1000,-b.y/1000);
     temp.rotation.set(0,b.roll/1000,0);temp.updateMatrix();world.multiplyMatrices(anchor.matrix,temp.matrix);
    }
    for(const {batch,id,local} of parts)batch.mesh!.setMatrixAt(id,s.cleared?zero:matrix.multiplyMatrices(world,local));
   }
  }
  if(changed)for(const b of batches)b.mesh!.instanceMatrix.needsUpdate=true;
 };
}
