// The quick flatbed holds the gas all the way from the Roof run start and still gets its jump.
import assert from "node:assert/strict";
import {site,spawn} from "../station9/site";
import {SalvageDrive} from "../station9/salvage-drive";
import {roofDrive} from "../station9/roof-drive";
import {practice} from "../machines/free";
import {quick} from "../machines/boost";
for(const boost of [undefined,quick])for(const x of [332000,310000]){
 const world=site(),shed=new SalvageDrive(world),game=spawn(practice(["flatbed","pumper"],world,"quick",boost)),[truck]=game.units;
 Object.assign(truck.c.pose,{x,y:96000,h:180});game.units[1].c.pose.x=0;
 const jump=roofDrive(game,world,shed),phases=new Set<string>();
 for(let i=0;i<900&&truck.c.pose.x>205000;i++){jump.step([{throttle:1,steer:0},{}]);phases.add(jump.pose!.phase)}
 assert.deepEqual([...phases].slice(0,4),["ground","ramp","air","roof"],`${boost?"quick":"plain"} from ${x/1000} m: ${[...phases]} ${jump.hint}`);
}
console.log("xl-quick-jump: ok");
