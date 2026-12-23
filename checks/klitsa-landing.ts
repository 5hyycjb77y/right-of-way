// One pose for the far gate and the far ramp: what the truck hits, what is drawn and what moves are the same numbers.
// --fault=pin puts the knee pins back on the middle line, --fault=mesh draws one leaf 50 mm off, --fault=pier leaves the old scenery in.
import * as T from "three";
import assert from "node:assert/strict";
import {stage} from "./klitsa-trip";
import {mountInlet} from "../station9/inlet-view";
import {Berth,channel,pocket,voyageEnd} from "../station9/klitsa/berth";
import FC from "../station9/klitsa/core.js";
import Malahat from "../malahat/src/far.js";
import malahatCore from "../malahat/src/core.js";
const canvas=require("@napi-rs/canvas"),fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8),{SITE,SHORE}=Malahat as any,bad:string[]=[];
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const want=(ok:boolean,say:string)=>{console.log(ok?"ok ":"RED",say);if(!ok)bad.push(say)};
want(malahatCore===FC,"one solver: malahat/src/core.js is station9/klitsa/core.js");
// The gate against itself, every tick of its 210 and between.
{
 let least=Infinity,where="";const s=new Berth(true,true),D=s.run.B.D;
 for(let i=0;i<=2100;i++)for(const k of ["E","W"]){
  const g=(Malahat as any).farLeaves(D,i/2100,fault==="pin"?0:undefined),[a,b]=[1,2].map(n=>g.find((o:any)=>o.id==="deck.fargate."+k+n)),{gap}=FC.sat(a,b);
  if(gap<least){least=gap;where=k+" at "+(88*i/2100).toFixed(2)+" degrees"}
 }
 want(least>=0,"the two panels of a side never meet: closest "+least.toFixed(2)+" mm, "+where);
 const shut=(Malahat as any).farLeaves(D,0),old=FC.berth({...s.run.set},0,0,0,"up",0,0),box=old.obstacles.find((o:any)=>o.id==="deck.fargate");
 const face=(b:any,F:any)=>{const v=FC.into(F,b.c);return [v[0]-b.h[b.A.findIndex((a:number[])=>Math.abs(a.reduce((n,q,i)=>n+q*F.X[i],0))>.99)],v[0]+b.h[b.A.findIndex((a:number[])=>Math.abs(a.reduce((n,q,i)=>n+q*F.X[i],0))>.99)]]};
 const [x0,x1]=face(box,old.D),off=Math.max(...shut.map((b:any)=>{const [a,z]=face(b,D);return Math.max(Math.abs(a-x0),Math.abs(z-x1))}));
 want(off<1e-6,"shut, it stands where the old single box stood: "+off.toFixed(6)+" mm apart");
}
const s=stage(true),scene=new T.Scene();mountInlet(scene,s.berth);
const place=fault==="pier"?new T.Scene():scene;if(fault==="pier")mountInlet(place,new Berth(true,false));
const named=(root:T.Object3D,name:string)=>{let out:any;root.traverse(o=>{if(o.name===name)out=o});return out};
/** Every drawn triangle over one patch of map, once. Then the top surface under U max at a point, or null. */
function drawn(root:T.Object3D,[e0,e1,n0,n1]:number[]){
 const tri:number[][]=[],v=new T.Vector3(),M=new T.Matrix4(),I=new T.Matrix4();root.updateMatrixWorld(true);
 root.traverse((o:any)=>{
  if(!o.isMesh||!o.visible||o.name==="Chester water")return;const P=o.geometry.attributes.position,X=o.geometry.index,n=X?X.count:P.count;
  for(let c=0;c<(o.isInstancedMesh?o.count:1);c++){
   M.copy(o.matrixWorld);if(o.isInstancedMesh){o.getMatrixAt(c,I);M.multiply(I);if(I.elements[12]<e0-40||I.elements[12]>e1+40||-I.elements[14]<n0-40||-I.elements[14]>n1+40)continue}
   for(let i=0;i+2<n;i+=3){const t:number[]=[];for(let k=0;k<3;k++){v.fromBufferAttribute(P,X?X.getX(i+k):i+k).applyMatrix4(M);t.push(v.x,-v.z,v.y)}
    if(Math.max(t[0],t[3],t[6])<e0||Math.min(t[0],t[3],t[6])>e1||Math.max(t[1],t[4],t[7])<n0||Math.min(t[1],t[4],t[7])>n1)continue;tri.push(t)}
  }
 });
 return (e:number,n:number,max=-1)=>{let top:number|null=null;for(const [a,b,c,d,f,g,h,k,l] of tri){
  const q=(d-a)*(k-b)-(h-a)*(f-b);if(Math.abs(q)<1e-9)continue;const u=((e-a)*(k-b)-(h-a)*(n-b))/q,w=((d-a)*(n-b)-(e-a)*(f-b))/q;
  if(u<-1e-9||w<-1e-9||u+w>1+1e-9)continue;const y=c+u*(g-c)+w*(l-c);if(y<=max&&(top===null||y>top))top=y}return top};
}
// Drawn vertices, read back into the frame the tyres and bumpers use.
const mm=(v:T.Vector3)=>[-549000+1000*v.z-0,1000*v.x-500000,1000*v.y+4500].map((n,i)=>i===0?1000*v.z-549000:n);
let worst=0,at="",looks=0;
function poses(when:string){
 scene.userData.klitsaDraw();scene.updateMatrixWorld(true);const B=s.berth.run.B;looks++;
 if(fault==="mesh"){const m=named(scene,"deck.fargate.W2");m.matrixWorld.elements[12]+=.05}
 for(const id of ["E1","E2","W1","W2"]){
  const g=named(scene,"deck.fargate."+id),b=B.obstacles.find((o:any)=>o.id==="deck.fargate."+id),v=new T.Vector3();
  if(!g||!b){want(false,"leaf "+id+" is missing "+when);continue}
  // The group's origin and a point 1 m along and 1 m up it must land where the collision frame puts them.
  for(const p of [[0,0,0],[1,0,0],[0,0,1],[1.48,.03,1.29]]){
   const q=mm(v.copy(pointIn(p)).applyMatrix4(g.matrixWorld)),w=FC.at(b.frame,...p.map(n=>n*1000)),d=Math.hypot(...q.map((n,i)=>n-w[i]));
   if(d>worst){worst=d;at="leaf "+id+" "+when}
  }
 }
 const ramp=named(scene,"Malahat ramp"),P=B.span;let r:any;
 ramp.traverse((o:any)=>{if(!r&&o.visible&&/^ramp /.test(o.name))r=o});
 if(!r){want(false,"the far ramp is not drawn "+when);return}
 const v=new T.Vector3();
 for(const p of [[0,0,0],[5.9,0,0],[5.9,2,0],[5.9,-2,0]]){
  const q=mm(v.copy(pointIn(p)).applyMatrix4(r.matrixWorld)),w=FC.at(P,...p.map(n=>n*1000)),d=Math.hypot(...q.map((n,i)=>n-w[i]));
  if(d>worst){worst=d;at="ramp "+when}
 }
}
// kit.place hands a group its frame, so the drawing's own axes are the frame's.
const pointIn=(p:number[])=>new T.Vector3(p[0],p[1],p[2]);
s.quay();s.wait(1800,()=>s.berth.run.released);s.board();s.wait(3000,()=>s.berth.docked);
const g=s.berth.far.gear;poses("on arrival");
for(let i=0;i<1200&&!g.released;i++){s.step();if(i%25===0)poses("at gate "+g.q.toFixed(2)+", ramp "+(g.angle/FC.RAD).toFixed(2)+" degrees")}
poses("on green");
for(let i=0;i<300;i++){s.step();if(i%60===0)poses("riding the swell")}
want(worst<.01,"drawn far gate and ramp sit on the contact pose at "+looks+" moments: worst "+worst.toFixed(4)+" mm, "+at);
// Nothing drawn stands on the apron or in the ramp's lane that the truck would drive through.
{
 const top=drawn(named(place,"Chester Inlet"),[491,515.5,-790,-772]),floor=-4.5+SITE.level/1000;let off=0,where="",n=0;
 for(let e=492.1;e<514.25;e+=.35)for(let y=-778.6;y>-789.3;y-=.35){
  const h=top(e,y),d=h===null?9:Math.abs(h-floor);n++;
  if(d>off){off=d;where="E "+e.toFixed(2)+" N "+y.toFixed(2)}
 }
 want(off<.04,"apron drawn flat and empty at "+n+" points: worst "+(1000*off).toFixed(1)+" mm off "+floor+" at "+where);
 let lane=Infinity,spot="";for(let e=498;e<=502.01;e+=.25)for(let y=-772.5;y>-778.5;y-=.25){
  const h=top(e,y);if(h!==null&&floor-h<lane){lane=floor-h;spot="E "+e+" N "+y}
 }
 want(!(lane<.3),"no pier under or through the ramp: "+(lane===Infinity?"open water all the way":"nearest "+(1000*lane).toFixed(0)+" mm below at "+spot));
 let rails=0,miss="";for(const b of SHORE)if(b.id.startsWith("apron.rail.")){
  const front=b.id.includes("front"),along=b.h[1]>b.h[0]||front,len=along?b.h[1]:b.h[0];
  for(let k=-len+150;k<=len-150;k+=400){
   const q=along?[front?b.c[0]+b.h[0]-100:b.c[0],b.c[1]+k]:[b.c[0]+k,b.c[1]];
   const h=top(500+q[1]/1000,-549-q[0]/1000);
   rails++;if(h===null||h<floor+.7||h>floor+.95)miss=b.id+" at "+q.map(Math.round)+": "+(h===null?"nothing":h.toFixed(2));
  }
 }
 want(!miss,"every rail the truck meets is drawn, "+rails+" points"+(miss?": "+miss:""));
}
want(voyageEnd===77&&pocket.floor===-9&&channel(500,-600,0)===-9&&channel(500,-625,0)===-9,"the cut still runs 77 m at U -9.0");
assert.equal(bad.length,0,bad.length+" broken");
console.log("One pose, one solver.");
