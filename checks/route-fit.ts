// Survey every authored gate pair in both directions. Moves checks each
// tangent separately. This is a static route screen, never a turn or race certificate.
import assert from "node:assert/strict";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {districtTrips} from "../works/routes";
import {garage} from "../garage";
import {worksSite} from "../works-site";
import {createWorksDrive} from "../works-drive";
import {prefilterSweptObstacles} from "../spatial";

const {model,base}=worksSite(),roads=createWorksDrive(base);
const routeBody=roads.report.obstacles.map(b=>({...b,clearance:Math.max(b.clearance??0,60)}));
function sweep(rig:typeof garage[number],a:number[],b:number[],obstacles:readonly PathObstacle[]){
 const dx=b[0]-a[0],dy=b[1]-a[1];
 const start={x:a[0]*1000,y:a[1]*1000,headingDeg:Math.atan2(dy,dx)*180/Math.PI};
 const segments=[{kind:"straight" as const,length:Math.hypot(dx,dy)*1000}];
 const answer=checkSweptPath({vehicle:rig,start,segments,obstacles:prefilterSweptObstacles(rig,start,segments,obstacles,60)});
 const narrow=answer.clearance.find(o=>o.lower<60);
 return {state:answer.state==="clear"&&narrow?"under 60 mm":answer.state,first:answer.firstContact?.obstacle??narrow?.obstacle??null};
}
function portal(widthMm:number):PathObstacle[]{
 return [-1,1].map(s=>({kind:"box",id:"wall"+s,x:[-10000,10000],y:s===1?[widthMm/2,15000]:[-15000,-widthMm/2],z:[0,10000],clearance:60,grade:"exact"}));
}
const openings=garage.map(rig=>{
 const fit=(obs:PathObstacle[])=>sweep(rig,[-22,0],[22,0],obs).state;
 return {rig:rig.type,widthMm:Math.max(...rig.layers.map(l=>l.y[1]))-Math.min(...rig.layers.map(l=>l.y[0])),
  heightMm:rig.stowedHeightMm,bay4270:fit(portal(4270)),alley3600:fit(portal(3600)),alley4800:fit(portal(4800)),
  rack3600:fit([{kind:"box",id:"pipe",x:[-1500,1500],y:[-15000,15000],z:[3600,6000],clearance:60,grade:"exact"}])};
});
const byType=(type:string)=>openings.find(x=>x.rig===type)!;
assert.equal(byType("telehandler").bay4270,"clear");
assert.notEqual(byType("reach").bay4270,"clear");
assert.notEqual(byType("reach").alley4800,"clear");
for(const k of ["tender","broom","reach"])assert.notEqual(byType(k).rack3600,"clear");
const rows=[];
const cache=new Map<string,ReturnType<typeof sweep>>();
for(const bridgeDown of [true,false])for(const trip of districtTrips(bridgeDown).trips)for(const reverse of [false,true]){
 const path=reverse?[...trip.pathM].reverse():trip.pathM;
 const cells=garage.map(rig=>{
  const issues=[];
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],key=JSON.stringify([rig.type,a,b]);
   let r=cache.get(key);
   if(!r){r=sweep(rig,a,b,routeBody);cache.set(key,r)}
   if(r.state!=="clear")issues.push({a,b,...r});
  }
  return {rig:rig.type,issues};
 });
 rows.push({bridgeDown,from:reverse?trip.to:trip.from,to:reverse?trip.from:trip.to,lengthM:trip.lengthM,cells});
}
assert.equal(rows.length,84);
console.log(JSON.stringify({basis:"Static straight sweeps only, excluding traffic and moving plant. 60 mm game buffer. Corners and live closures require referee checks.",
 modelRecords:Object.keys(model.elements).length,baseRecords:Object.keys(base.elements).length,staticObstacles:routeBody.length,
 openings,distinctSweeps:cache.size,directedRoutes:rows.length,clearByRig:Object.fromEntries(garage.map(r=>[r.type,rows.filter(x=>!x.cells.find(c=>c.rig===r.type)!.issues.length).length])),rows},null,2));
