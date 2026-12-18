import site from "./works/works-map.v3.json";
import {districtTrips,roadGraph} from "./works/routes";
import {shiftMm} from "./works/layout";
import type {CrewState} from "./spine/contract";

export const WORKS_DISTRICTS=site.districts;
export const WORKS_ROUTE_GRAPH=roadGraph([...site.lanes]);

export interface WorksPose {x:number;y:number;z:number;h:number;level:string}
export interface WorksPoint {x:number;y:number}
export interface WorksBoard {
 readonly pickup:WorksPoint & {readonly r:number};
 readonly pads:Readonly<Record<string,WorksPoint & {readonly half:number}>>;
}
export interface WorksMapOptions {
 readonly map?:string;
 readonly mode?:string;
 readonly district?:string;
 readonly trip?:number;
 readonly customGrid?:boolean;
}

const BOARD:WorksBoard={
 pickup:{x:0,y:-68000,r:4200},
 pads:{
  "0":{x:-186000,y:10000,half:6000},
  "1":{x:190000,y:10000,half:6000},
 },
};
const DEFAULT_ZONES:Readonly<Record<number,readonly string[]>>={
 0:["zone-crossdock8","zone-crane-yard","zone-rail-spur","zone-channel"],
 1:["zone-forge","zone-batch","zone-dig","zone-channel"],
};
type SpawnRows=Partial<Record<"amber"|"teal"|"neutral"|"footForward",readonly number[][]>>;
const districtById=new Map(site.districts.map(d=>[d.zoneId,d]));

/** Translate a compact W2 pose into its district's W3 site-center frame. */
export function translateWorksPose<T extends {readonly x:number;readonly y:number}>(pose:T,zoneId:string):T{
 const [dx,dy]=shiftMm(zoneId);
 return {...pose,x:pose.x+dx,y:pose.y+dy} as T;
}

function pointAt(path:readonly number[][],fraction:number):WorksPoint{
 const legs=path.slice(1).map((p,i)=>({a:path[i]!,b:p,length:Math.hypot(p[0]!-path[i]![0]!,p[1]!-path[i]![1]!)}));
 const total=legs.reduce((sum,leg)=>sum+leg.length,0);
 if(!(total>0))throw new Error("Time Trial route has no length");
 let remaining=total*Math.max(0,Math.min(1,fraction));
 for(const leg of legs){
  if(remaining<=leg.length||leg===legs.at(-1)){
   const t=leg.length?Math.max(0,Math.min(1,remaining/leg.length)):0;
   return {x:(leg.a[0]!+(leg.b[0]!-leg.a[0]!)*t)*1000,y:(leg.a[1]!+(leg.b[1]!-leg.a[1]!)*t)*1000};
  }
  remaining-=leg.length;
 }
 throw new Error("Time Trial route interpolation failed");
}

function put(c:CrewState,xM:number,yM:number,zM:number,h:number,level="yard"){
 c.pose={x:xM*1000,y:yM*1000,z:zM*1000,h,level};
 c.zones=[level];c.v=0;c.steer=0;c.holdUntil=0;c.pinnedSince=null;c.carrying=false;
 c.mast=c.def.mast?.loweredTop??0;
}

function accessSpawn(zoneId:string):readonly [number,number,number,number]|undefined{
 if(zoneId==="zone-crane-yard")return [-284,166.4,0,90];
 if(zoneId==="zone-forge")return [243,5,0,90];
 return undefined;
}

function boardForDistrict(zoneId:string):WorksBoard{
 const district=districtById.get(zoneId)!;
 const gate=site.gatesM[zoneId as keyof typeof site.gatesM];
 const spawns=district.spawns as unknown as SpawnRows;
 const amber=spawns.amber?.[0]??spawns.neutral?.[0];
 const teal=spawns.teal?.[0]??spawns.neutral?.[1];
 const pad=(p:readonly number[]|undefined,x:number):WorksPoint & {half:number}=>({
  x:(p?.[0]??x)*1000,y:(p?.[1]??gate[1])*1000,half:6000,
 });
 return {pickup:{x:gate[0]*1000,y:gate[1]*1000,r:4200},pads:{
  "0":pad(amber,gate[0]-12),"1":pad(teal,gate[0]+12),
 }};
}

function roadStart(zoneId:string){
 const gate=site.gatesM[zoneId as keyof typeof site.gatesM];
 const node=WORKS_ROUTE_GRAPH.edges.get(gate.join(","));
 const next=node&&[...node.keys()].map(key=>WORKS_ROUTE_GRAPH.points.get(key)!).sort((a,b)=>
  Math.hypot(a[0]!,a[1]!)-Math.hypot(b[0]!,b[1]!))[0];
 const dx=next?next[0]!-gate[0]:-gate[0],dy=next?next[1]!-gate[1]:-gate[1];
 const length=Math.hypot(dx,dy)||1;
 return {x:gate[0],y:gate[1],dx:dx/length,dy:dy/length,heading:Math.atan2(dy,dx)*180/Math.PI};
}

function placeInDistrict(crews:readonly CrewState[],zoneId:string,seed:number){
 const start=roadStart(zoneId);
 crews.forEach((c,i)=>{
  const row=Math.floor(i/2),side=i%2===0?-1:1,along=row*16,across=side*3.25;
  put(c,start.x+start.dx*along-start.dy*across,start.y+start.dy*along+start.dx*across,0,start.heading);
 });
 // A selected foot crew starts at the authored step-free access point. Keep
 // its split-screen partner on the public road approach above.
 const foot=crews.find(c=>c.def.type==="walker"||c.def.type==="chair"),access=accessSpawn(zoneId);
 if(foot&&access)put(foot,...access);
 void seed;
}

function placeAcrossWorks(crews:readonly CrewState[],seed:number){
 const ordinals=[0,0];
 for(const c of crews){
  const team=c.team===0?0:1,ordinal=ordinals[team]++;
  const choices=DEFAULT_ZONES[team]!;
  const zoneId=choices[ordinal%choices.length]!;
  const district=districtById.get(zoneId)!;
  const spawns=district.spawns as unknown as SpawnRows;
  const list=spawns[team===0?"amber":"teal"]??spawns.neutral??[];
  if(!list.length)throw new Error("No authored "+(team===0?"amber":"teal")+" spawn in "+zoneId);
  if(zoneId==="zone-channel"){
   const p=list[team]!;
   put(c,p[0]!,p[1]!,p[2]??0,team===0?0:180);
   continue;
  }
  const start=roadStart(zoneId);
  put(c,start.x,start.y,0,start.heading);
 }
 void seed;
}

function placeTrial(crews:readonly CrewState[],path:readonly number[][],from:string,to:string,seed:number){
 const a=path[0]!,b=path[1]!;
 const length=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);
 if(!(length>0))throw new Error("Time Trial route has no initial direction");
 const dx=(b[0]!-a[0]!)/length,dy=(b[1]!-a[1]!)/length,nx=-dy,ny=dx;
 const heading=Math.atan2(dy,dx)*180/Math.PI;
 const players=crews.filter(c=>c.human).slice(0,2);
 if(players.length===0&&crews[0])players.push(crews[0]);
 const racing=new Set(players);
 let marshal=0;
 for(const c of crews)if(!racing.has(c)){
  put(c,-108+35*marshal++,232,0,0);
 }
 players.forEach((c,i)=>{
  const across=players.length===1?0:(i===0?-3.25:3.25);
  put(c,a[0]!+nx*across,a[1]!+ny*across,0,heading);
 });
 void from;void to;void seed;
}

export interface WorksLayout {
 readonly mapId:"works";
 readonly board:WorksBoard;
 readonly district:string;
 readonly trip?:{readonly index:number;readonly from:string;readonly to:string;readonly lengthM:number;readonly route:readonly string[]};
 readonly gates?:readonly WorksPoint[];
 readonly seed:number;
}

/** Install Works starts and the single board/trial course consumed by the game. */
export function setupWorks(crews:readonly CrewState[],seed:number,options:WorksMapOptions={}):WorksLayout{
 if(options.map!==undefined&&options.map!=="works")throw new Error("Works layout requires the Works map");
 if(options.district!==undefined&&!districtById.has(options.district))throw new Error("Unknown Works district "+options.district);
 const base={mapId:"works" as const,board:options.district?boardForDistrict(options.district):BOARD,district:options.district??"all",seed:seed>>>0};
 if(options.mode==="certified-time-trial"){
  const trips=districtTrips(true).trips;
  const defaultTrip=trips.findIndex(t=>t.from==="zone-crossdock8"&&t.to==="zone-forge");
  const index=options.trip??defaultTrip;
  if(!Number.isInteger(index)||index<0||index>=trips.length)throw new RangeError("Unknown Works Time Trial trip "+index);
  const trip=trips[index]!;
  const gates=Array.from({length:10},(_,i)=>pointAt(trip.pathM,(i+1)/10));
  if(!options.customGrid)placeTrial(crews,trip.pathM,trip.from,trip.to,seed);
  return {...base,trip:{index,from:trip.from,to:trip.to,lengthM:trip.lengthM,route:trip.route},gates};
 }
 if(!options.customGrid){
  if(options.district)placeInDistrict(crews,options.district,seed);
  else placeAcrossWorks(crews,seed);
 }
 return base;
}
