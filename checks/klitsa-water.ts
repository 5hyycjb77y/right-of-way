import {site,pose} from "../station9/site";
import {floorAt} from "../station9/footing";
import {practice} from "../machines/free";
import {cut} from "../station9/klitsa/berth";
import assert from "node:assert/strict";
for(const enabled of [false,true]){
 const world=site(enabled),g=practice(["flatbed","pumper"],world),u=g.units[0];
 assert.equal(world.obstacles.some(x=>x.id==="Chester rail 4"),!enabled);
 Object.assign(u.c.pose,{x:516000,y:-560000,h:-90});
 g.step([{},{}]);assert.equal(pose(u).supported,false);
 assert.equal(floorAt(500,-560),null);
 // The new road crosses at x=456. Check the remaining wall west of the opening.
 // Remove all edge rails to prove that the actual move cannot use a phantom floor.
 world.obstacles.splice(0);
 for(const x of [500000,521000,430000]){
  Object.assign(u.c.pose,{x,y:x===430000?-460000:-539000,h:-90});u.c.v=0;
  for(let i=0;i<150;i++)g.step([{throttle:1},{}]);
  assert.ok(pose(u).supported);assert.ok(u.c.pose.y-4990>=(x===430000?-470000:-549000));
  assert.equal(u.c.v,0);
  console.log("held",enabled,x,u.c.pose.y);
 }
}
// Gate folded away does not confer permission. Close on a nose, retreat, then wait for seating.
{
 const w=site(true),g=practice(["flatbed","pumper"],w),u=g.units[0];
 Object.assign(u.c.pose,{x:500000,y:-539000,h:-90});
 const advance=(t:number,n:number)=>{for(let i=0;i<n;i++)g.step([{throttle:t},{}])};
 advance(0,710);assert.equal(w.surface.run.gq,1);assert.equal(w.surface.run.released,false);
 advance(1,180);assert.ok(u.c.pose.y-4990>=-549000);assert.equal(u.c.v,0);
 const start=u.c.pose.y;advance(-1,75);assert.ok(u.c.pose.y>start);
 advance(0,800);assert.equal(w.surface.run.released,true);
 console.log("folded gate rejected early entry and allowed retreat");
}
assert.equal(cut(500,-549,-4.5),-4.5);
assert.equal(cut(500,-560,-5),-9);
assert.equal(cut(500,-560,-11),-11);
assert.equal(cut(500,-614,-5),-9);
assert.ok(Math.abs(cut(500,-615.3,-5)+8)<1e-9);
assert.equal(cut(527,-574,-6),-6);
