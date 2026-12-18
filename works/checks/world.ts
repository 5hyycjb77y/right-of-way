import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {readGradingSurfaces,gradingSurfaceStats} from "../../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {interestSchema,sliceModel} from "../../../../moves-answer/packages/bim-kernel/src/partition";
import {chainMoveScene} from "../../../../moves-answer/packages/bim-lint/src/moves";
import {checkSweptPath} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {certifyLanes,r2Vehicle} from "../drive";
import {availableLanes,buildWorks,interestFor,laneStrip,poweredFixtures} from "../world";
import {mm,rect,yard,part,apply} from "../author";
import {shiftM,shiftMm} from "../layout";
import {districtTrips} from "../routes";
import compact from "../works-map.compact.json";

const works=buildWorks(),{model,map,interest,slots,lights,drone}=works;
assert.ok("laydowns" in map);
const els=Object.values(model.elements);
assert.equal(new Set(els.map(e=>e.id)).size,els.length);
assert.ok(els.every(e=>model.elements[e.id]===e));
const dock="zone-crossdock8", site=[...map.boundsM.x,...map.boundsM.y];
const districts=new Map(map.districts.map(d=>[d.zoneId,d]));
const inside=([x,y]:number[],[l,b,r,t]:number[])=>x>=l&&x<=r&&y>=b&&y<=t;
const overlap=([a,b,c,d]:number[],[e,f,g,h]:number[])=>Math.min(c,g)>Math.max(a,e)&&Math.min(d,h)>Math.max(b,f);
const bounds=(x:number[],y:number[])=>[x[0],y[0],x[1],y[1]];
const outline=(id:string)=>{
  const z=model.elements[id];
  assert.ok(z?.kind==="zone"&&z.bounds?.kind==="outline",id);
  return z.bounds.outline;
};
const regions=new Map<string,number[]>();
const whole=[site[0],site[2],site[1],site[3]];
const checkRegion=(r:number[],s:number[])=>inside(r,s)&&inside(r.slice(2),s)&&r[0]<r[2]&&r[1]<r[3];
for(const d of map.districts){
  const a=bounds(d.boundsM.x,d.boundsM.y);
  assert.ok(checkRegion(a,whole),d.name);
  for(const [id,b] of regions)assert.ok(!overlap(a,b),d.zoneId+" overlaps "+id);
  const old=compact.districts.find(c=>c.zoneId===d.zoneId)!;
  const [dx,dy]=shiftM(d.zoneId);
  assert.deepEqual(d.boundsM,{x:old.boundsM.x.map((x,i)=>x+dx+(i===1&&d.zoneId==="zone-rail-spur"?42:0)),y:old.boundsM.y.map(y=>y+dy)});
  const g=(map.gatesM as Record<string,number[]>)[d.zoneId];
  assert.ok(inside(g,a),d.zoneId+" gate outside district");
  regions.set(d.zoneId,a);
  for(const spawn of Object.values(d.spawns).flat()) assert.ok(inside(spawn,a),d.name+" spawn");
  for(const toy of d.toys){
    const {x,y,z}=toy.envelopeM;
    assert.ok(checkRegion(bounds(x,y),a)&&z[0]>=map.boundsM.z[0]&&z[1]<=map.boundsM.z[1],toy.id);
  }
  assert.deepEqual(outline(d.zoneId),rect(...a as [number,number,number,number]));
}
assert.deepEqual(whole,[-400,-300,400,300]);
assert.equal(map.laydowns.length,6);
const pads=new Map<string,number[]>();
for(const pad of map.laydowns){
  const r=pad.rectM;
  assert.ok(checkRegion(r,whole)&&pad.flat);
  assert.deepEqual(outline(pad.id),rect(...r as [number,number,number,number]));
  for(const b of [...regions.values(),...pads.values()])assert.ok(!overlap(r,b),pad.id);
  pads.set(pad.id,r);
  assert.equal(pad.cover.filter(t=>t.kind==="container").length,2);
  assert.ok(pad.cover.some(t=>t.kind==="pallet")&&pad.cover.some(t=>t.kind==="parked-trailer"));
  for(const item of pad.cover){
    const [x,y]=item.centerM,[w,h]=item.sizeM;
    assert.ok(checkRegion([x-w/2,y-h/2,x+w/2,y+h/2],r));
    assert.ok(model.elements[item.id]?.kind==="part");
  }
}
assert.equal(districts.size,7);
assert.deepEqual(regions.get(dock),slots.crossdock.rectM);
assert.equal(model.elements[dock].kind,"zone");
assert.deepEqual(slots.crossdock.originM,[-224,0,0]);
assert.deepEqual(slots.crossdock.portsM,[[-262,10],[-186,10],[-224,-32]]);
for(const p of slots.crossdock.portsM)assert.equal(map.lanes.filter(l=>[l.polylineM.at(-1)!,l.polylineM[0]].some(q=>p.join()===q.join())).length,1);
const surface=readGradingSurfaces(model.elements);
assert.deepEqual(surface.problems,[]);
assert.equal(surface.surfaces.length,2);
const stats=Object.fromEntries(surface.surfaces.map(t=>[t.name,gradingSurfaceStats(t)!]));
assert.equal(stats.ForgeStepFreeRamp.maxElevationMm,1220);
assert.equal(stats.ForgeStepFreeRamp.minElevationMm,0);
assert.equal(stats.ForgeStepFreeRamp.faceCount,12);
assert.equal(stats.WorksDig.planAreaM2,48*34);
assert.equal(stats.WorksDig.maxElevationMm,0);
assert.equal(stats.WorksDig.minElevationMm,0);
assert.equal(map.northTerrain.length,0);
assert.equal(map.ground.transitions.length,1);
assert.ok(map.ground.transitions[0].basis.includes("TERRAIN-1"));
const digNative=model.elements["gs-worksdig"] as unknown as {points:{easting:number;northing:number;elevation:number}[]};
const [x0,y0,x1,y1]=map.soilM;
assert.deepEqual(digNative.points.map(p=>[p.easting,p.northing,p.elevation]),[[x0,y0,0],[x1,y0,0],[x0,y1,0],[x1,y1,0]]);
const scene=chainMoveScene(model,{partId:""},[],[]);
const concrete:number[][]=[];
// A real obstruction in the service lane must stop all six stowed hulls.
const displaced=apply(model,part("service-lane-control",223000,-90000,0,1200,10000,6000));
const obstructed=certifyLanes(displaced,{lanes:map.lanes.filter(l=>l.id==="lane-service-east")});
assert.equal(obstructed.length,6);
// The tender has an exact first contact. Several conservative hulls can
// only yield a possible touch. Both must identify this obstacle and stop.
assert.ok(obstructed.every(r=>r.results.some(s=>s.state==="blocked"&&s.firstContact==="service-lane-control"||
  s.state==="not-proven"&&s.possibleContacts?.includes("service-lane-control"))),JSON.stringify(obstructed));
assert.equal(obstructed.find(r=>r.vehicleId==="tender")!.results[0].state,"blocked");

// Isolate the two actual secondary gantry beams. A calibration pass should
// discriminate by height even though all trunk routes admit both machines.
const heightControls=[];
for(const id of ["rail-gantry-beam","hopper-beam"]){
  const body=scene.obstacleBodies.find(([key])=>key===id)?.[1];
  assert.ok(body?.grade==="exact"&&body.pieces.length===1);
  const ps=body.pieces[0].points;
  const span=(k:"x"|"y"|"z")=>[Math.min(...ps.map(p=>p[k])),Math.max(...ps.map(p=>p[k]))] as const;
  const x=span("x"),y=span("y"),z=span("z");
  assert.equal(z[0],id==="rail-gantry-beam"?3200:3600);
  for(const rig of ["flatbed","reach"]){
    const answer=checkSweptPath({vehicle:r2Vehicle(rig),start:{x:x[0]-12000,y:(y[0]+y[1])/2,headingDeg:0},
      obstacles:[{kind:"box",id,x,y,z,grade:"exact"}],segments:[{kind:"straight",length:22000}]});
    assert.equal(answer.state,rig==="reach"?"blocked":"clear");
    if(rig==="reach")assert.equal(answer.firstContact?.obstacle,id);
    heightControls.push({id,rig,soffitMm:z[0],state:answer.state});
  }
}
let physical=0;
for(const [id,body] of scene.obstacleBodies){
  const e=model.elements[id];
  if(!["part","slab","wall"].includes(e.kind))continue;
  assert.ok(body.pieces.length>0&&body.grade!=="unknown",id);
  physical++;
  const pts=body.pieces.flatMap(s=>s.points);
  const min=(k:"x"|"y"|"z")=>Math.min(...pts.map(p=>p[k]))/1000;
  const max=(k:"x"|"y"|"z")=>Math.max(...pts.map(p=>p[k]))/1000;
  const r=[min("x"),min("y"),max("x"),max("y")];
  assert.ok(checkRegion(r,whole),id+" outside site");
  assert.ok(pts.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=500000));
  assert.ok(!overlap(r,slots.crossdock.rectM),id+" intrudes into dock");
  if(max("z")>=0)assert.ok(!overlap(r,slots.bridge.rectM),id+" occupies moving bridge");
  if(id==="forge-ramp-mid-landing"){
    assert.equal(max("z"),0.61);
    assert.equal(min("z"),0.46);
  }else if(e.kind==="slab"&&e.placement?.levelId===yard) {
    assert.equal(max("z"),0);
    for(const p of [map.soilM,...concrete])assert.ok(!overlap(p,r),id+" duplicates ground");
    concrete.push(r);
  }
}
assert.equal(physical,els.filter(e=>["part","wall","slab"].includes(e.kind)).length);
assert.ok(model.elements["bridge-hinge"]?.kind==="part");
assert.ok(model.elements["siding-rail-1"]?.kind==="part");
assert.ok(model.elements["siding-rail--1"]?.kind==="part");
assert.deepEqual(outline("slot-bridge"),rect(-16,4,4,16));
assert.deepEqual(outline("slot-rail"),rect(-288,-167,-134,-161));
assert.deepEqual(slots.bridge.hingeM,[[-16,4,0],[-16,16,0]]);
// Exact coverage for disjoint axis-aligned rectangles, no grid sampling.
function covered([a,b,c,d]:number[],sources:number[][]){
  const area=sources.reduce((v,[e,f,g,h])=>v+Math.max(0,Math.min(c,g)-Math.max(a,e))*Math.max(0,Math.min(d,h)-Math.max(b,f)),0);
  return Math.abs(area-(c-a)*(d-b))<1e-7;
}
for(const [district,pad] of Object.entries(map.flatPadsM)) {
  assert.ok(checkRegion(pad,regions.get(district)!));
  assert.ok(covered(pad,concrete),district+" needs continuous concrete");
  assert.deepEqual(outline("pad-"+district),rect(...pad as [number,number,number,number]));
}
for(const [id,pad]of pads)assert.ok(covered(pad,concrete),id+" needs continuous level ground");
const open=availableLanes(map,false);
assert.equal(open.length,map.lanes.length-1);
assert.equal(availableLanes(map,true).length,map.lanes.length);
const lanes=new Map(map.lanes.map(l=>[l.id,l]));
assert.equal(lanes.size,map.lanes.length);
// A lowered D10 deck is 11.2 m wide within its 12 m opening. Charge the two
// small horizontal expansion joints separately from the actual solid deck.
const deck=[-16,4.4,4,15.6];
const joints=[[-16.005,4.4,-16,15.6],[4,4.4,4.012,15.6]];
assert.ok(checkRegion(deck,slots.bridge.rectM));
assert.ok(joints.every(([x,,x1])=>(x1-x)*1000<=12.000001));
assert.ok(covered([-16.505,4.4,-16.005,15.6],concrete));
assert.ok(covered([4.012,4.4,4.512,15.6],concrete));
for(const j of [...joints,deck])assert.ok(!concrete.some(r=>overlap(r,j)));
let legCount=0;
for(const l of map.lanes){
  const p=l.polylineM;
  assert.equal(l.gradePct,0);
  assert.equal(l.widthM,l.roadClass==="spur"?7:10);
  assert.ok(interest.areas.some(area=>area.zone===l.id));
  const endpoint=(k:string,pos:number[])=>{
    if(regions.has(k))return inside(pos,regions.get(k)!);
    const lane=lanes.get(k)!;
    return lane.polylineM.slice(1).some(([u,v],i)=>{
      const [x,y]=lane.polylineM[i];return inside(pos,[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)]);
    });
  };
  assert.ok(endpoint(l.from,p[0])&&endpoint(l.to,p.at(-1)!),l.id);
  const onDeck=slots.bridge.downOnly.includes(l.id);
  let hit=false;
  for(let i=1;i<p.length;i++){
    const s=laneStrip(p[i-1],p[i],l.widthM);
    assert.deepEqual(outline(l.id+"-"+i),rect(...s));
    assert.ok(!overlap(s,map.soilM)&&!overlap(s,slots.crossdock.rectM),l.id+" encroachment");
    assert.ok(covered(s,[...concrete,...(onDeck?[deck,...joints]:[])]),l.id+" has uncovered width");
    hit ||= overlap(s,slots.bridge.rectM);
    legCount++;
  }
  assert.equal(onDeck,hit);
}
for(const [d,id] of Object.entries(map.bypasses)){
  const l=lanes.get(id)!;
  assert.ok(l&&open.includes(l)&&l.gradePct===0);
  assert.ok(l.from===d||l.to===d||(d==="zone-channel"&&l.id==="lane-south-culvert"));
}
// Every district remains accessible with the bridge raised. Omit every dock
// approach from this second connectivity test, including both extra ports.
const raised=districtTrips(false);
assert.equal(raised.pairs,21);
assert.ok(raised.trips.filter(t=>t.from!==dock&&t.to!==dock).every(t=>t.route.every(l=>!l.startsWith("lane-dock"))));
assert.equal(legCount,25);
assert.ok(covered([-16,-74,4,-62],concrete));
const slice=sliceModel(model,interestSchema.parse(interest));
assert.deepEqual(Object.keys(slice.elements).sort(),Object.keys(model.elements).sort());
assert.ok(interest.areas.length<=200);
assert.ok(!interestSchema.safeParse({areas:Array(201).fill(interest.areas[0])}).success);
for(const d of districts.keys())if(d!==dock){
  const local=sliceModel(model,interestFor(works,[d]));
  assert.ok(local.elements[d]&&Object.values(local.elements).some(e=>e.kind==="wall"));
  assert.ok(local.elements["cam-crane-cab"]);
  if(d==="zone-dig")assert.ok(local.elements["gs-worksdig"]&&!local.elements["gs-workseast"]);
  for(const e of Object.values(local.elements))if(e.kind==="part")assert.ok(local.elements[e.typeId]);
}
assert.ok(sliceModel(model,interestFor(works,[dock])).elements[dock]);
assert.throws(()=>interestFor(works,["invalid-zone"]),/No built Works district/);
for(const {id,cover} of map.laydowns){
  const local=sliceModel(model,interestFor(works,[id]));
  assert.ok(cover.every(item=>local.elements[item.id]));
}
const w2=buildWorks({compactYard:true});
let translatedBodies=0;
for(const e of Object.values(w2.model.elements)){
  if(e.kind!=="wall"&&e.kind!=="part")continue;
  const placed=model.elements[e.id];
  assert.equal(e.partition?.zone,placed.partition?.zone);
  const [dx,dy]=shiftMm(e.partition!.zone!);
  if(e.kind==="wall"){
    assert.ok(placed.kind==="wall");
    assert.deepEqual(placed.start,{x:e.start.x+dx,y:e.start.y+dy});
    assert.deepEqual(placed.end,{x:e.end.x+dx,y:e.end.y+dy});
    assert.equal(placed.thickness,e.thickness);assert.equal(placed.height,e.height);
  }else{
    assert.ok(placed.kind==="part");
    assert.equal(placed.typeId,e.typeId);
    const rail=e.id.startsWith("siding-rail-");
    const runoutMm=rail?25000:e.id==="buffer--43"?50000:0;
    assert.deepEqual(placed.position,{...e.position,x:e.position.x+dx+runoutMm,y:e.position.y+dy});
    assert.equal(placed.offsetMm,e.offsetMm);
    if(rail){
      const body=scene.obstacleBodies.find(([id])=>id===e.id)![1];
      assert.equal(body.grade,"exact");
      const points=body.pieces.flatMap(p=>p.points);
      const xs=points.map(p=>p.x);
      assert.deepEqual([Math.min(...xs),Math.max(...xs)],[-288000,-134000]);
      assert.equal(Math.max(...points.map(p=>p.z)),-5);
    }else assert.deepEqual(model.elements[e.typeId],w2.model.elements[e.typeId]);
  }
  translatedBodies++;
}
assert.equal(translatedBodies,274);
const {hardWired,selfPowered}=map.lightSources;
assert.ok(hardWired.every(l=>l.panel&&l.circuit&&l.cutByBreaker));
assert.ok(selfPowered.every(l=>l.serviceLink===null&&!l.cutByBreaker&&l.standInPowerMode==="generator_circuit"));
const allLights=Object.values(lights).flat();
assert.equal(new Set(allLights).size,allLights.length);
assert.ok(allLights.every(id=>model.elements[id]?.kind==="part"));
for(const l of hardWired)assert.equal(lights[l.id]?.length??0,l.zoneId===dock?0:l.fixtures);
const noPower=new Set(hardWired.map(l=>l.circuit));
const towers=selfPowered.filter(l=>l.zoneId!==dock).map(l=>l.id);
assert.deepEqual(poweredFixtures(works,noPower,new Set()),towers);
assert.deepEqual(poweredFixtures(works,noPower,new Set(towers)),[]);
const cameras=els.filter(e=>e.kind==="view");
assert.equal(cameras.length,13);
const establishing=map.observerCameras.fixed.find(c=>c.id==="cam-establishing")!;
const masts=map.observerCameras.fixed.filter(c=>c.id.startsWith("cam-chase-"));
assert.equal(masts.length,4);
assert.ok(masts.every(c=>c.fovDeg<=15&&c.posM[2]>=20&&Math.hypot(...c.posM.map((v,i)=>v-c.lookAtM[i]))>=400));
assert.equal(Math.hypot(...establishing.posM.map((v,i)=>v-establishing.lookAtM[i])),600);
assert.deepEqual(establishing.lookAtM,[0,0,0]);
const to3=([x,y,z]:number[])=>({x:mm(x),y:mm(y),z:mm(z)});
for(const c of map.observerCameras.fixed){
  assert.ok([...c.posM,...c.lookAtM].every(n=>Math.abs(n)<=500));
  const v=model.elements[c.id];
  assert.ok(v?.kind==="view"&&v.viewType==="three_d"&&v.props?.camera3d);
  assert.deepEqual(v.props.camera3d?.eye,to3(c.posM));
  assert.deepEqual(v.props.camera3d?.target,to3(c.lookAtM));
  assert.equal(v.props.camera3d?.fovDeg,c.fovDeg);
}
drone.keyframes.forEach((f,i)=>{
  const v=model.elements[drone.id+"-"+i];
  assert.ok(v?.kind==="view"&&v.viewType==="three_d"&&v.props?.camera3d);
  assert.deepEqual(v.props.camera3d?.eye,f.eyeMm);
  assert.deepEqual(v.props.camera3d?.target,f.targetMm);
  assert.equal(v.props.camera3d?.fovDeg,f.fovDeg);
});
assert.deepEqual(drone.keyframes[0].eyeMm,drone.keyframes.at(-1)!.eyeMm);
const json=JSON.stringify(works);
assert.equal(json,JSON.stringify(buildWorks()),"non-reproducible world");
writeFileSync("results/works.native.json",json+"\n");
console.log(JSON.stringify({elements:els.length,physical,districts:districts.size,built:districts.size-1,
  translatedBodies,interest,areas:interest.areas.length,laydowns:pads.size,roadZones:map.lanes.length,
  mappedZones:els.filter(e=>e.kind==="zone").length,siteM:[800,600],longLens:masts.length,establishingM:600,flatPads:Object.keys(map.flatPadsM).length,
  throughLanes:lanes.size,straightLegs:legCount,openWhenRaised:open.map(l=>l.id),
  bridgeWhenDown:{deckM:deck,horizontalJointsM:joints},grading:stats,heightControls,blockedServiceRoadControl:obstructed.length,fixtures:allLights.length,towers,views:cameras.map(c=>c.id),deterministicRebuild:true},null,2));
