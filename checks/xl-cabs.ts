import assert from "node:assert/strict";
import {createUnit} from "../machines/free";
import {freeChoices} from "../machines/free-fleet";
import {blocksRig,exitPoint,nearCab,cabCenter} from "../station9/cabs";
for(const {type} of freeChoices){
 const u=createUnit(type,0);
 for(const h of [0,35,90,171,-89,-127]){
  Object.assign(u.c.pose,{x:73000,y:53000,h});
  const units=[u],p=exitPoint(units,0,()=>true);
  assert(p,type+" exit");assert(blocksRig(units,cabCenter(u)),type+" blocks at cab");
  assert(!blocksRig(units,p));assert.equal(nearCab(units,p),0);
  assert.equal(nearCab(units,{x:2,y:1}),-1);
  assert.equal(exitPoint(units,0,()=>false),null);
  u.c.v=1;assert.equal(exitPoint(units,0,()=>true),null);assert.equal(nearCab(units,p),-1);u.c.v=0;
 }
}
const a=createUnit("flatbed",0),b=createUnit("pumper",1);
Object.assign(a.c.pose,{x:73000,y:53000,h:90});
const units=[a,b];
assert.deepEqual(exitPoint(units,0,()=>true),{x:71.28,y:58.17});
assert.equal(exitPoint(units,0,p=>p.x>73)?.x,74.72);
assert.equal(nearCab(units,exitPoint(units,1,()=>true)!),1);
console.log("All nine cabs at six headings, alternate side, moving and blocked cases passed");
