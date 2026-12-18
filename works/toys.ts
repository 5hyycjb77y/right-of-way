import type { Command, ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { CrewState, Match, MechState } from "./spine/contract";
import { fourLeafBay, bayToys } from "./mech/toys/bay";
import { LiftBridge, bridgeParts } from "./mech/toys/bridge";
import { chuteAtSlideEnd, elevenYardsChuteParts, elevenYardsChuteRig, type ElevenYardsChuteParts } from "./mech/toys/chute";
import { createPour, pourCommands } from "./mech/toys/pour";
import { snapshot } from "./mech/toys/parts";
import { ScissorLift, scissorParts } from "./mech/toys/scissor";
import { ToyBank, type ToyRig } from "./mech/toys/rig";
import {nearEquipment} from "./workspaces";
import { shiftMm } from "./layout";
import design from "./works-map.v3.json";
import {readRailDatum} from "./mech/toys/rail";
import {RailCrossing,crossingParts,type CrossingEvent} from "./mech/toys/crossing";
import {BatchBelt,beltParts,beltMovingIds} from "./mech/toys/belt";
import {BatchLoader,type BatchEvent,type DockRead} from "./mech/toys/batch";
const datum=readRailDatum(design);

const LEVEL="works-yard";
function districtOrigin(base:readonly [number,number],zoneId:string):readonly [number,number] {
  const [dx,dy]=shiftMm(zoneId);
  return [base[0]+dx,base[1]+dy];
}
const BAY_ORIGIN=districtOrigin([-144000,101000],"zone-crane-yard");
const CHUTE_ORIGIN=districtOrigin([62000,-62000],"zone-batch");
const FORGE_ORIGIN=districtOrigin([41000,2000],"zone-forge");
const BRIDGE_HINGE_X=-16000, BRIDGE_Y=10000;
const LIFT_ORIGIN=districtOrigin([-144000,77750],"zone-crane-yard");

interface Layout { commands:readonly Command[]; bay:ReturnType<typeof fourLeafBay>; chute:ElevenYardsChuteParts }
function layout():Layout {
  const bay=fourLeafBay({id:"works-as6-freestanding-bay",levelId:LEVEL,originMm:BAY_ORIGIN,heightMm:4267.2});
  const chute=elevenYardsChuteParts("works-as6-mixer-chute",CHUTE_ORIGIN,LEVEL);
  return {bay,chute,commands:[...bay.commands,...chute.dockingCommands,...pourCommands(FORGE_ORIGIN,LEVEL),
    ...crossingParts(datum,LEVEL).filter(c=>c.type==="place_part"&&!c.partId.startsWith("d13-post-")),
    ...beltParts(LEVEL).filter(c=>c.type==="place_part"&&beltMovingIds.some(id=>id===c.partId)),
    ...scissorParts(LIFT_ORIGIN[0],LIFT_ORIGIN[1],LEVEL),...bridgeParts(BRIDGE_HINGE_X,BRIDGE_Y,LEVEL)]};
}

/** Moving assemblies for all eight Works drivers and their dependent parts. Coordinates are millimetres. */
export function worksToyCommands():Command[] { return [...layout().commands]; }
export function seedWorksToys(model:ModelState):ModelState {
  const parts=layout().commands.flatMap(c=>c.type==="place_part"&&model.elements[c.partId]?[c.partId]:[]);
  if(parts.length)throw new Error("Works toy parts already exist: "+parts.join(", "));
  return snapshot(model,layout().commands);
}

function finiteBounds(v:readonly [number,number],name:string):number {
  if(v.length!==2||!v.every(Number.isFinite)||v[0]>v[1])throw new RangeError("Invalid "+name+" bounds");
  return v[1]-v[0];
}
function posedCrews(obstacles:readonly PathObstacle[],full:boolean):CrewState[] {
  const ids=new Set<string>();
  const actors:CrewState[]=[];
  obstacles.forEach((obstacle,index)=>{
    if(obstacle.kind!=="box")throw new TypeError("Toy step requires kind:box crew obstacles; got "+obstacle.id);
    if(!obstacle.id||ids.has(obstacle.id))throw new TypeError("Toy crew obstacle id missing or duplicated: "+obstacle.id);
    ids.add(obstacle.id);
    const width=finiteBounds(obstacle.x,obstacle.id+".x"),depth=finiteBounds(obstacle.y,obstacle.id+".y");
    finiteBounds(obstacle.z,obstacle.id+".z");
    const h=obstacle.rotDeg??0;
    if(!Number.isFinite(h))throw new TypeError("Invalid crew yaw for "+obstacle.id);
    if(!full&&!nearEquipment(obstacle))return;
    const layer={id:obstacle.id,x:[-width/2,width/2] as const,y:[-depth/2,depth/2] as const,z:obstacle.z};
    const def={type:"posed obstacle",name:obstacle.id,maxSpeed:0,accel:0,cab:0,wheelbase:1,track:1,maxSteerDeg:0,layers:[layer]};
    actors.push({id:"works-actor-"+index+"-"+obstacle.id,team:-1,def,obstacleGrade:obstacle.grade??"exact",
      pose:{x:(obstacle.x[0]+obstacle.x[1])/2,y:(obstacle.y[0]+obstacle.y[1])/2,h},
      v:0,steer:0,mast:0,holdUntil:0,pinnedSince:null,carrying:false,human:false});
  });
  return actors;
}
function emptyCrew():CrewState {
  const layer={id:"observer",x:[0,1] as const,y:[0,1] as const,z:[0,1] as const};
  return {id:"works-toy-observer",team:-1,def:{type:"observer",name:"observer",maxSpeed:0,accel:0,cab:0,
    wheelbase:1,track:1,maxSteerDeg:0,layers:[layer]},pose:{x:0,y:0,h:0},v:0,steer:0,mast:0,
    holdUntil:0,pinnedSince:null,carrying:false,human:false};
}

/** Omit the host argument for the six-driver benchmark. A live host supplies
 * crews on the returned match and requests actions from the same eight rigs. */
export function createWorksToys(model:ModelState,fullCrewControl=false,host?:{seed?:number; dock?:DockRead}) {
  const spec=layout();
  const missing=spec.commands.flatMap(c=>c.type==="place_part"&&model.elements[c.partId]?.kind!=="part"?[c.partId]:[]);
  if(missing.length)throw new Error("Seed the Works toy parts first with seedWorksToys(model): "+missing.join(", "));
  const match:Match={seed:host?.seed??0,model,tick:0,crews:[],mech:new Map<string,MechState>(),log:[],hashes:[]};
  if(!host)for(const rig of spec.bay.rigs)rig.target=88;
  const doors=bayToys(spec.bay.rigs);
  const chute=elevenYardsChuteRig(spec.chute.ids.carrier,"works-as6-chute",CHUTE_ORIGIN);
  if(!host)chute.control.requestStow();
  const crane=createPour(match,FORGE_ORIGIN);
  const lift=new ScissorLift(),bridge=new LiftBridge();
  if(!host){crane.requestTravel();crane.requestTip();lift.request(match,"mezz");bridge.request(match,true);}
  let seq=0;
  const events:(BatchEvent|CrossingEvent)[]=[];
  const nextOrdinal=(m:Match)=>{if(m!==match)throw Error("Foreign event source");return seq++;};
  const port={nextOrdinal,emit:(e:BatchEvent)=>{events.push(e);}};
  const crossing=new RailCrossing(datum,{nextOrdinal,emit:(_,e)=>{events.push(e);},links:()=>[]});
  const belt=new BatchBelt(port);
  const keeper={latched:false};
  const loader=new BatchLoader(host?.dock??(m=>{
    const ids=spec.chute.ids;
    const seated=chute.control.keeper(m,ids.keeper,keeper.latched).allowed;
    return {model:seated?chuteAtSlideEnd(m.model,ids.carrier,CHUTE_ORIGIN):m.model,ids,
      origin:CHUTE_ORIGIN,keeperInput:seated,moving:chute.rig.driver.ready(m)};
  }),port);
  const rigs:ToyRig[]=[...doors,chute.rig,crane.rig,lift.rig,bridge.rig,crossing.rig,belt.rig];
  const bank=new ToyBank(rigs);
  bank.onModelChange(match);
  if(!host){
    // Prime the reversible chute interval proofs. This commissioning control
    // has private joints and no bank, ledger or user state. A held interval
    // ends commissioning and is checked normally when requested in play.
    const probe=elevenYardsChuteRig(spec.chute.ids.carrier,"commission",CHUTE_ORIGIN);
    const scratch:Match={...match,mech:new Map(),crews:[],log:[],hashes:[]};
    const scratchLift=new ScissorLift(),scratchBridge=new LiftBridge();
    for(const rig of [scratchLift.rig,scratchBridge.rig])rig.driver.onModelChange?.(scratch);
    for(const up of [true,false]){
      scratchLift.request(scratch,up?"mezz":"yard");scratchBridge.request(scratch,up);
      for(const rig of [scratchLift.rig,scratchBridge.rig]){
        for(let n=0;n<64&&rig.driver.ready(scratch);n++){
          const before=[scratchLift.heightMm(),scratchBridge.angle()];
          rig.advance(scratch);scratch.tick++;
          if(before[0]===scratchLift.heightMm()&&before[1]===scratchBridge.angle())break;
        }
      }
    }
    crane.prepare();
    probe.control.onModelChange(scratch);
    for(const goal of ["stow","deploy"]){
      if(goal==="stow")probe.control.requestStow();else probe.control.requestDeploy();
      for(let i=0;i<48&&probe.control.ready(scratch);i++){
        const prev=probe.control.pose;
        probe.rig.advance(scratch);scratch.tick++;
        if(prev.yawDeg===probe.control.pose.yawDeg&&prev.slideMm===probe.control.pose.slideMm)break;
      }
    }
  }
  const counters=new Map(rigs.map(r=>[r.id,{calls:0,accepted:0,held:0,busyTicks:0}]));
  let ticks=0,direction:"stow"|"deploy"="stow",returning=false,liftTarget:"yard"|"mezz"="mezz",raised=true;
  const jamb=(rig:typeof spec.bay.rigs[number])=>rig.leaves.find(leaf=>leaf.linkId==="jambLeaf")!;
  const commandDoor=(rig:typeof spec.bay.rigs[number],target:number)=>{
    const id=jamb(rig).elementId,old=match.mech.get(id);
    rig.target=target;match.mech.set(id,{elementId:id,kind:"fold-door",value:old?.value??rig.angle,target});
  };
  function cycleTargets() {
    for(const rig of spec.bay.rigs){
      const target=match.mech.get(jamb(rig).elementId)?.target??rig.target;
      if(target>=88&&rig.angle>=88-1e-7)commandDoor(rig,0);
      else if(target<=1e-7&&rig.angle<=1e-7)commandDoor(rig,88);
    }
    const cp=chute.control.pose;
    if(direction==="stow"&&cp.yawDeg===180&&cp.slideMm===750){direction="deploy";chute.control.requestDeploy();}
    else if(direction==="deploy"&&cp.yawDeg===0&&cp.slideMm===0){direction="stow";chute.control.requestStow();}
    if(!returning&&crane.x===FORGE_ORIGIN[0]+23000&&crane.angle===105){returning=true;crane.requestReturn();}
    else if(returning&&crane.x===FORGE_ORIGIN[0]+3000&&crane.angle===0){returning=false;crane.requestTravel();crane.requestTip();}
    if(liftTarget==="mezz"&&lift.heightMm()===3200){liftTarget="yard";lift.request(match,"yard");}
    else if(liftTarget==="yard"&&lift.heightMm()===0){liftTarget="mezz";lift.request(match,"mezz");}
    if(raised&&bridge.angle()===90){raised=false;bridge.request(match,false);}
    else if(!raised&&bridge.angle()===0){raised=true;bridge.request(match,true);}
  }
  // In the scripted loop only the scheduled rig can change pose. The
  // interactive host always asks the live controllers, including gate changes.
  const observer=emptyCrew();
  const posed=rigs.map(r=>r.driver.obstaclesFor(match,observer));
  let source=match.model;
  function obstacles():PathObstacle[]{
    return host?[...bank.obstaclesFor(match,match.crews[0]??observer)]:posed.flat();
  }
  function step(crews:readonly PathObstacle[]) {
    if(host)throw Error("Use advance() with authoritative crews");
    const actors=posedCrews(crews,fullCrewControl);
    match.crews.splice(0,match.crews.length,...actors);
    return advance();
  }
  function advance(drive?:(c:CrewState)=>void) {
    loader.advance(match);
    if(!host)cycleTargets();
    const wasReady=new Map(rigs.map(r=>[r,r.driver.ready(match)]));
    for(const rig of rigs)if(wasReady.get(rig))counters.get(rig.id)!.busyTicks++;
    const before=new Map([...match.mech].map(([id,j])=>[id,j.value]));
    const logs=bank.preStep(match),scheduled=bank.lastScheduledRig;
    if(!host&&match.model!==source){
      for(const [i,r] of rigs.entries())posed[i]=r.driver.obstaclesFor(match,observer);
      source=match.model;
    }
    if(scheduled){
      if(!host)posed[rigs.indexOf(scheduled)]=scheduled.driver.obstaclesFor(match,observer);
      const stat=counters.get(scheduled.id)!;stat.calls++;
      const changed=[...match.mech].some(([id,j])=>before.get(id)!==j.value);
      if(changed)stat.accepted++;else stat.held++;
    }
    match.log.push(...logs);
    if(drive)for(const c of match.crews)if(loader.driveAllowed(c.id))drive(c);
    const tick=match.tick++;ticks++;
    return {tick,logs,scheduled:scheduled?.id??null,capacityRefused:bank.refusedIds,obstacles:obstacles()};
  }
  function stats() {
    const perRig=Object.fromEntries(rigs.map(r=>{
      const s=counters.get(r.id)!;
      return [r.id,{busy:r.driver.ready(match),busyTicks:s.busyTicks,calls:s.calls,accepted:s.accepted,held:s.held,
        hz:s.busyTicks?Number((s.calls*60/s.busyTicks).toFixed(3)):0,
        elapsedHz:ticks?Number((s.calls*60/ticks).toFixed(3)):0}];
    }));
    return {ticks,installed:rigs.length,busyRigs:rigs.filter(r=>r.driver.ready(match)).length,contactHz:10,
      maxInstalled:8,maxConcurrentBusy:6,oneDriverPerTick:true,perRig};
  }
  return {step,obstacles,stats,match,crossing,belt,loader,keeper,events,advance,nextOrdinal,
    chute:chute.control,chuteIds:spec.chute.ids,bridge,lift,crane};
}
