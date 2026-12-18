import assert from "node:assert/strict";
import {buildWorks} from "../world";
import {laneVehicles,modelObstacleSnapshot} from "../drive";
import {vehiclePart} from "../turns";
import {checkContinuousTurn} from "../turn-sweep";
import {checkSweptPath,type PathObstacle} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

import {dockCrossing} from "../routes.compact";
import design from "../works-map.compact.json";
const {model}=buildWorks({compactYard:true}), {obstacles:staticScene,excludedGround}=modelObstacleSnapshot(model);
const ground=new Set(excludedGround.map(row=>row.id));
const collisionModel={...model,elements:Object.fromEntries(Object.entries(model.elements).filter(([id])=>!ground.has(id)))};
const deckLimits=(width:number):PathObstacle[]=>[10000-width/2,10000+width/2].map((y,i)=>({
  kind:"box",id:i?"north-deck-limit":"south-deck-limit",x:[-16000,4000],
  y:i?[y,y+5000]:[y-5000,y],z:[-10,6000],grade:"exact",clearance:60
}));
const spare=dockCrossing(true,true)!.lead;
assert.equal(dockCrossing(true,false),null);
assert.equal(dockCrossing(false,false),null);
const [left,lower,right,upper]=design.slots.bridge.leafM;
assert.deepEqual([left,lower,right,upper],[-16,4.4,4,15.6]);
const widthMm=Math.round((upper-lower)*1000);
const rows=[];
for(const {vehicle,id} of laneVehicles())for(const outbound of [true,false]){
  const {start,segments,goal:finish}=dockCrossing(outbound,true)!;
  const r=checkSweptPath({vehicle,start,segments,obstacles:[...staticScene,...deckLimits(widthMm)]});
  const old=checkSweptPath({vehicle,start,segments,obstacles:[...staticScene,...deckLimits(11000)]});
  const edge=Math.min(...r.clearance.filter(c=>c.obstacle.endsWith("-deck-limit")).map(c=>c.lower));
  const initialEdge=Math.min(...old.clearance.filter(c=>c.obstacle.endsWith("-deck-limit")).map(c=>c.lower));
  const end=r.segments.at(-1)!.end;
  // Place the full R2 part at each arc entry, independently of the path
  // solver's boxes. Require the analytic construction to agree at each join.
  const arcs=[];
  let x=start.x, y=start.y, heading=start.headingDeg;
  for(const [i,segment] of segments.entries()){
    const h=heading*Math.PI/180;
    if(segment.kind==="straight"){
      x+=segment.length*Math.cos(h);y+=segment.length*Math.sin(h);
    }else if(segment.kind==="arc"){
      const sign=segment.side==="left"?1:-1;
      const at=vehiclePart(collisionModel,id,vehicle,x,y,heading);
      const a=checkContinuousTurn(at,{kind:"turn",partId:"turn-moving-"+id,localAxis:[0,0,1],
        localPivotMm:[0,sign*segment.radius,0],fromDeg:0,toDeg:sign*segment.deg},[]);
      arcs.push({x,y,heading,angle:sign*segment.deg,radius:segment.radius,state:a.state,
        spans:a.spans,closest:a.minimumClearance,issues:a.unresolved,hit:a.contacts[0]});
      heading+=sign*segment.deg;
      const next=heading*Math.PI/180;
      x+=sign*segment.radius*(Math.sin(next)-Math.sin(h));
      y+=sign*segment.radius*(Math.cos(h)-Math.cos(next));
    }else throw new Error("The dock plan requires exact straights and circular bends");
    const join=r.segments[i].end;
    for(const [v,band] of [[x,join.x],[y,join.y],[heading*Math.PI/180,join.h]] as const)
      assert.ok(v>=band[0]-1e-7&&v<=band[1]+1e-7,"path and part turn must join");
  }
  assert.equal(arcs.length,2);
  assert.ok(arcs.every(a=>a.state==="clear"),JSON.stringify({id,outbound,arcs}));
  const goal=[finish.x,finish.y,finish.headingDeg*Math.PI/180];
  for(const [i,span] of [end.x,end.y,end.h].entries())assert.ok(span[0]<=goal[i]&&span[1]>=goal[i]&&span[1]-span[0]<0.001);
  assert.equal(r.segments.length,4);
  assert.equal(r.clearance.filter(c=>c.obstacle.endsWith("-deck-limit")).length,2);
  rows.push({id,outbound,state:r.state,edge,initialEdge,hit:r.firstContact,possible:r.touchPossible,arcs,end});
}
assert.equal(rows.filter(r=>r.initialEdge<60).length,1);
assert.ok(rows.some(r=>r.id==="broom-wide"&&r.outbound&&r.initialEdge<60));
console.log(JSON.stringify({spare,oldLeafWidthMm:11000,leafWidthMm:widthMm,minimumEdgeMm:Math.min(...rows.map(r=>r.edge)),rows},null,2));
assert.ok(rows.every(r=>r.state==="clear"&&Number.isFinite(r.edge)&&r.edge>=60));
