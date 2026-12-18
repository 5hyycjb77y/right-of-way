import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {roster} from "../spine/bots";
import {Button} from "../spine/contract";
import {machine,garage,walker} from "../garage";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {sight} from "../spine/referee";
import {modelPointToPaper,readOverwatchPings} from "../mech/overwatch";
import {PADS,PICKUP} from "../game";
async function test(){
 const crews=roster().filter((_,i)=>[0,4,5].includes(i));
 for(const c of crews){c.human=true;c.def=machine("flatbed")}
 const [a,b,c]=crews,g=await newMatch(42,crews),m=g.m;
 const send=async(buttons=0,action?:any)=>g.step({[a.id]:{...idle,buttons,action}});
 const yard=(x:number,y:number,h=0)=>({x,y,h,z:0,level:"yard"});
 try{
  g.warmup();await send();
  const obstacles=g.obstaclesFor(a);
  assert.equal(garage.length,5,"guardrail gate must cover all five canonical machines");
  const rail=obstacles.filter(o=>o.id.startsWith("north-rail-"));
  const posts=rail.filter(o=>o.id.startsWith("north-rail-post-"));
  const lower=rail.filter(o=>o.id.startsWith("north-rail-lower-"));
  const upper=rail.filter(o=>o.id.startsWith("north-rail-upper-"));
  assert.equal(rail.length,47,"guardrail obstacle inventory must include posts and both rails");
  assert.equal(posts.length,41,"guardrail should contain 41 posts, including four gap jambs");
  assert.equal(lower.length,3,"guardrail lower rail span count");
  assert.equal(upper.length,3,"guardrail upper rail span count");
  for(const x of [-14000,14000])assert(!posts.some(o=>o.id===`north-rail-post-${x}`),`pedestrian gap at ${x} was filled`);
  for(const x of [-14000,14000]){
   const pass=checkSweptPath({vehicle:walker,start:{x,y:9000,headingDeg:90},segments:[{kind:"straight",length:14000}],obstacles:rail});
   assert.equal(pass.state,"clear",`walker must pass through opening centered at ${x}`);
   assert.equal(pass.firstContact,null,`walker opening ${x} must have no contact witness`);
  }
  const blockedWalker=checkSweptPath({vehicle:walker,start:{x:0,y:9000,headingDeg:90},segments:[{kind:"straight",length:14000}],obstacles:rail});
  assert.equal(blockedWalker.state,"blocked","walker must not pass through a solid rail section");
  assert.equal(blockedWalker.firstContact?.grade,"exact","walker block must have an exact contact witness");
  for(const vehicle of garage){
   const r=checkSweptPath({vehicle,start:{x:0,y:9000,headingDeg:90},segments:[{kind:"straight",length:14000}],obstacles:rail});
   assert.equal(r.state,"blocked",vehicle.type);
   assert.equal(r.firstContact?.grade,"exact",`${vehicle.type} must be blocked by certified exact contact`);
   const into=checkSweptPath({vehicle,start:{x:0,y:9000,headingDeg:90},segments:[{kind:"straight",length:11000}],obstacles:rail});
   console.log(vehicle.type,"whole crossing",r.state,"axle into rail",into.state);
   assert.equal(into.state,"blocked",vehicle.type);
   assert.equal(into.firstContact?.grade,"exact",`${vehicle.type} partial path must be blocked by exact contact`);
  }
  // Joined wall envelopes have a conservative sub-millimetre expansion. Verify both the exact authored level and the outward bound.
  for(const [id,z] of [["dock",1200],["mezzanine",5200]] as const){const l=m.model.elements[id];assert(l.kind==="level"&&l.elevationMm===z)}
  assert(obstacles.some(o=>o.kind==="box"&&o.z[0]<=5200&&o.z[0]>5199.99&&o.id.includes("gallery-s")));
  assert(obstacles.some(o=>o.kind==="box"&&o.z[0]<=1200&&o.z[0]>1199.99&&o.id.includes("office-s")));
  console.log("Guardrail: 41 posts, 6 spans; walkers pass only at both gaps; all five machines are certified blocked. Dock and gallery use level elevation.");
  a.pose=yard(-1500,PICKUP.y);b.pose=yard(32000,0,180);c.pose=yard(29000,-18000,180);
  for(let i=0;i<42;i++)await send();assert(!a.carrying);await send();assert(a.carrying);
  a.pose=yard(PADS[0].x-1500,0);await send();assert.deepEqual(m.scores,[1,0]);assert(!a.carrying);
  a.pose=yard(-34000,-11000);b.pose=yard(-19000,-11000);c.pose=yard(-5000,-11000);
  b.carrying=true;m.state.beacon.carrier=b.id;
  await send(Button.Laser);const shot=m.state.shots.at(-1);
  assert.equal(shot.hit,b.id);assert(shot.tagged);assert(!b.carrying);assert.equal(c.holdUntil,0);assert(shot.to.x<c.pose.x);
  console.log("Dwell, delivery, nearest clipped hit, survey hold and Beacon drop passed.");
  const p={x:1000,y:-4000};
  await send(Button.Ping,{paper:modelPointToPaper(m.model,m.state.plan,p)});
  const seen=readOverwatchPings(m.state.plan,m.model,true);
  assert.equal(seen.length,1);assert.equal(m.state.pings.length,1);assert(Math.hypot(seen[0].x-p.x,seen[0].y-p.y)<5);
  console.log("Hub markup and viewport back-projection",seen[0].x,seen[0].y);
  a.pose=yard(-33000,-19000);await send(Button.Foam);
  const f=m.state.foam[0];assert(f&&m.model.elements[f.id]);await send();
  while(m.tick<f.until)await send();assert(m.model.elements[f.id]);await send();assert(!m.model.elements[f.id]);
  console.log("Foam wall created through hub and washed out after 1,800 ticks.");
  a.pose=yard(-16000,-13000,90);
  const line=(purpose:"laser"|"work-light")=>sight(m,g.mechanics,{x:-16000,y:-8500,z:1500},{x:-16000,y:-4000,z:1500},purpose);
  assert.equal(line("laser"),0);assert.equal(line("work-light"),0);
  await send(Button.Use,{elementId:"bay-w-south",open:true});await send();
  assert(m.log.some(e=>e.command?.type==="set_part_position"));
  for(let j=0;j<166;j++)await send();assert.equal(line("laser"),1);assert.equal(line("work-light"),1);
  console.log("Switch edit sequenced, laser and work-light share closed / open visibility.");
  a.def=walker;a.pose=yard(-10400,4400);await send(Button.Walk);assert.equal(a.pose.z,1200);
  a.pose={...a.pose,x:-4200,y:7100};for(let i=0;i<60;i++)await send();await send(Button.Walk);assert.equal(a.pose.z,5200);
  for(let i=0;i<60;i++)await send();await send(Button.Walk);assert.equal(a.pose.z,1200);
  console.log("Walker transitions to dock, gallery and back passed.");
 }finally{g.close()}
 const line=roster(),game=await newMatch(12,line);
 try{for(const def of garage){
  for(const i of [0,5]){line[i].def=def;line[i].mast=def.mast?.loweredTop??0}
  game.warmup();
 }console.log("Every garage choice cleared both human spawns in the eight-crew field.")}finally{game.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
