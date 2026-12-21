import assert from "node:assert/strict";
import {createUnit} from "../machines/free";
import {site} from "../station9/site";
import {bayCheck} from "../station9/access";
import profiles from "../web/bay.json";
const truck=createUnit("flatbed",0),units=[truck];
Object.assign(truck.c.pose,{x:73000,y:46900,h:90});
const walls=site().obstacles.filter(o=>o.kind==="box"&&o.x[0]<76000&&o.x[1]>70000&&o.y[0]<47000&&o.y[1]>42000);
const cases=[[120,0,false],[35,0,false],[35,0,true],[35,1,true],[35,2,true],[1,0,false],[1,2,true]] as const;
for(const [i,actor] of profiles.entries())for(const [j,[h,c,r]] of cases.entries()){
 const {result}=bayCheck(units,walls,i,h,c,r);
 const expected=actor.cases[j];
 assert.equal(result?.state??"not-proven",expected.state);
 assert.equal(result?.firstContact?.at,expected.hit?.at);
 if(result?.state==="clear")assert(Math.abs(Math.min(...result.clearance.map(c=>c.lower))-expected.gap!)<.001);
}
const approach=()=>bayCheck(units,walls,0,35,0,false).result!;
assert.equal(approach().state,"clear");
truck.c.pose.x-=300;
assert.equal(approach().state,"blocked");
assert.match(approach().firstContact!.obstacle,/crew/);
truck.c.pose.x+=300;
assert.equal(approach().state,"clear");
console.log("35 reference cases and live parked truck obstruction and removal passed");
