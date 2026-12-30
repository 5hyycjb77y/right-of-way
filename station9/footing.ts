import {step as domeStep,grade as domeGrade} from "./rain-dome/state";
import {benchTop} from "./yard-frame";
import {freightHeight} from "./freight-road";
import {bridgeFloor} from "./creek-grade";
import {northFloor} from "./north-ground";
import {creekEnabled} from "./creek-view";
import {trailFoot} from "./headwaters";
import {trunkAt} from "./headwaters-trees";
import {roll} from "./hill-road";
import {solid} from "./solid";
import stairs from "./stairs.json";
import {inside,hillHeight} from "./inlet";
import doors from "./doors.json";
import {blocksFoot} from "./machine-contacts";
import {activeYard,extraContacts,ground,yard} from "./site";
import {eastHeight} from "./east-grade";
import {paved,bare} from "./paving";
import {bowlHeight,steelFree,work} from "./bowl";
import {afoot} from "./klitsa/afoot";
import {hop} from "./gait";
import {aloft,standOn} from "./props";

const crossing=creekEnabled()?bridgeFloor:()=>undefined;
export type Foot={x:number;y:number;z:number};
const r=.24;
import {winterSolids} from "./winter";
const fixed=[...winterSolids,...yard.machines.flatMap(m=>m.solids??[])];
const liveFixed=[...winterSolids,...yard.machines.flatMap(m=>m.id==="T05"?m.solids!.slice(2):m.solids??[])];
const flights=stairs.map((s,i)=>{
 const steps=s.steps.map(([x0,x1,z0,z1,h])=>({lo:x0+49.43,hi:x1+49.43,south:43-z1,north:43-z0,h}));
 return {steps,door:i?84.57:61.431,top:s.top};
});
function stationHeight(x:number,y:number,level:number):number|null{
 if(y<45.45-r&&x>60.72+r&&x<85.19-r)return ground.heightM(x,y)??0;
 if(y<46.43+r){
  if(!doors.some(d=>Math.abs(d.x-x)<d.width/2-r))return null;
  return ground.heightM(x,y)??0;
 }
 if(y<63.91-r)return x>60.72+r&&x<85.19-r?0:null;
 for(const {steps,door,top} of flights){
  const first=steps[0],turn=steps[11],last=steps[21];
  if(x<door-.41||x>turn.hi-r)continue;
  if(y<turn.south+r){
   if(Math.abs(x-door)<=.481-r)return 0;
   continue;
  }
  if(y>turn.north-r)continue;
  // The landing joins both flights. Keep the central rail solid between them.
  if(x>=turn.lo)return turn.h;
  if(x<first.lo){
   if(level>3.6)return x>first.lo-1.34&&y>=last.south+r&&y<=last.north-r?top:null;
   return x>door+.5&&(y<first.south+r||y>first.north-r)?null:0;
  }
  if(x<last.lo&&y>=last.south+r&&y<=last.north-r)return top;
  for(const step of steps)if(x>=step.lo&&x<step.hi&&y>=step.south+r&&y<=step.north-r)return step.h;
 }
 return null;
}
function terrain(x:number,y:number,level:number,from?:{x:number;y:number}){
 // The ferry, her ramps and both landings answer for themselves.
 const hers=afoot(x,y,from);
 if(hers!==undefined)return hers;
 if(y>470-r)return trailFoot(x,y,r,trunkAt);
 if(!inside(x,y,r))return null;
 const seat=benchTop(x,y);if(seat!==undefined)return seat;
 const deck=crossing(x,y);if(deck!==undefined)return deck;
 const dz=domeStep(x,y,level,.28);if(dz!==undefined)return dz;
 const bowl=bowlHeight(x,y);
 if(bowl!==undefined)return blocksFoot(steelFree,x,y,r)?null:bowl;
 if(x>49.43-r&&x<91.01+r&&y>43-r&&y<72+r)return stationHeight(x,y,level);
 if(activeYard?activeYard.blocks(x,y,r,!!work):blocksFoot(work?extraContacts.filter(b=>!b.id.startsWith("Astrodome / ")):extraContacts,x,y,r))return null;
 for(const [a,b,c,d] of activeYard?liveFixed:fixed)if(x>a-r&&x<c+r&&y>b-r&&y<d+r)return null;
 return standOn(x,y,level,northFloor(x,y)??eastHeight(x,y)??Math.max(ground.heightM(x,y)??hillHeight(x,y)+bare(x,y),paved(x,y))+roll(x,y));
}
function height(x:number,y:number,level:number,from?:{x:number;y:number}){
 const z=terrain(x,y,level,from);
 return z===null||solid(x,y,z+.26,z+2.03,.28)?null:z;
}
export function floorAt(x:number,y:number){
 const road=domeGrade(x,y);
 if(road!==undefined)return height(x,y,road);
 const z=height(x,y,0);
 return z!==null&&(z<=.05||z===freightHeight(x,y)||z===northFloor(x,y)||crossing(x,y)!==undefined||x>=236||y< -430||y>330)?z:null;
}
/**
 * One step, or a sixtieth of a second of a leap. `lift` is how far the boots are above the ground under them, or null on it.
 * On the ground a kerb is the most anyone climbs. Off it they pass over anything lower than their boots, and come down on it
 * if it is no deeper than a jump back up, or they are up on something they climbed. Null is something in the way.
 */
export function tread(from:Foot,dx:number,dy:number,lift:number|null,stops:(p:Foot)=>boolean):Foot|null{
 const p={x:from.x+dx,y:from.y+dy},z=lift===null?footing(p,from):height(p.x,p.y,from.z,from);
 if(z===null||(lift===null?Math.abs(z-from.z)>.205:z>from.z+lift+.02||from.z-z>(aloft(from)?3:hop)))return null;
 const to={...p,z};return stops(to)?null:to;
}
export function footing(p:{x:number;y:number},previous:Foot){
 const z=height(p.x,p.y,previous.z,previous);
 return z!==null&&Math.abs(z-previous.z)<=.205?z:null;
}
