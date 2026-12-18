import assert from "node:assert/strict";
import {DEFAULT_LASER_REACH_MM,laserReachMm,minimumTurnRadiusMm,RIG_BALANCE,steeringAngleForOuterTurnMm} from "../balance";
import {garage,walker} from "../garage";
import {MACHINE_SPECS,toVehicle} from "../machines/spec";

const ids=Object.keys(RIG_BALANCE);
const sourcedTurns={
 flatbed:[4990,7840,1050,45.9601768502324],
 reach:[6200,8420,2001.5,60.202658541110374],
 telehandler:[3070,3940,1180,68.21514139650294],
 broom:[5000,8755,1250,41.10425885207564],
} as const;
assert.deepEqual(garage.map(m=>m.type),ids,"the balance table covers every garage rig in canonical order");
for(const rig of garage){
 const tuning=RIG_BALANCE[rig.type as keyof typeof RIG_BALANCE];
 const spec=MACHINE_SPECS[rig.type]!;
 const sourced=toVehicle(spec,rig.type==="reach"?{mast:"lowered"}:{});
 assert.equal(rig.maxSpeed,tuning.maxSpeed,`${rig.type}: tuned speed is applied`);
 assert.equal(rig.accel,tuning.accel,`${rig.type}: tuned acceleration is applied`);
 assert.equal(rig.maxSteerDeg,spec.maxSteerDeg,`${rig.type}: garage keeps the sourced or game-rule steering angle`);
 if(rig.type==="tender")assert.equal(rig.maxSteerDeg,45,"tender keeps its 45 degree game-rule steering angle");
 assert.equal(rig.laserReachMm,laserReachMm(rig.type),`${rig.type}: garage and referee range agree`);
 assert(rig.maxSpeed>0&&rig.accel>0,`${rig.type}: positive driving performance`);
 assert(rig.laserReachMm>25_000&&rig.laserReachMm<=55_000,`${rig.type}: laser range stays within the published limits`);
 assert.equal(rig.turnRadiusMm,minimumTurnRadiusMm(rig.wheelbase,rig.maxSteerDeg),`${rig.type}: displayed radius matches drive lock`);
 const geometry=sourcedTurns[rig.type as keyof typeof sourcedTurns];
 if(geometry){
  const [wheelbase,radius,offset,expected]=geometry;
  assert.equal(spec.wheelbase,wheelbase,`${rig.type}: wheelbase stays sourced`);
  const angle=steeringAngleForOuterTurnMm(wheelbase,radius,offset);
  assert(Math.abs(angle-expected)<1e-9,`${rig.type}: sourced outer tyre circle derives the expected steering angle`);
  assert.equal(spec.maxSteerDeg,angle,`${rig.type}: machine spec uses the geometry-derived steering angle`);
  assert.equal(rig.maxSteerDeg,angle,`${rig.type}: garage uses the geometry-derived steering angle`);
  const axleRadius=wheelbase/Math.tan((angle-1)*Math.PI/180);
  const reconstructed=Math.hypot(axleRadius+offset,wheelbase);
  assert(Math.abs(reconstructed-radius)<1e-8,`${rig.type}: derived steering angle preserves the sourced outer radius`);
 }
 assert.deepEqual(rig.layers,sourced.layers,`${rig.type}: balance does not alter collision geometry`);
 assert.equal(rig.wheelbase,sourced.wheelbase,`${rig.type}: balance does not alter wheelbase`);
 assert.equal(rig.track,sourced.track,`${rig.type}: balance does not alter track`);
}
assert.equal(laserReachMm(walker.type),DEFAULT_LASER_REACH_MM,"walkers keep the standard laser range");
assert(laserReachMm(walker.type)>25_000&&laserReachMm(walker.type)<=55_000);
assert.throws(()=>steeringAngleForOuterTurnMm(5000,4900,1000),RangeError,"turn radius must exceed wheelbase");
assert.throws(()=>steeringAngleForOuterTurnMm(3000,4000,2700),RangeError,"outer radius must leave a positive axle radius");
console.log(JSON.stringify({machines:garage.map(({type,maxSpeed,accel,maxSteerDeg,turnRadiusMm,laserReachMm})=>({type,maxSpeed,accel,maxSteerDeg,turnRadiusMm,laserReachMm})),walkerLaserReachMm:laserReachMm(walker.type)},null,2));
