import assert from "node:assert/strict";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { garage } from "../garage";
import { buildShed, SHED, shedExit, shedObstacles } from "../world-shed";
import { buildWorld, certifyShedAnnexRoutes, certifyShedTransferRoutes, obstaclesFromModel, SHED_ANNEX_PLACEMENT, transmittance } from "../world";

const model=buildWorld(), shed=buildShed(SHED_ANNEX_PLACEMENT);
const walls=Object.values(shed.elements).filter((e)=>e.kind==="wall");
assert(walls.length>0,"shed has no authored shell walls");
const minBuildingX=Math.min(...walls.flatMap((w:any)=>[w.start.x,w.end.x]));
assert(minBuildingX>38000,"shed shell overlaps the CROSSDOCK 8 footprint");
const shedRouteChecks=certifyShedAnnexRoutes(shed,model);
const certifiedClear=shedRouteChecks.length===5&&shedRouteChecks.every(r=>r.state==="clear"&&r.basis==="certified");
const transferChecks=certifyShedTransferRoutes(shed,model);
const transferClear=transferChecks.length===5&&transferChecks.every(r=>r.state==="clear"&&r.basis==="certified");
const included=model.elements["shed-front"]?.kind==="wall";
assert.equal(included,certifiedClear&&transferClear,"annex inclusion must depend on certified Clear exit and yard-transfer routes for all five rigs");
if(!certifiedClear||!transferClear){
  console.log(JSON.stringify({included:false,placement:SHED_ANNEX_PLACEMENT,minBuildingX,shedRouteChecks,transferChecks}));
  process.exit(0);
}
assert(shedRouteChecks.every(r=>r.ref?.includes("swept-path.ts:1040")),"annex route verdict lacks the checker reference");

// The east gate and the parked bay-1 folding door form one straight, supported
// connection from the main yard into the annex's authored spawn marker.
const spawn=shed.elements[SHED.spawnId];
assert(spawn?.kind==="room"&&spawn.outline.length===4,"shed spawn marker missing");
const spawnPoint=spawn.outline.reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0});
const start={x:32000,y:0,headingDeg:Math.atan2(spawnPoint.y,spawnPoint.x-32000)*180/Math.PI};
const transfer=garage.map(rig=>{
  const result=checkSweptPath({vehicle:rig,start,
    segments:[{kind:"straight",length:Math.hypot(spawnPoint.x-start.x,spawnPoint.y-start.y)}],
    obstacles:obstaclesFromModel(model)});
  assert.equal(result.state,"clear",`${rig.type} transfer: ${JSON.stringify({halt:result.halt,firstContact:result.firstContact,
    touchPossible:result.touchPossible.slice(0,4)})}`);
  return {rig:rig.type,state:result.state,minimumClearanceMm:Math.min(...result.clearance.map(x=>x.lower))};
});
assert.equal(transmittance(model,{x:45000,y:0,z:1500},{x:55000,y:0,z:1500}),1,
  "parked bay-1 door opening is not open to survey sight");
const route=shedExit(shed,garage[0]!);
assert.equal(route.state,"clear");
assert.equal(route.basis,"certified");
console.log(JSON.stringify({included:true,placement:SHED_ANNEX_PLACEMENT,minBuildingX,
  routeChecks:shedRouteChecks,transferChecks,transfer,parkedDoorSight:1,routeObstacles:shedObstacles(shed).length}));
