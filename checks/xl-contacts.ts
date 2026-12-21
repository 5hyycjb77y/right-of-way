import assert from "node:assert/strict";
import {freeChoices} from "../machines/free-fleet";
import {createUnit} from "../machines/free";
import {pose} from "../station9/site";
import {support} from "../station9/support";
import {wheelContacts} from "../station9/tracks";
for(const {type} of freeChoices){
 const u=createUnit(type,0),points=wheelContacts(type);
 assert.equal(points.length,type==="hazmat"||type==="tender"?6:4);
 for(const h of [0,.3,-1.25,Math.PI]){
  const v=support((x,y)=>.03*x-.04*y+.25,0,0,h,points);
  assert(v.supported&&Math.abs(v.z-.25)<1e-8&&v.residual<1e-8);
  assert(Math.abs(Math.tan(v.pitch)-(.03*Math.cos(h)-.04*Math.sin(h)))<1e-8);
  assert(Math.abs(Math.tan(v.roll)-(-.03*Math.sin(h)-.04*Math.cos(h)))<1e-8);
 }
 assert(!support(()=>null,0,0,0,points).supported);
 let low=0;
 for(let y=0;y<=60;y+=.2){
  Object.assign(u.c.pose,{x:73000,y:y*1000,h:90});
  const p=pose(u);assert(p.supported&&Number.isFinite(p.z));low=Math.min(low,p.z);
 }
 assert(low<-.30);console.log(type,points.length,"contacts",low.toFixed(3),"m");
}
