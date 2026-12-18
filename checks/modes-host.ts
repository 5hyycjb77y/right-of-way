import assert from "node:assert/strict";
import {advanceMode,beaconFrame,beaconBoardForTeams,createModeState,emitModeEvent,forceDrop,modeResult,modeScore,MODE_OPTIONS,type ModeConfig} from "../mode-host";
import {orderedLog} from "../spine/events";
import type {CrewInfo} from "../modes";
import type {CrewState,Match} from "../spine/contract";

const board=beaconBoardForTeams({x:0,y:0,r:4200},[{x:-9000,y:0,half:1000},{x:9000,y:0,half:1000}],["0","1"]);
function crew(id:string,team:number,machine="tender"){
 return {id,team,def:{type:machine},pose:{x:0,y:0,z:0,h:0,level:"yard"},v:0,holdUntil:0,carrying:false,human:true} as unknown as CrewState;
}
function make(mode:"capture-the-beacon"|"yard-tag"|"the-pour"|"commissioning"|"certified-time-trial",teamRows:readonly {id:string;team:number;machine?:string}[],extra:ModeConfig={}):Match{
 const crews=teamRows.map(c=>crew(c.id,c.team,c.machine));
 const infos:CrewInfo[]=teamRows.map(c=>({id:c.id,team:String(c.team),machine:c.machine??"tender"}));
 const state:Record<string,any>={eventOrdinal:0,beacon:{x:0,y:0,carrier:null,dwell:{},lock:{}}};
 const match={seed:7,tick:0,crews,modeState:createModeState(mode,7,infos,{beaconBoard:board,...extra}),scores:[0,0],rng:7,state,log:[],...extra} as unknown as Match;
 Object.assign(match,{log:orderedLog(state)});
 return match;
}
function events(m:Match){return m.log.filter(e=>e.modeEvent);}
function check(name:string,fn:()=>void){fn();console.log("PASS",name);}

check("User-selectable mode list and authored team pad mapping",()=>{
 assert.equal(MODE_OPTIONS.length,6);
 assert.equal(MODE_OPTIONS.filter(o=>o.id==="yard-tag").length,2);
 assert.deepEqual(board.pads["0"],{x:-9000,y:0,half:1000});
 assert.throws(()=>beaconBoardForTeams({x:0,y:0,r:1},[],["0"]),/Missing game home pad/);
});

check("Typed mode events share the match ordinal, update legacy score, and tick without consuming ordinals",()=>{
 const m=make("the-pour",[{id:"a",team:0},{id:"b",team:1}],{firstOffense:"0"});m.tick=1;
 const first=emitModeEvent(m,{kind:"pour",crew:"a",pourId:"pour-1",volumeM3:8,receipt:"accepted-ladle",basis:"certified"});
 assert(first);assert.equal(first.seq,1);assert.equal(events(m)[0]?.ordinal,first.seq);assert.deepEqual(modeScore(m),[1,0]);
 m.tick=2;
 const duplicate=emitModeEvent(m,{kind:"pour",crew:"a",pourId:"pour-1",volumeM3:8,receipt:"accepted-ladle",basis:"certified"});
 assert(duplicate);assert.equal(duplicate.seq,2);assert.equal(events(m)[1]?.ordinal,duplicate.seq);assert.deepEqual(m.scores,[1,0]);
 const before=m.state.eventOrdinal;advanceMode(m,3);
 assert.equal((m.modeState.state as {tick:number}).tick,3);assert.equal(m.state.eventOrdinal,before);
});

check("Commissioning stamps score the single co-op team and keep pending items out",()=>{
 const m=make("commissioning",[{id:"a",team:0},{id:"b",team:0}]);m.tick=1;
 emitModeEvent(m,{kind:"commission",crew:"a",item:"hand-crank",basis:"game rule"});
 m.tick=2;emitModeEvent(m,{kind:"commission",crew:"b",item:"low-bridge",basis:"certified",receipt:"bridge-check"});
 m.tick=3;emitModeEvent(m,{kind:"commission",crew:"a",item:"step-free",basis:"certified",receipt:"flat-sweep-only"});
 assert.deepEqual(m.scores,[2,0]);
 assert.deepEqual((m.modeState.state as {stamps:readonly string[]}).stamps,["hand-crank","low-bridge"]);
});

check("Time Trial accepts only covered path, ordered gates, parked scan and matching witness",()=>{
 const m=make("certified-time-trial",[{id:"a",team:0}],{scanGate:2});
 let lastMotionSeq=-1;
 for(let gate=1;gate<=10;gate++){
  const tick=gate*2;m.tick=tick;
  const motion=emitModeEvent(m,{kind:"travel",crew:"a",fromTick:tick-2,verdict:"clear",marginMm:60,receipt:"swept-"+gate,basis:"certified"});
  assert(motion);lastMotionSeq=motion.seq;
  if(gate===2)emitModeEvent(m,{kind:"mast-scan",crew:"a",gate,parked:true,receipt:"parked-mast",basis:"certified"});
  emitModeEvent(m,{kind:"gate",crew:"a",gate,receipt:"gate-"+gate,basis:"certified"});
 }
 m.tick=21;
 emitModeEvent(m,{kind:"path-verified",crew:"a",lastMotionSeq:lastMotionSeq+1,receipt:"wrong-motion",basis:"certified"});
 assert.equal(m.modeState.state.end,null);
 emitModeEvent(m,{kind:"path-verified",crew:"a",lastMotionSeq,receipt:"independent-witness",basis:"certified"});
 assert.deepEqual(m.scores,[10,0]);assert.equal(modeResult(m).winner,"0");
 const before=m.state.eventOrdinal;
 assert.equal(emitModeEvent(m,{kind:"gate",crew:"a",gate:10,receipt:"late",basis:"certified"}),undefined);
 advanceMode(m,22);assert.equal(m.state.eventOrdinal,before);
});

check("Beacon host retains v0.2 pickup, RNG, carrying and quantized forced drop",()=>{
 const m=make("capture-the-beacon",[{id:"a",team:0},{id:"b",team:1}]);
 const [a,b]=m.crews;m.state.beacon={x:0,y:0,carrier:null,dwell:{},lock:{}};
 for(let tick=0;tick<=42;tick++){
  m.tick=tick;
  a!.pose={...a!.pose,x:-1500,y:0,h:0};a!.v=0;
  b!.pose={...b!.pose,x:100000,y:0,h:180};b!.v=0;
  beaconFrame(m);
 }
 assert.equal(m.state.beacon.carrier,"a");assert.equal(a!.carrying,true);assert.equal(b!.carrying,false);
 const rng=(m.modeState.state as {rng:number}).rng;assert.equal(m.rng,rng);assert.equal(m.scores[0],0);
 m.tick=43;a!.pose={...a!.pose,x:123.123456789,y:-20.0000004,h:33.333};
 assert.equal(forceDrop(m,a!,"tag-out"),true);
 const state=m.modeState.state as {token:{x:number;y:number;carrier:string|null;lock:Record<string,number>}};
 const h=33.333*Math.PI/180;
 assert.equal(state.token.x,Math.round((123.123456789+1500*Math.cos(h))*1e6)/1e6);
 assert.equal(state.token.y,Math.round((-20.0000004+1500*Math.sin(h))*1e6)/1e6);
 assert.equal(state.token.carrier,null);assert.equal(state.token.lock.a,163);
 const drop=events(m).at(-1)!;assert.equal(drop.modeEvent?.kind,"beacon-drop");assert.equal(drop.ordinal,drop.modeEvent?.seq);
 assert.match(drop.call?.text??"",/dropped the Beacon · tag-out/);
});

console.log("Mode host: 5 proof groups passed");
