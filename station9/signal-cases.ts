import * as T from "three";
import type {Machine,Box} from "../works-xl/machine";
import {sceneryBytes} from "../web/scenery-src";

// Fold only the four fixed cases. LiveYard keeps the deck, lens colours,
// occupancy latch and contacts, including the 25 mm of lens on either side.
export function signalSlots(machine:Machine){
 if(machine.id!=="T04"||!machine.build)return;
 const rows:Parameters<Box>[]=[];
 machine.build((...row)=>rows.push(row));
 const slots=[2,7,12,17];
 if(rows.length!==29||!slots.every((k,i)=>{
  const [x,y,z,w,d,h,c,yaw=0,pitch=0,shape]=rows[k];
  return x===(i<2?-18:6)&&y===(i%2?16.2:3.8)&&z===2.8&&w===.74&&d===.85&&h===1.35&&
   c===0x1b343f&&!yaw&&!pitch&&(!shape||shape==="box");
 }))return;
 return {slots,rows};
}

export async function signalCases(world:T.Scene,machine:Machine,fold:(id:string,keep:(i:number,n:number)=>boolean)=>void){
 const plan=signalSlots(machine);
 if(!plan)return;
 const {slots,rows}=plan;
 // The stock cases remain visible during decode and on any missing asset.
 const bytes=await sceneryBytes("scenery/t04-enamel.png");
 const url=URL.createObjectURL(new Blob([bytes.slice().buffer],{type:"image/png"}));
 const image=new Image();
 try{image.src=url;await image.decode()}finally{URL.revokeObjectURL(url)}
 if(image.naturalWidth!==512||image.naturalHeight!==512)return;
 const map=new T.Texture(image);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.needsUpdate=true;
 const geo=new T.BoxGeometry(),{position:p,normal:n,uv}=geo.attributes;
 // East/west share the lens gasket. North/south use the plain side panel.
 for(let i=0;i<p.count;i++){
  const x=n.getX(i),z=n.getZ(i);
  if(!x&&!z){uv.setXY(i,384.5/512,1-5.5/512);continue}
  const s=x?127.5-255*x*p.getZ(i):383.5+255*z*p.getX(i);
  uv.setXY(i,(s+.5)/512,(.5+511*(.5+p.getY(i)))/512);
 }
 const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial({map}),slots.length);
 mesh.name="T04-fixed-enamel";
 mesh.castShadow=mesh.receiveShadow=true;
 slots.forEach((slot,i)=>{
  const [e,n,u,w,d,h]=rows[slot];
  mesh.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(e,u,-n));
 });
 mesh.instanceMatrix.needsUpdate=true;
 let replaced=0;
 fold(machine.id,(i,count)=>{
  if(count!==rows.length||!slots.includes(i))return true;
  replaced++;return false;
 });
 if(replaced===slots.length)world.add(mesh);
 else{mesh.dispose();geo.dispose();mesh.material.dispose();map.dispose()}
}
