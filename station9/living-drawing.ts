import * as T from "three";
import type {Bowl} from "./bowl";
import {swGrade as grade} from "../overnight/civil/site-ground";

// A fixed exercise at the starter cut. No collider, terrain writes or network inference.
export const pipeN=11.3, radius=.075;
export function section(job:Bowl,crown:number){
 const p=job.tooth!.shower.pool;
 return Array.from({length:41},(_,i)=>{
   const x=(i-20)*.2,h=job.tooth!.dirt.at(x,pipeN)?.h;
   const a=p?Math.floor((x-p.x0)/p.cell):-1,b=p?Math.floor((pipeN-p.n0)/p.cell):-1;
   const k=p&&a>=0&&b>=0&&a<p.nx&&b<p.ny?a+b*p.nx:-1;
   const top=k>=0?p.floor[k]+p.depth[k]:NaN;
   return {x,h,cover:Number.isFinite(h)?h!-crown:null,water:Number.isFinite(top)&&p.depth[k]>0?top:null};
 });
}
export function drawing(base:T.Group,job:Bowl,keep:(o:any)=>any){
 const layer=new T.Group();base.add(layer);layer.visible=false;
 // Use the unchanged base terrain even after restoring a cut.
 const crown=grade(0,pipeN)-.25;
 const axis=crown-radius;
 const material=(color:number,opacity:number)=>keep(new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
 const dark=material(0x112b38,.96),light=material(0xfff4cb,.91),accent=material(0xff963a,.96);
 function cylinder(r:number,length:number,x:number,mat:T.Material,order:number){
   const m=new T.Mesh(keep(new T.CylinderGeometry(r,r,length,24)),mat);
   m.rotation.z=Math.PI/2;m.position.set(x,axis,-pipeN);m.renderOrder=order;layer.add(m);
 }
 cylinder(radius+.016,8.04,0,dark,800);
 cylinder(radius,8,0,light,801);
 for(let i=-4;i<=4;i++){cylinder(.108,.09,i,dark,802);cylinder(.1,.05,i,accent,803)}
 const grid:number[]=[];
 for(let i=-4;i<=4;i++){
   grid.push(i,axis,-pipeN,i,crown+.46,-pipeN);
   for(let a=-4;a<4;a+=.25)grid.push(a,crown+i*.1,-pipeN,a+.13,crown+i*.1,-pipeN);
 }
 const lines=new T.LineSegments(keep(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(grid,3))),
   keep(new T.LineBasicMaterial({color:0xfff6d9,transparent:true,opacity:.42,depthTest:false,depthWrite:false})));
 lines.renderOrder=799;layer.add(lines);
 const card=document.createElement("canvas");card.id="drawingCard";card.width=720;card.height=250;
 card.style.cssText="position:absolute;left:14px;top:76px;width:min(352px,47vw,60vh);pointer-events:none;z-index:5;box-shadow:0 4px 18px #0005;border-radius:5px";
 card.hidden=true;
 const g=card.getContext("2d")!;
 let last="",enabled=false;
 function paint(){
   const samples=section(job,crown),valid=samples.filter(q=>q.cover!==null);
   const min=Math.min(...valid.map(q=>q.cover!));
   g.fillStyle="#f6eed9";g.fillRect(0,0,720,250);
   g.fillStyle="#132f38";g.fillRect(0,0,720,52);
   g.fillStyle="#ffd180";g.font="bold 26px monospace";g.fillText("01   TRAINING PIPE   /   Ø150 mm",20,35);
   const y=(h:number)=>134-(h-crown)*105;
   g.save();g.beginPath();g.rect(0,52,720,140);g.clip();
   for(let i=0;i<samples.length;i++){
     const s=samples[i],x=20+i*17;
     if(s.cover===null)continue;
     const top=y(s.h!);
     g.fillStyle="#cdb997";g.fillRect(x-8.5,top,17,210);
     g.fillStyle="#183d47";g.fillRect(x-8.5,top,17,4);
     if(s.water!==null){g.fillStyle="#22899a";g.fillRect(x-8.5,y(s.water),17,Math.max(2,top-y(s.water)))}
     g.strokeStyle="#947d5a";g.beginPath();g.moveTo(x,top+8);g.lineTo(x-9,top+17);g.stroke();
   }
   g.fillStyle="#172f3a";g.fillRect(16,134,688,16);g.fillStyle="#ed9342";g.fillRect(16,138,688,8);g.restore();
   g.fillStyle="#17333d";g.font="bold 23px monospace";
   g.fillText("A—A   "+(valid.length<41?"Unknown ground":(min<0?"Below crown ":"Min cover ")+Math.round(Math.abs(min)*1000)+" mm")+"  ·  "+Math.round(job.tooth!.shower.litres)+" L in cut",17,220);
   card.setAttribute("aria-label","Synthetic pipe. Sampled section only. "+(valid.length===41?Math.round(min*1000)+" mm minimum signed cover":"Ground unknown"));
 }
 return {show(on:boolean,canvas:HTMLCanvasElement){
   if(on!==enabled){
     enabled=on;layer.visible=on;card.hidden=!on;
     if(on){canvas.parentElement!.append(card);last=""}
     canvas.style.filter=on?"grayscale(.88) sepia(.32) contrast(1.15) brightness(1.14)":"";
   }
   if(!on)return;
   const key=job.tooth!.opened.revision+"/"+job.tooth!.shower.version;
   if(last!==key){paint();last=key}
 },dispose(){card.remove();layer.removeFromParent()}};
}
