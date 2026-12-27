import assert from "node:assert/strict";
import {WheelBoard} from "../station9/wheel-board";
import {RoadToys} from "../station9/road-toys";
import {practice} from "../machines/free";
import {site} from "../station9/site";
const ride=new WheelBoard();
let rings=0;
function run(ticks:number){while(ticks--)if(ride.step())rings++}
function level(i:number){
 assert(Math.abs(Math.cos(ride.turn+i*Math.PI/6)-1)<1e-9);
 assert.equal(ride.deck,1);assert.equal(ride.button,"Board");
}
for(let i=0;i<12;i++){
 ride.call(i);run(360);level(i);
 ride.press();run(90);assert(ride.aboard);
 ride.press();run(540);assert.equal(ride.button,"Release brake");
 const peak=ride.turn;run(720);assert.equal(ride.turn,peak);
 assert(Math.abs(Math.cos(peak+i*Math.PI/6)+1)<1e-9);
 ride.press();run(630);level(i);assert(!ride.aboard);
}
assert.equal(ride.laps,12);assert.equal(rings,24);
console.log("All 12 cabins reached the plate, held at zenith and returned. Two double-chime events per lap.");
const world=site(true,false,undefined,true,true,true),game=practice(["flatbed","flatbed"],world),[u,v]=game.units;
Object.assign(v.c.pose,{x:87500,y:18000,h:90});
const toys=new RoadToys(game,world);
const move=(x:number,y:number,h=90)=>Object.assign(u.c.pose,{x:x*1000,y:y*1000,h});
move(-170,215);assert(!toys.pull());move(-170,228);assert(toys.pull());
for(let i=0;i<32;i++)toys.foot();
assert.equal(toys.armAngle,0);assert(toys.pull());
for(let i=0;i<35;i++)toys.foot();
assert.equal(toys.armAngle,90);assert(!toys.gateClosed);
console.log("A cab over the detector prevented closure. Both foot pulls accepted after clearance.");
move(0,163);assert(toys.canRefill(0));toys.seedFoam();
assert.equal(toys.foam.length,2);assert(!toys.canRefill(0));
move(0,177);
const press=()=>toys.step([],{seat:0,actionId:toys.prompt(0)!.actionId});
press();assert.equal(toys.foam.length,0);assert.equal(toys.cleared,2);
move(.35,185);u.c.v=5000;for(let i=0;i<36;i++)toys.step([]);
assert(toys.jet!.centre>0);const partial=toys.coverage;assert(partial>0&&partial<1);
u.c.v=-5000;for(let i=0;i<25;i++)toys.step([]);
assert(toys.coverage>partial);
for(let i=0;i<150;i++){u.c.v=4000;toys.step([])}
assert.equal(toys.coverage,1);
move(0,200);u.c.v=0;toys.step([]);assert.equal(toys.coverage,0);
move(0,163);assert(toys.canRefill(0));toys.seedFoam();assert.equal(toys.foam.length,2);
console.log("WASH cleared two obstacles. Off-centre aim, forward/reverse rinse, star, mud reset and manual refill passed.");
move(0,242.93);
for(let k=0;k<5;k++){
 press();for(let n=1;n<60;n++)toys.step([]);
 assert.equal(toys.degrees,90*(k+1)%360);
}
toys.dispose();
console.log("Five successive turns reached 90, 180, 270, 0 and 90 degrees.");
