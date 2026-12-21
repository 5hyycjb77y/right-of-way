import assert from "node:assert/strict";
import {site,spawn} from "../station9/site";
import {practice} from "../machines/free";
import {SalvageDrive} from "../station9/salvage-drive";
import {bucketTip} from "../station9/cleanup";
import {exitPoint,nearCab} from "../station9/cabs";
const world=site(),yard=new SalvageDrive(world);
const game=spawn(practice(["flatbed","telehandler"],world));
const [truck,loader]=game.units,cleanup=yard.enableLoader(loader);
Object.assign(truck.c.pose,{x:216000,y:54000,h:90});
function step(n:number,id=1,throttle=0,steer=0,use=false){
 for(let t=0;t<n;t++){
  const before=game.match.log.length,v=game.units.map(u=>u.c.v);
  const cmd={throttle,steer};cleanup.use=use;
  game.step(id?[{},cmd]:[cmd,{}]);yard.step(game,before,v);
 }
}
step(270,0,1);step(170);
assert.equal(yard.down,2);
const clear=({x,y}:{x:number;y:number})=>!yard.blocked(x,y);
const exit=exitPoint(game.units,1,clear)!;
assert.equal(nearCab(game.units,exit,clear),1);
step(250,1,1);step(5);
console.log("Tip",bucketTip(loader),cleanup.ready);
assert(cleanup.ready);
step(12,1,0,0,true);step(1);assert.equal(cleanup.carry,null);
step(24,1,0,0,true);
assert.equal(cleanup.carry,1);
assert(yard.blocked(221,96));assert(!yard.blocked(221,92.5));
assert.equal(yard.visibleBays[1].removed,511);assert.equal(yard.visibleBays[0].removed,4);
step(20);
step(180,1,-1);step(120);
console.log("Back",loader.c.pose);
let turning=0;
while(loader.c.pose.h<175&&turning++<200)step(1,1,1,1);
console.log("Turn",turning,loader.c.pose,bucketTip(loader));
step(54,1,1);step(90);assert(cleanup.ready);assert.equal(loader.c.v,0);
step(1,1,0,0,true);assert.equal(cleanup.carry,null);
step(36,1,0,0,true);assert.equal(cleanup.delivered,1);
assert.equal(yard.visibleBays[1].removed,511);
console.log("Loader scoop, foundation, transport and single delivery passed");
