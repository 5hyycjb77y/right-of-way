import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, type ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { checkSweptPath, type VehiclePath } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { type CrewState, type MachineDef, type Match } from "../spine/contract";
import { BatchLoader, BATCH, batchParts, type BatchEvent } from "../mech/toys/batch";
import { BatchBelt, BELT, beltParts } from "../mech/toys/belt";
import { checkKeeper, elevenYardsChuteParts, chuteAtYawEnd, chuteAtSlideEnd } from "../mech/toys/chute";
import { snapshot } from "../mech/toys/parts";
import { obstacle, readBox } from "../mech/toys/solids";
import { dispatchMixer, createPour, pourCommands } from "../mech/toys/pour";
import { ToyBank } from "../mech/toys/rig";
import { createPour as scoring } from "../modes/pour";
import { shiftMm } from "../layout";
const [DX,DY]=shiftMm("zone-batch");
const P=(x:number,y:number)=>[x+DX,y+DY] as const;

const bare:ModelState={modelId:"d14",revision:0 as ModelState["revision"],connections:[],settings:DEFAULT_SETTINGS,elements:{}};
const base=()=>snapshot(bare,[{type:"create_level",levelId:"yard",name:"Yard",elevationMm:0}]);
const match=(model:ModelState):Match=>({model,seed:14,tick:0,crews:[],mech:new Map(),log:[],hashes:[]});
const yard=()=>snapshot(base(),[...batchParts(),...beltParts()]);
const crew=(id:string,def:MachineDef,x:number,y:number,h:number):CrewState=>
 ({id,team:0,def,pose:{x,y,h},v:0,steer:0,mast:def.mast?.loweredTop??0,holdUntil:0,pinnedSince:null,carrying:false,human:true});
const common={wheelbase:3900,track:2050,maxSteerDeg:40,cab:3000,maxSpeed:5000,accel:1800};
const flat:MachineDef={...common,type:"flatbed",name:"Test flatbed",layers:[{id:"body",x:[-4200,4650],y:[-1300,1300],z:[0,3000]}]};
const reach:MachineDef={...common,type:"reach",name:"Test reach stacker",
 layers:[{id:"body",x:[-4000,3900],y:[-1500,1500],z:[200,2800]},
 {id:"mast",x:[-350,350],y:[-550,550],z:[2800,4600]}]};
const tx=()=>{
 let n=250; // Host already spent ordinals 0–249.
 const events:BatchEvent[]=[];
 return {events,port:{nextOrdinal:()=>n++,emit:(e:BatchEvent)=>events.push(e)}};
};
const fleet = elevenYardsChuteParts("d14-mixer-dock");
const dock=snapshot(base(),fleet.dockingCommands);
const stowed=chuteAtSlideEnd(chuteAtYawEnd(dock,fleet.ids.carrier),fleet.ids.carrier);
const mixer=dispatchMixer(dock,fleet.ids,true);
const timings:{charge:number[];belt:number[];forge:number[];haul:number[]}={charge:[],belt:[],forge:[],haul:[]};
const timed=<T>(times:number[],f:()=>T)=>{const t=performance.now();try{return f();}finally{times.push(performance.now()-t);}};
const summary=(x:number[])=>{
 const a=[...x].sort((m,n)=>m-n);
 return {n:a.length,medianMs:a[Math.ceil(a.length*.5)-1],p95Ms:a[Math.ceil(a.length*.95)-1],maxMs:a.at(-1)};
};
function run(){
 const m=match(yard()), {events,port}=tx();
 const load=new BatchLoader((_m,_c)=>({model:stowed,ids:fleet.ids,keeperInput:latched,moving:false}),port);
 let latched=true;
 assert.equal(checkKeeper(stowed,fleet.ids,true).allowed,true);
 const c=crew("mixer-one",mixer,...P(62000,-62500),180);
 m.crews.push(c);
 assert.equal(load.request(m,c.id),false); // alignment control
 c.pose={...c.pose,x:P(62000,-62000)[0],y:P(62000,-62000)[1]}; c.v=1;
 assert.equal(load.request(m,c.id),false);
 c.v=0; latched=false;
 assert.equal(load.request(m,c.id),false);
 latched=true;
 const bystander=crew("rear",flat,...P(66500,-62000),0);
 m.crews.push(bystander);
 assert.equal(load.request(m,c.id),false);
 m.crews.pop();
 assert.equal(load.request(m,c.id),true);
 assert.equal(load.driveAllowed(c.id),false);
 ++m.tick; m.crews.push(bystander); load.advance(m);m.crews.pop();
 assert.equal(load.volume(c.id),0);
 assert.equal(load.gateOpening(),0);
 assert.equal(load.request(m,c.id,9),true); // clamps at 8 m³
 const start=m.tick;
 for(m.tick=start+1;m.tick<=start+600;m.tick++){
   timed(timings.charge,()=>load.advance(m));
   load.advance(m); // same tick cannot double-charge.
   if(m.tick<start+600)assert.equal(load.volume(c.id),0);
 }
 assert.equal(load.volume(c.id),8);
 assert.equal(load.driveAllowed(c.id),true);
 assert.equal(load.request(m,c.id),false);
 assert.deepEqual(load.inventory(),[{crew:c.id,m3:8}]);
 const loadEvent=events.find(e=>e.kind==="mixer.loaded")!;
 assert.equal(loadEvent.kind,"mixer.loaded");
 assert.equal(loadEvent.receipt.completedTick-loadEvent.receipt.startedTick,600);
 assert.equal(load.receipt(c.id),loadEvent.receipt);
 assert.equal(load.consume(m,{...loadEvent.receipt}),false); // copied/forged object
 assert.equal(load.consume(m,loadEvent.receipt),true);
 assert.equal(load.consume(m,loadEvent.receipt),false); // one-time redemption
 assert.equal(load.volume(c.id),0);
 assert.equal(load.receipt(c.id),undefined);
 const belt=new BatchBelt(port),bank=new ToyBank([belt.rig]);bank.onModelChange(m);
 const park=crew("stacker-parked",reach,...P(57400,-50000),90);
 m.crews.push(park);
 belt.request(m,"lane");
 let stopped=false;
 for(let i=0;i<120;i++,m.tick++){
  const next=timed(timings.belt,()=>bank.preStep(m));
  if(next.some(x=>x.call?.basis==="certified")){stopped=true;break;}
 }
 assert.equal(stopped,true,JSON.stringify({angle:belt.angleDeg,v:belt.verdict}));
 const hold=belt.verdict;
 assert.equal(hold?.kind,"turn");
 assert.equal(hold?.state,"blocked");
 const turnStop=events.filter(e=>e.kind==="belt.refused").at(-1)!;
 assert.match(turnStop.kind==="belt.refused"?String(turnStop.witness):"",/^held\/stacker-parked\/mast$/);
 const stoppedAngle=belt.angleDeg;
 m.crews.pop(); m.tick++;
 belt.request(m,"lane");
 for(let i=0;i<120&&belt.angleDeg!==180;i++,m.tick++)timed(timings.belt,()=>bank.preStep(m));
 assert.equal(belt.angleDeg,180);assert.equal(belt.extensionMm,0);
 const slidePark=crew("slide-stacker",reach,...P(54000,-52000),90);
 m.crews.push(slidePark);
 for(let i=0;i<60&&belt.verdict?.state!=="blocked";i++,m.tick++)timed(timings.belt,()=>bank.preStep(m));
 const slideStop=events.filter(e=>e.kind==="belt.refused").at(-1)!;
 assert.equal(belt.verdict?.kind,"straight");
 assert.equal(belt.verdict?.state,"blocked");
 assert.equal(slideStop.kind==="belt.refused"?slideStop.witness:"","held/slide-stacker/mast");
 assert(belt.extensionMm<4000);
 m.crews.pop();
 belt.request(m,"lane");
 for(let i=0;i<80;i++,m.tick++)timed(timings.belt,()=>bank.preStep(m));
 assert.equal(belt.extensionMm,4000);
 const route={start:{x:P(54000,-56000)[0],y:P(54000,-56000)[1],headingDeg:90},segments:[{kind:"straight" as const,length:22000}]};
 const clear=belt.laneClearance(m.model,{...route,vehicle:flat});
 const blocked=belt.laneClearance(m.model,{...route,vehicle:reach});
 assert.equal(clear.state,"clear"); assert.equal(blocked.state,"blocked");
 assert.equal(blocked.firstContact?.obstacle,BELT.slide);assert.equal(blocked.firstContact?.layer,"mast");
 const top=(d:MachineDef)=>Math.max(...d.layers.map(l=>l.z[1]));
 const deckBottom=belt.boxes(m.model)[1].centre[2]-belt.boxes(m.model)[1].size[2]/2;
 const headroom={basis:"exact declared static dimensions; distinct from swept path metric",beltBottomMm:deckBottom,
  flatbedMarginMm:deckBottom-top(flat),reachMarginMm:deckBottom-top(reach)};
 assert.equal(headroom.flatbedMarginMm,1450);assert.equal(headroom.reachMarginMm,-150);
 // Real vehicle checker across piecewise analytic path bounding the supplied lane. Only D14 solids are in this fixture.
 // Westbound departure from mixer slot, r=6 m right arc feeding the northbound x=54 m haul lane.
 const parkedParts=Object.values(m.model.elements)
   .filter(e=>e.kind==="part"&& ![BELT.sleeve,BELT.slide].includes(e.id as typeof BELT.slide))
   .map(e=>obstacle(readBox(m.model,e.id)));
 const haul=timed(timings.haul,()=>checkSweptPath({vehicle:mixer,
   start:{x:P(62000,-62000)[0],y:P(62000,-62000)[1],headingDeg:180},
   segments:[{kind:"straight",length:2000},{kind:"arc",radius:6000,side:"right",deg:90},{kind:"straight",length:45000}],
   obstacles:[...parkedParts,...belt.obstacles(m.model)]} satisfies VehiclePath));
 assert.equal(haul.state,"clear",JSON.stringify({state:haul.state,halt:haul.halt,firstContact:haul.firstContact,touchPossible:haul.touchPossible.slice(0,5)}));
 assert(haul.validTo>55000);
 const laneEndpoint=belt.beaconEndpoint(m.model);
 assert.deepEqual(belt.beaconPoint(m.model,0),[...P(64000,-52000),4575]);
 assert(belt.beaconPoint(m.model,11000).every((v,i)=>Math.abs(v-laneEndpoint[i]!)<1e-8));
 assert.throws(()=>belt.beaconPoint(m.model,11000.1),/outside/);
 const missing={...m.model,elements:{...m.model.elements}};
 delete missing.elements[BELT.slide];
 const notProven=belt.laneClearance(missing,{...route,vehicle:reach});
 assert.notEqual(notProven.state,"clear");

 belt.request(m,"feed");
 for(let i=0;i<125;i++,m.tick++)timed(timings.belt,()=>bank.preStep(m));
 const feed=belt.dischargeReady(m.model);
 assert.equal(feed.aligned,true,JSON.stringify({feed,verdict:belt.verdict}));
 assert.equal(belt.verdict?.state,"clear");
 assert(Math.abs(feed.tip[0]-P(62900,-62000)[0])<1e-6&&Math.abs(feed.tip[1]-P(62900,-62000)[1])<1e-6);
 // Stock AS6 Forge gantry run on its separate fixture. It does not consume mixer cargo.
 const forge=match(snapshot(base(),pourCommands()));
 const ladle=createPour(forge), forgeBank=new ToyBank([ladle.rig]);forgeBank.onModelChange(forge);
 ladle.requestTravel(); ladle.requestTip();
 for(;forge.tick<500;forge.tick++)timed(timings.forge,()=>forgeBank.preStep(forge));
 assert.equal(ladle.x,23000);assert.equal(ladle.angle,105);assert.equal(ladle.verdict?.state,"clear");
 assert.equal(typeof ladle.pourStart,"number");assert.equal(ladle.pouring(ladle.pourStart!),true);
 // D11 is intentionally not fed a forged certified receipt. A game-rule charge cannot score.
 const mode=scoring("amber");
 const ss=mode.init(14,[{id:"mixer-one",team:"amber",machine:"transit mixer"},{id:"opponent",team:"teal",machine:"tender"}]);
 assert.deepEqual(mode.score(mode.onEvent(ss,{kind:"pour",tick:m.tick,seq:loadEvent.ordinal,
   crew:c.id,pourId:loadEvent.receipt.id,volumeM3:8,basis:"game rule",receipt:loadEvent.receipt.id})),{amber:0,teal:0});
 assert.deepEqual(events.map(e=>e.ordinal),events.map((_,i)=>250+i));
 return {eventSummary:events.map(e=>e.kind==="belt.refused"?{kind:e.kind,reason:e.reason,witness:e.witness,tick:e.tick,ordinal:e.ordinal}:e),
    volumeM3:load.volume(c.id), belt:{stoppedAngle,turnContact:hold?.state==="blocked"&&hold.kind==="turn"?hold.answer.firstContactDeg:null,
    extensionWitness:slideStop.kind==="belt.refused"?slideStop.witness:null,heldWitness:turnStop.kind==="belt.refused"?turnStop.witness:null,laneAngle:180,laneExtension:4000,beaconLaneEndpoint:laneEndpoint,feed,
    headroom, flatbed:{state:clear.state,margin:clear.clearance.filter(q=>q.obstacle===BELT.slide)},
    reach:{state:blocked.state,contact:blocked.firstContact}}, haul:{state:haul.state,validTo:haul.validTo},
    forge:{separateFixture:true,tip:ladle.angle,pourStart:ladle.pourStart,scoreAfterGameRuleCharge:0}};
}
const a=run();assert.deepEqual(run(),a);
console.log(JSON.stringify({result:a,timings:Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,summary(v)]))},null,2));
