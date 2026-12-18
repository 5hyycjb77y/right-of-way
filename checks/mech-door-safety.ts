import assert from "node:assert/strict";
import {buildWorld} from "../world";
import {createDoors,initDoors,BAY_TRIM_HALF_MM} from "../mech/safety";
import {machine,walker} from "../garage";
import {Button,type Match} from "../spine/contract";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
const c:any={id:"test",def:machine("flatbed"),pose:{x:-16000,y:-14000,h:90,z:0,level:"yard"},v:0,mast:0};
const m={model:buildWorld(),mech:new Map(),crews:[c],state:{},tick:0} as unknown as Match;
const d=createDoors();initDoors(m);
const q=m.state.doors["bay-w-south"],angle=()=>q.halves[0].angle;
const costs:number[]=[];
function step(n:number){
 for(let i=0;i<n;i++){
 const t=performance.now();const logs=d.preStep!(m);m.tick++;costs.push(performance.now()-t);
 if(logs.some(r=>r.call?.text.includes("not proven")))throw Error(JSON.stringify(logs).slice(0,1100));
 if(logs.some(r=>r.call))console.log(m.tick,logs.map(x=>x.call?.text).filter(Boolean));
 }}
step(1);q.target=88;step(165);console.log("fully open",q.halves.map((h:any)=>h.angle));assert.equal(angle(),88);
q.target=0;step(50);assert(angle()<88);c.pose.y=-13000;let start=m.tick;step(1);assert(q.reversing);
while(angle()<88&&m.tick-start<=120)step(1);
console.log("reversal ticks",m.tick-start);assert.equal(angle(),88);assert(m.tick-start<=120);
c.pose.y=-14000;q.target=0;step(155);assert(angle()<6);
m.state.travel={test:{vehicle:walker,start:{x:-16000,y:-8000,headingDeg:90},segments:[{kind:"straight",length:4000}]}};
const interrupted=d.preStep!(m);m.tick++;assert(interrupted.some(e=>e.call?.text==="Photo-eye interrupted"&&e.call?.ref?.includes("swept-path")));assert(q.reversing);
m.state.travel={};step(119);assert.equal(angle(),88);console.log("Swept-only interruption, reopened within 120 ticks from near shut");
q.target=0;step(165);assert.equal(angle(),0);
const late=checkSweptPath({vehicle:c.def,start:{x:-16000,y:-14000,headingDeg:90},segments:[{kind:"straight",length:4200}],obstacles:d.obstaclesFor!(m,c)});
console.log("late envelope",late.state);assert.equal(late.state,"blocked");assert.equal(q.halves[0].angle,0);
q.target=88;step(160);q.target=0;step(40);const frozen=angle();q.powered=false;step(10);assert.equal(angle(),frozen);
// The crank operator stands on the apron, clear of the new jamb and leaf.
c.def=walker;c.pose.x=-16000-BAY_TRIM_HALF_MM-500;c.pose.y=-6800;
for(let i=0;i<10;i++){d.onAction!(m,c,Button.Use,{buttons:8,throttle:0,steer:0,action:{crank:true,open:true}});step(1)}
assert(angle()>frozen);costs.sort((a,b)=>a-b);console.log({frozen,cranked:angle(),median:costs[costs.length>>1],p95:costs[Math.floor(.95*costs.length)],max:costs.at(-1)});
