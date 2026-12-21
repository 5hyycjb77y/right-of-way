import assert from "node:assert/strict";
import {createUnit} from "../machines/free";
import {bays,parked,pose,prompt} from "../station9/site";

const u=createUnit("flatbed",0);
for(const [i,x] of bays.entries()){
 Object.assign(u.c.pose,{x:x*1000,y:53000,h:90});
 assert.equal(!!parked(u),i>=1&&i<=3);
 if(i===0||i===4)continue;
 for(const [dx,y,h,v] of [[610,53000,90,0],[0,50000,90,0],[0,55700,90,0],[0,53000,85,0],[0,53000,90,1],[0,53000,90,-1]]){
  Object.assign(u.c.pose,{x:x*1000+dx,y,h});u.c.v=v;
  assert(!parked(u));
 }
 u.c.v=0;
}
Object.assign(u.c.pose,{x:73000,y:28171,h:90});
assert(pose(u).z<-.38);
u.c.pose.y=10000;assert.equal(pose(u).z,0);
u.c.pose.y=48000;u.c.v=8960;assert.match(prompt(u),/Release W now/);
Object.assign(u.c.pose,{x:-350000,y:246000,h:0});
assert.equal(pose(u).z,0);assert.match(prompt(u),/Station 9/);
console.log("Station 9 parking, release cue and grade contacts passed");
