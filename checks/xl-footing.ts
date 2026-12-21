import assert from "node:assert/strict";
import {ground} from "../station9/site";
import {footing,floorAt,type Foot} from "../station9/footing";
type XY=[number,number];
function walk(points:XY[],z:number){
 let p:Foot={x:points[0][0],y:points[0][1],z};
 const heights=new Set([z]);
 for(const [x,y] of points.slice(1)){
  const a=p,n=Math.ceil(Math.hypot(x-a.x,y-a.y)/.04);
  for(let j=1;j<=n;j++){
   const q={x:a.x+(x-a.x)*j/n,y:a.y+(y-a.y)*j/n};
   const h=footing(q,p);assert(h!==null,"blocked "+JSON.stringify({p,q}));
   p={...q,z:h};heights.add(h);
  }
 }
 assert.equal(heights.size,24);return p.z;
}
for(const [door,start,turn,end,top] of [[61.431,64.73,67.45,66.09,62.55],[84.57,66.05,89.6,64.73,84.85]]){
 const path:XY[]=[[73,61.8],[door,61.8],[door,start],[turn,start],[turn,end],[top,end]];
 assert.equal(walk(path,0),3.962);assert.equal(walk(path.reverse(),3.962),0);
 assert.equal(floorAt(door,64),0);
}
assert.equal(floorAt(95,80),ground.heightM(95,80));assert.equal(floorAt(651,20),null);
assert.equal(floorAt(60,64.73),null);assert.equal(floorAt(73,64),null);
assert.equal(floorAt(70.5,46),null);assert(floorAt(73,28)!<-.35);
assert.equal(footing({x:65,y:65.42},{x:65,y:65.1,z:.86}),null);
console.log("C44 stairs 01 and 02, all 23 rises up and down, portal, pier, rail and grade passed");
