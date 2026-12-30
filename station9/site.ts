import {stadium,grade as stadiumGrade} from "./rain-dome/state";
export {eyeClear} from "./eye-clear";
import {dressing} from "./neon";
import {creekEnabled} from "./creek-view";
import {northFloor} from "./north-ground";
export const neon=dressing(creekEnabled());
import {forest} from "./tree-solids";
import {park} from "./rides";
import {wheelContacts} from "./tracks";
import {rails,inside,hillHeight,coastHint} from "./inlet";
import {Berth,decks} from "./klitsa/berth";
import {moor} from "./klitsa/afoot";
import {displayNotice,practice,type Unit} from "../machines/free";
import {isTouchViewport} from "../web/viewport";
import {isYardRig} from "../machines/free-fleet";
import {handling} from "../shared-driving/pace";
import {Yard} from "../works-xl/filled";
import type {Machine,Rect} from "../works-xl/machine";
import {worksSite} from "../works-site";
import {station9Grade,station9} from "../works-xl/station-9-grade";
import {support} from "./support";
import {headwaters,height as hills} from "./headwaters";
import {roll} from "./hill-road";
import {eastHeight} from "./east-grade";
import {shore,solids} from "./far-shore";
import {paved,bare} from "./paving";
import {stops} from "./lot";
import {blocks} from "./props";
import type {RoofRunPose} from "./ramp-contract";
export const elevated=new WeakMap<Unit,RoofRunPose>();
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import doors from "./doors.json";
export const ground=station9Grade(),bays=doors.map(d=>+d.x.toFixed(3));
if(bays.some((x,i)=>x!==station9.bays[i]))throw Error("grade misalignment");
const obstacles:PathObstacle[]=[];
function wall(id:string,x:number,y:number,w:number,d:number,z=0){obstacles.push({kind:"box",id,x:[Math.round(1000*x),Math.round(1000*(x+w))],y:[Math.round(y*1000),Math.round((y+d)*1000)],z:[z,9000]})}
const bounds=[60.60,...doors.flatMap(d=>[d.x-d.width/2,d.x+d.width/2]),85.30];
for(let i=0;i<bounds.length;i+=2)wall("pier"+i,bounds[i],45.45,bounds[i+1]-bounds[i],.98);
for(const d of doors)wall(d.mark,d.x-d.width/2,d.y-.1,d.width,.2,Math.round(1000*d.height));
wall("beam",60.60,45.60,24.7,.26,4150);
wall("west",60.50,43,.22,21);wall("east",85.19,43,.22,21);
wall("rear",60.5,63.91,25,.2);wall("west wing",49.43,43,11.07,29);wall("east wing",85.41,43,5.6,29);
wall("north rooms",60.5,64.11,24.91,7.9);
import {winter,winterSolids} from "./winter";
winterSolids.forEach(([x,y,r,t],i)=>wall("Rotary Square "+(i+1),x,y,r-x,t-y));
// Ordinary surface driving may climb the approach but cannot cross the retaining face.
wall("Launch lip",235.96,80.06,.08,31.88);
import {LiveYard} from "./live-yard";
export let activeYard:LiveYard|undefined;
export function startYard(list:PathObstacle[]){
 const drive=new LiveYard(yard.machines);drive.connect(list,extraContacts);return activeYard=drive;
}
import {machineContacts} from "./machine-contacts";
// The Astrodome stands where the race keeps one farm. Free drive moves that farm 82 m south, and the race map stays as recorded.
const race=new Yard(),south=([x,y,u,v]:Rect):Rect=>[x,y-82,u,v-82];
export const yard=Object.assign(race,{machines:race.machines.map((m):Machine=>
 // Open the furnace reservation to the actual steel and moving load.
 m.id==="T01"?{...m,solids:[]}:m.id!=="loop-farm--1--154"?m:{...m,
 area:south(m.area),solids:m.solids!.map(south),build:box=>m.build!((x,y,...rest)=>box(x,y-82,...rest))})});
import {supports,dome} from "./dome";
export const extraContacts=machineContacts(yard.machines).concat(supports);
const span=(x:number,width:number):[number,number]=>[Math.floor(1000*(x-width/2)),Math.ceil(1000*(x+width/2))];
for(const b of extraContacts)obstacles.push({kind:"box",id:b.id,x:span(b.x,b.width),y:span(b.y,b.depth),
 z:[Math.floor(b.bottom*1000),Math.ceil(b.top*1000)],rotDeg:b.yaw*180/Math.PI});
for(const m of yard.machines)for(const [x,y,r,t] of m.solids??[])wall(m.id,x,y,r-x,t-y);
rails.forEach(([a,b,c,d],i)=>wall("Chester rail "+i,a,b,c-a,d-b));
// The wider walking gate still has a low overhead sign, not a truck lane.
obstacles.push({kind:"box",id:"Walking path sign",x:span(465.46,.16),y:span(-547,4.46),z:[2410,3490]});
wall("north",-650,470,1300,1);
// The table, the chairs and the timber on Chester's lot. All of them stand well clear of the drive.
for(const t of stops)obstacles.push({kind:"box",id:t.name,x:span(t.x,t.w),y:span(t.y,t.d),z:[0,Math.round(t.h*1000)],rotDeg:t.yaw*180/Math.PI});
// The plant yard. Trucks pass under what is high enough and roll over a container's floor.
for(const b of blocks)if(b.hi>.2)obstacles.push({kind:"box",id:b.id,x:[Math.round(b.l*1000),Math.round(b.r*1000)],y:[Math.round(b.b*1000),Math.round(b.t*1000)],z:[Math.round(b.lo*1000),Math.round(b.hi*1000)]});
wall("east fence",650,-470,1,940);wall("west fence",-651,-470,1,940);
import {yardSteel} from "./crane";
import {activateBowl,bowlHeight,steelFree,type Bowl} from "./bowl";
import {Doorkeeper} from "./doorkeeper";
/** doors hangs the five folding doors in the bays. Without it the bays stand open, as every drive recorded before there were doors expects. */
export function site(enabled=false,crane=false,job?:Bowl,landing=false,street=false,doors=false){
 activeYard=undefined;
 activateBowl(job);
 shore.open=enabled&&landing&&street;
 const list=obstacles.filter(o=>(!enabled||o.id!=="Chester rail 4")&&(!(job||stadium)||!o.id.startsWith("Astrodome / ")));
 list.push(...forest.trucks);
 if(typeof location!=="undefined"&&new URLSearchParams(location.search).get("map")==="works-xl")list.push(...neon.trucks);
 if(job)for(const b of steelFree)list.push({kind:"box",id:b.id,x:span(b.x,b.width),y:span(b.y,b.depth),z:[0,Math.round(b.top*1000)]});
 if(crane)for(const b of yardSteel){
  list.push({kind:"box",id:b.id,x:span(b.x,b.width),y:span(b.y,b.depth),z:[0,Math.round(1000*b.top)]});
  if(!extraContacts.includes(b))extraContacts.push(b);
 }
 if(enabled)for(const [a,b] of [[466,497.2],[502.8,534]])list.push({kind:"box",id:"Chester wing "+a,x:[a*1000,b*1000],y:[-550000,-549000],z:[0,9000]});
 if(shore.open)for(const b of solids)list.push({kind:"box",id:"Malahat / "+b.id,x:span(b.x,b.w),y:span(b.n,b.d),z:[0,9000],rotDeg:b.turn*180/Math.PI});
 return {base:worksSite().base,obstacles:list,surface:moor(new Berth(enabled,landing,shore.open)),...doors?{doors:new Doorkeeper()}:{}};
}
export function spawn(game:ReturnType<typeof practice>){
 Object.assign(game.units[0].c.pose,{x:73000,y:10000,h:90});
 Object.assign(game.units[1].c.pose,{x:87500,y:18000,h:90});
 park(game.units);
 return game;
}
// What the tyres stand on. checks/ground-truth compares it with the drawn scene.
export function surfaceAt(x:number,y:number){
 if(!inside(x,y,0))return null;
 return stadiumGrade(x,y)??northFloor(x,y)??bowlHeight(x,y)??eastHeight(x,y)??Math.max(ground.heightM(x,y)??hillHeight(x,y)+bare(x,y),paved(x,y))+roll(x,y);
}
/** The ground a camera must stay above, on or off the road. */
export const lookGround=(x:number,y:number)=>y>470&&headwaters()?hills(x,y):Math.max(surfaceAt(x,y)??-6,y<-430?hillHeight(x,y):-6);
/** Not in the bays or aboard the ferry, where the view has its own framing. */
export const openRoad=(x:number,y:number)=>!(x>58&&x<88&&y>30&&y<68)&&!(x>480&&x<520&&y<-546&&y>-772);
// The yard rigs are modelled inside their swept envelopes, clear of the floor. Draw them down onto their tyres.
export const tyreLift=(t:Unit["t"])=>isYardRig(t)?t==="mixer"?.008:.051:0;
export function pose(unit:Unit){
 const {c,t}=unit;
 const x=c.pose.x/1000,y=c.pose.y/1000,h=c.pose.h*Math.PI/180;
 const ride=elevated.get(unit);
 if(ride)return {x,y,h,z:ride.up,pitch:ride.pitch,roll:ride.roll,residual:0,supported:ride.phase==="roof"||ride.phase==="ramp"};
 const aboard=decks.get(unit)?.fit(unit);
 if(aboard)return {x,y,h,...aboard};
 return {x,y,h,...support(surfaceAt,x,y,h,wheelContacts(t))};
}
export function parked(u:Unit){
 const p=pose(u);
 if(u.t!=="flatbed"||Math.abs(u.c.v)>.01||p.y<50.7||p.y>55.55||Math.sin(p.h)<.998||Math.min(...bays.slice(1,4).map(x=>Math.abs(x-p.x)))>.6)return null;
 return p;
}
/** The prompt for where the truck is, or nothing when the nearest thing with a prompt is behind it or a long way off. */
export function nearby(u:Unit){
 const {x,y,h}=u.c.pose,E=73-x/1000,N=53-y/1000,d=Math.hypot(E,N),back=u.c.v<0?-1:1;
 // Driving home counts as near once Station 9 is ahead and closer than the dig.
 const homeward=back*(E*Math.cos(h*Math.PI/180)+N*Math.sin(h*Math.PI/180))>0&&d<Math.hypot(x/1000-dome.x,y/1000-dome.y);
 const line=prompt(u,true);
 return d>48&&!homeward&&line.startsWith("Station 9")?"":line;
}
const machineNames:Record<string,string>={T02:"mixer",T03:"digger",T04:"lift bridge",T05:"freight line",T06:"scissor lift",T07:"tower crane",T08:"big door",T09:"conveyor",T10:"loading dock",T11:"valve bench",T12:"cam organ",T13:"hinged wall",T14:"angled bay",T15:"service yard",T16:"link bridge",T17:"yard lift",T18:"roof vent",T19:"glass block",T20:"rolling bridge",T21:"plant room",T22:"grain tower",T23:"bending machine",T24:"creek paddle"};
/** What stopped you, by a name you can see from the cab. The game names what it hit by its part number. */
export function plain(s:string){
 if(s.startsWith("No support"))return "No road there · Go back the way you came";
 const hit=/^(?:60 mm buffer|Blocked(?: ahead)?) · (.+)$/.exec(s);if(!hit)return displayNotice(s);
 const id=hit[1],bay=/^(Bay \d door)(, held shut)?$/.exec(id);
 if(bay)return bay[2]?bay[1]+" is held shut · "+(isTouchViewport()?"Let it open first":"O lets it open"):bay[1]+" · Wait for it to fold";
 if(/^T01(?:\/|$)/.test(id))return "Too close to the forge gantry's "+(id.includes("parked")?"hanging load":id.endsWith("/1")?"pour bed":"steel legs")+" · Back off";
 const name=/^Chester wing/.test(id)?"the quay fence":/^Chester rail/.test(id)?"the rail":/^(north|south|east|west|rear|beam|pier\d+|Launch lip)$/.test(id)?"the wall":/^D\d+-/.test(id)?"the door":
  displayNotice(id).replace(/^Malahat \/ |\s*\([^)]*\)/g,"").replace(/\/.*$/,"").replace(/[-\s]*-?\d+(\.\d+)?/g,"").replace(/-/g," ").trim();
 // Some steel only has a drawing mark.
 return "Too close to "+(/^the |^Rotary|^Malahat/.test(name)?name:"the "+(machineNames[id.slice(0,3)]??(name.length>2?name.toLowerCase():"steelwork")))+" · Back off";
}
export function prompt(u:Unit,inlet=false){
 if(Math.hypot(u.c.pose.x/1000-dome.x,u.c.pose.y/1000-dome.y)<112)return stadium?"":"Open Astrodome  ·  Free Drive";
 const vessel=decks.get(u);
 // Ashore at Malahat the pier is hers and the causeway is the street's.
 if(vessel&&u.c.pose.y< -505000&&u.c.pose.x>(u.c.pose.y< -700000?484000:465000))return vessel.hint();
 if(u.c.pose.y< -700000)return coastHint(u.c.pose.x/1000,u.c.pose.y/1000,u.c.pose.h*Math.PI/180);
 if(vessel?.crossed)return "Home · Turn round on the quay, then blue north to Station 9";
 // She lies asleep with her gate shut for any other rig, so say so before the driver waits for her.
 if(u.t!=="flatbed"&&u.c.pose.x>465000&&u.c.pose.x<535000&&u.c.pose.y< -470000&&u.c.pose.y> -550000)return "The Klitsa only takes the dump truck · V goes back to it";
 const coast=coastHint(u.c.pose.x/1000,u.c.pose.y/1000,u.c.pose.h*Math.PI/180,u.metres>150);
 if(coast==="519 Chester · South hill")return "519 Chester · "+(u.c.v?"Stop anywhere you like":(isTouchViewport()?"Exit cab":"E")+" to step out");
 if(coast&&(inlet||u.c.pose.y< -245000))return coast;
 if(u.t!=="flatbed")return Math.abs(u.c.v)>.01?"W / S  ·  Drive and brake     A / D  ·  Steer":"E  ·  Exit cab and explore";
 if(parked(u))return "Parked  ·  E to step out";
 const {x,y,h}=pose(u),d=Math.hypot(x-73,y-53);
 if(Math.hypot(x-winter.x,y-winter.y)<53)return u.c.v?"Winter Wheel  ·  Rotary Square":"Rotary Square  ·  E to explore";
 if(d>48)return "Station 9  ·  "+Math.round(d)+" m  ·  "+["E","NE","N","NW","W","SW","S","SE"][(Math.round(Math.atan2(53-y,73-x)*4/Math.PI)+8)%8];
 if(x<60||x>86||y>65)return "Station 9  ·  Approach the south doors from North Road";
 if(y>55.55)return "E  ·  Exit when stopped    /    Stairs at the back";
 if(y>=50.7)return Math.abs(u.c.v)>.01?"Stop here":"E  ·  Exit cab and explore";
 const v=u.c.v,brake=u.c.def.accel*handling.brake*handling.brakeScale;
 // Predict a throttle release in the same 60 Hz steps as the driving referee.
 const ticks=Math.max(0,Math.floor(v*60/brake));
 const stop=y+Math.sin(h)*(ticks*v-brake*ticks*(ticks+1)/120)/60000;
 if(Math.sin(h)>.998&&bays.slice(1,4).some(b=>Math.abs(x-b)<=.6)){
  if(stop>=50.7)return "Release W now  ·  Coast to a stop";
  if(y>34)return "Bay 0"+(1+bays.findIndex(b=>Math.abs(x-b)<=.6))+"  ·  Release W in "+Math.ceil(50.7-stop)+" m";
 }
 return "Park in bay 02–04  ·  "+Math.round(d)+" m  ·  Follow the yellow lines";
}
