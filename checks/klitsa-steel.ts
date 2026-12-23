// The ramp's handrails and the shut quay gate, as drawn and as felt. Then the rubber fingers along both toes: what is drawn is what a shoe stands on.
// Last, hands on a rail have a rail under them. --only=fingers|bevel|rails|gate|hands runs one part. --fault=square puts the old upright rail end back, --fault=finger draws one finger 5 mm high, --fault=hands asks for a hand 60 mm too far out. Either must turn this red.
import * as T from "three";
import assert from "node:assert/strict";
import {stage} from "./klitsa-trip";
import {mountInlet} from "../station9/inlet-view";
import FC from "../station9/klitsa/core.js";
import {floorAt} from "../station9/footing";
import {railBy,room} from "../station9/klitsa/afoot";
const canvas=require("@napi-rs/canvas"),fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8),only=process.argv.find(a=>a.startsWith("--only="))?.slice(7),run=(k:string)=>!only||only===k,bad:string[]=[];
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const say=(what:string,expected:string,measured:any,ok:boolean)=>{console.log(ok?"ok  ":"RED ",what,"|",expected,"|",JSON.stringify(measured));if(!ok)bad.push(what)};
if(fault==="square")Object.assign(FC.GEO.ramp.rail,{low:200,full:151});
const s=stage(true),b=s.berth,scene=new T.Scene();mountInlet(scene,b);
const group=(name:RegExp)=>{const out:T.Object3D[]=[];scene.traverse(o=>{if(name.test(o.name)&&o.visible)out.push(o)});return out};
const mm=(v:T.Vector3)=>[1000*v.z-549000,1000*v.x-500000,1000*v.y+4500]; // three.js metres to berth millimetres
type Tri=[number[],number[],number[]];
function tris(o:T.Object3D,only?:string){
 const out:Tri[]=[],v=new T.Vector3();o.updateWorldMatrix(true,true);
 o.traverse((m:any)=>{if(!m.isMesh||only&&m.name!==only)return;const P=m.geometry.attributes.position,X=m.geometry.index,n=X?X.count:P.count;
  for(let i=0;i+2<n;i+=3)out.push([0,1,2].map(k=>mm(v.fromBufferAttribute(P,X?X.getX(i+k):i+k).applyMatrix4(m.matrixWorld))) as Tri)});
 return out;
}
const sub=(a:number[],b:number[])=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a:number[],b:number[])=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/** Does the edge p-q go through the triangle? */
function through(p:number[],q:number[],[a,b,c]:Tri){
 const d=sub(q,p),e=sub(b,a),f=sub(c,a),h=cross(d,f),k=dot(e,h);if(Math.abs(k)<1e-9)return false;
 const t=sub(p,a),u=dot(t,h)/k;if(u<0||u>1)return false;const w=cross(t,e),v=dot(d,w)/k;if(v<0||u+v>1)return false;const r=dot(f,w)/k;return r>=0&&r<=1;
}
const pair=(A:Tri,B:Tri)=>[0,1,2].some(i=>through(A[i],A[(i+1)%3],B)||through(B[i],B[(i+1)%3],A));
const span=(t:Tri[])=>[0,1,2].map(k=>[Math.min(...t.map(x=>Math.min(x[0][k],x[1][k],x[2][k]))),Math.max(...t.map(x=>Math.max(x[0][k],x[1][k],x[2][k])))]);
s.quay();assert.ok(s.wait(1800,()=>b.run.released));
scene.userData.klitsaDraw();scene.updateMatrixWorld(true);
// Fingers and the floor, at a ramp that is down.
const laid=(name:string,root:string,owner:"ramp"|"span")=>{
 let off=0,at="",n=0;const m=group(/^toe fingers$/).find(o=>{let p:any=o;while(p){if(p.name===root)return true;p=p.parent}return false}) as T.InstancedMesh,I=new T.Matrix4(),v=new T.Vector3();
 for(let k=0;k<16;k++){
  scene.userData.klitsaDraw();m.updateWorldMatrix(true,false);if(fault==="finger"){m.getMatrixAt(3,I);I.elements[13]+=.005;m.setMatrixAt(3,I)}
  for(let i=0;i<m.count;i++){m.getMatrixAt(i,I);I.premultiply(m.matrixWorld);
   for(const x of [.02,.2,.38])for(const y of [-.12,0,.12]){
    const [u,l,h]=mm(v.set(x,y,0).applyMatrix4(I)),z=floorAt(500+l/1000,-549-u/1000);if(Math.abs(l)>1550)continue;n++; // a person's own width keeps off the kerb
    const d=z===null?999:Math.abs((z+4.5)*1000-h);if(d>off){off=d;at="E "+(500+l/1000).toFixed(2)+" N "+(-549-u/1000).toFixed(3)+", tick "+b.run.tick}
   }}
  s.wait(61);
 }
 say("fingers at "+name+": drawn where a shoe stands","within 0.5 mm",{mm:+off.toFixed(3),at,looks:n},off<.5&&n>800);
};
if(run("fingers"))laid("Chester","Klitsa","ramp");
scene.userData.klitsaDraw();scene.updateMatrixWorld(true); // as she lies now
// The steel toe: the bevel a tyre meets against the bevel that is drawn, in the ramp's own frame, and the air under it that the rubber is for.
if(run("bevel")){
 const P=b.run.B.P,plates=(b.run.B.faces as any[]).filter(f=>f.owner==="ramp"),toe=tris(group(/^ramp \d/)[0]).map(t=>t.map(p=>FC.into(P,p as any)) as Tri).filter(t=>span([t])[0][1]>4900&&span([t])[2][1]<60);
 let off=0,at="",n=0;const profile:Record<number,number>={};
 for(let x=5880;x<=5995;x+=5)for(let y=-1750;y<=1750;y+=125){
  let drawn=-Infinity;for(const [a,b,c] of toe){const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(d)<1e-6)continue;const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d;if(u<-1e-9||v<-1e-9||u+v>1+1e-9)continue;drawn=Math.max(drawn,u*a[2]+v*b[2]+(1-u-v)*c[2])}
  const [u,l]=FC.at(P,x,y,0),zs=plates.filter(f=>{for(let i=0;i<f.poly.length;i++){const a=f.poly[i],c=f.poly[(i+1)%f.poly.length];if((c[0]-a[0])*(l-a[1])-(c[1]-a[1])*(u-a[0])<-1e-6)return false}return true}).map(f=>f.P[0]+f.P[1]*u+f.P[2]*l);
  const felt=FC.into(P,[u,l,Math.max(...zs)])[2],d=Math.abs(drawn-felt);n++;if(y===0&&[5880,5940,5995].includes(x))profile[x]=+felt.toFixed(1);if(!(d<=off)){off=d;at=x+", "+y}
 }
 say("the bevel on the toe: drawn against what a tyre meets","within 2 mm over all 120 mm of it: the paint is 1.5 mm thick",{mm:+off.toFixed(2),at,feltMm:profile,looks:n},off<=2&&n>600);
}
// The rails as drawn against the boxes that stop a truck and a shoe, in the ramp's own frame.
if(run("rails")){
 const P=b.run.B.P,V=FC.GEO.ramp.rail,rails=(b.run.B.obstacles as any[]).filter(o=>o.id.startsWith("ramp.rail"));let out=0,at="";
 const ramp=group(/^ramp \d/)[0],pts=tris(ramp,"gloss").flat();
 for(const p of pts){const d=Math.min(...rails.map(o=>Math.max(...[0,1,2].map(i=>Math.abs(dot(sub(p,o.c),o.A[i]))-o.h[i]))));if(d>out){out=d;at=FC.into(P,p as any).map(x=>Math.round(x)).join(", ")}}
 const bare=rails.map(o=>{const x=pts.filter(p=>[0,1,2].every(i=>Math.abs(dot(sub(p,o.c),o.A[i]))<=o.h[i]+2)).map(p=>dot(sub(p,o.c),o.A[0]));return Math.max(o.h[0]-Math.max(...x),Math.min(...x)+o.h[0])});
 say("handrails: drawn steel inside the boxes, and boxes full to their ends","within 3 mm outside, 50 mm short at an end",{outsideMm:+out.toFixed(2),at,shortMm:+Math.max(...bare).toFixed(1),points:pts.length,boxes:rails.length},out<3&&Math.max(...bare)<50&&pts.length>500);
}
// The whole of casting off, then shut and up.
s.roll(1,.18,()=>s.p().y<=-572.6);assert.ok(s.wait(500,()=>!!b.trip));
let least=Infinity,where="",crossing=0,first="",looks=0,near=Infinity,nearAt="";
for(let i=0;i<=250;i++){
 const O=b.run.B.obstacles as any[],leaves=O.filter(o=>o.id.startsWith("quay.gate."));
 for(const r of O)if(/^ramp\.(rail|kerb)/.test(r.id))for(const g of leaves){const k=FC.sat(r,g).gap;if(k<least){least=k;where=r.id+" and "+g.id+", trip "+b.trip+", ramp "+(b.run.angle/FC.RAD).toFixed(1)+" degrees"}}
 if(i%25===0){
  scene.userData.klitsaDraw();looks++;const ramp=tris(group(/^ramp \d/)[0]);
  for(const g of group(/^quay leaf$/)){const G=tris(g),box=span(G),close=ramp.filter(t=>[0,1,2].every(k=>Math.max(t[0][k],t[1][k],t[2][k])>=box[k][0]&&Math.min(t[0][k],t[1][k],t[2][k])<=box[k][1]));
   for(const a of close)for(const c of G)if(pair(a,c)){crossing++;first||=a[0].map(Math.round).join(", ")+", trip "+b.trip}
   for(const t of ramp)for(const p of t)if(Math.abs(p[1])<2700&&p[2]>90&&p[2]<1290){const d=p[0]-box[0][1];if(d<near){near=d;nearAt=p.map(Math.round).join(", ")+", trip "+b.trip}}}
 }
 s.step();
}
if(run("gate"))say("handrails and quay gate, contact boxes, every tick of casting off","more than 50 mm apart",{mm:+least.toFixed(1),where},least>50);
if(run("gate"))say("handrails and quay gate, drawn steel, "+looks+" moments","no triangle through another, more than 50 mm of air",{crossing,first,airMm:+near.toFixed(1),at:nearAt},!crossing&&near>50);
if(run("fingers")){assert.ok(s.wait(3000,()=>b.docked)&&s.wait(2400,()=>b.far.gear.released));laid("Malahat","Malahat ramp","span")}
// Hands: every place along her rails and shut gates where the game would put them down, under way.
if(run("hands")){
 const h=stage(true),hb=h.berth,sea=new T.Scene();h.quay();assert.ok(h.wait(1800,()=>hb.run.released));mountInlet(sea,hb);
 h.roll(1,.18,()=>h.p().y<=-572.6);assert.ok(h.wait(2600,()=>hb.trip>1200&&hb.run.gd===0&&hb.far.gear.q===0));sea.userData.klitsaDraw();sea.updateMatrixWorld(true);
 // What is drawn at rail height, in 100 mm squares of her deck.
 const D=hb.run.B.D,squares=new Map<string,Tri[]>(),key=(x:number,y:number)=>Math.floor(x/100)+","+Math.floor(y/100);
 sea.traverse((o:any)=>{if(!o.isMesh||!o.visible||o.isInstancedMesh)return;const C=o.geometry.boundingSphere??(o.geometry.computeBoundingSphere(),o.geometry.boundingSphere);
  if(C.center.clone().applyMatrix4(o.matrixWorld).distanceTo(new T.Vector3(500,-4,-h.p().y))>C.radius+40)return;
  for(const t of tris(o).map(t=>t.map(p=>FC.into(D,p as any)) as Tri)){
   const [X,Y,Z]=span([t]);if(Z[1]<900||Z[0]>1500||X[1]<0||X[0]>47549||X[1]-X[0]>50000||Math.min(Math.abs(Y[0]),Math.abs(Y[1]))>6200)continue;
   for(let a=Math.floor(X[0]/100);a<=Math.floor(X[1]/100);a++)for(let b=Math.floor(Y[0]/100);b<=Math.floor(Y[1]/100);b++){const k=a+","+b;let l=squares.get(k);if(!l)squares.set(k,l=[]);l.push(t)}
  }});
 /** The highest drawn surface at a place on deck, up to a height. */
 const under=(x:number,y:number,top:number)=>{let best=-Infinity;for(const [a,b,c] of squares.get(key(x,y))??[]){
  const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(d)<1e-9)continue;
  const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d;if(u<0||v<0||u+v>1)continue;
  const z=u*a[2]+v*b[2]+(1-u-v)*c[2];if(z<=top&&z>best)best=z}return best};
 let looks=0,worst=0,at="",miss=0,far=0,first="";const by:Record<string,number[]>={};
 for(let x=300;x<=47250;x+=x>4300&&x<43200?38900:100)for(let y=-5700;y<=5700;y+=50){
  const [s0,l0]=FC.at(D,x,y,0),E0=500+l0/1000,N0=-549-s0/1000,z=floorAt(E0,N0);if(z===null||room(s0,l0,(z+4.5)*1000)<25)continue;
  for(let a=0;a<16;a++){
   const heading=a*Math.PI/8,p=railBy({x:E0,y:N0,z},heading);if(!p)continue;looks++;
   for(const q of p){
    if(fault==="hands")q.z+=.06;
    const X=E0+Math.cos(heading)*q.z-Math.sin(heading)*q.x,Y=N0+Math.sin(heading)*q.z+Math.cos(heading)*q.x;far=Math.max(far,Math.hypot(q.x,q.z));
    const d=FC.into(D,[-549000-Y*1000,X*1000-500000,(z+q.y+4.5)*1000]),t=under(d[0],d[1],d[2]+120),off=Math.abs(d[2]-35-t),where="deck "+x+", "+y+", facing "+Math.round(heading*180/Math.PI)+", hand "+d.map(v=>Math.round(v));
    const kind=Math.abs(d[1])<3000?"gate":"side";(by[kind]??=[0,0,0])[0]++;
    if(off>300){miss++;first||=where;by[kind][2]++}else{by[kind][1]=Math.max(by[kind][1],Math.round(off));if(off>worst){worst=off;at=where}}
   }
  }
 }
 say("hands on a rail: drawn steel under each palm","within 25 mm, none in the air",{mm:+worst.toFixed(1),at,inTheAir:miss,first,places:looks,armMm:Math.round(far*1000),handsWorstAir:by},worst<=25&&!miss&&looks>100);
}
for(const x of bad)console.log("RED",x);
assert.equal(bad.length,0,bad.length+" broken");
console.log("Nothing drawn runs through anything drawn.");
