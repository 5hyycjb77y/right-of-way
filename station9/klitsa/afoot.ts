// On foot around the Klitsa. Her own floors and boxes decide where a person can stand, so what stops a shoe is what is drawn.
// Both berths are in here too, since the ramps and gates belong to the same drawing. Millimetres inside, metres outside.
import FC from "./core.js";
import {inside} from "../inlet";
import type {Berth} from "./berth";
type V3=[number,number,number];
type Spot={x:number;y:number;z:number};
type Box={id:string;owner:string;c:V3;A:V3[];h:V3;r:number};
const F=FC.GEO.ferry,body=240,edge=200,open=FC.GEO.opening.half,wide=34000,inland=-2200;
/** Kept in hand at every rail. She rolls a third of a degree, which brings a rail 20 mm nearer the head of someone who stands still. */
const give=25;
/** A person as four balls on a line, from the shins to the head. */
const balls=[240,700,1200,1650];
/** The chocks stowed by her near gate are drawn (view.js) and are low enough to step into. */
const stowed=[[2620,3420],[2920,3980]];
let her:Berth|undefined;
/** The boat in this game. Without one the quay is a plain quay. */
export function moor<B extends Berth|undefined>(b:B):B{her=b?.enabled?b:undefined;return b}
const out=(s:number,l:number,z:number):Spot=>({x:500+l/1000,y:-549-s/1000,z:-4.5+z/1000});
const inn=(p:{x:number;y:number}):[number,number]=>[-549000-p.y*1000,p.x*1000-500000];
const on=(poly:number[][],s:number,l:number)=>{
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i];if((b[0]-a[0])*(l-a[1])-(b[1]-a[1])*(s-a[0])<0)return false}
 return true;
};
/** Her floors for a shoe or a chair wheel: what the tyres have, and the rubber fingers along the toe of any ramp that is down. */
let laid:{B:unknown;faces:{poly:number[][];P:number[];owner:string}[]}={B:null,faces:[]};
function floors(){
 const b=her!,B=b.run.B;
 if(laid.B!==B){
  const down:["ramp"|"span",boolean][]=[["ramp",B.faces.some(f=>f.owner==="ramp")],["span",B.faces.some(f=>f.owner==="span")]];
  laid={B,faces:[...B.faces,...down.flatMap(([owner,ok])=>ok?FC.fingers(B.frames[owner]!,B.D).filter(f=>f.lies).map(f=>({...f,owner})):[])]};
 }
 return laid.faces;
}
/** The top floor at a point, and whose it is. */
function floor(s:number,l:number):{z:number;owner:string}|undefined{
 let best:{z:number;owner:string}|undefined;
 for(const f of floors()){
  const z=f.P[0]+f.P[1]*s+f.P[2]*l;
  if((!best||z>best.z)&&on(f.poly,s,l))best={z,owner:f.owner};
 }
 return best;
}
/** How far the nearest steel is from the skin of someone standing here. Below nothing is inside it. Beside the gate, the quay's own edge rail is left out. */
export function room(s:number,l:number,z:number,beside=false){
 let least=Infinity;
 for(const b of her!.run.B.obstacles as Box[]){
  if(beside&&b.id.startsWith("quay.rail"))continue;
  if(Math.hypot(s-b.c[0],l-b.c[1])>b.r+body+least)continue;
  for(const up of balls){
   const d=[s-b.c[0],l-b.c[1],z+up-b.c[2]];let far=0,deep=-Infinity;
   for(let i=0;i<3;i++){const A=b.A[i],k=Math.abs(d[0]*A[0]+d[1]*A[1]+d[2]*A[2])-b.h[i];if(k>0)far+=k*k;if(k>deep)deep=k}
   const gap=(far>0?Math.sqrt(far):deep)-body;if(gap<least)least=gap;
  }
 }
 const [x,y]=FC.into(her!.run.B.D,[s,l,z]);
 for(const [a,b] of stowed)least=Math.min(least,Math.hypot(Math.max(0,Math.abs(x-a)-250),Math.max(0,Math.abs(y-b)-220))-body);
 return least;
}
/** The height of her floor for a shoe. Null is no place to stand. Undefined is not hers to say. */
export function afoot(x:number,n:number,from?:{x:number;y:number}):number|null|undefined{
 if(!her)return;
 const [s,l]=inn({x,y:n});
 if(!(s>=inland&&Math.abs(l)<=wide))return;
 // The quay beside her gate is the town's ground, but the gate's posts and the leaves folded back to them are hers.
 const beside=s<0&&Math.abs(l)>open;
 if(beside&&Math.abs(l)>open+500)return;
 const f=beside?{z:0}:floor(s,l);
 if(!f)return;
 // Nobody stands with their toes over the water. Dry land beyond her floor is as good as floor.
 for(let i=beside?12:0;i<12;i++){
  const a=i*Math.PI/6,S=s+edge*Math.cos(a),L=l+edge*Math.sin(a),p=out(S,L,0);
  if(!floor(S,L)&&!inside(p.x,p.y,0))return null;
 }
 const gap=room(s,l,f.z,beside);
 if(gap<give){
  // Steel that has come to them lets them step away from it, never further in.
  const was=from&&inn(from),under=was&&(floor(...was)??(was[0]<0?{z:0}:undefined));
  if(!was||!under||room(...was,under.z,beside)>=gap)return null;
 }
 return beside?undefined:-4.5+f.z/1000;
}
/** Someone standing on her. The floor takes them with it, as it takes a parked truck. */
export function passenger(){
 let held:{owner:string;k:V3}|undefined;
 return {
  /** Once a tick, after she has moved: where that leaves them. */
  ride<P extends Spot>(p:P):P{
   const D=held&&her?.run.B.frames[held.owner as "deck"];if(!D)return p;
   const [s,l,z]=FC.at(D,...held!.k) as V3,f=floor(s,l);
   // The rubber at a toe bends as she rolls, so their shoes go up and down with it.
   return {...p,...out(s,l,f&&Math.abs(f.z-z)<45?f.z:z)};
  },
  /** After their own step: which floor they are on, and where on it. Standing still keeps the same mark to the last digit.
   *  The ramp's toe slides a little as she moves, so the floor can change under someone who has not. */
  stand(p:Spot,moved:boolean){
   if(!her){held=undefined;return}
   const [s,l]=inn(p),f=s>=inland&&Math.abs(l)<=wide?floor(s,l):undefined;
   const D=f&&her.run.B.frames[f.owner as "deck"];
   if(!f||!D){held=undefined;return}
   if(!moved&&held?.owner===f.owner)return;
   held={owner:f.owner,k:FC.into(D,[s,l,f.z]) as V3};
  },
  get floor(){return held?.owner},
 };
}
/** The rail or shut gate someone is standing at: where their two hands would rest, left then right, in their own frame in metres. Null away from one, or with their back to it. */
export function railBy(p:Spot,heading:number){
 if(!her)return null;
 const [s,l]=inn(p);if(s<0||Math.abs(l)>F.half)return null;
 // Further in than this her side sweeps up over anyone's hands (view.js, wing).
 const z=(p.z+4.5)*1000,x=FC.into(her.run.B.D,[s,l,z])[0];if(Math.min(x,F.loa-x)>3950)return null;
 const ahead=[-Math.sin(heading),Math.cos(heading)],left=[-Math.cos(heading),-Math.sin(heading)]; // heading runs from east to north, s is south and l is east
 for(const b of her.run.B.obstacles as Box[]){
  const high=b.c[2]+b.h[2]-z;if(!/^deck\.(side|gate|fargate)/.test(b.id)||high<1000||high>1350)continue;
  if(/^deck\.gate/.test(b.id)&&her.run.gd||/^deck\.fargate/.test(b.id)&&her.far.gear.q)continue; // not on a gate that is open or on its way
  const d=[s-b.c[0],l-b.c[1]],a=[0,1].map(i=>d[0]*b.A[i][0]+d[1]*b.A[i][1]);
  for(const [i,j] of [[0,1],[1,0]]){
   const gap=Math.abs(a[i])-b.h[i];if(gap<0||gap>330||Math.abs(a[j])>b.h[j]-120)continue;
   const n=[b.A[i][0]*Math.sign(a[i]),b.A[i][1]*Math.sign(a[i])],face=-(n[0]*ahead[0]+n[1]*ahead[1]);if(face<.75)continue;
   const on=gap+Math.min(75,b.h[i]);
   const hands=[210,-210].map(x=>({x:x/1000,y:high/1000+.035,z:(on+x*(n[0]*left[0]+n[1]*left[1]))/face/1000}));
   // Both on this one, clear of its ends, and within reach.
   if(hands.every(h=>h.z<.5&&Math.abs([0,1].reduce((t,k)=>t+(1000*(ahead[k]*h.z+left[k]*h.x)+(k?l:s)-b.c[k])*b.A[j][k],0))<b.h[j]-60))return hands;
  }
 }
 return null;
}
/** How much of the way from a to b is clear of her steel, 0 to 1. For the camera behind someone's shoulder. */
export function clearView(a:Spot,b:Spot,skin=180){
 if(!her||a.y>-546.8||Math.abs(a.x-500)>34)return 1;
 const p=[...inn(a),(a.z+4.5)*1000] as V3,q=[...inn(b),(b.z+4.5)*1000] as V3,B=her.run.B;let best=1;
 /** From k, going v, into a box from lo to hi in the same axes. */
 const meet=(k:number[],v:number[],lo:number[],hi:number[])=>{
  let t0=-Infinity,t1=Infinity;
  for(let i=0;i<3;i++){
   if(Math.abs(v[i])<1e-9){if(k[i]<lo[i]-skin||k[i]>hi[i]+skin)return;continue}
   const u=(lo[i]-skin-k[i])/v[i],w=(hi[i]+skin-k[i])/v[i];t0=Math.max(t0,Math.min(u,w));t1=Math.min(t1,Math.max(u,w));
  }
  if(t0<t1&&t0>0&&t0<best)best=t0;
 };
 for(const o of B.obstacles as Box[]){
  const dot=(x:number[],y:number[],A:number[])=>(x[0]-y[0])*A[0]+(x[1]-y[1])*A[1]+(x[2]-y[2])*A[2];
  meet(o.A.map(A=>dot(p,o.c,A)),o.A.map(A=>dot(q,p,A)),o.h.map(h=>-h),o.h);
 }
 // Her side sweeps up from the rail to each casing (view.js, wing), out of anyone's reach but not of the camera's.
 const k=FC.into(B.D,p),v=FC.into(B.D,q).map((x,i)=>x-k[i]);
 for(const x of [4700,F.loa-6300])for(const y of [-5900,5600])meet(k,v,[x,y,0],[x+1600,y+300,2750]);
 return best;
}
