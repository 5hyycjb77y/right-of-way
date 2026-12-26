import "./xl-globals";
import assert from "node:assert/strict";
import {northRoad,type Action} from "../station9/job-weather";
import {bankState,fixtures,spills,barrier,touches,installBank} from "../station9/job-bank";
import {practice} from "../machines/free";
import {site} from "../station9/site";
import * as T from "three";
import {createRequire} from "node:module";
const {JSDOM}=createRequire(__filename)("jsdom");
const doc=new JSDOM("<div id='bank'></div>").window.document;
Object.assign(globalThis,{document:doc});
import {installCreek} from "../station9/creek-play";
import {roads,X} from "../station9/creek-grade";
import {Roll} from "../station9/roll";
import {floorAt,tread} from "../station9/footing";
const world=site(),scene=new T.Scene(),root=doc.querySelector("div"),start=world.obstacles.length;
const panel=installCreek(scene,root,{obstacles:world.obstacles,person:()=>undefined},()=>[],()=>({start:540,duration:1800}),{update(){},dispose(){}});
panel.step(0);
const stops=(p:{x:number;y:number})=>scene.userData.bankStops(p.x,p.y);
function drive(y:number){
 const g=practice(["flatbed","pumper"],world),u=g.units[0];
 Object.assign(u.c.pose,{x:-132000,y:y*1000,h:0});
 Object.assign(g.units[1].c.pose,{x:200000,y:200000,h:0});
 for(let j=0;j<480&&u.c.pose.x< -100000;j++)g.step([{throttle:1},{}]);
 return u.c.pose.x;
}
for(const y of roads){
 const chair=new Roll();
 let p={x:X-13,y,z:0},q=p;
 for(let j=0;j<1500&&p.x<X+13;j++)p=chair.step(p,0,1,0,false,a=>floorAt(a.x,a.y),stops).pos;
 for(let j=0;j<600&&q.x<X+13;j++)q=tread(q,.05,0,null,stops)??q;
 const x=drive(y);
 console.log(y,{chair:p.x,person:q.x,flatbed:x/1000});
 assert(p.x>X+12&&q.x>X+12&&x> -101000);
}
panel.step(3000);
assert(panel.c.flood());assert(drive(10)<-114000);
root.querySelectorAll("button")[2].click();
panel.step(5400);assert(!panel.c.flood());assert(drive(10)>-101000);
panel.dispose();assert.equal(world.obstacles.length,start);console.log("Blocked, cleared and driven through. Clean disposal.");
const live=installCreek(scene,root,{obstacles:world.obstacles,person:()=>undefined},()=>[],()=>({start:540,duration:1800}),{update(){},dispose(){}});
const fit=root.querySelectorAll("button")[3];
fit.click();live.step(6);assert(drive(10)<-114000);
fit.click();live.step(12);assert(drive(10)>-101000);
live.dispose();
console.log("Excavation closes road, repaving restores it");
