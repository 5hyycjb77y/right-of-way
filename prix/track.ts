import {courseItems} from "../items/visual";
import * as T from "three";
import {effect} from "../render/provenance";
import {point} from "./course";
import type {Race} from "./race";

export function dressCourse(race:Race){
 const {gates,bell}=race.fit;
 const group=new T.Group(),paint=(color:number)=>new T.MeshBasicMaterial({color});
 const ink=paint(0x0a1723),gold=paint(0xffb22d),lime=paint(0x66ffce),white=paint(0xffffff),red=paint(0xff4324);
 function block(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);parent.add(mesh);effect(mesh,"yard-dressing");return mesh;
 }
 function title(text:string,mat:T.Material){
  const c=document.createElement("canvas");c.width=1024;c.height=128;
  const g=c.getContext("2d")!;g.fillStyle="#0b1822";g.fillRect(0,0,1024,128);
  g.fillStyle=mat===gold?"#ffba45":"#80ffdd";g.font="italic 1000 80px Helvetica";g.textAlign="center";g.fillText(text.toUpperCase(),512,93,970);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const plane=new T.Mesh(new T.PlaneGeometry(10,1.25),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
  plane.rotation.y=-Math.PI/2;plane.position.set(-.23,6.55,0);effect(plane,"yard-dressing");return plane;
 }
 const poles:T.Mesh[]=[];
 for(const [index,g] of gates.entries()){
  const p=g.routes[0].end,arch=new T.Group();group.add(arch);
  arch.position.set(p.x/1000,0,-p.y/1000);arch.rotation.y=p.h*Math.PI/180;
  const colour=[2,bell?4:6,10].includes(index)?gold:lime;
  for(const s of [-1,1]){
   block(arch,0,3,s*5.6,.4,6,.4,ink);
   for(let j=0;j<5;j++)block(arch,0,j+1,s*5.6,.43,.42,.43,colour);
  }
  const beam=block(arch,0,6.55,0,.42,1.4,11.7,colour);poles.push(beam);
  arch.add(title((index+1)+" / "+g.name,colour));
  for(let j=-5;j<=5;j++)block(arch,0,.045,j,.55,.045,.995,j%2?white:ink);
  for(const path of g.routes){
   const outer=index!==0&&path!==g.routes[0];
   for(let d=5000;d<path.length;d+=8500){
    const q=point(path,d);
    const dash=block(group,q.x/1000,.055,-q.y/1000,2.9,.04,.19,outer?gold:lime);
    dash.rotation.y=q.h*Math.PI/180;
   }
  }
  for(const o of g.solids)if(o.kind==="box"){
   const w=(o.x[1]-o.x[0])/1000,h=(o.z[1]-o.z[0])/1000,d=(o.y[1]-o.y[0])/1000;
   const shell=new T.Group();shell.position.set((o.x[1]+o.x[0])/2000,o.z[0]/1000+h/2,-(o.y[1]+o.y[0])/2000);
   shell.rotation.y=(o.rotDeg??0)*Math.PI/180;group.add(shell);
   block(shell,0,0,0,w,h,d,ink);
   for(let n=0;n<6;n++)block(shell,0,h*(n/6-.46),0,w+.02,h/13,d+.02,gold);
  }
 }
 const arms=(bell?[[16,10,180],[114,150,0],[-74,150,0]]:[[-22,10,0],[-50,-150,0],[35,150,180]]).map(([x,y,h])=>{
  const stand=new T.Group();group.add(stand);stand.position.set(x,0,-y);stand.rotation.y=h*Math.PI/180;
  const lamp=block(stand,0,5.9,5.5,.9,.9,.9,lime);
  block(stand,0,2.7,5.5,.3,5.4,.3,ink);
  const bar=block(stand,0,1.5,0,.35,.45,9,red);
  const freight=new T.Group(),shutter=new T.Group();stand.add(freight,shutter);
  if(x===114||x===-50)for(let j=0;j<=2;j++){
   block(freight,0,1.65,j*8,2.55,3.2,7.7,ink);
   for(let k=0;k<8;k++)block(freight,0,1.75,j*8+k-3.5,2.63,2.75,.9,j===0?gold:red);
  }
  if(x===-74||x===35)for(let k=0;k<8;k++)block(shutter,0,k*.39,0,.35,.36,9.8,k%2?gold:ink);
  return {lamp,bar,freight,shutter};
 });
 const items=race.items&&courseItems(race,group);
 return {group,update(follow:number){
  items?.();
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
