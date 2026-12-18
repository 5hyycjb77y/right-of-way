import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {checkSweptPath, type PathObstacle, type Vehicle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {MACHINE_SPECS, toVehicle} from "../machines/spec";
import {buildWorld,obstaclesFromModel} from "../world";
import {newMatch,idle} from "../spine/match";
import {Button} from "../spine/contract";
import {posedVehicle,crewBoxes} from "../mech/bodies";
import {walker} from "../garage";
import worksMap from "../works/works-map.v3.json";
import {planWorksRoute,translateCompactWorksPoint,worksWaypoint} from "../spine/works-navigation";
import {
  CROSSDOCK_LANES,GOALS,LEVEL_ELEVATION,WORLD_MAP,crewStates,machineDef,
  pointOnLane,pointToSegmentDistance,rowPoint,teamIndex,wrapDegrees,
  type Lane, type RowBeat, type RowCrew, type RowIntent, type RowMatch, type RowPoint, type Team,
} from "../scripts/row-match";

type Diagnostic={label:string;valid:boolean;errors:string[];warnings:string[];crews:number;intents:number;beats:any[];schemaValid?:boolean;geometryValid?:boolean;geometryErrors?:string[];expectedGeometryRejection?:boolean;blockedSpawnIds?:string[];expectedBlockedSpawnIds?:string[];expectedWarmupRejection?:boolean;mapApplicable?:boolean;spawns?:any[];lanes?:any[];routes?:any[];simulation?:any};
const root=process.cwd();
const WORKS_LANE_IDS=new Set(worksMap.lanes.map(l=>l.id));
const WORKS_LANE_ALIASES:Readonly<Record<string,readonly string[]>>={
  "lane-crossdock-forge":["lane-dock-east-spur","lane-north-bridge","lane-forge-spur"],
  "lane-forge-dig":["lane-forge-spur","lane-ring","lane-dig-spur"],
};
const ALL_WORKS_LANE_IDS=new Set([...WORKS_LANE_IDS,...Object.keys(WORKS_LANE_ALIASES)]);
const WORKS_ZONE_IDS=new Set(worksMap.districts.map(d=>d.zoneId));
const acceptedBeatKinds=["verdict","reaches","holds","score","event","illuminance","state"];
const movingGoals=new Set(["goto","hold","chase","escort","pickup","pad","home","deliver","use","tow"]);
const useParams=new Set(["open","close","on","off","raise","lower","crank","toggle"]);
const canonicalMachines=new Set(["flatbed","tender","broom","reach","telehandler","walker"]);
const EXPECTED_BLOCKED_SPAWNS:Readonly<Record<string,readonly string[]>>={
  "match1.json":["amber-3"],"match2.json":["teal-1"],"match3.json":["amber-3"],
  "scripts/match1-row-fallback.json":["amber-2","teal-1","teal-3"],
  "scripts/match2-works-adaptation.json":["amber-2","teal-1","teal-3"],
  "scripts/match3-blackout-adaptation.json":["amber-2","teal-1","teal-3"],
};
const LEGACY_MACHINE:Record<string,string>={
  "yard-flatbed":"flatbed","crash-tender":"tender","runway-broom":"broom",
  "reach-stacker":"reach","flatbed":"flatbed","tender":"tender","broom":"broom",
  "reach":"reach","telehandler":"telehandler","walker":"walker",
};

function isObject(value:any):value is Record<string,any>{return !!value&&typeof value==="object"&&!Array.isArray(value)}
function prettyError(e:unknown):string{return e instanceof Error?e.message:String(e)}
function idForCrew(crew:any):string{return String(crew?.id??"<missing>")}
function rejectedSpawnCrew(error:unknown):string|null{
  return typeof error==="string"?error.match(/^Spawn obstructed · ([^\s@]+) @ /)?.[1]??null:null;
}
function normalizedStart(intent:any,beatEnds:Map<string,number>):number|null{
  if(Number.isInteger(intent?.start?.tick)&&intent.start.tick>=0)return intent.start.tick;
  if(typeof intent?.start?.after==="string")return beatEnds.get(intent.start.after)??null;
  return null;
}
function beatBounds(beat:RowBeat,beatEnds:Map<string,number>):[number,number]|null{
  if(Array.isArray(beat.window)&&beat.window.length===2&&beat.window.every(Number.isInteger))return [beat.window[0]!,beat.window[1]!];
  const start=beat.trigger?.after?beatEnds.get(beat.trigger.after):null;
  return start===null||start===undefined?null:[start,start+600];
}
function targetShape(target:any):boolean{
  if(!isObject(target))return false;
  const forms=Number(isObject(target)&&Number.isFinite(target.x)&&Number.isFinite(target.y)&&typeof target.level==="string")+
    Number(typeof target.element==="string"&&target.element.length>0)+Number(typeof target.crew==="string"&&target.crew.length>0);
  return forms===1;
}

function validateStructure(value:any,label:string):{script:RowMatch|null;result:Diagnostic}{
  const errors:string[]=[],warnings:string[]=[];
  const script=isObject(value)?value as unknown as RowMatch:null;
  if(!script){errors.push("script root must be a JSON object");return {script:null,result:{label,valid:false,errors,warnings,crews:0,intents:0,beats:[]}}}
  if(script.format!=="row-match/1")errors.push(`format ${String(script.format??script.schemaVersion??"<missing>")} is not row-match/1`);
  if(!Number.isInteger(script.seed)||script.seed<0)errors.push("seed must be a non-negative integer");
  const worksZones=typeof script.map==="string"&&script.map.startsWith("THE-WORKS:")
    ?script.map.slice("THE-WORKS:".length).split(",").map(s=>s.trim()).filter(Boolean):[];
  const worksMapMatch=worksZones.length>0;
  if(script.map!==WORLD_MAP&&!worksMapMatch)
    errors.push(`unsupported map ${String(script.map??"<missing>")}; supported maps are ${WORLD_MAP} and THE-WORKS district matches`);
  if(worksMapMatch){
    const unknown=worksZones.filter(id=>!WORKS_ZONE_IDS.has(id));
    if(unknown.length)errors.push(`unknown THE-WORKS district(s): ${unknown.join(", ")}`);
    warnings.push("THE-WORKS district coordinates are translated onto the W2B map; geometry checks use the live Works model.");
  }
  if(script.author!==undefined&&typeof script.author!=="string")errors.push("author must be a string when present");
  if(script.durationTicks!==undefined&&(!Number.isInteger(script.durationTicks)||script.durationTicks<1||script.durationTicks>36000))errors.push("durationTicks must be an integer from 1 to 36000");
  if(!Array.isArray(script.crews)||script.crews.length<2||script.crews.length>8)errors.push("roster must contain 2–8 crews");
  const ids=new Set<string>(),teams=new Set<Team>(),validCrewIds=new Set<string>();
  const crews=Array.isArray(script.crews)?script.crews:[];
  for(const c of crews){
    const id=idForCrew(c);
    if(typeof c?.id!=="string"||!c.id)errors.push(`crew ${id}: id must be a non-empty string`);
    else if(ids.has(c.id))errors.push(`crew ${id}: duplicate id`);
    else {ids.add(c.id);validCrewIds.add(c.id)}
    const team=teamIndex(c?.team);
    if(team===null)errors.push(`crew ${id}: team must be amber/teal or 0/1`);else teams.add(team);
    if(typeof c?.machine!=="string"||!canonicalMachines.has(c.machine))errors.push(`crew ${id}: unknown machine ${String(c?.machine??"<missing>")}`);
    else if(c.machine!=="walker"){
      const spec=MACHINE_SPECS[c.machine];
      if(!isObject(c.attachments??{}))errors.push(`crew ${id}: attachments must be an object of slot → choice`);
      else try{const parts=toVehicle(spec,c.attachments??{});if(!parts.layers.length)errors.push(`crew ${id}: machine has no swept geometry`)}catch(e){errors.push(`crew ${id}: ${prettyError(e)}`)}
    }else if(c.attachments&&(!isObject(c.attachments)||Object.keys(c.attachments).length))errors.push(`crew ${id}: walker has no attachment slots`);
    const s=c?.spawn;
    if(!isObject(s)||!Number.isFinite(s.x)||!Number.isFinite(s.y)||!Number.isFinite(s.headingDeg)||typeof s.level!=="string")errors.push(`crew ${id}: spawn needs finite x/y/headingDeg and a level`);
    else {
      const z=LEVEL_ELEVATION[s.level];
      if(z===undefined)errors.push(`crew ${id}: unknown spawn level ${s.level}`);
      else if(s.z!==undefined&&(!Number.isFinite(s.z)||s.z!==z))errors.push(`crew ${id}: spawn z ${String(s.z)} does not match ${s.level} elevation ${z}`);
    }
  }
  if(teams.size!==2)errors.push("roster must use both teams exactly once as two teams");
  if(!Array.isArray(script.intents))errors.push("intents must be an array");
  const intents=Array.isArray(script.intents)?script.intents:[];
  if(!Array.isArray(script.beats))errors.push("beats must be an array");
  const beats=Array.isArray(script.beats)?script.beats:[];
  const beatIds=new Set<string>(),beatEnds=new Map<string,number>();
  for(const b of beats){
    if(typeof b?.id!=="string"||!b.id||beatIds.has(b.id))errors.push(`beat id missing or duplicate: ${String(b?.id??"<missing>")}`);
    else beatIds.add(b.id);
    if(!isObject(b?.expect)||!acceptedBeatKinds.includes(b.expect.kind))errors.push(`beat ${String(b?.id??"<missing>")}: checkable expect.kind must be one of ${acceptedBeatKinds.join(", ")}`);
    else {
      const x=b.expect;
      if(["reaches","holds","verdict"].includes(x.kind)&&!validCrewIds.has(x.crew))errors.push(`beat ${b.id}: expect.crew is absent from roster`);
      if(["reaches","holds"].includes(x.kind)&&!rowPoint(x.target))errors.push(`beat ${b.id}: ${x.kind} needs a target with finite x/y and level`);
      if(x.kind==="reaches"&&(x.radiusMm??x.withinMm)!==undefined&&(!Number.isFinite(x.radiusMm??x.withinMm)||(x.radiusMm??x.withinMm)<=0))errors.push(`beat ${b.id}: reaches radius must be positive`);
      if(x.kind==="holds"&&(!Number.isInteger(x.durationTicks)||x.durationTicks<1))errors.push(`beat ${b.id}: holds.durationTicks must be a positive integer`);
      // verdict start is optional; absent poses come from the beat-window match sample.
      if(x.kind==="verdict"&&(typeof x.against!=="string"||!x.against||!( ["Blocked","Clear","Not proven"].includes(x.is))||
        (x.start!==undefined&&(!Number.isFinite(x.start?.x)||!Number.isFinite(x.start?.y)||!Number.isFinite(x.start?.headingDeg)))))errors.push(`beat ${b.id}: verdict needs an optional finite start pose, against id, and Blocked/Clear/Not proven expectation`);
      if(x.kind==="score"&&(teamIndex(x.team)===null||!Number.isFinite(x.equals??x.atLeast??x.min)))errors.push(`beat ${b.id}: score needs amber/teal or team 0/1 and equals, atLeast, or min`);
      const eventText=x.text??x.textContains;
      if(x.kind==="event"&&((eventText===undefined&&x.transmittanceMin===undefined&&x.transmittanceMax===undefined)||
        (eventText!==undefined&&(typeof eventText!=="string"||!eventText.trim()))||
        [x.transmittanceMin,x.transmittanceMax].some(v=>v!==undefined&&(!Number.isFinite(v)||v<0||v>1))))errors.push(`beat ${b.id}: event needs textContains or a transmittance bound from 0 to 1`);
      if(x.kind==="illuminance"&&!(rowPoint(x.at)&&Number.isFinite(x.lux))&&!(typeof x.element==="string"&&typeof x.targetCrew==="string"&&
        [x.glareRatingMin,x.glareRatingMax].some(v=>v!==undefined&&Number.isFinite(v))))errors.push(`beat ${b.id}: illuminance needs at/lux or element/targetCrew/glareRating bounds`);
      if(x.kind==="state"&&!(typeof x.path==="string"&&x.path&&Object.hasOwn(x,"equals"))&&
        !(typeof x.element==="string"&&(Object.hasOwn(x,"is")||typeof x.powered==="boolean"))&&
        !(typeof x.element==="string"&&Number.isFinite(x.cutVolumeM3Min)&&x.cutVolumeM3Min>=0))
        errors.push(`beat ${b.id}: state needs path/equals, element with is/powered, or element with a non-negative cutVolumeM3Min`);
    }
    if(!["certified","sampled","game rule","pending"].includes(b?.basis))errors.push(`beat ${String(b?.id??"<missing>")}: invalid basis`);
    if(Array.isArray(b?.window)&&b.window.length===2&&b.window.every((n:number)=>Number.isInteger(n))&&b.window[0]>=0&&b.window[0]<b.window[1])beatEnds.set(b.id,b.window[1]);
    else if(b?.trigger?.after&&beatEnds.has(b.trigger.after))beatEnds.set(b.id,beatEnds.get(b.trigger.after)!+600);
    else errors.push(`beat ${String(b?.id??"<missing>")}: needs a non-empty window [from,to] or a trigger after a prior beat`);
  }
  const laneIds=worksMapMatch?ALL_WORKS_LANE_IDS:new Set(Object.keys(CROSSDOCK_LANES));
  for(const i of intents){
    const who=String(i?.crew??"<missing>");
    if(!validCrewIds.has(who))errors.push(`intent crew ${who} is absent from roster`);
    if(!GOALS.includes(i?.goal))errors.push(`intent ${who}: unsupported goal ${String(i?.goal??"<missing>")}`);
    if(!targetShape(i?.target))errors.push(`intent ${who}: target must be exactly one point, element id, or crew id`);
    if(i?.target?.crew&&!validCrewIds.has(i.target.crew))errors.push(`intent ${who}: target crew ${i.target.crew} is absent from roster`);
    if(i?.goal==="use"&&typeof i?.target?.element!=="string")errors.push(`intent ${who}: use needs an element target`);
    if(i?.param!==undefined&&(!["use","hold"].includes(i?.goal)||typeof i.param!=="string"||!useParams.has(i.param)))errors.push(`intent ${who}: param is only supported on use/hold and must be one of ${[...useParams].join(", ")}`);
    if(!isObject(i?.start)||normalizedStart(i,beatEnds)===null)errors.push(`intent ${who}: start must be a non-negative tick or after an existing beat`);
    if(i?.via!==undefined&&(!Array.isArray(i.via)||i.via.some((id:any)=>typeof id!=="string"||!laneIds.has(id)))){
      const invalid=Array.isArray(i?.via)?i.via.filter((id:any)=>typeof id!=="string"||!laneIds.has(id)):[];
      errors.push(`intent ${who}: unknown lane id(s) ${invalid.length?invalid.join(", "):"via must be an array of lane ids"}`);
    }
    if(worksMapMatch&&i?.via?.some((id:string)=>WORKS_LANE_ALIASES[id]))warnings.push(`intent ${who}: legacy compact lane names were resolved to the W2B road graph`);
  }
  for(const i of intents)if(i?.start?.after&&!beatIds.has(i.start.after))errors.push(`intent ${String(i.crew)}: start references missing beat ${i.start.after}`);
  for(const b of beats)if(b?.trigger?.after&&!beatIds.has(b.trigger.after))errors.push(`beat ${String(b.id)}: trigger references missing beat ${b.trigger.after}`);
  const result:Diagnostic={label,valid:errors.length===0,errors,warnings,crews:crews.length,intents:intents.length,beats:beats.map((b:any)=>({id:b?.id??"<missing>",basis:b?.basis??"<missing>",status:b?.basis==="pending"?"pending":"pending · requires checks"}))};
  return {script,result};
}

function resultMargin(check:any):number {
  if(!Array.isArray(check?.clearance)||!check.clearance.length)return Infinity;
  return Math.min(...check.clearance.map((c:any)=>c.lower));
}
function sweptCheck(vehicle:Vehicle,start:{x:number;y:number;headingDeg:number},length:number,obstacles:readonly PathObstacle[]):any{
  return checkSweptPath({vehicle,start,segments:[{kind:"straight",length:length===0?1:length}],obstacles});
}
function checkClear(vehicle:Vehicle,start:{x:number;y:number;headingDeg:number},length:number,obstacles:readonly PathObstacle[]):{clear:boolean;state:string;marginMm:number;first?:any}{
  const result=sweptCheck(vehicle,start,length,obstacles),margin=resultMargin(result);
  return {clear:result.state==="clear"&&margin>=60,state:result.state,marginMm:Number.isFinite(margin)?Number(margin.toFixed(2)):margin,...(result.firstContact?{first:result.firstContact}:result.touchPossible?.[0]?{first:result.touchPossible[0]}:{})};
}
function mapObstacles(game:Awaited<ReturnType<typeof newMatch>>):PathObstacle[]{
  const base=obstaclesFromModel(game.m.model);
  const probe=game.m.crews[0]!;
  const moving=game.mechanics.flatMap((m:any)=>m.obstaclesFor?.(game.m,probe)??[]);
  return [...base,...moving];
}
function vehicleAtLevel(vehicle:Vehicle,level:string):Vehicle {
  const z=LEVEL_ELEVATION[level]??0;
  return z?{...vehicle,layers:vehicle.layers.map(l=>({...l,z:[l.z[0]+z,l.z[1]+z] as const}))}:vehicle;
}
function laneGeometry(lane:Lane,vehicles:readonly {id:string;vehicle:Vehicle}[],obstacles:readonly PathObstacle[]):any{
  const [a,b]=lane.points;
  if(a.level!==b.level)return {id:lane.id,clear:false,reason:"lane crosses levels without a modeled connector",minimumMarginMm:null};
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),heading=Math.atan2(dy,dx)*180/Math.PI;
  const widths=vehicles.flatMap(({vehicle})=>vehicle.layers.map(l=>l.y[1]-l.y[0]));
  const maxWidthMm=Math.max(...widths),widthMarginMm=lane.widthMm-maxWidthMm-120;
  const checks=vehicles.map(({id,vehicle})=>{
    const answer=checkClear(vehicleAtLevel(vehicle,a.level),{x:a.x,y:a.y,headingDeg:heading},length,obstacles);
    return {machine:id,...answer};
  });
  const minMargin=Math.min(...checks.map(c=>c.marginMm));
  const clear=widthMarginMm>=0&&checks.every(c=>c.clear);
  return {id:lane.id,widthMm:lane.widthMm,widestMachineMm:maxWidthMm,requiredWidthMm:maxWidthMm+120,widthMarginMm,minimumGeometryMarginMm:Number.isFinite(minMargin)?Number(minMargin.toFixed(2)):minMargin,clear,checks};
}
function resolveTargetPoint(target:any,game:Awaited<ReturnType<typeof newMatch>>):RowPoint|null{
  const p=rowPoint(target);if(p)return p;
  if(target?.crew){const c=game.m.crews.find(x=>x.id===target.crew);return c?{x:c.pose.x,y:c.pose.y,level:c.pose.level}:null}
  if(target?.element){
    const el=game.m.model.elements[target.element] as any;
    if(!el)return WORKS_TOY_POINTS.get(target.element)??null;
    if(Number.isFinite(el.position?.x)&&Number.isFinite(el.position?.y))return {x:el.position.x,y:el.position.y,level:el.levelId??"yard"};
    if(Number.isFinite(el.start?.x)&&Number.isFinite(el.start?.y))return {x:el.start.x,y:el.start.y,level:el.levelId??"yard"};
  }
  return null;
}
function worksLevel(level:string):string{
  if(level==="gallery"||level==="works-gallery")return "works-gallery";
  if(level==="mezzanine"||level==="shed-mezz")return "works-shed-mezz";
  return "works-yard";
}
function shiftWorksPoint(point:RowPoint):RowPoint{
  const shifted=translateCompactWorksPoint(point);
  return {x:shifted.x,y:shifted.y,level:worksLevel(point.level),...(point.z===undefined?{}:{z:point.z})};
}
function translatedWorksScript(script:RowMatch):RowMatch{
  const shift=(point:any)=>rowPoint(point)?shiftWorksPoint(point):point;
  // Keep the compact source level until crewStates resolves it to the Works
  // model level; LEVEL_ELEVATION is keyed by the source script level names.
  const crews=script.crews.map(c=>({...c,spawn:{...c.spawn,...shiftWorksPoint(c.spawn),level:c.spawn.level}}));
  const intents=script.intents.map(i=>({...i,target:shift(i.target)}));
  const beats=script.beats.map(b=>{
    const expect={...b.expect};
    if(expect.target)expect.target=shift(expect.target);
    if(expect.at)expect.at=shift(expect.at);
    if(expect.start&&Number.isFinite(expect.start.x)&&Number.isFinite(expect.start.y)){
      const p=shiftWorksPoint({...expect.start,level:expect.start.level??"yard"});expect.start={...expect.start,x:p.x,y:p.y,level:p.level};
    }
    return {...b,expect};
  });
  return {...script,crews,intents,beats};
}
const WORKS_TOY_POINTS=new Map<string,RowPoint>(worksMap.districts.flatMap(d=>d.toys.map(t=>[
  t.id,{x:t.posM[0]*1000,y:t.posM[1]*1000,level:"works-yard"}
] as const)));
function workActionId(element:string):string{
  return ({"toy-mixer-chute":"works-mixer","toy-forge-gantry":"works-bay","toy-road-train":"works-train","toy-lift-bridge":"d10-bridge-leaf"} as Record<string,string>)[element]??element;
}
function worksLaneSequence(via:readonly string[]):string[]{return via.flatMap(id=>WORKS_LANE_ALIASES[id]??[id])}
function laneMidpoint(id:string):RowPoint{
  const lane=worksMap.lanes.find(l=>l.id===id);if(!lane)throw new Error("Unknown W2B lane "+id);
  const points=lane.polylineM,legs=points.slice(1).map((b,i)=>({a:points[i]!,b,length:Math.hypot(b[0]!-points[i]![0]!,b[1]!-points[i]![1]!)}));
  const total=legs.reduce((sum,leg)=>sum+leg.length,0);let left=total/2;
  for(const leg of legs){if(left<=leg.length){const t=leg.length?left/leg.length:0;return {x:(leg.a[0]!+(leg.b[0]!-leg.a[0]!)*t)*1000,y:(leg.a[1]!+(leg.b[1]!-leg.a[1]!)*t)*1000,level:"works-yard"};}left-=leg.length;}
  const last=points.at(-1)!;return {x:last[0]!*1000,y:last[1]!*1000,level:"works-yard"};
}
function distanceToWorksLane(p:RowPoint,id:string):number{
  const lane=worksMap.lanes.find(l=>l.id===id);if(!lane)return Infinity;
  let nearest=Infinity;
  for(let i=1;i<lane.polylineM.length;i++){
    const a={x:lane.polylineM[i-1]![0]!*1000,y:lane.polylineM[i-1]![1]!*1000,level:"works-yard"},
      b={x:lane.polylineM[i]![0]!*1000,y:lane.polylineM[i]![1]!*1000,level:"works-yard"};
    nearest=Math.min(nearest,pointToSegmentDistance(p,a,b));
  }
  return nearest;
}
function workIntentTarget(intent:RowIntent,target:RowPoint):RowPoint{
  if(!intent.via?.length)return target;
  const id=worksLaneSequence(intent.via)[0];
  if(id&&distanceToWorksLane(target,id)<=worksMap.lanes.find(l=>l.id===id)!.widthM*500)return target;
  return laneMidpoint(id!);
}
type WorksSpawnCandidate={lane:string;segment:number;x:number;y:number;headingDeg:number;distanceMm:number;headingDeltaDeg:number;laneWidthMm:number};
function insideWorksDistrict(point:{x:number;y:number},districtId:string):boolean{
  const district=worksMap.districts.find(d=>d.zoneId===districtId);if(!district)return false;
  return point.x>=district.boundsM.x[0]-1e-6&&point.x<=district.boundsM.x[1]+1e-6&&
    point.y>=district.boundsM.y[0]-1e-6&&point.y<=district.boundsM.y[1]+1e-6;
}
function worksSpawnCandidates(crew:any,districtId:string,origin:{x:number;y:number;h:number}):WorksSpawnCandidate[]{
  const widest=Math.max(...crew.def.layers.map((l:any)=>l.y[1]-l.y[0]));
  const candidates:WorksSpawnCandidate[]=[],seen=new Set<string>();
  for(const lane of worksMap.lanes){
    if(!lane.combatAllowed||lane.widthM*1000<widest+120)continue;
    for(let segment=1;segment<lane.polylineM.length;segment++){
      const a=lane.polylineM[segment-1]!,b=lane.polylineM[segment]!;
      const dx=(b[0]!-a[0]!)*1000,dy=(b[1]!-a[1]!)*1000,length=Math.hypot(dx,dy);
      if(length<1)continue;
      const ox=origin.x-a[0]!*1000,oy=origin.y-a[1]!*1000;
      const projected=Math.max(0,Math.min(1,(ox*dx+oy*dy)/(length*length)));
      const steps=Math.max(1,Math.ceil(length/1000)),fractions=new Set<number>([projected]);
      for(let i=0;i<=steps;i++)fractions.add(i/steps);
      const heading=Math.atan2(dy,dx)*180/Math.PI;
      for(const t of fractions){
        const x=Math.round(a[0]!*1000+dx*t),y=Math.round(a[1]!*1000+dy*t);
        if(!insideWorksDistrict({x:x/1000,y:y/1000},districtId))continue;
        const positionKey=`${lane.id}:${segment}:${x}:${y}`;if(seen.has(positionKey))continue;seen.add(positionKey);
        const distanceMm=Math.hypot(x-origin.x,y-origin.y);
        for(const headingDeg of [wrapDegrees(heading),wrapDegrees(heading+180)])
          candidates.push({lane:lane.id,segment,x,y,headingDeg,distanceMm,headingDeltaDeg:Math.abs(wrapDegrees(headingDeg-origin.h)),laneWidthMm:lane.widthM*1000});
      }
    }
  }
  candidates.sort((a,b)=>a.distanceMm-b.distanceMm||a.headingDeltaDeg-b.headingDeltaDeg||
    a.lane.localeCompare(b.lane)||a.segment-b.segment||a.x-b.x||a.y-b.y||a.headingDeg-b.headingDeg);
  return candidates;
}
async function diagnosticWorksPlacement(script:RowMatch,runnable:RowMatch,game:Awaited<ReturnType<typeof newMatch>>,
  blockedSpawns:readonly any[],options:{map:"works";mode:any;customGrid:true;scriptId:string},warmupError:string):Promise<any>{
  const placements:any[]=[],unplaced:any[]=[],adjustedCrews=crewStates(runnable,true),adjustedById=new Map(adjustedCrews.map(c=>[c.id,c]));
  const liveById=new Map(game.m.crews.map(c=>[c.id,c])),originalPoses=new Map(game.m.crews.map(c=>[c.id,{...c.pose}]));
  try{
    for(const failed of [...blockedSpawns].sort((a,b)=>String(a.crew).localeCompare(String(b.crew)))){
      const live=liveById.get(String(failed.crew)),adjusted=adjustedById.get(String(failed.crew));
      const source=script.crews.find(c=>c.id===String(failed.crew));
      if(!live||!adjusted||!source){unplaced.push({crew:failed.crew,reason:"crew or source spawn is unavailable"});continue}
      if(source.spawn.level!=="yard"){
        unplaced.push({crew:source.id,reason:`no Works ground-lane fallback for source level ${source.spawn.level}`});continue;
      }
      let district:string;
      try{district=translateCompactWorksPoint(source.spawn).district}
      catch(e){unplaced.push({crew:source.id,reason:`source spawn has no mapped district: ${prettyError(e)}`});continue}
      const candidates=worksSpawnCandidates(live,district,{x:live.pose.x,y:live.pose.y,h:live.pose.h});
      const saved={...live.pose};let examined=0,chosen:WorksSpawnCandidate|undefined,clearance=0;
      for(const candidate of candidates){
        examined++;
        live.pose={...live.pose,x:candidate.x,y:candidate.y,z:0,h:candidate.headingDeg,level:"works-yard"};
        const check=checkClear(posedVehicle(live),{x:live.pose.x,y:live.pose.y,headingDeg:live.pose.h},1,game.obstaclesFor(live));
        if(check.clear){chosen=candidate;clearance=check.marginMm;break}
        live.pose=saved;
      }
      if(!chosen){live.pose=saved;unplaced.push({crew:source.id,district,candidates:candidates.length,examined,reason:"no same-district ground-lane point passed the Works swept warmup check"});continue}
      adjusted.pose={...live.pose};
      placements.push({crew:source.id,district,lane:chosen.lane,segment:chosen.segment,
        source:{x:saved.x,y:saved.y,headingDeg:saved.h,level:saved.level},
        alternate:{x:chosen.x,y:chosen.y,headingDeg:chosen.headingDeg,level:"works-yard"},
        offsetMm:Number(chosen.distanceMm.toFixed(2)),headingChangeDeg:Number(chosen.headingDeltaDeg.toFixed(2)),
        laneWidthMm:chosen.laneWidthMm,clearanceMm:Number(clearance.toFixed(2)),candidatesExamined:examined});
    }
    if(unplaced.length)return {attempted:true,basis:"game-rule",label:"alternate placement diagnostic · no credit",status:"no-valid-placement",
      originalSpawnRejection:warmupError,placements,unplaced,simulation:{ticks:0,started:false,warmupError:"No complete alternate Works starting grid passed the authored lane and swept checks."},
      beats:script.beats.map(b=>({id:b.id,basis:b.basis,status:"pending",reason:"original spawn rejected; no diagnostic placement was available, so this beat receives no credit"}))};
    const adjustedGame=await newMatch(script.seed,adjustedCrews,undefined,undefined,options);
    try{
      const alternateRun=await simulate(runnable,adjustedGame);
      const alternateRoutes=alternateRun.warmupError?[]:routeReports(runnable,adjustedGame,alternateRun);
      const reason="alternate starting placement changes the authored crew spawn; diagnostic only and not eligible for beat credit";
      return {attempted:true,basis:"game-rule",label:"alternate placement diagnostic · no credit",
        status:alternateRun.warmupError?"warmup-failed":"simulated-no-credit",originalSpawnRejection:warmupError,placements,
        simulation:{ticks:alternateRun.ticks,started:!alternateRun.warmupError,...(alternateRun.warmupError?{warmupError:alternateRun.warmupError}:{})},
        routes:alternateRoutes,beats:script.beats.map(b=>({id:b.id,basis:b.basis,status:"pending",reason}))};
    }finally{adjustedGame.close()}
  }catch(e){
    return {attempted:true,basis:"game-rule",label:"alternate placement diagnostic · no credit",status:"error",originalSpawnRejection:warmupError,
      placements,unplaced:[...unplaced,{reason:prettyError(e)}],simulation:{ticks:0,started:false,warmupError:prettyError(e)},
      beats:script.beats.map(b=>({id:b.id,basis:b.basis,status:"pending",reason:"original spawn rejected; alternate diagnostic did not complete, so this beat receives no credit"}))};
  }finally{for(const [id,pose]of originalPoses){const c=liveById.get(id);if(c)c.pose=pose}}
}
type CrossdockSpawnCandidate={lane:string;segment:number;x:number;y:number;level:string;headingDeg:number;distanceMm:number;headingDeltaDeg:number;laneWidthMm:number};
function crossdockSpawnCandidates(crew:any,level:string,origin:{x:number;y:number;h:number}):CrossdockSpawnCandidate[]{
  const widest=Math.max(...crew.def.layers.map((l:any)=>l.y[1]-l.y[0]));
  const candidates:CrossdockSpawnCandidate[]=[];
  for(const lane of Object.values(CROSSDOCK_LANES)){
    if(lane.widthMm<widest+120)continue;
    const [a,b]=lane.points;if(a.level!==level||b.level!==level)continue;
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);if(length<1)continue;
    const projected=Math.max(0,Math.min(1,((origin.x-a.x)*dx+(origin.y-a.y)*dy)/(length*length)));
    const steps=Math.max(1,Math.ceil(length/1000)),fractions=new Set<number>([projected]);
    for(let i=0;i<=steps;i++)fractions.add(i/steps);
    const heading=Math.atan2(dy,dx)*180/Math.PI;
    for(const t of fractions){
      const x=Math.round(a.x+dx*t),y=Math.round(a.y+dy*t),distanceMm=Math.hypot(x-origin.x,y-origin.y);
      for(const headingDeg of [wrapDegrees(heading),wrapDegrees(heading+180)])
        candidates.push({lane:lane.id,segment:1,x,y,level,headingDeg,distanceMm,
          headingDeltaDeg:Math.abs(wrapDegrees(headingDeg-origin.h)),laneWidthMm:lane.widthMm});
    }
  }
  return candidates.sort((a,b)=>a.distanceMm-b.distanceMm||a.headingDeltaDeg-b.headingDeltaDeg||a.lane.localeCompare(b.lane)||a.x-b.x||a.y-b.y||a.headingDeg-b.headingDeg);
}
async function diagnosticCrossdockPlacement(script:RowMatch,runnable:RowMatch,game:Awaited<ReturnType<typeof newMatch>>,
  blockedSpawns:readonly any[],warmupError:string):Promise<any>{
  const placements:any[]=[],unplaced:any[]=[],adjustedCrews=crewStates(runnable,false),adjustedById=new Map(adjustedCrews.map(c=>[c.id,c]));
  const liveById=new Map(game.m.crews.map(c=>[c.id,c])),originalPoses=new Map(game.m.crews.map(c=>[c.id,{...c.pose}]));
  try{
    for(const failed of [...blockedSpawns].sort((a,b)=>String(a.crew).localeCompare(String(b.crew)))){
      const live=liveById.get(String(failed.crew)),adjusted=adjustedById.get(String(failed.crew));
      const source=script.crews.find(c=>c.id===String(failed.crew));
      if(!live||!adjusted||!source){unplaced.push({crew:failed.crew,reason:"crew or source spawn is unavailable"});continue}
      const candidates=crossdockSpawnCandidates(live,String(source.spawn.level),{x:live.pose.x,y:live.pose.y,h:live.pose.h});
      const saved={...live.pose};let examined=0,chosen:CrossdockSpawnCandidate|undefined,clearance=0;
      for(const candidate of candidates){
        examined++;
        live.pose={...live.pose,x:candidate.x,y:candidate.y,z:LEVEL_ELEVATION[candidate.level]??0,h:candidate.headingDeg,level:candidate.level};
        const check=checkClear(posedVehicle(live),{x:live.pose.x,y:live.pose.y,headingDeg:live.pose.h},1,game.obstaclesFor(live));
        if(check.clear){chosen=candidate;clearance=check.marginMm;break}
        live.pose=saved;
      }
      if(!chosen){live.pose=saved;unplaced.push({crew:source.id,candidates:candidates.length,examined,reason:"no nearest same-level Crossdock lane point passed the swept warmup check"});continue}
      adjusted.pose={...live.pose};
      placements.push({crew:source.id,lane:chosen.lane,segment:chosen.segment,
        source:{x:saved.x,y:saved.y,headingDeg:saved.h,level:saved.level},
        alternate:{x:chosen.x,y:chosen.y,headingDeg:chosen.headingDeg,level:chosen.level},
        offsetMm:Number(chosen.distanceMm.toFixed(2)),headingChangeDeg:Number(chosen.headingDeltaDeg.toFixed(2)),
        laneWidthMm:chosen.laneWidthMm,clearanceMm:Number(clearance.toFixed(2)),candidatesExamined:examined});
    }
    if(unplaced.length)return {attempted:true,basis:"game-rule",label:"nearest legal lane diagnostic · no credit",status:"no-valid-placement",
      originalSpawnRejection:warmupError,placements,unplaced,simulation:{ticks:0,started:false,warmupError:"No complete alternate Crossdock starting grid passed the authored lane and swept checks."},
      beats:script.beats.map(b=>({id:b.id,basis:b.basis,status:"pending",reason:"original spawn rejected; no diagnostic placement was available, so this beat receives no credit"}))};
    const adjustedGame=await newMatch(script.seed,adjustedCrews);
    try{
      const alternateRun=await simulate(runnable,adjustedGame);
      const alternateRoutes=alternateRun.warmupError?[]:routeReports(runnable,adjustedGame,alternateRun);
      const reason="alternate starting placement changes the authored crew spawn; diagnostic only and not eligible for beat credit";
      return {attempted:true,basis:"game-rule",label:"nearest legal lane diagnostic · no credit",
        status:alternateRun.warmupError?"warmup-failed":"simulated-no-credit",originalSpawnRejection:warmupError,placements,
        simulation:{ticks:alternateRun.ticks,started:!alternateRun.warmupError,...(alternateRun.warmupError?{warmupError:alternateRun.warmupError}:{})},
        routes:alternateRoutes,beats:script.beats.map(b=>({id:b.id,basis:b.basis,status:"pending",reason}))};
    }finally{adjustedGame.close()}
  }catch(e){
    return {attempted:true,basis:"game-rule",label:"nearest legal lane diagnostic · no credit",status:"error",originalSpawnRejection:warmupError,
      placements,unplaced:[...unplaced,{reason:prettyError(e)}],simulation:{ticks:0,started:false,warmupError:prettyError(e)},
      beats:script.beats.map(b=>({id:b.id,basis:b.basis,status:"pending",reason:"original spawn rejected; nearest-lane diagnostic did not complete, so this beat receives no credit"}))};
  }finally{for(const [id,pose]of originalPoses){const c=liveById.get(id);if(c)c.pose=pose}}
}
function directRoute(c:any,start:{x:number;y:number;level:string;headingDeg:number},target:RowPoint,obstacles:readonly PathObstacle[]):any{
  if(target.level!==start.level)return {reachable:false,reason:`level transition ${start.level} → ${target.level} is not a vehicle route`};
  const dx=target.x-start.x,dy=target.y-start.y,distance=Math.hypot(dx,dy);
  const desired=distance<1?start.headingDeg:Math.atan2(dy,dx)*180/Math.PI;
  const error=wrapDegrees(desired-start.headingDeg),reverse=Math.abs(Math.abs(error)-180)<=1;
  if(distance>1&&Math.abs(error)>1&&!reverse)return {reachable:false,reason:`direct planner edge needs a turn (${error.toFixed(1)}°); no routed turn exists`};
  const len=distance<1?1:reverse?-distance:distance;
  const vehicleCrew={...c,pose:{...c.pose,x:start.x,y:start.y,z:LEVEL_ELEVATION[start.level]??0,level:start.level,h:start.headingDeg}};
  const check=checkClear(posedVehicle(vehicleCrew),{x:start.x,y:start.y,headingDeg:start.headingDeg},len,obstacles);
  return {reachable:check.clear,...check,distanceMm:Number(distance.toFixed(2)),direction:reverse?"reverse":"forward"};
}
function samePoint(a:RowPoint,b:RowPoint,tolerance=1):boolean{
  return a.level===b.level&&Math.hypot(a.x-b.x,a.y-b.y)<=tolerance;
}
function laneSequenceConnects(start:RowPoint,target:RowPoint,lanes:readonly Lane[]):boolean{
  for(const reverse of [false,true]){
    const first=reverse?lanes[0]!.points[1]:lanes[0]!.points[0];
    const firstEnd=reverse?lanes[0]!.points[0]:lanes[0]!.points[1];
    if(!samePoint(start,first,100))continue;
    let current=firstEnd,ok=true;
    for(const lane of lanes.slice(1)){
      if(samePoint(current,lane!.points[0],100)){current=lane!.points[1];continue}
      if(samePoint(current,lane!.points[1],100)){current=lane!.points[0];continue}
      ok=false;break;
    }
    if(ok&&samePoint(target,current,100))return true;
  }
  return false;
}
function routeReports(script:RowMatch,game:Awaited<ReturnType<typeof newMatch>>,run:any):any[]{
  if(game.m.state.options?.map==="works")return worksRouteReports(script,game,run);
  const out:any[]=[],beats=new Map(script.beats.map(b=>[b.id,b]));
  for(const intent of script.intents){
    const via=intent.via??[];
    if(!via.length)continue;
    const c=game.m.crews.find(x=>x.id===intent.crew)!;
    const startTick=resolvedIntentStart(intent,beats);
    const startSample=(run.history.get(intent.crew)??[]).find((s:Sample)=>s.tick>=startTick);
    const spawn=script.crews.find(row=>row.id===intent.crew)!.spawn;
    const start={x:startSample?.pose.x??spawn.x,y:startSample?.pose.y??spawn.y,level:startSample?.pose.level??spawn.level,headingDeg:startSample?.pose.h??spawn.headingDeg};
    let target=resolveTargetPoint(intent.target,game);
    if(intent.target&&"crew" in intent.target){
      const targetSample=(run.history.get(intent.target.crew)??[]).find((s:Sample)=>s.tick>=startTick);
      if(targetSample)target={x:targetSample.pose.x,y:targetSample.pose.y,level:targetSample.pose.level};
    }
    if(!target){out.push({crew:intent.crew,via,reachable:false,reason:"target does not resolve to a point in this model"});continue}
    const lanes=via.map(id=>CROSSDOCK_LANES[id]);
    const missing=via.filter((id,i)=>!lanes[i]);
    if(missing.length){out.push({crew:intent.crew,via,reachable:false,reason:`unknown lane(s): ${missing.join(", ")}`});continue}
    if(lanes.some(l=>l!.points[0].level!==l!.points[1].level)||lanes.some(l=>l!.points[0].level!==start.level||l!.points[0].level!==target!.level)){
      out.push({crew:intent.crew,target,via,reachable:false,reason:"via lanes must stay on the start and target level"});continue;
    }
    const maxWidthMm=Math.max(...posedVehicle(c).layers.map(l=>l.y[1]-l.y[0]));
    const lateralTolerance= Math.max(0,(Math.min(...lanes.map(l=>l!.widthMm))-maxWidthMm-120)/2);
    if(pointToSegmentDistance(start,lanes[0]!.points[0],lanes[0]!.points[1])>lateralTolerance||
       pointToSegmentDistance(target,lanes.at(-1)!.points[0],lanes.at(-1)!.points[1])>lateralTolerance){
      out.push({crew:intent.crew,target,via,reachable:false,reason:`start/target must lie within ${lateralTolerance.toFixed(0)} mm of the checked lane centre-line`});continue;
    }
    if(!laneSequenceConnects(start,target,lanes)){out.push({crew:intent.crew,target,via,reachable:false,reason:"via lane sequence is not a connected route from start to target"});continue}
    const bearing=(a:RowPoint,b:RowPoint)=>Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
    const headings=lanes.map(l=>bearing(l!.points[0],l!.points[1]));
    const aligned=headings.every(h=>Math.abs(wrapDegrees(h-headings[0]!))<=1||Math.abs(Math.abs(wrapDegrees(h-headings[0]!))-180)<=1);
    if(!aligned){out.push({crew:intent.crew,target,via,reachable:false,reason:"lane turns have no modeled swept turn path"});continue}
    const answer=directRoute(c,start,target,game.obstaclesFor(c));
    out.push({crew:intent.crew,target,via,checkedLanes:lanes.map(l=>l!.id),...answer});
  }
  return out;
}

function worksRouteReports(script:RowMatch,game:Awaited<ReturnType<typeof newMatch>>,run:any):any[]{
  const out:any[]=[],beats=new Map(script.beats.map(b=>[b.id,b]));
  for(const intent of script.intents){
    const crew=game.m.crews.find(c=>c.id===intent.crew)!;
    const startTick=resolvedIntentStart(intent,beats),track=run.history.get(intent.crew)??[];
    const startSample=track.find((s:Sample)=>s.tick>=startTick);
    const spawn=script.crews.find(c=>c.id===intent.crew)!.spawn;
    const start={x:startSample?.pose.x??spawn.x,y:startSample?.pose.y??spawn.y,level:startSample?.pose.level??spawn.level,z:startSample?.pose.z??spawn.z??0};
    const nextStart=Math.min(...script.intents.filter(other=>other.crew===intent.crew&&resolvedIntentStart(other,beats)>startTick).map(other=>resolvedIntentStart(other,beats)),run.ticks);
    const target=resolveTargetPoint(intent.target,game);
    if(!target){out.push({crew:intent.crew,goal:intent.goal,via:intent.via??[],reachable:false,reason:"target does not resolve in the Works model"});continue}
    const route=planWorksRoute(start,target,crew.def,start,game.obstaclesFor(crew));
    const lanes=worksLaneSequence(intent.via??[]),samples=track.filter((s:Sample)=>s.tick>=startTick&&s.tick<nextStart);
    const via=lanes.map(id=>{
      const source=worksMap.lanes.find(l=>l.id===id)!;
      const tolerance=Math.max(1000,source.widthM*500);
      const sample=samples.find((s:Sample)=>distanceToWorksLane(s.pose,id)<=tolerance);
      return {id,observed:!!sample,...(sample?{tick:sample.tick,distanceMm:Number(distanceToWorksLane(sample.pose,id).toFixed(1))}:{})};
    });
    const missed=via.filter(v=>!v.observed).map(v=>v.id);
    const reachable=route.reachable&&missed.length===0;
    out.push({crew:intent.crew,goal:intent.goal,target,requestedVia:intent.via??[],via,checkedLanes:route.lanes,
      distanceMm:route.distanceMm,reachable,...(reachable?{}:{reason:!route.reachable?route.reason:`script did not traverse requested W2B lane(s): ${missed.join(", ")}`})});
  }
  return out;
}

function resolvedIntentStart(i:RowIntent,beats:Map<string,RowBeat>):number{
  if(i.start.tick!==undefined)return i.start.tick;
  const b=beats.get(i.start.after!);
  return b?.window?.[1]??0;
}
function activeIntent(script:RowMatch,crew:string,tick:number):RowIntent|undefined{
  const beats=new Map(script.beats.map(b=>[b.id,b]));
  return script.intents.filter(i=>i.crew===crew&&resolvedIntentStart(i,beats)<=tick).sort((a,b)=>resolvedIntentStart(a,beats)-resolvedIntentStart(b,beats)).at(-1);
}
function inputToward(c:any,target:RowPoint,goal:string,aim:RowPoint=target):any{
  const dx=aim.x-c.pose.x,dy=aim.y-c.pose.y,d=Math.hypot(dx,dy);
  if(goal==="hold"&&d<=250&&target.level===c.pose.level)return idle;
  const desired=Math.atan2(dy,dx)*180/Math.PI,error=wrapDegrees(desired-c.pose.h);
  if(Math.abs(error)>4)return {throttle:Math.abs(error)>40?0.06:0.12,steer:Math.max(-0.55,Math.min(0.55,error/45)),buttons:0};
  return {throttle:d<300?0:0.1,steer:0,buttons:0};
}
function actionForParam(param:RowIntent["param"]):any{
  if(param==="open")return {open:true};
  if(param==="close")return {open:false};
  if(param==="on")return {power:true};
  if(param==="off")return {power:false};
  if(param==="raise")return {raise:true};
  if(param==="lower")return {raise:false};
  if(param==="crank")return {crank:true};
  return {};
}
type Sample={tick:number;pose:{x:number;y:number;z:number;h:number;level:string};v:number;scores:number[];verdictObstacles?:Record<string,PathObstacle[]>};
type ScoreSample={tick:number;scores:number[]};
function namedObstacles(obstacles:readonly PathObstacle[],against:string):PathObstacle[]{
  return obstacles.filter((o:any)=>o.id===against||o.id.startsWith(against+"#")||o.id.includes(against));
}
async function simulate(script:RowMatch,game:Awaited<ReturnType<typeof newMatch>>):Promise<{history:Map<string,Sample[]>;scoreHistory:ScoreSample[];events:any[];ticks:number;warmupError?:string}>{
  const history=new Map(script.crews.map(c=>[c.id,[] as Sample[]]));
  const scoreHistory:ScoreSample[]=[];
  const beatMap=new Map(script.beats.map(b=>[b.id,b]));
  const lastBeatTick=Math.max(0,...script.beats.flatMap(b=>b.window?[b.window[1]]:[0]));
  const ticks=Math.min(script.durationTicks??Math.max(1,lastBeatTick),Math.max(1,lastBeatTick||script.durationTicks||1800));
  try{game.warmup()}catch(e){return {history,scoreHistory,events:[],ticks:0,warmupError:prettyError(e)}}
  const saveSamples=(tick:number)=>{
    scoreHistory.push({tick,scores:[...game.m.scores]});
    for(const c of game.m.crews){
      const verdictObstacles:Record<string,PathObstacle[]>={};
      const activeVerdicts=script.beats.filter(b=>b.expect?.kind==="verdict"&&b.expect.crew===c.id&&
        (beatWindow(b,beatMap)?.some((n,i)=>i===0?tick>=n-1:tick<=n)??false));
      if(activeVerdicts.length){
        const obstacleSet=game.obstaclesFor(c);
        for(const b of activeVerdicts)verdictObstacles[b.id]=namedObstacles(obstacleSet,b.expect.against);
      }
      history.get(c.id)!.push({tick,pose:{x:c.pose.x,y:c.pose.y,z:c.pose.z,h:c.pose.h,level:c.pose.level},v:c.v,scores:[...game.m.scores],
        ...(Object.keys(verdictObstacles).length?{verdictObstacles}:{})});
    }
  };
  saveSamples(0);
  const usedOnce=new Set<string>();
  const works=game.m.state.options?.map==="works";
  const laneProgress=new Map<string,{intent:string;index:number}>();
  const routeCache=new Map<string,{intent:string;target:RowPoint;route:ReturnType<typeof planWorksRoute>;plannedAt:number}>();
  for(let tick=0;tick<ticks;tick++){
    const inputs:Record<string,any>={};
    for(const c of game.m.crews){
      const intent=activeIntent(script,c.id,tick);let target=intent?resolveTargetPoint(intent.target,game):null;
      if(works&&intent&&target&&(intent.goal==="deliver"||intent.goal==="home")&&c.carrying){
        const pad=game.m.modeState.config.beaconBoard?.pads?.[String(c.team)];if(pad)target={x:pad.x,y:pad.y,level:"works-yard"};
      }
      if(!intent||!target||!movingGoals.has(intent.goal)){inputs[c.id]=idle;continue}
      const intentKey=String(intent.start.tick??intent.start.after??"0")+"/"+intent.goal;
      let driveTarget=works?workIntentTarget(intent,target):target;
      if(works&&intent.via?.length){
        const lanes=worksLaneSequence(intent.via),current=laneProgress.get(c.id);
        let index=current?.intent===intentKey?current.index:0;
        while(index<lanes.length){
          const id=lanes[index]!;
          if(distanceToWorksLane(c.pose,id)>worksMap.lanes.find(l=>l.id===id)!.widthM*450||
             Math.hypot(c.pose.x-laneMidpoint(id).x,c.pose.y-laneMidpoint(id).y)>5_000)break;
          index++;
        }
        laneProgress.set(c.id,{intent:intentKey,index});
        if(index<lanes.length)driveTarget=laneMidpoint(lanes[index]!);
        else driveTarget=target;
      }
      let aim=driveTarget;
      if(works){
        let cached=routeCache.get(c.id);
        const changed=!cached||cached.intent!==intentKey||Math.hypot(cached.target.x-driveTarget.x,cached.target.y-driveTarget.y)>1000;
        const next=cached?worksWaypoint(cached.route,c.pose):driveTarget;
        const passed=!!cached&&Math.hypot(next.x-c.pose.x,next.y-c.pose.y)<1_500;
        if(changed||!cached||tick-cached.plannedAt>=30||passed){
          const route=planWorksRoute(c.pose,driveTarget,c.def,c.pose,game.obstaclesFor(c));
          cached={intent:intentKey,target:driveTarget,route,plannedAt:tick};routeCache.set(c.id,cached);
        }
        aim=cached.route.reachable?worksWaypoint(cached.route,c.pose):driveTarget;
      }
      const input={...inputToward(c,driveTarget,intent.goal,aim)};
      const isUse=intent.goal==="use"||(intent.goal==="hold"&&!!intent.param&&"element" in intent.target);
      if(isUse&&"element" in intent.target){
        const dist=driveTarget.level===c.pose.level?Math.hypot(driveTarget.x-c.pose.x,driveTarget.y-c.pose.y):Infinity;
        const key=c.id+"/"+resolvedIntentStart(intent,new Map(script.beats.map(b=>[b.id,b])));
        const repeat=intent.goal==="hold"&&intent.param!==undefined;
        if(dist<=(works?4500:9000)&&(repeat||!usedOnce.has(key))){
          input.buttons|=Button.Use;
          input.action={elementId:works?workActionId(intent.target.element):intent.target.element,...actionForParam(intent.param)};
          if(!repeat)usedOnce.add(key);
        }
      }
      inputs[c.id]=input;
    }
    await game.step(inputs);
    saveSamples(game.m.tick);
  }
  return {history,scoreHistory,events:game.m.log.filter(e=>e.call||e.command||e.shot),ticks};
}
function beatWindow(beat:RowBeat,beats:Map<string,RowBeat>):[number,number]|null{
  if(beat.window)return beat.window;
  if(beat.trigger?.after){const prev=beats.get(beat.trigger.after);if(prev?.window)return [prev.window[1],prev.window[1]+600]}
  return null;
}
function gradeBeat(beat:RowBeat,script:RowMatch,game:Awaited<ReturnType<typeof newMatch>>,run:any):any{
  if(beat.basis==="pending")return {id:beat.id,status:"pending",reason:"basis is pending"};
  if(run.warmupError)return {id:beat.id,status:"pending",reason:`match did not start: ${run.warmupError}`};
  const win=beatWindow(beat,new Map(script.beats.map(b=>[b.id,b])));
  if(!win)return {id:beat.id,status:"pending",reason:"beat trigger cannot be resolved to a tick window"};
  const [from,to]=win,x=beat.expect,track=run.history.get(x.crew)??[];
  if(x.kind==="reaches"){
    const target=rowPoint(x.target)!,radius=x.radiusMm??x.withinMm??250;
    const sample=track.find((s:Sample)=>s.tick>=from&&s.tick<=to&&s.pose.level===target.level&&Math.hypot(s.pose.x-target.x,s.pose.y-target.y)<=radius);
    return sample?{id:beat.id,status:"passed",observedTick:sample.tick,withinMm:Number(Math.hypot(sample.pose.x-target.x,sample.pose.y-target.y).toFixed(2))}:{id:beat.id,status:"failed",reason:`${x.crew} did not reach the target within ${radius} mm during ticks ${from}–${to}`};
  }
  if(x.kind==="holds"){
    const target=rowPoint(x.target)!,radius=x.radiusMm??250,speed=x.maxSpeedMmS??50;
    let runLength=0,first=0;
    for(const s of track){
      const ok=s.tick>=from&&s.tick<=to&&s.pose.level===target.level&&Math.hypot(s.pose.x-target.x,s.pose.y-target.y)<=radius&&Math.abs(s.v)<=speed;
      if(ok){if(runLength===0)first=s.tick;runLength++;if(runLength>=x.durationTicks)return {id:beat.id,status:"passed",fromTick:first,toTick:s.tick,durationTicks:runLength}}
      else runLength=0;
    }
    return {id:beat.id,status:"failed",reason:`${x.crew} did not hold within ${radius} mm for ${x.durationTicks} ticks during ${from}–${to}`};
  }
  if(x.kind==="score"){
    const s=(run.scoreHistory??[]).filter((s:ScoreSample)=>s.tick>=from&&s.tick<=to).at(-1);
    if(!s)return {id:beat.id,status:"pending",reason:"no score sample in the beat window"};
    const team=teamIndex(x.team)!;const score=s.scores[team],minimum=x.atLeast??x.min;
    const ok=x.equals!==undefined?score===x.equals:score>=minimum;
    return ok?{id:beat.id,status:"passed",observed:score,tick:s.tick}:{id:beat.id,status:"failed",reason:`team ${team===0?"amber":"teal"} score ${score} does not meet expectation`,observed:score};
  }
  if(x.kind==="event"){
    const text=x.text??x.textContains;
    const e=run.events.find((row:any)=>{
      const line=String(row.call?.text??row.command?.type??"");
      const detail=JSON.stringify(row.call?.detail??row.command??{});
      return row.tick>=from&&row.tick<=to&&(!x.crew||row.crew===x.crew)&&
        (!text||line.includes(text))&&(!x.element||line.includes(x.element)||detail.includes(x.element))&&
        (x.transmittanceMin===undefined||(row.shot?.transmission??-Infinity)>=x.transmittanceMin)&&
        (x.transmittanceMax===undefined||(row.shot?.transmission??Infinity)<=x.transmittanceMax);
    });
    return e?{id:beat.id,status:"passed",observedTick:e.tick,event:e.call?.text??e.command?.type,transmittance:e.shot?.transmission}:
      {id:beat.id,status:"failed",reason:`matching event was not observed during ticks ${from}–${to}`};
  }
  if(x.kind==="verdict"){
    const c=game.m.crews.find(v=>v.id===x.crew)!;
    const matchingCalls=run.events.filter((row:any)=>row.crew===x.crew&&row.tick>=from&&row.tick<=to&&
      row.call?.basis==="certified"&&String(row.call?.text??"").startsWith("Blocked · ")&&
      (row.call?.detail?.id===x.against||String(row.call?.detail?.id??"").startsWith(x.against+"#")||String(row.call?.detail?.id??"").includes(x.against)));
    if(x.is==="Blocked"&&matchingCalls.length){
      const row=matchingCalls[0];return {id:beat.id,status:"passed",observed:"Blocked",observedTick:row.tick,obstacle:row.call.detail.id,witness:row.call.detail.witness};
    }
    const vehicle=posedVehicle(c),footprintRadius=Math.max(...vehicle.layers.flatMap(l=>l.x.flatMap(a=>l.y.map(b=>Math.hypot(a,b)))));
    const proximityLimitMm=1500;
    let nearest:{tick:number;state:string;clearanceMm:number;segmentMm:number;obstacle:string}|undefined;
    for(let index=1;index<track.length;index++){
      const previous=track[index-1]!,sample=track[index]!;
      if(sample.tick<from||sample.tick>to||previous.pose.level!==sample.pose.level||!sample.verdictObstacles?.[beat.id]?.length)continue;
      const dx=sample.pose.x-previous.pose.x,dy=sample.pose.y-previous.pose.y,distance=Math.hypot(dx,dy);
      const headingChange=wrapDegrees(sample.pose.h-previous.pose.h),angle=Math.abs(headingChange)*Math.PI/180;
      if(distance<.01)continue;
      const backward=dx*Math.cos(previous.pose.h*Math.PI/180)+dy*Math.sin(previous.pose.h*Math.PI/180)<0;
      let segment:PathSegment;
      if(angle<1e-5)segment={kind:"straight",length:backward?-distance:distance};
      else {
        const radius=distance/(2*Math.sin(angle/2));
        if(!Number.isFinite(radius)||radius<=0)continue;
        segment={kind:"arc",radius,side:headingChange>0?"left":"right",deg:backward?-Math.abs(headingChange):Math.abs(headingChange)};
      }
      const start={x:previous.pose.x,y:previous.pose.y,headingDeg:previous.pose.h};
      // Skip checks that are too far away even after allowing the vehicle hull and the obstacle's
      // enclosing radius; the checker still decides the precise clearance for candidates.
      const candidates=sample.verdictObstacles[beat.id].filter((o:any)=>{
        const ox=o.kind==="post"?o.at[0]:(o.x[0]+o.x[1])/2;
        const oy=o.kind==="post"?o.at[1]:(o.y[0]+o.y[1])/2;
        const obstacleRadius=o.kind==="post"?o.radius:Math.hypot(o.x[1]-o.x[0],o.y[1]-o.y[0])/2;
        const d=Math.hypot(ox-(start.x+sample.pose.x)/2,oy-(start.y+sample.pose.y)/2);
        return d<=footprintRadius+obstacleRadius+proximityLimitMm+distance/2;
      });
      if(!candidates.length)continue;
      const answer=checkSweptPath({vehicle,start,segments:[segment],obstacles:candidates});
      const near=answer.clearance.filter(q=>q.upper<=proximityLimitMm).sort((a,b)=>a.upper-b.upper)[0];
      if(!near)continue;
      const evidence={tick:sample.tick,state:answer.state,clearanceMm:Number(near.lower.toFixed(2)),segmentMm:Number(distance.toFixed(2)),obstacle:near.obstacle};
      if(!nearest||evidence.clearanceMm<nearest.clearanceMm)nearest=evidence;
      const observed=answer.state==="blocked"?"Blocked":answer.state==="clear"?"Clear":"Not proven";
      if(observed===x.is){
        if(observed==="Clear"&&near.lower<near.required)continue;
        return {id:beat.id,status:"passed",observed,...evidence,requiredMm:near.required};
      }
    }
    if(nearest){
      const observed=nearest.state==="blocked"?"Blocked":nearest.state==="clear"?"Clear":"Not proven";
      if(x.is==="Blocked"&&observed==="Clear")return {id:beat.id,status:"failed",observed,expected:x.is,...nearest};
      if(x.is==="Clear"&&observed==="Blocked")return {id:beat.id,status:"failed",observed,expected:x.is,...nearest};
    }
    return {id:beat.id,status:"pending",reason:`no actual movement segment came within ${proximityLimitMm} mm of ${x.against} during ticks ${from}–${to}`,...(nearest?{nearest}:{})};
  }
  if(x.kind==="illuminance")return {id:beat.id,status:"pending",reason:"point illuminance and CIE glare are not implemented in this supplied model"};
  if(x.kind==="state"){
    if(x.path){
      const value=x.path.split(".").reduce((v:any,key:string)=>v?.[key],game.m);
      if(value===undefined)return {id:beat.id,status:"pending",reason:`state path ${x.path} is unavailable`};
      return Object.is(value,x.equals)?{id:beat.id,status:"passed",observed:value}:{id:beat.id,status:"failed",observed:value,expected:x.equals};
    }
    if(x.breaker)return {id:beat.id,status:"pending",reason:"per-circuit breaker state is not represented in the supplied model"};
    if(typeof x.powered==="boolean"&&typeof x.element==="string"&&
       (x.element==="wl-w"||x.element==="wl-e")&&game.m.model.elements[x.element]){
      const powered=!game.m.state.towerOff?.[x.element];
      return powered===x.powered?{id:beat.id,status:"passed",observed:powered}:{id:beat.id,status:"failed",observed:powered,expected:x.powered};
    }
    return {id:beat.id,status:"pending",reason:"state selector is not represented in the supplied model"};
  }
  return {id:beat.id,status:"pending",reason:`expect kind ${x.kind} has no grader`};
}

async function checkRowMatch(script:RowMatch,label:string):Promise<Diagnostic>{
  const {result}=validateStructure(script,label);
  if(!result.valid)return result;
  result.schemaValid=true;result.geometryValid=true;
  const works=script.map!==WORLD_MAP;
  const runnable=works?translatedWorksScript(script):script;
  let game:Awaited<ReturnType<typeof newMatch>>|undefined;
  try{
    const isPour=works&&label.split(/[\\/]/).at(-1)==="match2.json";
    const scriptId=works?"match2":"crossdock-script";
    game=await newMatch(script.seed,crewStates(runnable,works),undefined,undefined,works?
      {map:"works",mode:isPour?"the-pour":"capture-the-beacon",customGrid:true,scriptId}:{});
    // The generic snapshot treats every `shed-*` id as the Crossdock annex.
    // W2B has a `shed-loft` of its own, and Works doesn't consume this snapshot:
    // its spawns and routes are checked against live obstaclesFor/motion below.
    const allGeometry=works?[]:mapObstacles(game),spawnReports=game.m.crews.map(c=>{
      const answer=checkClear(posedVehicle(c),{x:c.pose.x,y:c.pose.y,headingDeg:c.pose.h},1,game!.obstaclesFor(c));
      return {crew:c.id,...answer};
    });
    const laneReports=works?undefined:Object.values(CROSSDOCK_LANES).map(l=>laneGeometry(l,["flatbed","tender","broom","reach","telehandler","walker"].map(id=>
      ({id,vehicle:id==="walker"?walker:toVehicle(MACHINE_SPECS[id]!,id==="reach"?{mast:"lowered"}:{})})),allGeometry));
    result.spawns=spawnReports;if(laneReports)result.lanes=laneReports;
    const run=await simulate(runnable,game);
    const routes=routeReports(runnable,game,run);
    result.routes=routes;
    const routeFailures=routes.filter(r=>r.reachable===false).map(r=>({crew:r.crew,goal:r.goal,reason:r.reason}));
    const spawnFailures=spawnReports.filter(s=>!s.clear).map(s=>({crew:s.crew,state:s.state,marginMm:s.marginMm}));
    if(works){
      result.mapApplicable=true;
      if(routeFailures.length)result.warnings.push(`${routeFailures.length} goal route(s) did not follow a fully observed W2B route; see routes.`);
      if(spawnFailures.length)result.warnings.push(`${spawnFailures.length} authored spawn(s) fail the actual Works swept check; see spawns.`);
    }else{
      const geometryErrors=[
        ...spawnFailures.map(s=>`spawn ${s.crew}: ${s.state}, minimum clearance ${s.marginMm} mm`),
        ...(laneReports??[]).filter(l=>!l.clear).map(l=>`lane ${l.id}: not clear for the full R2 fleet (width margin ${l.widthMarginMm} mm, geometry margin ${l.minimumGeometryMarginMm} mm)`),
        ...routeFailures.map(r=>`route ${r.crew}: ${r.reason??"route not reachable"}`),
      ];
      if(geometryErrors.length){
        result.errors.push(...geometryErrors);result.valid=false;result.geometryValid=false;
        result.geometryErrors=geometryErrors;result.expectedGeometryRejection=true;
      }
    }
    result.simulation={ticks:run.ticks,started:!run.warmupError,...(run.warmupError?{warmupError:run.warmupError}:{})};
    const expectedBlocked=EXPECTED_BLOCKED_SPAWNS[label],observedBlocked=spawnFailures.map(s=>String(s.crew)).sort();
    result.blockedSpawnIds=observedBlocked;
    if(expectedBlocked){
      result.expectedBlockedSpawnIds=[...expectedBlocked].sort();
      result.expectedWarmupRejection=!!run.warmupError&&rejectedSpawnCrew(run.warmupError)===expectedBlocked[0]&&
        observedBlocked.length===[...expectedBlocked].length&&observedBlocked.every((id,i)=>id===[...expectedBlocked].sort()[i]);
    }else result.expectedWarmupRejection=false;
    result.beats=runnable.beats.map(b=>({...gradeBeat(b,runnable,game!,run),basis:b.basis}));
    if(works&&run.warmupError&&spawnFailures.length){
      result.adjustedRun=await diagnosticWorksPlacement(script,runnable,game,spawnFailures,
        {map:"works",mode:isPour?"the-pour":"capture-the-beacon",customGrid:true,scriptId},run.warmupError);
    }else if(!works&&run.warmupError&&spawnFailures.length){
      result.adjustedRun=await diagnosticCrossdockPlacement(script,runnable,game,spawnFailures,run.warmupError);
    }
    return result;
  }catch(e){
    result.errors.push(`geometry / run failed: ${prettyError(e)}`);result.valid=false;
    return result;
  }finally{game?.close()}
}

function legacyRow(raw:any,label:string):{row:RowMatch;errors:string[];warnings:string[]}{
  const errors:string[]=[],warnings:string[]=[];
  const rawCrews=Array.isArray(raw?.crews)?raw.crews:[];
  const crews:RowCrew[]=[];
  for(const c of rawCrews){
    const machine=LEGACY_MACHINE[String(c?.machineType??"")];
    if(!machine){errors.push(`${idForCrew(c)}: unsupported legacy machineType ${String(c?.machineType??"<missing>")}`);continue}
    let attachments:Record<string,string>={};
    if(Array.isArray(c.attachments)){
      if(c.attachments.length)errors.push(`${idForCrew(c)}: legacy attachment list is not a row-match slot map (${c.attachments.join(", ")})`);
    }else if(isObject(c.attachments)){
      attachments=c.attachments as Record<string,string>;
      try{machineDef(machine,attachments)}catch(e){errors.push(`${idForCrew(c)}: ${prettyError(e)}`);attachments={}}
    }
    const team=teamIndex(c.team);
    if(team===null){errors.push(`${idForCrew(c)}: unsupported legacy team ${String(c.team)}`);continue}
    const spawn=c.spawn;
    if(!isObject(spawn)||!Number.isFinite(spawn.x)||!Number.isFinite(spawn.y))errors.push(`${idForCrew(c)}: malformed legacy spawn`);
    crews.push({id:String(c.id),team,machine,attachments,spawn:{x:spawn?.x,y:spawn?.y,headingDeg:spawn?.headingDeg??spawn?.h??0,level:spawn?.level??"yard",...(Number.isFinite(spawn?.z)?{z:spawn.z}:{})}});
  }
  const beats=(Array.isArray(raw?.beats)?raw.beats:[]).map((b:any,i:number)=>({id:`legacy-${b?.beat??i+1}`,window:[b?.startTick??0,b?.endTick??raw?.totalTicks??18000] as [number,number],expect:undefined,basis:"pending" as const,note:b?.summary??b?.title}));
  const intents:RowIntent[]=[];
  const crewsById=new Set(rawCrews.map((c:any)=>String(c?.id)));
  for(const c of rawCrews)for(const i of Array.isArray(c?.intents)?c.intents:[]){
    if(!GOALS.includes(i?.goal))errors.push(`${String(c.id)}: legacy one-off goal ${String(i?.goal)} is outside the fixed row-match goal list`);
    const via=typeof i?.via==="string"?[i.via]:Array.isArray(i?.via)?i.via:[];
    for(const id of via)if(!CROSSDOCK_LANES[id])errors.push(`${String(c.id)}: legacy via ${String(id)} is not a lane in the runnable CROSSDOCK-8 harness`);
    const point=i?.targetMm&&Number.isFinite(i.targetMm.x)&&Number.isFinite(i.targetMm.y)
      ?{x:i.targetMm.x,y:i.targetMm.y,level:i.targetMm.level??"yard"}
      :i?.targetElementId?{element:i.targetElementId}:i?.targetCrew&&crewsById.has(String(i.targetCrew))?{crew:String(i.targetCrew)}:null;
    if(!point)errors.push(`${String(c.id)}: legacy intent has no point/element/crew target`);
    intents.push({crew:String(c.id),start:{tick:i?.start?.tick??i?.startTick??0},goal:GOALS.includes(i?.goal)?i.goal:"goto",target:(point??{x:0,y:0,level:"yard"}) as any,via});
  }
  if(beats.some(b=>!b.expect))errors.push(`${beats.filter(b=>!b.expect).length} legacy beats have only title/summary prose and no checkable expect`);
  const row:RowMatch={format:"row-match/1",id:raw?.id,name:raw?.name,seed:Number.isInteger(raw?.seed)?raw.seed:0,map:raw?.map??"<missing>",durationTicks:Math.min(18000,raw?.totalTicks??18000),crews,intents,beats};
  return {row,errors,warnings};
}

async function auditLegacy(value:any,label:string):Promise<any>{
  const {row,errors,warnings}=legacyRow(value,label);
  const structural=validateStructure(row,label).result;
  const report:any={label,valid:false,format:"legacy · rejected",errors:[`schemaVersion ${String(value?.schemaVersion??"<missing>")} is not row-match/1`,...errors,...structural.errors],warnings,crews:row.crews.length,intents:row.intents.length,beats:row.beats.map(b=>({id:b.id,basis:"pending",status:"pending",reason:"legacy prose is not a checkable expect"}))};
  if(row.map===WORLD_MAP&&row.crews.length>=2&&new Set(row.crews.map(c=>teamIndex(c.team))).size===2){
    const geometryRows=row.crews.map(c=>({...c,spawn:{...c.spawn,headingDeg:c.spawn.headingDeg??0}}));
    try{
      const test:RowMatch={...row,format:"row-match/1",map:WORLD_MAP,crews:geometryRows,intents:[],beats:[]};
      // Keep only crews whose defaults are valid R2 configs; legacy geometry is explicitly reported
      // as the base rig when an old attachment representation cannot be resolved.
      const game=await newMatch(test.seed,crewStates(test));
      try{
        report.spawnGeometry=game.m.crews.map(c=>({crew:c.id,machine:c.def.type,attachmentBasis:"legacy config where valid; otherwise base R2 rig",...checkClear(posedVehicle(c),{x:c.pose.x,y:c.pose.y,headingDeg:c.pose.h},1,game.obstaclesFor(c))}));
        report.spawnGeometryApplicable=true;
      }finally{game.close()}
    }catch(e){report.spawnGeometryApplicable=false;report.spawnGeometryReason=prettyError(e)}
  }else{
    report.spawnGeometryApplicable=false;
    report.spawnGeometryReason=row.map!==WORLD_MAP?`no built model for legacy map ${row.map}`:"fewer than two supported R2 crews on two teams";
  }
  return report;
}

function minimalValidFixture():RowMatch{
  return {format:"row-match/1",id:"adversarial-valid",seed:1,map:WORLD_MAP,durationTicks:1,
    crews:[{id:"a",team:"amber",machine:"flatbed",attachments:{},spawn:{x:-34000,y:0,headingDeg:90,level:"yard"}},
      {id:"t",team:"teal",machine:"flatbed",attachments:{},spawn:{x:34000,y:0,headingDeg:90,level:"yard"}}],
    intents:[{crew:"a",start:{tick:0},goal:"goto",target:{x:-34000,y:0,level:"yard"},via:["west-service-road"]}],
    beats:[{id:"hold",window:[0,1],basis:"pending",expect:{kind:"holds",crew:"a",target:{x:-34000,y:0,level:"yard"},durationTicks:1}}]};
}
function adversarialChecks():number{
  let count=0;const base=minimalValidFixture();
  const rejects=(mutate:(m:any)=>void)=>{const x=JSON.parse(JSON.stringify(base));mutate(x);assert.equal(validateStructure(x,"adversarial").result.valid,false);count++};
  rejects(m=>{m.crews[0].machine="skid-steer"});
  rejects(m=>{m.crews[0].attachments={bogus:"no"}});
  rejects(m=>{m.intents[0].via=["north-bypass"]});
  rejects(m=>{m.crews[0].spawn={x:0,y:0,headingDeg:NaN,level:"yard"}});
  rejects(m=>{m.intents[0].target={crew:"missing"}});
  rejects(m=>{m.beats[0].expect={kind:"free-text",note:"trust me"}});
  rejects(m=>{m.crews[1].id=m.crews[0].id});
  rejects(m=>{m.map="THE-WORKS:zone-dig"});
  const disconnectedLane=CROSSDOCK_LANES["west-north-apron"]!;
  assert.equal(laneSequenceConnects(disconnectedLane.points[0],disconnectedLane.points[0],[disconnectedLane]),false,
    "via lane must connect the stated start to target");count++;
  const pending=base.beats[0]!;
  assert.equal(gradeBeat(pending,base,{m:{crews:[]}} as any,{history:new Map(),events:[]}).status,"pending");count++;
  const teamScore=gradeBeat({id:"global-score",basis:"game rule",window:[0,60],expect:{kind:"score",team:"amber",min:1}} as RowBeat,
    base,{m:{crews:[]}} as any,{history:new Map(),scoreHistory:[{tick:30,scores:[1,0]}]});
  assert.equal(teamScore.status,"passed","team score beats must read the global score samples without a crew track");count++;
  const missed={id:"missed-hold",basis:"game rule",window:[0,600],expect:{kind:"holds",crew:"amber-4",
    target:{x:-34000,y:-2000,level:"yard"},radiusMm:100,durationTicks:300,maxSpeedMmS:50}} as RowBeat;
  const away=Array.from({length:600},(_,tick)=>({tick,v:0,pose:{x:-33000,y:-2000,z:0,level:"yard"}}));
  assert.equal(gradeBeat(missed,base,{m:{crews:[]}} as any,{history:new Map([["amber-4",away]]),events:[]}).status,"failed");count++;
  const built=buildWorld(),obs=obstaclesFromModel(built);
  const obstructed=checkClear(toVehicle(MACHINE_SPECS.flatbed!,{}),{x:-38000,y:0,headingDeg:0},1,obs);
  assert.notEqual(obstructed.clear,true,"wall spawn adversarial fixture must not be Clear");count++;
  return count;
}

async function readAndGrade(path:string):Promise<any>{
  const absolute=resolve(root,path),raw=JSON.parse(readFileSync(absolute,"utf8"));
  if(raw?.format!=="row-match/1")return auditLegacy(raw,path);
  const {script,result}=validateStructure(raw,path);
  if(!script)return result;
  return checkRowMatch(script,path);
}
async function main(){
  const expected=["scripts/match1-row-fallback.json","scripts/match2-works-adaptation.json","scripts/match3-blackout-adaptation.json","match1.json","match2.json","match3.json"];
  const files=process.argv.slice(2),only=files[0]==="--only",paths=only?files.slice(1):files.length?files:expected;
  if(only){
    assert.equal(paths.length,1,"targeted script grading consumes exactly one input");
    assert.ok(expected.includes(paths[0]!),`targeted script grading input must be one of: ${expected.join(", ")}`);
  }else{
    assert.equal(paths.length,6,"script grader gate consumes exactly three Astra row-match scripts and three reissued row-match matches");
    assert.deepEqual([...paths].sort(),[...expected].sort(),"script grader gate input set must include all three adaptations and all three reissued matches");
  }
  const adversarial=adversarialChecks();
  console.log(JSON.stringify({kind:"adversarial",assertions:adversarial,status:"passed"}));
  let failed=false;
  for(const f of paths){
    try{
      const report=await readAndGrade(f);console.log(JSON.stringify(report));
      const originalBeatsPending=(report.beats??[]).length>0&&(report.beats??[]).every((b:any)=>b.status==="pending");
      const adjustedBeatsPending=(report.adjustedRun?.beats??[]).length===(report.beats??[]).length&&
        (report.adjustedRun?.beats??[]).every((b:any)=>b.status==="pending");
      const accountedOriginalRejection=!report.simulation?.started&&!!report.simulation?.warmupError&&
        report.expectedWarmupRejection===true&&report.adjustedRun?.attempted===true&&report.adjustedRun?.status!=="error"&&
        originalBeatsPending&&adjustedBeatsPending;
      const geometryOnlyRejection=report.schemaValid===true&&report.geometryValid===false&&report.expectedGeometryRejection===true&&
        Array.isArray(report.geometryErrors)&&report.geometryErrors.length>0&&Array.isArray(report.errors)&&
        report.errors.length===report.geometryErrors.length&&report.errors.every((e:string,i:number)=>e===report.geometryErrors![i]);
      const schemaValidGrade=report.schemaValid===true&&report.valid===true&&!(report.errors??[]).length;
      if((!schemaValidGrade&&!(geometryOnlyRejection&&accountedOriginalRejection))||report.label!==f||
        (!report.simulation?.started&&!accountedOriginalRejection))failed=true;
      if((report.beats??[]).some((b:any)=>!(["passed","failed","pending"].includes(b.status))))failed=true;
      if((report.beats??[]).some((b:any)=>b.basis==="pending"&&b.status==="passed"))failed=true;
    }catch(e){console.log(JSON.stringify({label:f,valid:false,errors:[prettyError(e)],beats:[]}));failed=true}
  }
  if(failed)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});
