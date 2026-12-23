// Which code answers for contact at each seam of the crossing, and does the picture agree with it?
// Replays the original round trip unchanged, stops the clock at the quay and at Malahat, and asks everyone.
import * as T from "three";
import assert from "node:assert/strict";
import {stage,roundTrip} from "./klitsa-trip";
import {mountInlet} from "../station9/inlet-view";
import {inside,hillHeight} from "../station9/inlet";
import {floorAt} from "../station9/footing";
import FC from "../station9/klitsa/core.js";
const canvas=require("@napi-rs/canvas"),landing=process.argv.includes("--landing");
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const s=landing?stage(true):stage(),scene=new T.Scene();mountInlet(scene,s.berth);
const seams:[string,number,number,string][]=[
 ["quay",500,-541,"quay"],["near ramp",500,-552,"quay"],["deck",500,-575,"quay"],
 ["deck, far end",500,-771.5,"malahat"],["far ramp",500,-775.4,"malahat"],["apron",503,-784,"malahat"],["pier, west",486.5,-784,"malahat"]];
const boxes=(B:any,e:number,n:number)=>B.obstacles.filter((o:any)=>o.kind!=="overhead"&&Math.abs(n+549+o.c[0]/1000)<=o.r/1000&&Math.abs(e-500-o.c[1]/1000)<=o.r/1000&&
 [0,1].every(i=>{const d=[-549000-n*1000-o.c[0],e*1000-500000-o.c[1],0];return Math.abs(d[0]*o.A[i][0]+d[1]*o.A[i][1])<=o.h[i]+1})).map((o:any)=>o.id);
const inPoly=(poly:number[][],s:number,l:number)=>poly.every(([a,b],i)=>{const [c,d]=poly[(i+1)%poly.length];return (c-a)*(l-b)-(d-b)*(s-a)>=-1e-6});
const ray=new T.Raycaster(),rows:any[]=[];
function ask(when:string){
 scene.userData.klitsaDraw();scene.updateMatrixWorld(true);
 const B=s.berth.run.B;
 for(const [name,e,n,at] of seams)if(at===when){
  const l=e*1000-500000,q=-549000-n*1000,faces=B.faces.filter((f:any)=>inPoly(f.poly,q,l));
  const top=faces.map((f:any)=>-4.5+FC.zAt(f.P,q,l)/1000).sort((a:number,b:number)=>b-a)[0];
  // Look down from just under the wheelhouse, and skip the water sheet.
  ray.set(new T.Vector3(e,-1.2,-n),new T.Vector3(0,-1,0));
  const hit=ray.intersectObject(scene,true).find(h=>h.object.name!=="Chester water"&&h.object.visible&&h.point.y>-5.95);
  rows.push({seam:name,E:e,N:n,tyres:faces.map((f:any)=>f.id).join(" + ")||"nobody",at:top===undefined?null:+top.toFixed(3),steel:boxes(B,e,n).join(" ")||"-",
   feet:floorAt(e,n)===null?"nobody":"footing.ts",ground:inside(e,n,0)?"inlet.ts "+hillHeight(e,n).toFixed(3):"nobody",drawn:hit?+hit.point.y.toFixed(3):null,
   apart:hit&&top!==undefined?Math.round(1000*(hit.point.y-top)):null});
 }
}
let peak=0;
if(landing){
 s.quay();s.wait(1800,()=>s.berth.run.released);ask("quay");s.board();
 s.wait(3000,()=>s.berth.docked);s.wait(2000,()=>s.berth.far.gear.released);peak=s.berth.shift;ask("malahat");
}else{
 const r=roundTrip(s,name=>{
  if(name==="aboard")ask("quay");
  if(name==="malahat"){peak=s.berth.shift;ask("malahat")}
 });
 console.log("The original trip, unchanged",r);
}
console.table(rows);
const nobody=rows.filter(r=>r.tyres==="nobody"&&r.steel==="-"),apart=rows.filter(r=>r.apart!==null&&Math.abs(r.apart)>40);
console.log("Lying at",peak,"m. Seams where the picture has a floor and contact has none:",nobody.filter(r=>r.drawn!==null).map(r=>r.seam).join(", ")||"none");
console.log("Seams where picture and contact are more than 40 mm apart:",apart.map(r=>r.seam+" "+r.apart+" mm").join(", ")||"none");
if(landing)assert.ok(!nobody.length&&!apart.length,"every seam needs one owner that matches the picture");
