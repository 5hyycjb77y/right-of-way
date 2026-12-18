import {caster} from "./calls";
import * as T from "three";
import {effect} from "../render/provenance";
import type {Race} from "../prix/race";
import {rules} from "./rules";

const cyan="#67ffe0",blue="#89c4ff",red="#ff5749",paper="#fff7ec";
export function courseItems(r:Race,group:T.Group){
 const items=r.items!;
 const flat=(color:string)=>new T.MeshBasicMaterial({color});
 const mint=flat(cyan),ice=flat(blue),ink=flat("#0c2336"),white=flat(paper);
 function add(g:T.Group,geo:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){
  const o=new T.Mesh(geo,m);o.position.set(x,y,z);g.add(o);effect(o,"yard-dressing");return o;
 }
 function icon(foam:boolean){
  const c=document.createElement("canvas");c.width=512;c.height=196;
  const ctx=c.getContext("2d")!,color=foam?blue:cyan;
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(0,0,512,196,26);ctx.fill();
  ctx.fillStyle="#071c30";ctx.beginPath();ctx.roundRect(8,8,496,180,20);ctx.fill();
  ctx.fillStyle=color;
  if(foam){
   ctx.fillRect(45,65,76,92);ctx.fillRect(60,39,46,20);
   ctx.fillStyle="#071c30";ctx.fillRect(60,98,47,13);ctx.fillRect(77,81,13,47);
  }else{
   ctx.beginPath();ctx.moveTo(87,22);ctx.lineTo(37,106);ctx.lineTo(76,106);ctx.lineTo(62,173);ctx.lineTo(128,78);ctx.lineTo(92,78);ctx.lineTo(111,22);ctx.fill();
  }
  ctx.fillStyle=color;ctx.font="italic 900 82px Helvetica";ctx.fillText(foam?"FOAM":"LASER",146,129,331);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.SpriteMaterial({map,transparent:true,depthWrite:false});
 }
 const signs=[icon(false),icon(true)];
 const pads=items.pads.map(p=>{
  const g=new T.Group(),mat=p.kind?ice:mint;
  group.add(g);g.position.set(p.at.x/1000,.1,-p.at.y/1000);g.rotation.y=p.at.h*Math.PI/180;
  add(g,new T.BoxGeometry(3,.045,5.2),ink,0,0,0);
  for(const side of [-1,1]){
   add(g,new T.BoxGeometry(.29,.08,5.18),mat,side*1.36,.025,0);
   add(g,new T.BoxGeometry(2.9,.08,.22),mat,0,.025,side*2.49);
  }
  if(p.kind){
   add(g,new T.CylinderGeometry(.55,.55,1.55,16),ice,0,.94,0);
   add(g,new T.CylinderGeometry(.33,.33,.25,16),white,0,1.84,0);
   add(g,new T.CylinderGeometry(.57,.57,.35,16),ink,0,1,0);
  }else{
   add(g,new T.BoxGeometry(.94,1.4,1.48),ink,0,.9,0);
   for(let j=0;j<3;j++)add(g,new T.BoxGeometry(1,.26,1.16),mat,0,.5+j*.39,0);
   add(g,new T.BoxGeometry(.6,.25,.8),white,0,1.7,0);
  }
  const sign=new T.Sprite(signs[p.kind]);sign.position.y=4.4;sign.scale.set(6.2,2.37,1);g.add(sign);effect(sign,"yard-dressing");
  return g;
 });
 const barriers=Array.from({length:r.runners.length*rules.foam.perCrew},()=>{
  const g=new T.Group();group.add(g);
  add(g,new T.BoxGeometry(.6,.95,3.6),ice,0,.48,0);
  for(let i=0;i<9;i++)add(g,new T.SphereGeometry(.31,9,7),i%2?white:ice,0,1+i%3*.045,-1.48+.37*i);
  return g;
 });
 const targets=r.runners.map(()=>{
  const dot=add(group,new T.SphereGeometry(.32,16,12),flat(red),0,0,0);
  const ring=add(group,new T.TorusGeometry(.74,.06,8,28),flat("#ffe6de"),0,0,0);
  const ray=add(group,new T.BoxGeometry(.06,.06,1),flat(red),0,0,0);
  return {dot,ring,ray};
 });
 return ()=>{
  pads.forEach((g,i)=>g.visible=items.pads[i].ready<=r.tick);
  barriers.forEach((g,i)=>{
   const w=items.walls[i];g.visible=!!w;if(!w)return;
   const p=w.pass.at;g.position.set(p.x/1000,0,-p.y/1000);g.rotation.y=p.h*Math.PI/180;
  });
  targets.forEach(({dot,ring,ray},i)=>{
   const lock=items.kits[i].lock;dot.visible=ring.visible=!!lock;
   if(lock){
    const q=r.runners[lock.target],p=r.pose(q),driver=r.pose(r.runners[i]);
    dot.position.set(p.x/1000,Math.max(...q.c.def.layers.map(l=>l.z[1]))/1000+.9,-p.y/1000);
    ring.position.copy(dot.position);ring.lookAt(driver.x/1000,dot.position.y,-driver.y/1000);
    ring.scale.setScalar(.58+(lock.due-r.tick)/rules.laser.warning);
   }
   const hit=r.events.slice(-28).find(e=>e.i===i&&e.kind==="tag"&&r.tick-e.tick<rules.laser.flash)?.beam;
   ray.visible=!!hit;
   if(hit){
    const {from:a,to:b}=hit;
    ray.position.set((a.x+b.x)/2000,(a.z+b.z)/2000,-(a.y+b.y)/2000);ray.lookAt(b.x/1000,b.z/1000,-b.y/1000);
    ray.scale.z=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)/1000;
   }
  });
 };
}
export function itemHud(g:CanvasRenderingContext2D,r:Race,i:number,keys:string[],names:string[],film=false){
 const items=r.items;if(!items)return;
 const kit=items.kits[i],p=r.runners[i],t=r.tick;
 g.save();g.textAlign="left";
 const box=(x:number,y:number,w:number,h:number,color="#081a2af2")=>{g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,8);g.fill()};
 const line=(x:number,y:number,v:string,c=paper,w=280)=>{g.fillStyle=c;g.font="bold 15px Menlo,monospace";g.fillText(v,x,y,w)};
 const y=film?135:488,x=film?28:22;
 box(x,y,film?326:305,86);
 const foot=["walker","chair"].includes(p.c.def.type);
 for(const j of [0,1]){
  const yy=y+29+j*33,col=j?blue:cyan;
  line(x+15,yy,j?(foot?"FOAM · CAB ONLY":keys[1]+" ↑  "+keys[2]+" ↓   FOAM"):keys[0]+"   SURVEY LASER",col);
  if(j&&foot)continue;
  for(let n=0;n<(j?rules.foam.max:rules.laser.max);n++)box(x+191+32*n,yy-16,25,18,n<(j?kit.foam:kit.laser)?col:"#3b5060");
 }
 const next=items.pads.find(a=>a.gate===p.gate&&a.lane===p.route&&a.mm>p.mm&&a.mm-p.mm<=rules.pad.preview&&a.ready<=t);
 if(next){box(x,y-40,247,35);line(x+15,y-16,(next.kind?"FOAM":"BATTERY")+"  ↑  "+Math.ceil((next.mm-p.mm)/1000)+" m",next.kind?blue:cyan)}
 const recent=r.events.slice(-45).reverse().find(e=>e.i===i&&t-e.tick<110&&["reload","wall","refusal","sweep","empty","lost"].includes(e.kind));
 const tag=r.events.slice(-45).reverse().find(e=>e.kind==="tag"&&t-e.tick<128&&(e.target===i||e.i===i));
 const incoming=items.kits.some(a=>a.lock?.target===i);
 const label=incoming?"●   SURVEY LOCK   /   BRAKE WARNING":kit.lock?"●   TRACKING  "+names[kit.lock.target]:kit.tagged?"SURVEY HOLD   /   20 km/h":tag?caster(tag,names):recent?.text;
 if(label){const top=film?139:169;box(388,top,504,44,incoming||kit.lock?"#962c2bf5":"#081a2af5");line(407,top+28,label,incoming||kit.lock?paper:cyan,462)}
 g.restore();
}
