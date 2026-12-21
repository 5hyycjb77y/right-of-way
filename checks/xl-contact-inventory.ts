import {yard,site,extraContacts} from "../station9/site";
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import type {Box} from "../works-xl/machine";
import assert from "node:assert/strict";
const world=site();new ImpactRow(world);new SalvageDrive(world);
const inventory=yard.machines.map(m=>{
 const boxes=world.obstacles.filter(b=>b.id===m.id);
 assert.equal(boxes.length,m.solids?.length??0);
 function visual(tick:number|null){
  let count=0,outside=0;
  const record:Box=(x,y)=>{
   count++;
   if(!m.solids?.some(([l,b,r,t])=>x>=l&&x<=r&&y>=b&&y<=t))outside++;
  };
  if(tick===null)m.build?.(record);else m.move?.(record,tick);
  return {count,outside};
 }
 return {id:m.id,added:extraContacts.filter(b=>b.id.startsWith(m.id+"/")).length,boxes:boxes.length,barrier:!!m.barrier,static:visual(null),
  moving:m.move?[0,60,120,180,240,300].map(tick=>({tick,...visual(tick)})):[]};
});
const total=(key:(x:typeof inventory[number])=>number)=>inventory.reduce((n,m)=>n+key(m),0);
assert.equal(new Set(extraContacts.map(p=>p.id)).size,extraContacts.length);
assert(extraContacts.every(p=>p.top>p.bottom&&p.width>0&&p.depth>0));
const summary={added:extraContacts.length,obstacles:world.obstacles.length,machines:inventory.length,
 machineBoxes:total(m=>m.boxes),animated:inventory.filter(m=>m.moving.length).length,
 barriers:inventory.filter(m=>m.barrier).length,staticParts:total(m=>m.static.count),
 staticCentersOutsideOwnSolids:total(m=>m.static.outside),
 movingCentersOutsideAtLeastOnce:inventory.filter(m=>m.moving.some(f=>f.outside)).length};
console.log(JSON.stringify({summary,scope:"Machine drawing callbacks only. XY centre outside a machine's own fixed footprint is a review lead. Decorative parts, road markings and overhead clearance need individual review.",inventory},null,2));
