import assert from "node:assert/strict";
import {points,faces,eastHeight} from "../station9/east-grade";
import {footing,floorAt} from "../station9/footing";
import {rampSurvey,sampleRamp} from "../station9/roof-run";
import {site,pose} from "../station9/site";
import {practice} from "../machines/free";
for(const f of faces){
 const [x,y,h]=[0,1,2].map(k=>f.reduce((sum,i)=>sum+points[i][k]/3,0));
 assert(Math.abs(eastHeight(x,y)!-h)<1e-8);
}
for(const [x,y,z] of points)if(x===274||x===336||y===54||y===138)assert.equal(z,0);
for(const point of rampSurvey().south)assert(Math.abs(sampleRamp(point.east,point.north)!-point.up)<1e-7);
let foot={x:336,y:96,z:0};
for(let i=1;i<=2500;i++){
 const p={x:336-i*.04,y:96},z=footing(p,foot);
 assert(z!==null);foot={...p,z};assert.equal(floorAt(p.x,p.y),z);
}
assert.equal(foot.z,6.72);assert.equal(footing({x:235.96,y:96},foot),null);
const g=practice(["flatbed","pumper"],site());
for(const u of g.units){
 Object.assign(u.c.pose,{x:291000,y:96000,h:180});const p=pose(u);assert(p.z>.7&&p.pitch<0&&p.supported);
 Object.assign(u.c.pose,{x:306000,y:79000,h:0});assert(Math.abs(pose(u).roll)>.02);
}
console.log(faces.length,"grade faces, curb tie, walking, lip refusal, multi-rig pitch and crossfall passed");
