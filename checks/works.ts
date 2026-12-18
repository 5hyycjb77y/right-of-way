import assert from "node:assert/strict";
import {MACHINE_SPECS,toVehicle} from "../machines/spec";
import {garage} from "../garage";
import works from "../scripts/works-map.json";
import expanded from "../works/works-map.v3.json";
import {districtTrips} from "../works/routes";
import {planWorksRoute} from "../spine/works-navigation";
import design from "../scripts/modes.json";
const span=(v:ReturnType<typeof toVehicle>)=>Math.max(...v.layers.map(l=>l.y[1]))-Math.min(...v.layers.map(l=>l.y[0]));
const defaultMm=Math.max(...garage.map(span));
const optionMm=Math.max(...Object.values(MACHINE_SPECS).flatMap(s=>{
 let configs:Record<string,string>[]=[{}];
 for(const slot of s.attachments)configs=configs.flatMap(c=>slot.choices.map(choice=>({...c,[slot.id]:choice.id})));
 return configs.map(c=>span(toVehicle(s,c)));
}));
assert.equal(defaultMm,6100);
assert.equal(optionMm,12200);
// The 40 ft spreader sizes the new dedicated haul lane. Neither the old
// compact lanes nor the W2B grid can carry this attachment across its width.
const screen=(widthM:number)=>{
 const defaultSpareMm=widthM*1000-defaultMm-120,optionSpareMm=widthM*1000-optionMm-120;
 assert.ok(defaultSpareMm>=0);
 assert.ok(optionSpareMm<0);
 return {defaultSpareMm,optionSpareMm};
};
const widthAudit=expanded.lanes.map(l=>({lane:l.id,widthM:l.widthM,...screen(l.widthM)}));
assert.equal(widthAudit.length,17);
const zones=new Set(works.districts.map(d=>d.zoneId));
assert.equal(zones.size,works.partitioning.zoneCount);
const lanes=works.lanes.map(l=>{
 assert(zones.has(l.from)&&zones.has(l.to));
 assert(l.polylineM.length>=2&&l.polylineM.flat().every(Number.isFinite));
 const spareMm=l.widthM*1000-5800-2*60; // Retain the old maximum as a historical control.
 assert(spareMm>=0,l.id);
 return {lane:l.id,widthM:l.widthM,legacySpareMm:spareMm,...screen(l.widthM),gradePct:l.gradePct,combat:l.combatAllowed};
});
assert.equal(new Set(lanes.map(l=>l.lane)).size,7);
assert.equal(lanes.filter(l=>l.gradePct!==0).length,2);
assert(lanes.filter(l=>l.gradePct!==0).every(l=>!l.combat));
const district=works.districts.find(d=>d.zoneId==="zone-dig")!;
assert.match(district.levelsM[0].note,/undiggable.*soft-soil/);
const order=design.shipOrder.map(m=>m.modeId);
assert.deepEqual([...order].sort(),design.modes.map(m=>m.id).sort());
assert.equal(order[0],"capture-the-beacon");
const down=districtTrips(true),up=districtTrips(false);
const dockForge=(d:typeof down)=>d.trips.find(t=>t.from==="zone-crossdock8"&&t.to==="zone-forge")!;
assert.deepEqual([expanded.districts.length,expanded.lanes.length,expanded.laydowns.length,down.pairs,down.medianM,down.longestM,dockForge(down).lengthM,dockForge(up).lengthM],[7,17,6,21,380,680,376,532]);
const tours=down.trips.map(t=>{
 const [x,y]=t.pathM[0]!,[u,v]=t.pathM.at(-1)!;
 const planned=planWorksRoute({x:x!*1000,y:y!*1000},{x:u!*1000,y:v!*1000},garage[0],{z:0},[]);
 assert.ok(planned.reachable,t.from+" to "+t.to);
 assert(planned.distanceMm>=Math.hypot(u!-x!,v!-y!)*1000-1);
 return {from:t.from,to:t.to,lengthM:t.lengthM,route:t.route,steeringPlanM:planned.distanceMm/1000};
});
console.log(JSON.stringify({expanded:{districts:expanded.districts.length,roads:expanded.lanes.length,laydowns:expanded.laydowns.length,
  medianM:down.medianM,longestM:down.longestM,dockForgeM:[dockForge(down).lengthM,dockForge(up).lengthM],
  basis:"Authored road centrelines and unobstructed steering plans. The referee checks actual movement separately.",widthAudit,tours},
  previousDesign:{basis:"Historical compact map nominal widths only",defaultMm,optionMm,bufferPerSideMm:60,lanes,designModes:order}},null,2));
