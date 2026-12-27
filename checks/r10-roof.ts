// The quick flatbed holds the gas all the way from the Roof run start and still gets its jump.
import assert from "node:assert/strict";
import {site,spawn} from "../station9/site";
import {SalvageDrive} from "../station9/salvage-drive";
import {roofDrive} from "../station9/roof-drive";
import {practice} from "../machines/free";
import {quick} from "../machines/boost";
// Backing into the lip should not start a forward jump. On a clean run
// brake after both axles land and check the truck remains at rest.
for(const boost of [undefined,quick])for(const reverse of [true,false]){
 const world=site(),shed=new SalvageDrive(world),game=spawn(practice(["flatbed","pumper"],world,"quick",boost)),[truck,other]=game.units;
 Object.assign(truck.c.pose,{x:reverse?268190:332000,y:96000,h:reverse?0:180});
 other.c.pose.x=0;
 if(reverse)truck.c.v=-5000;
 const jump=roofDrive(game,world,shed),seen=new Set<string>();
 for(let tick=0;tick<950;tick++){
  const throttle=reverse||jump.pose?.phase==="roof"?-1:1;
  jump.step([{throttle,steer:0},{}]);seen.add(jump.pose!.phase);
  assert(Number.isFinite(jump.pose!.up)&&!jump.wrecked);
 }
 console.log(boost?"quick":"plain",reverse?"reverse":"forward",[...seen],jump.pose!.east,jump.pose!.speedMps);
 if(reverse)assert(!seen.has("air")&&!seen.has("roof"));
 else {
  assert.deepEqual([...seen],["ground","ramp","air","roof"]);
  assert.equal(jump.pose!.speedMps,0);
 }
}
