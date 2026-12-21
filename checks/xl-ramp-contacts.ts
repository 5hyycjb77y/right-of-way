import {site,spawn,yard,extraContacts} from "../station9/site";
import {practice} from "../machines/free";
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import {contactResponse} from "../station9/contacts";
import assert from "node:assert/strict";
import {blocksFoot} from "../station9/machine-contacts";
const world=site();
assert(blocksFoot(extraContacts,-6,4.05,.24));
assert(!blocksFoot(extraContacts,-6,10,.24));
assert(!blocksFoot(extraContacts,-284,193,.24));
for(const through of [true,false]){
 const game=spawn(practice(["flatbed","pumper"],world));
 const truck=game.units[0];
 Object.assign(truck.c.pose,{x:-6000,y:10000,h:through?0:90});
 for(let i=0;i<170&&!game.match.log.length;i++)game.step([{throttle:1},{}]);
 if(through)assert(truck.c.pose.x>4000);
 else assert.match(game.match.log[0]?.call?.text??"",/T04\//);
}
new ImpactRow(world);new SalvageDrive(world);
console.log("registered obstacles",world.obstacles.length,"machines",yard.machines.length,"with solids",yard.machines.filter(m=>m.solids?.length).length);
for(const dx of [0,65])for(const kind of ["wall","partner"]){
 const game=spawn(practice(["flatbed","pumper"],world)),[truck,other]=game.units;
 const hits=contactResponse(world);
 Object.assign(truck.c.pose,{x:(kind==="wall"?630000:590000)+dx,y:200000,h:0});
 Object.assign(other.c.pose,{x:610000,y:200000,h:0});
 for(let i=0;i<300&&!game.match.log.length;i++){
  const speeds=game.units.map(u=>u.c.v),start=game.match.log.length;
  game.step([{throttle:1},{}]);hits.step(game,start,speeds);
 }
 if(dx===0){
  assert.match(game.match.log[0].call!.text,/60 mm buffer/);
  assert.equal(hits.last,undefined);assert.equal(truck.c.v,0);
 }else{
  assert(hits.last);assert(hits.last.speed>8);assert(truck.c.v<0);
  assert.match(hits.last.target,kind==="wall"?/^east fence$/:/crew/);
  const x=truck.c.pose.x;
  game.step([{},{}]);assert(truck.c.pose.x<x);
 }
}
import {yardRound} from "../station9/yard-round";
import {Scene} from "three";
import {elevated} from "../station9/site";
function clipMarkers(offset:number,height:number){
 const world=site(),row=new ImpactRow(world),shed=new SalvageDrive(world);
 const yard=yardRound(new Scene(),row,shed),game=spawn(practice(["flatbed","pumper"],world));
 const truck=game.units[0];
 let moved=0;
 for(let x=300;x>=252;x-=.14){
  Object.assign(truck.c.pose,{x:x*1000,y:(96+offset)*1000,h:180});
  if(height)elevated.set(truck,{tick:1,east:x,north:96+offset,heading:Math.PI,pitch:0,roll:0,up:height,speedMps:8.4,phase:"air"});
  yard.scatter(game.units);
  const markers=yard.snapshot().markers;
  assert.equal(markers.length,16);
  moved=Math.max(moved,markers.filter(m=>!m.resting).length);
 }
 return moved;
}
assert.equal(clipMarkers(0,0),0);
assert.equal(clipMarkers(2.2,10),0);
assert(clipMarkers(2.2,0)>=2&&clipMarkers(-2.2,0)>=2);
console.log("Clean line, both shoulders, high pass and ground contacts passed");
