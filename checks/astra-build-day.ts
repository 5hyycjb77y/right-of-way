// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import {canJoin,Visit} from "../station9/build-day";
import {gate} from "../station9/build-day-gate";
for(const active of [true,false])for(const ready of [true,false]){
 for(const distance of [0,gate.reach,gate.reach+.001,NaN]){
  const walker={active,person:()=>({x:gate.x+distance,y:gate.y})};
  assert.equal(canJoin(walker,ready),ready&&active&&distance<=gate.reach);
 }
}
const before=new Visit(0);
before.receive("here",1);
assert.equal(before.check(29999),"waiting");
before.receive("joined",30000);
assert.equal(before.state,"dropped");
for(let i=0;i<1000;i++){
 const v=new Visit(i);v.receive("joined",i+300);
 for(let j=1;j<=30;j++)v.receive("here",i+j*2000);
 assert.equal(v.check(i+74999),"crew");
 const result=i%2?"finished":"dropped";v.receive(result,i+74999);
 v.receive("here",i+75001);v.receive("joined",i+75002);
 assert.equal(v.check(i+100000),result);
}
const silent=new Visit(20);silent.receive("joined",21);
silent.receive("unknown",15020);
assert.equal(silent.check(15021),"dropped");
console.log("PASS gate boundary, 1000 visit lifecycles, silent crew, stale replies, join timeout");
for(const [z,lift] of [[.0001,0],[0,.01],[2,0]]){
 assert.equal(canJoin({active:true,person:()=>gate,draw:()=>({z,lift})},true),false);
}
