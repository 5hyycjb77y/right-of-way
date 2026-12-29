import "./xl-globals";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {practice,createUnit,practiceTools} from "../machines/free";
import {freeChoices,type FreeRig} from "../machines/free-fleet";
import {quick} from "../machines/boost";
import {wholeFleet} from "../station9/rides";
import {site,spawn,bays} from "../station9/site";
import {bayRun,coastY,measureBay} from "../station9/bay-run";
import {wheelContacts} from "../station9/tracks";

const world=()=>site(true,false,undefined,true,true,true);
const fixed=world();
const cases=[
 ["flatbed","fits",933,934],["pumper","fits",561,562],["ambulance","fits",828,829],
 ["hazmat","fits",610,563],["tender","fits",433,434],["telehandler","fits",953,954],
 ["broom","buffer",33,34],["reach","hit",0,0],["mixer","hit",833,834]
] as const;
assert.equal(freeChoices.length,cases.length);
for(const [t,state,l,r] of cases){
 const u=createUnit(t,0),reading=measureBay(fixed,u);
 assert.equal(reading.state,state,t);assert.deepEqual([Math.round(reading.left),Math.round(reading.right)],[l,r],t);
 for(let j=0;j<5;j++)assert.equal(measureBay(fixed,u,j).state,state,t+" in bay "+j);
 if(t==="mixer")assert.match(reading.line,/beam/);
 if(t==="reach")assert.match(reading.line,/pier/);
 if(t==="broom")assert.match(reading.line,/33 mm.*60 mm/);
 console.log([t,practiceTools(t).length,wheelContacts(t).length,reading.state,l,r,reading.line].join("\t"));
}
assert.equal(measureBay({obstacles:fixed.obstacles.filter(x=>x.id!=="beam")},createUnit("mixer",0)).state,"unknown");
assert.equal(measureBay({obstacles:[...fixed.obstacles,fixed.obstacles.find(o=>o.id==="beam")!]},createUnit("mixer",0)).state,"unknown");
assert.equal(measureBay(fixed,createUnit("flatbed",0),9).state,"unknown");
const pickup=createUnit("pickup",0);
assert.equal(practiceTools(pickup.t).length,0);
assert.match(bayRun(fixed).begin(pickup),/pit tools/);
function setup(t:FreeRig="flatbed",i=2,offset=0){
 const w=world(),g=spawn(practice([...wholeFleet(["flatbed","pumper"]),"pickup"],w,"quick",quick));
 const n=g.units.findIndex(r=>r.t===t),u=g.units[n];
 if(n!==0)Object.assign(g.units[0].c.pose,{x:-176000,y:22000,h:0});
 Object.assign(u.c.pose,{x:bays[i]*1000+offset,y:10000,h:90});
 const run=bayRun(w),before=g.hash();
 assert.equal(run.hint(u),"");assert.match(run.begin(u),/Frame only/);assert.equal(before,g.hash());
 const tick=(gas:number,steer=0)=>{
  g.step(g.units.map((_,j)=>j===n?{throttle:gas,steer}:{}));
  run.observe(u,g.match.tick,g.match.state.blocked);
 };
 return {w,g,u,n,run,tick};
}
function play(t:FreeRig,i=2,offset=0){
 const {w,g,u,run,tick}=setup(t,i,offset);
 const commands:number[][]=[];
 for(let k=0;k<1200&&run.best(u)===undefined;k++){
  // Same full throttle and coast available to W and the touch pedals.
  const gas=Number(coastY(u)<52800);
  if(commands.at(-1)?.[1]===gas)commands.at(-1)![0]++;else commands.push([1,gas,0]);
  tick(gas);
 }
 assert(run.best(u)!<=200,t+" / "+u.c.pose.y+" / "+run.hint(u)+" / "+u.notice);
 assert.equal(u.c.v,0);assert(w.doors!.doors[i].q>0);assert.match(run.hint(u),/L \d+ \/ R \d+ mm/);
 const score=run.best(u);
 for(let k=0;k<5;k++)tick(0);
 assert.equal(run.best(u),score);
 console.log("DRIVE",t,i+1,offset,JSON.stringify(commands),g.match.tick,run.hint(u));
 const before=g.hash();
 run.cancel();assert.equal(run.hint(u),"");assert.equal(run.best(u),score);assert.equal(g.hash(),before);
}
for(const [t,kind] of cases)if(kind==="fits")play(t);
play("flatbed",1,180);
play("flatbed",3,-150);
{
 // Full throttle into a crosswise pickup must not earn a precision stop.
 const {g,u,run,tick}=setup();
 const peer=g.units.find(r=>r.t==="pickup")!;
 Object.assign(peer.c.pose,{x:71000,y:60750,h:0});
 for(let k=0;k<420;k++)tick(k>=148&&k<153?0:1);
 assert.equal(g.match.state.blocked[u.c.id],g.match.tick-1);
 assert.equal(u.c.v,0);assert(Math.abs(u.c.pose.y-53000)<200);
 assert.match(run.hint(u),/Blocked/);assert.equal(run.best(u),undefined);
 for(let k=0;k<90;k++)tick(0);
 assert.equal(run.best(u),undefined);
 console.log("PASS peer refusal inside target at",u.c.pose.y,"mm, no score after notice expires.");
}
{
 const {w,run,u,tick}=setup();w.doors!.command(2,"shut");
 for(let k=0;k<480;k++)tick(1);
 assert(u.c.pose.y<45450);assert.equal(run.best(u),undefined);
 assert.match(u.notice,/door/);
}
{
 const {run,u,tick,g}=setup();
 tick(1);Object.assign(u.c.pose,{y:53000});u.c.v=0;run.observe(u,g.match.tick+1);
 assert.equal(run.best(u),undefined);assert.match(run.hint(u),/Back clear/);
 run.observe(g.units[1],g.match.tick+2);assert(!run.active(u));
}
{
 const {run,u,tick}=setup();
 for(let k=0;k<780&&u.c.pose.y<43500;k++)tick(1);
 tick(1,.2);assert.match(run.hint(u),/Back clear/);assert.equal(run.best(u),undefined);
}
{
 const {run,u,g}=setup("telehandler");
 for(let j=0;j<266;j++)g.step(g.units.map(o=>o===u&&j===0?{use:["lift"]}:{}));
 assert.equal(u.q.lift,1);run.observe(u,g.match.tick);assert(!run.active(u));
 assert.equal(measureBay(fixed,u).state,"fits");
 assert.equal(u.c.mast,3560);
}
{
 const {run,u,g}=setup("hazmat");
 for(let j=0;j<200;j++)g.step(g.units.map(o=>o===u&&j===0?{use:["mast"]}:{}));
 assert.equal(u.q.mast,1);run.observe(u,g.match.tick);assert(!run.active(u));
 assert.equal(measureBay(fixed,u).state,"hit");
}
{
 const doc=new (createRequire(__filename)("jsdom").JSDOM)("<main/>").window.document;
 Object.assign(globalThis,{document:doc});
 const gates=doc.querySelector("main"),u=createUnit("flatbed",0),run=bayRun(fixed);
 let allowed=false;
 run.mount(gates,u,()=>allowed);
 const b=gates.querySelector("button"),out=gates.querySelector("output");
 assert(!run.active(u));assert(out.hidden);b.click();assert(!run.active(u));
 allowed=true;b.click();assert(run.active(u));assert.equal(b.getAttribute("aria-pressed"),"true");assert(!out.hidden);
 b.click();assert(out.hidden);assert(!run.active(u));
}
console.log("PASS native frame tests, ten-rig XL drives, live doors, turn and jump rejection, mast, quiet start, Pit stop toggle.");
