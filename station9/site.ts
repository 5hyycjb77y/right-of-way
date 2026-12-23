import {wheelContacts} from "./tracks";
import {rails,inside,quay,coastHint} from "./inlet";
import {Berth,decks} from "./klitsa/berth";
import {practice,type Unit} from "../machines/free";
import {handling} from "../shared-driving/pace";
import {Yard} from "../works-xl/filled";
import {worksSite} from "../works-site";
import {station9Grade,station9} from "../works-xl/station-9-grade";
import {support} from "./support";
import {eastHeight} from "./east-grade";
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
import {machineContacts} from "./machine-contacts";
export const yard=new Yard();
export const extraContacts=machineContacts(yard.machines);
const span=(x:number,width:number):[number,number]=>[Math.floor(1000*(x-width/2)),Math.ceil(1000*(x+width/2))];
for(const b of extraContacts)obstacles.push({kind:"box",id:b.id,x:span(b.x,b.width),y:span(b.y,b.depth),
 z:[Math.floor(b.bottom*1000),Math.ceil(b.top*1000)],rotDeg:b.yaw*180/Math.PI});
for(const m of yard.machines)for(const [x,y,r,t] of m.solids??[])wall(m.id,x,y,r-x,t-y);
rails.forEach(([a,b,c,d],i)=>wall("Chester rail "+i,a,b,c-a,d-b));
wall("north",-650,470,1300,1);
wall("east fence",650,-470,1,940);wall("west fence",-651,-470,1,940);
export function site(enabled=false){
 const list=obstacles.filter(o=>!enabled||o.id!=="Chester rail 4");
 if(enabled)for(const [a,b] of [[466,497.2],[502.8,534]])list.push({kind:"box",id:"Chester wing "+a,x:[a*1000,b*1000],y:[-550000,-549000],z:[0,9000]});
 return {base:worksSite().base,obstacles:list,surface:new Berth(enabled)};
}
export function spawn(game:ReturnType<typeof practice>){
 Object.assign(game.units[0].c.pose,{x:73000,y:10000,h:90});
 Object.assign(game.units[1].c.pose,{x:87500,y:18000,h:90});
 return game;
}
export function pose(unit:Unit){
 const {c,t}=unit;
 const x=c.pose.x/1000,y=c.pose.y/1000,h=c.pose.h*Math.PI/180;
 const ride=elevated.get(unit);
 if(ride)return {x,y,h,z:ride.up,pitch:ride.pitch,roll:ride.roll,residual:0,supported:ride.phase==="roof"||ride.phase==="ramp"};
 const aboard=decks.get(unit)?.fit(unit);
 if(aboard)return {x,y,h,...aboard};
 return {x,y,h,...support((x,y)=>inside(x,y,0)?eastHeight(x,y)??ground.heightM(x,y)??quay(y):null,x,y,h,wheelContacts(t))};
}
export function parked(u:Unit){
 const p=pose(u);
 if(u.t!=="flatbed"||Math.abs(u.c.v)>.01||p.y<50.7||p.y>55.55||Math.sin(p.h)<.998||Math.min(...bays.slice(1,4).map(x=>Math.abs(x-p.x)))>.6)return null;
 return p;
}
export function prompt(u:Unit,inlet=false){
 const vessel=decks.get(u);
 if(vessel&&u.c.pose.y< -505000)return vessel.hint();
 const coast=coastHint(u.c.pose.x/1000,u.c.pose.y/1000);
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
