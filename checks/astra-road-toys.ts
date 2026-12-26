import assert from "node:assert/strict";
import * as T from "three";
import {createRequire} from "node:module";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {practice,createUnit} from "../machines/free";
import {freeChoices,type FreeRig} from "../machines/free-fleet";
import {prefilterSweptObstacles} from "../spatial";
import {site,extraContacts,surfaceAt} from "../station9/site";
import {posedVehicle} from "../mech/bodies";
import {Roll} from "../station9/roll";
import {footing,floorAt} from "../station9/footing";
import {roadSites,RoadToys,envelope,purge} from "../station9/road-toys";
import {buildRoadToys,mountRoadToys} from "../station9/road-toys-view";
import {xl,edges,segment} from "../works-xl/track";
import {handling} from "../shared-driving/pace";

const world=site(true,false,undefined,true,true,true),base=world.obstacles.length,footCount=extraContacts.length;
function trial(type:FreeRig="flatbed"){
 const game=practice([type,"flatbed"],world),[u,v]=game.units;
 Object.assign(v.c.pose,{x:87500,y:18000,h:90});
 const toys=new RoadToys(game,world,extraContacts);
 const tap=(seat=0)=>({seat,actionId:toys.prompt(seat)!.actionId});
 return {game,u,v,toys,tap,finish(){
  toys.dispose();assert.equal(world.obstacles.length,base);assert.equal(extraContacts.length,footCount);
 }};
}
const gas={throttle:1},near=(a:number,b:number,eps=1e-5)=>assert(Math.abs(a-b)<eps,a+" vs "+b);

// Check real lane records, frontage and grade. One boom only on the seven-metre lane.
for(const card of Object.values(roadSites)){
 const ok=Object.entries(edges).some(([id,e])=>{
  const a=segment(id,e.a),x=card.x-a.x,y=card.y-a.y,s=x*a.dx+y*a.dy;
  return a.lane===card.lane&&a.width===(card===roadSites.turn?10:7)&&x*a.dy===y*a.dx&&s>=0&&s<=a.len;
 });
 assert(ok,card.lane);assert(!xl.alwaysKeepToyBlockedParentLaneIds.includes(card.lane));
 assert.equal(surfaceAt(card.x,card.y),.026);assert.equal(floorAt(card.x,card.y),.026);
}
const transport=freeChoices.map(({type})=>({type,...envelope(createUnit(type,0))}));
assert.equal(transport.length,9);
assert.equal(transport.reduce((a,b)=>a.length>b.length?a:b).type,"hazmat");
assert.equal(transport.reduce((a,b)=>a.height>b.height?a:b).type,"reach");
assert.deepEqual(transport.filter(r=>!r.centredSpin).map(r=>r.type).sort(),["hazmat","reach","tender"]);
for(const r of transport){
 const {u,toys,tap,finish}=trial(r.type);
 assert(r.boom&&r.wash);
 const dims=[r.length,r.width,r.height].join(" × ");
 console.log(r.type,dims,"mm ·",r.centredSpin?"spin":"through only");
 // Centreline passes on both 7 m legs, the 10 m crossroad and the straight deck bypass.
 for(const [x,y,headingDeg,length] of [[0,156000,90,110000],[0,265000,-90,110000],
    [-170000,242000,-90,53000],[-170000,187000,90,54000],[12000,245000,180,188000]]){
  const start={x,y,headingDeg},vehicle=u.c.def,segments=[{kind:"straight" as const,length}];
  const obstacles=prefilterSweptObstacles(vehicle,start,segments,world.obstacles,60);
  const check=checkSweptPath({vehicle,start,segments,obstacles});
  assert.equal(check.state,"clear",r.type+" "+headingDeg+" "+JSON.stringify(check.firstContact));
  assert(check.clearance.every(c=>c.lower>=60));
 }
 if(r.type==="reach"){
  const start={x:0,y:166000,headingDeg:90},vehicle=posedVehicle(u.c,u.c.def.mast!.raisedTop);
  const segments=[{kind:"straight" as const,length:33000}],obstacles=prefilterSweptObstacles(vehicle,start,segments,world.obstacles,60);
  assert.equal(checkSweptPath({vehicle,start,segments,obstacles}).firstContact?.obstacle,"Wash lintel");
 }
 const offset=(r.a+r.b)/2;
 Object.assign(u.c.pose,{x:0,y:245000-offset,h:90});
 assert.equal(toys.prompt(0)?.label,r.centredSpin?"SPIN":undefined);
 if(r.centredSpin){
  const entry={...u.c.pose};
  for(let k=0;k<4;k++){
   toys.step([gas],tap());
   assert.equal(toys.spinning,0);
   for(let t=1;t<60;t++){
    toys.step([{throttle:1,steer:1}]);
    assert.equal(u.c.v,0);near(Math.hypot(u.c.pose.x,u.c.pose.y-245000),offset);
   }
   assert.equal(toys.spinning,undefined);assert.equal(u.c.pose.h,(k*90+180)%360);
   if(!k){near(u.c.pose.x,offset);near(u.c.pose.y,245000)}
  }
  assert.deepEqual(u.c.pose,entry);
 }
 finish();
}
{
 const {u,v,toys,tap,finish}=trial();
 Object.assign(u.c.pose,{x:0,y:242930,h:90});Object.assign(v.c.pose,{x:0,y:255000,h:-90});
 toys.step([],tap());assert.equal(toys.spinning,undefined);
 Object.assign(v.c.pose,{x:0,y:258500,h:-90});v.c.v=8000;
 toys.step([{},gas],tap());
 assert.equal(floorAt(0,245),null);
 for(let k=0;k<30;k++)toys.step([gas,gas]);
 assert.equal(v.c.v,0);assert(v.c.pose.y>=257400);
 for(let k=0;k<29;k++)toys.step([gas,gas]);
 assert.equal(floorAt(0,245),.026);
 finish();
}
{
 const walls=[[-3400,200000],[0,242000],[0,175000],[3510,188000],[0,246000],[0,187000],[0,190000]]
  .map(([x,y],i)=>({x,y,id:"wall"+i,until:i===6?9:90}));
 assert.equal(purge(walls,10,187000,1),2);
 assert.deepEqual(walls.map(w=>w.until),[10,10,90,90,90,90,9]);
 assert.equal(purge(walls,11,187000,-1),1);
}
{
 const {u,toys,finish}=trial();
 Object.assign(u.c.pose,{x:0,y:178660,h:90});
 const max=u.c.def.maxSpeed*handling.speedScale;
 u.c.v=max;
 for(let k=0;k<90;k++){toys.step([gas]);near(u.c.v,max*.85);assert.equal(toys.drag(0),89-k)}
 toys.step([gas]);assert(u.c.v>max*.85);
 finish();
}
function run(){
 const {u,game,toys,tap,finish}=trial();
 Object.assign(u.c.pose,{x:0,y:160000,h:90});
 toys.seedFoam();assert.equal(toys.foam.length,2);
 assert.equal(floorAt(-1.65,207),null);assert.equal(floorAt(4.1,187),null);
 const events:string[]=[];
 while(game.match.tick<1200){
  const p=toys.prompt(0);
  if(p)events.push(game.match.tick+" "+p.label);
  toys.step([gas],p?tap():undefined);
  if(toys.degrees===90&&!toys.spinning)break;
 }
 assert.deepEqual(events.map(e=>e.split(" ")[1]),["WASH","SPIN"]);assert.equal(toys.foam.length,0);
 assert.equal(floorAt(-1.65,207),.026);
 assert.equal(toys.cleared,2);assert.equal(toys.degrees,90);assert.equal(u.c.pose.h,180);
 for(let k=0;k<135;k++)toys.step([gas]);
 assert(u.c.pose.x<0);assert(Math.abs(u.c.pose.y-245000)<300);
 // A full-speed left from the westbound perimeter, then south onto the escape road.
 for(let n=0;n<1200&&u.c.pose.x> -158200;n++)toys.step([gas]);
 assert(u.c.pose.x<= -158200);
 for(let n=0;n<114;n++)toys.step([{throttle:1,steer:1}]);
 for(let n=0;n<250&&!toys.prompt(0);n++)toys.step([gas]);
 assert.equal(toys.prompt(0)?.label,"DROP");events.push(game.match.tick+" DROP");
 toys.step([gas],tap());assert(toys.gateClosed);assert.equal(game.match.log.length,0);
 const trace={events,pose:{...u.c.pose},hash:game.hash()};
 finish();return trace;
}
const trace=run();assert.deepEqual(run(),trace);console.log("Repeatable approach",trace);
for(const blocked of [true,false]){
 const {u,v,toys,tap,finish}=trial();
 const scene=new T.Scene(),view=buildRoadToys(scene,toys);
 for(const id of ["boom-gate","arm","turn-deck","deck","wash-arch","brushA","brushB"])assert(scene.getObjectByName(id));
 Object.assign(u.c.pose,{x:-170000,y:221000,h:-90});u.c.v=8000;
 while(!toys.prompt(0)&&toys.tick<120)toys.step([gas]);
 assert.equal(toys.prompt(0)?.label,"DROP");
 Object.assign(v.c.pose,{x:-170000,y:blocked?221400:231000,h:-90});
 v.c.v=8000;
 toys.step([gas,gas],tap());
 if(blocked){assert(!toys.gateClosed);view.dispose();finish();continue}
 assert(toys.gateClosed);assert.equal(floorAt(-170,215),null);
 for(let k=1;k<30;k++)toys.step([gas,gas]);
 view.update();near(scene.getObjectByName("arm")!.rotation.z,0);
 for(const card of Object.values(roadSites)){
  const size=new T.Box3().setFromObject(scene.getObjectByName(card.name)!).getSize(new T.Vector3());
  [size.x,size.z,size.y].forEach((v,i)=>near(v,card.size[i],.0001));
 }
 for(let k=30;k<180;k++)toys.step([gas,gas]);
 assert.equal(v.c.v,0);assert(v.c.pose.y>221600);assert(v.notice.includes("Boom gate"));
 for(let k=180;k<240;k++)toys.foot();
 assert(!toys.gateClosed);assert.equal(floorAt(-170,215),.026);view.update();near(scene.getObjectByName("arm")!.rotation.z,Math.PI/2);
 for(let k=0;k<240;k++)toys.step([{},gas]);
 assert(v.c.pose.y<215000);
 view.dispose();assert.equal(scene.children.length,0);
 finish();
}
{
 const {finish}=trial();
 for(const [x,y] of [[0,179],[0,237],[-170,207]]){
  const chair=new Roll();
  let pos={x,y,z:.026};
  for(let n=0;n<395;n++){
   pos=chair.step(pos,Math.PI/2,0,1,true,footing,()=>false).pos;
   near(pos.z,.026);
  }
  assert(pos.y>y+16&&chair.lip===0);
 }
 finish();
}
{
 // Exercise the exact Solo XL adapter through the P key and the on-screen control.
 const {JSDOM}=createRequire(__filename)("jsdom");
 const doc:Document=new JSDOM("<main></main>").window.document,win=doc.defaultView!;
 Object.assign(globalThis,{window:win,document:doc});
 const game=practice(["flatbed","pumper"],world),drive=game.step,scene=new T.Scene();
 const root=doc.querySelector("main")!;
 let steps=0,seat=0;
 const walk={active:false,step(){steps++}},foot=walk.step;
 const kit=mountRoadToys(game,world,scene,root,extraContacts,walk,()=>seat,true);
 // Free Drive installs this capture listener after the road hook and
 // consumes the event before any bubbling or later capture listener.
 const seen:string[]=[];
 win.addEventListener("keydown",e=>{seen.push(e.code);e.stopImmediatePropagation()},true);
 const key=(code:string,init:KeyboardEventInit={},target:HTMLElement=root)=>
  target.dispatchEvent(new win.KeyboardEvent("keydown",{bubbles:true,cancelable:true,code,...init}));
 const button=root.querySelector("button")!;
 assert(key("KeyP")); // No action at spawn.

 for(let n=0;n<200&&button.hidden;n++)game.step([gas]);
 assert.match(button.textContent!,/WASH/);
 seat=-1;button.click();game.step([gas]);assert.equal(kit.toys.cleared,0);
 seat=0;game.step([gas]);button.click();game.step([gas]);assert.equal(kit.toys.cleared,2);
 for(let n=0;n<600&&!button.textContent!.includes("SPIN");n++)game.step([gas]);
 assert.match(button.textContent!,/SPIN/);
 const select=doc.createElement("select");root.append(select);
 assert(key("KeyP",{ctrlKey:true}));assert(key("KeyP",{repeat:true}));assert(key("KeyP",{},select));
 select.remove();assert(key("KeyW"));
 assert.deepEqual(seen,["KeyP","KeyP","KeyP","KeyP","KeyW"]);
 assert.equal(key("KeyP"),false,"P must reach the action before the host cuts off propagation");
 assert.equal(seen.length,5,"Only an accepted P belongs to the road control");
 for(let n=0;n<160&&kit.toys.degrees!==90;n++)game.step([gas]);
 assert.equal(game.units[0].c.pose.h,180);
 walk.active=true;walk.step();assert.equal(steps,1);assert(button.hidden);
 // Put a usable prompt back on screen so an incorrectly removed capture
 // listener would still intercept P after disposal.
 walk.active=false;game.step([]);assert(!button.hidden&&!button.disabled);
 kit.dispose();assert.equal(game.step,drive);assert.equal(walk.step,foot);
 const next=mountRoadToys(game,world,scene,root,extraContacts,walk,()=>seat,true);
 const onDrive=game.step,onFoot=walk.step;kit.dispose();
 assert.equal(game.step,onDrive);assert.equal(walk.step,onFoot);next.dispose();
 assert(key("KeyP"));assert.equal(seen.length,6);
 assert.equal(world.obstacles.length,base);assert.equal(extraContacts.length,footCount);
 assert.equal(scene.children.length,0);assert(!root.children.length);win.close();
}
console.log("PASS · 45 transport sweeps, 24 full quarter turns, deck reservation, foam, timed drag, interlocks, release, kit geometry, wheelchair crossings, deterministic drive and JSDOM controls with Free Drive capture, shortcut pass-through and disposal.");
