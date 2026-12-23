// Every truck in the game as the second rig, waiting on the quay by the ferry's gate while she casts off or comes home. Does moving steel go through it?
// The truck stands where the game itself lets it stand (support, obstacles). Its body is the game's own boxes.
import assert from "node:assert/strict";
import {site,spawn,pose} from "../station9/site";
import {practice} from "../machines/free";
import {isFreeRig,freeNames} from "../machines/free-fleet";
import {crewBoxes} from "../mech/bodies";
import {wheelContacts} from "../station9/tracks";
import {stage} from "./klitsa-trip";
import FC from "../station9/klitsa/core.js";
const types=Object.keys(freeNames).filter(isFreeRig).filter(t=>t!=="flatbed"),S=(n:number)=>-549000-n,L=(x:number)=>x-500000;
const s=stage(true),b=s.berth;s.quay();assert.ok(s.wait(1800,()=>b.run.released));s.roll(1,.18,()=>s.p().y<=-572.6);assert.ok(s.wait(400,()=>!!b.trip));
const off=b.save();
let bad=0;
for(const t of types){
 let g:any;try{g=practice(["flatbed",t],s.world)}catch(e){console.log("skip",t,String(e).slice(0,80));continue}
 const u=g.units[1],lay=u.c.def.layers.filter((l:any)=>l.z[0]<1290&&l.z[1]>90),front=Math.max(...lay.map((l:any)=>l.x[1])),rear=Math.min(...lay.map((l:any)=>l.x[0])),wheels=wheelContacts(t),wf=1000*Math.max(...wheels.map(w=>w[0])),wr=1000*Math.min(...wheels.map(w=>w[0]));
 let worst=0,at="",reaches=0,tried=0;
 for(const way of [-90,90])for(const back of [0,300,600,900,1300,1700,2100])for(const l of [0,-1500,1500]){
  // Wheels nearest the gate stand `back` mm behind the last place the hold looks for them.
  const edge=-1930-20-back,c=u.c;c.pose.h=way;c.pose.x=500000+l;c.pose.y=way===-90?-549000-(edge-wf):-549000-(edge+wr);c.v=0;
  // Would the game let it stand here?
  b.load(off,s.truck);Object.assign(s.game.units[1].c.pose,{x:900000,y:900000});
  if(!b.accept(u,{...c.pose}))continue;tried++;
  const D=(o:any)=>o,boxes=crewBoxes(c).map((o:any)=>{const h=o.rotDeg*Math.PI/180,X=[-Math.sin(h),Math.cos(h),0],Y=[Math.cos(h),Math.sin(h),0]; // east,north -> s,l
   // s = -n, l = e. forward in (e,n) is (cos,sin): s=-sin, l=cos
   return {id:o.id,c:[S((o.y[0]+o.y[1])/2),L((o.x[0]+o.x[1])/2),(o.z[0]+o.z[1])/2],A:[[-Math.sin(h),Math.cos(h),0],[-Math.cos(h),-Math.sin(h),0],[0,0,1]],h:[(o.x[1]-o.x[0])/2,(o.y[1]-o.y[0])/2,(o.z[1]-o.z[0])/2],r:0}});
  let low=0,trip=0,part="",first:Record<string,number>={};
  for(let i=0;i<260&&b.trip<=240;i++){
   b.begin([s.truck,u]);
   if(i>2&&i%4)continue;
   for(const leaf of b.run.B.obstacles.filter((o:any)=>o.id.startsWith("quay.gate.")))for(const q of boxes){const k=FC.sat(leaf,q as any).gap,key=leaf.id+q.id,was=first[key]??=k;if(k<low&&k<was-1){low=k;trip=b.trip;part=JSON.parse(q.id)[2]+" by "+leaf.id}}
  }
  if(low<-5){reaches++;if(low<worst){worst=low;at="facing "+way+", E "+(c.pose.x/1000).toFixed(2)+" N "+(c.pose.y/1000).toFixed(2)+", "+part+", trip "+trip+(b.trip>240?", she sailed":"")}}
 }
 if(reaches)bad++;
 console.log(reaches?"HOLE":"ok  ",t.padEnd(12),"overhang front",Math.round(front-wf),"rear",Math.round(wr-rear),"mm | stands",tried,"hit",reaches,"deepest",worst.toFixed(0),"mm",at);
}
console.log(bad,"trucks reached");

assert.equal(bad,0,bad+" trucks had steel moved through them");
