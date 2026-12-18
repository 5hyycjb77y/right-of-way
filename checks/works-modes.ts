import assert from "node:assert/strict";
import {checkSweptPath,type PathObstacle,type PathSegment,type Vehicle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import site from "../works/works-map.v3.json";
import {districtTrips} from "../works/routes";
import {chair} from "../chair";
import {createModeState,modeResult,recordWorksTrialStep} from "../mode-host";
import {garage,walker} from "../garage";
import {orderedLog} from "../spine/events";
import {startingGrid} from "../seats";
import type {CrewState,Match} from "../spine/contract";
import {setupWorks,translateWorksPose,WORKS_DISTRICTS,WORKS_ROUTE_GRAPH,type WorksPoint} from "../works-map";

function check(name:string,fn:()=>void){fn();console.log("PASS",name)}

check("Works map exports the seven districts and connected road graph",()=>{
 assert.equal(WORKS_DISTRICTS.length,7);
 assert.equal(districtTrips(true).trips.length,21);
 assert(site.lanes.length>0);
 assert(WORKS_ROUTE_GRAPH.edges.size>0);
 const pose={x:26000,y:-68000,z:0,h:90,level:"yard"};
 assert.deepEqual(translateWorksPose(pose,"zone-batch"),{...pose,x:186000,y:-141000});
 assert.deepEqual(translateWorksPose(pose,"zone-forge"),{...pose,x:186000,y:-68000});
});

check("Default long-range grid and district-specific boards are authored",()=>{
 const grid=startingGrid(["flatbed","tender"],"works"),layout=setupWorks(grid.crews,5308,{map:"works"});
 assert.deepEqual(grid.crews[0]!.pose,{x:-186000,y:10000,z:0,h:0,level:"yard"});
 assert.equal(grid.crews[5]!.pose.x,190000);
 assert.deepEqual(layout.board.pickup,{x:0,y:-68000,r:4200});
 for(const district of site.districts){
  const selected=setupWorks(grid.crews,5308,{map:"works",district:district.zoneId,customGrid:true});
  const gate=site.gatesM[district.zoneId as keyof typeof site.gatesM];
  assert.deepEqual(selected.board.pickup,{x:gate[0]*1000,y:gate[1]*1000,r:4200});
  assert.deepEqual(Object.keys(selected.board.pads),["0","1"]);
 }
});

check("Foot crews get the Crane Yard lift and Forge ramp approaches",()=>{
 const crane=startingGrid(["walker","tender"],"works");
 setupWorks(crane.crews,5308,{map:"works",district:"zone-crane-yard"});
 assert.deepEqual(crane.crews[3]!.pose,{x:-284000,y:166400,z:0,h:90,level:"yard"});
 assert.notDeepEqual(crane.crews[5]!.pose,crane.crews[3]!.pose);
 const forge=startingGrid(["chair","flatbed"],"works");
 setupWorks(forge.crews,5308,{map:"works",district:"zone-forge"});
 assert.deepEqual(forge.crews[3]!.pose,{x:243000,y:5000,z:0,h:90,level:"yard"});
 assert.equal(forge.crews[3]!.def.type,chair.type);
 assert.equal(crane.crews[3]!.def.type,walker.type);
});

check("Every route exposes ten equal-distance gates and default trip is Dock to Forge",()=>{
 const trips=districtTrips(true).trips;
 const grid=startingGrid(["flatbed","reach"],"works");
 const defaultLayout=setupWorks(grid.crews,5308,{map:"works",mode:"certified-time-trial"});
 assert.equal(defaultLayout.trip?.index,1);assert.equal(defaultLayout.trip?.from,"zone-crossdock8");
 assert.equal(defaultLayout.trip?.to,"zone-forge");assert.equal(defaultLayout.trip?.lengthM,376);
 assert.equal(defaultLayout.gates?.length,10);
 for(let i=0;i<trips.length;i++){
  const layout=setupWorks(grid.crews,5308,{map:"works",mode:"certified-time-trial",trip:i,customGrid:true});
  assert.equal(layout.trip?.lengthM,trips[i]!.lengthM);
  assert.equal(layout.gates?.length,10);
  const start=trips[i]!.pathM[0]!,end=trips[i]!.pathM.at(-1)!;
  const first=layout.gates![0]!,last=layout.gates!.at(-1)!;
  assert.notDeepEqual(first,{x:start[0]!*1000,y:start[1]!*1000});
  assert.deepEqual(last,{x:end[0]!*1000,y:end[1]!*1000});
 }
 assert.throws(()=>setupWorks(grid.crews,5308,{map:"works",mode:"certified-time-trial",trip:21}),/Unknown Works Time Trial trip/);
 const before=grid.crews.map(c=>({...c.pose}));
 setupWorks(grid.crews,5308,{map:"works",mode:"certified-time-trial",trip:1,customGrid:true});
 assert.deepEqual(grid.crews.map(c=>c.pose),before);
});

function trialMatch(){
 const vehicle=garage.find(c=>c.type==="flatbed")!;
 const crew={id:"trial",team:0,def:vehicle,human:true,pose:{x:0,y:0,z:0,h:0,level:"yard"},zones:["yard"],v:0,steer:0,mast:0,holdUntil:0,pinnedSince:null,carrying:false} as CrewState;
 const gates:WorksPoint[]=Array.from({length:10},(_,i)=>({x:(i+1)*1000,y:0}));
 const state:Record<string,any>={eventOrdinal:0,mapSha:"works-test-map",options:{map:"works"},worksMap:{gates,trialEvidence:{}}};
 const modeState=createModeState("certified-time-trial",7,[{id:crew.id,team:"0",machine:vehicle.type}],{scanGate:5});
 const m={seed:7,tick:0,crews:[crew],modeState,scores:[0],rng:7,seq:0,workerResults:[],replay:false,last:{},inputs:[],hashes:[],model:{},mech:new Map(),log:[],state} as unknown as Match;
 m.log=orderedLog(state);
 return {m,crew,vehicle};
}

check("Host records covered travel, gate order, parked scan and independent finish witness",()=>{
 const {m,crew,vehicle}=trialMatch();
 for(let i=0;i<10;i++){
  const fromTick=m.tick,target=m.state.worksMap.gates[i] as WorksPoint;
  const start={x:i*1000,y:0,headingDeg:0},segments:PathSegment[]=[{kind:"straight",length:1000}];
  const result=checkSweptPath({vehicle:vehicle as Vehicle,start,segments,obstacles:[]});
  crew.pose={x:target.x,y:target.y,z:0,h:0,level:"yard"};crew.v=0;
  recordWorksTrialStep(m,{crew,tickEnd:m.tick+1,fromTick,start,segments,vehicle,obstacles:[],result,receipt:"step-"+(i+1)});
  m.tick++;
 }
 const run=(m.modeState.state as any).runs.trial;
 assert.equal(run.gates,10);assert.equal(run.scanned,true);assert.equal(run.verifiedTicks,10);
 assert.equal(m.scores[0],10);assert.equal(modeResult(m).winner,"0");
 const proof=m.state.worksMap.trialEvidence.trial;
 assert.equal(proof.steps,10);assert.equal(proof.verified,true);assert.equal(typeof proof.digest,"string");
 assert.equal(m.log.filter(e=>e.modeEvent?.kind==="gate").length,10);
 assert.equal(m.log.filter(e=>e.modeEvent?.kind==="mast-scan").length,1);
 assert.equal(m.log.filter(e=>e.modeEvent?.kind==="path-verified").length,1);
});

check("A named certified block is retained as the D11 time penalty",()=>{
 const {m,crew,vehicle}=trialMatch(),start={x:0,y:0,headingDeg:0};
 m.state.worksMap.gates[0]={x:20000,y:0};
 const segments:PathSegment[]=[{kind:"straight",length:1000}];
 const wall:PathObstacle={kind:"box",id:"trial-wall",x:[-4000,4000],y:[-4000,4000],z:[0,5000]};
 const result=checkSweptPath({vehicle:vehicle as Vehicle,start,segments,obstacles:[wall]});
 assert.equal(result.state,"blocked");
 recordWorksTrialStep(m,{crew,tickEnd:1,fromTick:0,start,segments,vehicle,obstacles:[wall],result,receipt:"blocked-step"});
 const run=(m.modeState.state as any).runs.trial;
 assert.equal(run.coveredTo,1);assert.equal(run.contacts.length,1);
 assert.equal(run.contacts[0].id,"trial-wall");assert.equal(run.penaltyTicks,180);
});

console.log("Works map + modes: 6 proof groups passed");
