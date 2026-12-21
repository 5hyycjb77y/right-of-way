import assert from "node:assert/strict";
import {practice} from "../machines/free";
import {site} from "../station9/site";
import {freight,ImpactRow} from "../station9/impact";
function run(offset=0,distance=37,occupied=false){
 const world={...site(),obstacles:[...site().obstacles]},row=new ImpactRow(world);
 const game=practice(["flatbed","pumper"],world);
 Object.assign(game.units[0].c.pose,{x:(freight.x+offset)*1000,y:(freight.y-distance)*1000,h:90});
 Object.assign(game.units[1].c.pose,{x:186000,y:occupied?85000:42000,h:90});
 const step=(throttle:number)=>{
  const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
  game.step([{throttle},{}]);row.step(game,start,speeds);
 };
 for(let i=0;i<700;i++)step(1);
 return {game,row,step};
}
const {game,row,step}=run();
console.log(row.piles.map(p=>[p.phase,p.start]),game.units[0].c.pose,game.match.log[0]?.call);
assert.equal(row.hits,5);assert(row.piles.every(p=>p.phase==="settled"));
assert(row.blocked(175,71));assert(!row.blocked(180,71));
assert(game.units[0].c.pose.y<70000);
const quietY=game.units[0].c.pose.y;
for(let i=0;i<100;i++)step(1);
assert.equal(game.units[0].c.pose.y,quietY,"settled cargo blocks another approach");
for(let i=0;i<100;i++)step(-1);
assert(game.units[0].c.pose.y<63000);
assert.equal(run(0,37,true).row.hits,0,"hold when partner rig occupies the safety margin");
assert.equal(run(8).row.hits,0);assert.equal(run(0,9).row.hits,0);
console.log("XL fast hit, four transfers, debris, reverse, miss and slow approach passed");
