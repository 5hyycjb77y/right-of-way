import assert from "node:assert/strict";
import {createYardTag,tagBasis} from "../modes/tag";
import type {Basis} from "../modes/contract";
const crews=Array.from({length:6},(_,i)=>({id:"r"+i,team:String(i%2),machine:"flatbed",role:i<2?"surveyor" as const:"runner" as const}));
for(const variant of ["classic","infection"] as const){
 const tag=createYardTag(variant),base=tag.init(5308,crews.map((c,i)=>({...c,role:i===0||variant==="infection"&&i===1?"surveyor":"runner"})));
 const by=base.seekers[0],victim=crews.find(c=>!base.seekers.includes(c.id))!.id;
 const apply=(method:"laser"|"confinement",basis:Basis,transmission=.51)=>tag.onEvent(base,
 {seq:1,tick:2,kind:"tag",by,victim,transmission,basis,method});
 for(const method of ["laser","confinement"] as const){
  const added=(basis:Basis)=>Object.values(tag.score(apply(method,basis))).reduce((a,b)=>a+b,0);
  for(const basis of ["certified","sampled","game rule","pending"] as const)assert.equal(added(basis),Number(tagBasis[method]===basis));
 }
 assert.deepEqual(tag.score(apply("laser","game rule",.49)),tag.score(base));
 console.log(variant,"preserved laser and confinement basis. Mismatches and low transmission did not score.");
}
