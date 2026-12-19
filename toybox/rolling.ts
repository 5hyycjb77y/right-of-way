import type {Match,Crew} from "../royale/match";
import {position} from "../royale/match";
import {nodes,edge,links,path} from "../royale/roads";
import type {ToyActionPrompt,ToySpec} from "./rules";

export const ROLLING_TOY_SPECS:readonly ToySpec[]=[
 {
  id:"road-train",
  name:"Scheduled Road Train Crossing",
  actionId:"toy-road-train",
  label:"FLAG",
  decisionSec:1.8,
  placement:"West Culvert corridor near (-86.5, -68), r = 59 m (Waves 1-4)",
  why:"Cuts across the main western artery on a 24 s schedule; flag it down to slip past before it blocks rivals.",
 },
 {
  id:"floodgate",
  name:"East Culvert Floodgate",
  actionId:"toy-floodgate",
  label:"OPEN",
  decisionSec:1.6,
  placement:"East Culvert low road near (+58.5, -68), r = 87 m (Waves 1-3)",
  why:"Balances the east corridor: starts closed (+55% wade delay) until one crew taps OPEN, unlocking full speed for everyone.",
 },
 {
  id:"turntable-junction",
  name:"Turntable Junction",
  actionId:"toy-turntable",
  label:"SPIN",
  decisionSec:1.5,
  placement:"West Ring T-Junction (-145, -68), r = 117 m",
  why:"Rotates every 12 s between EW and NS; align it with SPIN for a 22% slingshot exit and swing it sideways behind you.",
 },
 {
  id:"refuge-pad",
  name:"Channel Refuge Pad",
  actionId:"toy-refuge-pad",
  label:"ANCHOR",
  decisionSec:1.5,
  placement:"East Channel Apron (+29.7, -68), r = 58 m (outer fringe of late closes)",
  why:"Holds a crew safe through one close (+6 s shelter, once per crew) at the cost of a 5 s outrigger lock.",
 },
];

function nearestNode(x:number,y:number){
 let best=0,bestD=Infinity;
 for(let i=0;i<nodes.length;i++){
  const d=Math.hypot(nodes[i].x-x,nodes[i].y-y);
  if(d<bestD){bestD=d;best=i}
 }
 return best;
}

const TRAIN_A=nearestNode(-96.3,-68);
const TRAIN_B=nearestNode(-86.5,-68);
const FLOOD_A=nearestNode(48.9,-68);
const FLOOD_B=nearestNode(58.5,-68);
const TURN_NODE=nearestNode(-145,-68);
const REFUGE_NODE=nearestNode(29.7,-68);

export const ROLLING_TOY_NODES={
 trainA:TRAIN_A,
 trainB:TRAIN_B,
 trainEdge:edge(TRAIN_A,TRAIN_B),
 floodA:FLOOD_A,
 floodB:FLOOD_B,
 floodEdge:edge(FLOOD_A,FLOOD_B),
 turnNode:TURN_NODE,
 refugeNode:REFUGE_NODE,
} as const;

export interface RollingToyboxState{
 readonly version:"toybox-2";
 trainPhase:number;
 trainHoldUntil:number;
 trainReady:number;
 trainWarn:boolean;
 trainBlocking:boolean;
 trainOffsetM:number;
 floodOpen:boolean;
 floodResetWave3:boolean;
 turnPhase:number;
 turnAxis:0|1; // 0 = East-West, 1 = North-South
 turnLockUntil:number;
 turnReady:number;
 refugeUsed:boolean[];
 anchorUntil:number[];
 uses:Record<string,number>;
 caught:Record<string,number>;
}

function toyRand(seed:number,salt:number,a:number,b=0){
 let h=(seed^Math.imul(salt+47,0x9e3779b1)^Math.imul(a+23,0x6c8e9cf5)^Math.imul(b+11,0x27d4eb2d))>>>0;
 h=Math.imul(h^(h>>>16),0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);
 return (h^(h>>>16))>>>0;
}

const TRAIN_PERIOD=24;
const TRAIN_WARN_AT=16;
const TRAIN_BLOCK_AT=19;
const TRAIN_END_T=270; // Always clear during Final Wave dash to East/Boundary.
const TURN_PERIOD=12;
const REFUGE_LOCK_S=5;
const REFUGE_SHELTER_S=6;

export function createRollingToybox(seed:number):RollingToyboxState{
 return {
  version:"toybox-2",
  trainPhase:toyRand(seed,301,1)%TRAIN_PERIOD,
  trainHoldUntil:-1,
  trainReady:0,
  trainWarn:false,
  trainBlocking:false,
  trainOffsetM:-28,
  floodOpen:false,
  floodResetWave3:false,
  turnPhase:toyRand(seed,303,1)%TURN_PERIOD,
  turnAxis:0,
  turnLockUntil:-1,
  turnReady:0,
  refugeUsed:Array(8).fill(false),
  anchorUntil:Array(8).fill(-1),
  uses:{"road-train":0,"floodgate":0,"turntable-junction":0,"refuge-pad":0},
  caught:{"road-train":0,"floodgate":0,"turntable-junction":0,"refuge-pad":0},
 };
}

function sameEdge(a:number,b:number,u:number,v:number){
 return (a===u&&b===v)||(a===v&&b===u);
}

export function stepRollingToybox(m:Match){
 const tb=m.toybox;
 if(!tb)return;
 const t=m.t;

 // 1. Scheduled Road Train Crossing (never blocks during final wave >= 270 s).
 const onTrainEdge=m.crews.some(c=>!c.ko&&c.trip&&sameEdge(c.trip.a,c.trip.b,TRAIN_A,TRAIN_B));
 if(t>=TRAIN_END_T){
  tb.trainWarn=false;tb.trainBlocking=false;tb.trainOffsetM=-28;
 }else{
  const cyc=(t+tb.trainPhase)%TRAIN_PERIOD;
  const held=t<tb.trainHoldUntil||onTrainEdge;
  tb.trainBlocking=!held&&cyc>=TRAIN_BLOCK_AT;
  tb.trainWarn=cyc>=TRAIN_WARN_AT&&!tb.trainBlocking;
  if(tb.trainBlocking){
   const u=(cyc-TRAIN_BLOCK_AT+0.5)/(TRAIN_PERIOD-TRAIN_BLOCK_AT);
   tb.trainOffsetM=Math.round((-14+u*28)*100)/100;
  }else if(tb.trainWarn){
   tb.trainOffsetM=-18;
  }else{
   tb.trainOffsetM=-28;
  }
 }

 // 2. East Culvert Floodgate (re-latches once at Wave 3 notice t=115 if empty).
 if(t===115&&!tb.floodResetWave3){
  tb.floodResetWave3=true;
  const onFlood=m.crews.some(c=>!c.ko&&c.trip&&sameEdge(c.trip.a,c.trip.b,FLOOD_A,FLOOD_B));
  if(!onFlood)tb.floodOpen=false;
 }

 // 3. Turntable Junction (rotates every 12 s unless locked by SPIN).
 if(t>=tb.turnLockUntil){
  tb.turnAxis=(Math.floor((t+tb.turnPhase)/TURN_PERIOD)%2) as 0|1;
 }
}

export function rollingToyBlockedEdge(m:Match,u:number,v:number):boolean{
 const tb=m.toybox;
 if(!tb)return false;
 if(tb.trainBlocking&&sameEdge(u,v,TRAIN_A,TRAIN_B)){
  tb.caught["road-train"]++;
  return true;
 }
 return false;
}

export function rollingToyEdgeScale(m:Match,c:Crew,u:number,v:number,count=false):number{
 const tb=m.toybox;
 if(!tb)return 1;
 if(!tb.floodOpen&&sameEdge(u,v,FLOOD_A,FLOOD_B)){
  if(count)tb.caught["floodgate"]++;
  return 1.55;
 }
 if(u===TURN_NODE){
  const dx=Math.abs(nodes[v].x-nodes[u].x),dy=Math.abs(nodes[v].y-nodes[u].y);
  const moveAxis:0|1=dx>=dy?0:1;
  if(moveAxis===tb.turnAxis)return 0.82;
  if(count)tb.caught["turntable-junction"]++;
  return 1.35;
 }
 void c;
 return 1;
}

export function rollingToyAnchored(m:Match,c:Crew):boolean{
 const tb=m.toybox;
 return !!tb&&m.t<tb.anchorUntil[c.i];
}

function crewPos(m:Match,c:Crew){
 return position(c,m.t);
}

export function rollingToyAction(m:Match,seat:number):ToyActionPrompt|undefined{
 const tb=m.toybox;
 if(!tb)return undefined;
 const c=m.crews[seat];
 if(!c||c.ko||c.job||rollingToyAnchored(m,c))return undefined;
 const p=crewPos(m,c);
 const t=m.t;

 // 1. Road Train FLAG
 const trX=(nodes[TRAIN_A].x+nodes[TRAIN_B].x)/2,trY=nodes[TRAIN_A].y;
 if(t<TRAIN_END_T&&(tb.trainWarn||tb.trainBlocking)&&tb.trainReady<=t&&Math.hypot(p.x-trX,p.y-trY)<=28){
  return {actionId:"toy-road-train",label:"FLAG",code:"KeyE"};
 }
 // 2. Floodgate OPEN
 const flX=(nodes[FLOOD_A].x+nodes[FLOOD_B].x)/2,flY=nodes[FLOOD_A].y;
 if(!tb.floodOpen&&Math.hypot(p.x-flX,p.y-flY)<=28){
  return {actionId:"toy-floodgate",label:"OPEN",code:"KeyE"};
 }
 // 3. Turntable SPIN
 const tu=nodes[TURN_NODE];
 if(tb.turnReady<=t&&Math.hypot(p.x-tu.x,p.y-tu.y)<=25){
  return {actionId:"toy-turntable",label:"SPIN",code:"KeyE"};
 }
 // 4. Refuge Pad ANCHOR
 const rf=nodes[REFUGE_NODE];
 if(!tb.refugeUsed[c.i]&&m.wave>=1&&Math.hypot(p.x-rf.x,p.y-rf.y)<=22){
  return {actionId:"toy-refuge-pad",label:"ANCHOR",code:"KeyE"};
 }
 return undefined;
}

export function pressRollingToy(m:Match,c:Crew):boolean{
 const tb=m.toybox;
 if(!tb)return false;
 const prompt=rollingToyAction(m,c.i);
 if(!prompt)return false;
 const t=m.t;

 if(prompt.actionId==="toy-road-train"){
  tb.trainHoldUntil=Math.max(tb.trainHoldUntil,t+4);
  tb.trainReady=t+20;
  tb.trainBlocking=false;
  tb.uses["road-train"]++;
  m.mark(c,"toy","Road Train · flagged 4 s");
  return true;
 }
 if(prompt.actionId==="toy-floodgate"){
  tb.floodOpen=true;
  tb.uses["floodgate"]++;
  m.mark(c,"toy","Floodgate · open for all");
  return true;
 }
 if(prompt.actionId==="toy-turntable"){
  // Align turntable to the crew's desired next road axis (or flip if stationary).
  let want:0|1=(1-tb.turnAxis) as 0|1;
  const target=c.target>=0?c.target:c.offers[c.pick]?.id;
  if(target!==undefined&&target!==TURN_NODE){
   const step=path(TURN_NODE,target)[1];
   if(step!==undefined){
    want=Math.abs(nodes[step].x-nodes[TURN_NODE].x)>=Math.abs(nodes[step].y-nodes[TURN_NODE].y)?0:1;
   }
  }
  tb.turnAxis=want;
  tb.turnLockUntil=t+6;
  tb.turnReady=t+15;
  tb.uses["turntable-junction"]++;
  m.mark(c,"toy","Turntable · aligned "+(want?"NS":"EW"));
  return true;
 }
 if(prompt.actionId==="toy-refuge-pad"){
  tb.refugeUsed[c.i]=true;
  tb.anchorUntil[c.i]=t+REFUGE_LOCK_S;
  c.extra=Math.max(c.extra,REFUGE_SHELTER_S);
  tb.uses["refuge-pad"]++;
  tb.caught["refuge-pad"]++; // Every anchor commits to the 5 s outrigger lock.
  m.mark(c,"toy","Refuge Pad · anchored 5 s (+6 s shelter)");
  return true;
 }
 return false;
}

export function rollingToyBotAct(m:Match,c:Crew){
 const tb=m.toybox;
 if(!tb||m.seats.includes(c.i))return;
 const prompt=rollingToyAction(m,c.i);
 if(!prompt)return;
 const roll=toyRand(m.seed,400+c.i,m.t,m.wave)%100;
 if(prompt.actionId==="toy-road-train"&&roll<65){pressRollingToy(m,c);return}
 if(prompt.actionId==="toy-floodgate"&&roll<70){pressRollingToy(m,c);return}
 if(prompt.actionId==="toy-turntable"){
  const target=c.offers[c.pick]?.id;
  if(target!==undefined&&target!==TURN_NODE){
   const step=path(TURN_NODE,target)[1];
   const want:0|1=step!==undefined&&Math.abs(nodes[step].x-nodes[TURN_NODE].x)<Math.abs(nodes[step].y-nodes[TURN_NODE].y)?1:0;
   if(want!==tb.turnAxis&&roll<62)pressRollingToy(m,c);
  }
  return;
 }
 if(prompt.actionId==="toy-refuge-pad"&&(c.out>0||m.wave>=3)&&roll<45){
  pressRollingToy(m,c);
 }
}

export function edgeLengthM(u:number,v:number){
 return links[edge(u,v)].len;
}
