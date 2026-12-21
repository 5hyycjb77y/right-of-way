import assert from "node:assert/strict";
import {Scene} from "three";
import {site,spawn} from "../station9/site";
import {practice} from "../machines/free";
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import {yardRound} from "../station9/yard-round";
import {topple} from "../modes/demo-day/quay";

const world=site(),row=new ImpactRow(world),shed=new SalvageDrive(world);
const game=spawn(practice(["flatbed","telehandler"],world)),units=game.units;
const loader=shed.enableLoader(units[1]),scene=new Scene(),yard=yardRound(scene,row,shed);
const obstacles=world.obstacles.slice(-9),before=structuredClone(obstacles);
const tiers=row.piles.flatMap(p=>p.tiers),count=world.obstacles.length;
function request(walker?:{x:number;y:number}){
 yard.request();yard.advance(units,walker);yard.advance(units,walker);
 return yard.snapshot().round;
}
assert.equal(request({x:175,y:70}).generation,0);
assert.match(yard.notice,/Walk clear/);
const home={...loader.loader.c.pose};
Object.assign(loader.loader.c.pose,{x:218000,y:92000,h:45});
assert.equal(request().generation,0);
assert.match(yard.notice,/Move both/);
Object.assign(loader.loader.c.pose,home);
for(let k=1;k<=3;k++){
 assert(topple(row.piles[0],0,0,100000,1));
 shed.advance([{bay:0,part:1,owner:0}]);
 assert.equal(request().generation,k-1);
 for(let t=0;t<600;t++){row.advance();shed.advance()}
 assert.equal(row.hits,5);assert(shed.down>0);
 const result=request();
 assert.equal(result.generation,k);assert.equal(result.lastSummary?.freightDown,5);
 assert.equal(row.hits,0);assert.equal(shed.down,0);assert.equal(loader.delivered,0);
 assert.equal(world.obstacles.length,count);assert.deepEqual(obstacles,before);
 world.obstacles.slice(-9).forEach((b,i)=>assert.equal(b,obstacles[i]));
 row.piles.flatMap(p=>p.tiers).forEach((t,i)=>assert.equal(t,tiers[i]));
 assert(shed.blocked(216,96));assert(row.blocked(175,70));
 assert.deepEqual(loader.loader.c.pose,home);
}
console.log("Three combined rebuilds, walker and parked partner exclusions, stable obstacles and rendered tiers passed");
