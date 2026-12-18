import assert from "node:assert/strict";
import {checkSweptPath,type PathSegment} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {buildWorks} from "../world";
import {assertLaneFit,certifyLanes,obstaclesFromModel,r2Vehicle} from "../drive";
import {districtTrips} from "../routes";
import {MACHINE_SPECS} from "../machines/r2-spec";
import site from "../works-map.v3.json";

const {model}=buildWorks();
const lanes=site.lanes.map(lane=>({...lane,polylineM:[...lane.polylineM].reverse()}));
const reverse=certifyLanes(model,{lanes});
assertLaneFit(reverse);
const count=reverse.reduce((n,r)=>n+r.segmentCount,0);
assert.equal(count,150);
const vehicle=r2Vehicle("flatbed"), obstacles=obstaclesFromModel(model);
// Hold back from the exact steering limit. The path referee cannot prove
// its bounded steering angle right on the limit at 40 degrees.
const spec=MACHINE_SPECS.flatbed, radius=6000;
assert.ok(radius>spec.wheelbase/Math.tan(spec.maxSteerDeg*Math.PI/180));

// Walk each shortest route as one continuous movement. At a right angle
// trim one radius from each straight and insert a tangent quarter circle.
// The published road-station matrix stays independent of driver's radius.
function continuous(path:number[][]) {
  const legs=path.slice(1).map(([x,y],i)=>{
    const [a,b]=path[i],dx=x-a,dy=y-b;
    return {dx,dy,length:Math.hypot(dx,dy)*1000,angle:Math.atan2(dy,dx)*180/Math.PI};
  });
  const turn=legs.map((leg,i)=>{
    if(!i)return 0;
    const {dx,dy}=legs[i-1];
    assert.ok(dx*leg.dx+dy*leg.dy>=0,"Unexpected U-turn");
    return Math.sign(dx*leg.dy-dy*leg.dx);
  });
  const segments:PathSegment[]=[];
  let arcLength=0;
  for(const [i,l] of legs.entries()){
    if(turn[i]){
      segments.push({kind:"arc",side:turn[i]>0?"left":"right",radius,deg:90});
      arcLength+=radius*Math.PI/2;
    }
    const length=l.length-(turn[i]?radius:0)-(turn[i+1]?radius:0);
    assert.ok(length>0,"No room for both turn tangents");
    segments.push({kind:"straight",length});
    arcLength+=length;
  }
  const start={x:path[0][0]*1000,y:path[0][1]*1000,headingDeg:legs[0].angle};
  const r=checkSweptPath({vehicle,start,segments,obstacles});
  assert.equal(r.state,"clear",JSON.stringify({path,hit:r.firstContact,hold:r.halt,touches:r.touchPossible.slice(0,2)}));
  assert.equal(r.segments.length,segments.length);
  const end=r.segments.at(-1)!.end;
  for(const [i,span] of [end.x,end.y].entries()){
    const target=path.at(-1)![i]*1000;
    assert.ok(span[0]<=target+1e-6&&span[1]>=target-1e-6&&span[1]-span[0]<.01);
  }
  return {state:r.state,turns:turn.filter(Boolean).length,travelM:arcLength/1000};
}
const paths=[true,false].flatMap(bridgeDown=>districtTrips(bridgeDown).trips.flatMap(t=>
  [false,true].map(back=>{
    const path=back?[...t.pathM].reverse():t.pathM;
    const r=continuous(path);
    assert.ok(r.travelM<=t.lengthM+1e-6);
    return {bridgeDown,from:back?t.to:t.from,to:back?t.from:t.to,...r};
  })));
assert.equal(paths.length,84);
const views=site.observerCameras.fixed;
const view=views.find(v=>v.id==="cam-establishing")!;
const [x,y,z]=view.posM;
const distance=Math.hypot(x,y,z);
assert.deepEqual(view.lookAtM,[0,0,0]);assert.equal(x,0);assert.equal(distance,600);
// World-up, square image. Check all eight corners. Any landscape aspect
// with the same vertical FOV has at least this much horizontal room.
const frame=site.boundsM.x.flatMap(i=>site.boundsM.y.flatMap(j=>site.boundsM.z.map(k=>{
  const depth=(-(j-y)*y-(k-z)*z)/distance,vertical=((j-y)*z-(k-z)*y)/distance;
  const half=depth*Math.tan(view.fovDeg*Math.PI/360);
  assert.ok(depth>0&&half>=Math.max(Math.abs(i),Math.abs(vertical)),"Site clipped by establishing view");
  return {i,j,k,spareM:half-Math.max(Math.abs(i),Math.abs(vertical))};
})));
console.log(JSON.stringify({reverseLegs:count,reverseEdgeChecks:2*count,reverse,flatbedRadiusMm:radius,continuousTrips:paths.length,
  paths,establishingRangeM:distance,squareFrustum:frame},null,2));
