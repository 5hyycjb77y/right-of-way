import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {Button} from "../spine/contract";
import {digest,checkpoint} from "../spine/history";
import {inspectDig} from "../earthwork";
import {earthwork,pitBarricades,NO_GROUND} from "../mech/dig";
import {DIG_SITE,TRENCH_BOX} from "../dig/site";
import {OVERWATCH_PAPER} from "../mech/overwatch";
import {drive} from "../spine/referee";
import {walker} from "../garage";
async function run(){
 let report:any;
 const g=await newMatch(),m=g.m,start=m.model;
 try{
  g.warmup();
  const driver=m.crews[0],input={[driver.id]:{...idle,buttons:Button.Use,action:{elementId:"d9-dig"}}};
  await g.prepareDig(inspectDig);
  await g.step(input);
  const pending=m.state.earthwork?.pending;
  assert(pending,"dig cycle was not scheduled");
  assert.equal(pending.kind,"cut");
  assert.match(pending.label,/4× compressed from the sourced 18 s/);
  assert.equal(pending.dueTick-pending.startedTick,Math.ceil(pending.cutM3*4.5*60));
  assert.equal(m.state.earthwork?.open,false,"the trench opens only after the timed cycle");
  while(m.tick<96)await g.step();
  assert.equal(m.tick,96);
  const pinger=m.crews.find(c=>c.id!==driver.id)!;
  const pingFrame=Object.fromEntries(m.crews.map(c=>[c.id,idle]));
  pingFrame[pinger.id]={...idle,buttons:Button.Ping,action:{paper:{x:OVERWATCH_PAPER.x/2,y:OVERWATCH_PAPER.y/2}}};
  await g.step(pingFrame);
  assert(Object.values(m.model.elements).some(e=>e.kind==="drawing_item"&&e.shape==="markup"),"tick 96 ping did not commit its sheet markup");
  while(m.tick<=pending.dueTick)await g.step();
  const answer=m.log.filter(e=>e.crew===driver.id).at(-1)?.call;
  assert(m.state.earthwork?.open,answer?.text);
  assert.equal(m.state.earthwork?.pending,undefined);
  const rim=pitBarricades(m.model);assert.ok(rim.length);
  for(const c of m.crews)assert.equal(g.obstaclesFor(c).filter(o=>o.id.startsWith("d9-trench-rim-")).length,rim.length);
  const cut=Number(earthwork(start,m.model).cut);assert.ok(cut>0);
  const dug=m.model;
  await g.prepareDig(inspectDig);await g.step(input);
  const fill=Number(earthwork(dug,m.model).fill);
  assert.ok(Math.abs(cut-fill)<1e-8);
  assert.equal(pitBarricades(m.model).length,0);
  assert.equal(m.log.filter(e=>e.command?.type==="civil.build_grading_surface").length,3);
  report={cut,fill,barricades:rim.length,crews:m.crews.length,replay:"identical",markupRebase:"tick-96 ping",refusal:NO_GROUND.text};
  const replay=await newMatch(m.seed,undefined,undefined,m.workerResults,m.state.options);
  try{
   for(const f of m.inputs)await replay.step(f,true);
   assert.deepEqual(checkpoint(replay.m),checkpoint(m));
   assert.equal(digest(replay.m.log),digest(m.log));
  }finally{replay.close()}
  const probe={...driver,pose:{...driver.pose,x:DIG_SITE.pad.x,y:DIG_SITE.pad.y,z:0,h:0,level:"yard"},def:walker,mast:0,v:200,holdUntil:0};
  drive(m,probe,{...idle,throttle:1},walker,rim);
  assert.equal(m.log.at(-1)?.call?.text,NO_GROUND.text);
  assert.equal(probe.v,0);
  assert.equal(m.state.earthwork?.open,false);
 }finally{g.close()}
 const boxGame=await newMatch();
 try{
  const operator=boxGame.m.crews[0];
  operator.def=walker;
  operator.pose={...operator.pose,x:DIG_SITE.pad.x,y:DIG_SITE.pad.y+DIG_SITE.pad.halfY+4500,z:0,h:0,level:"yard"};
  boxGame.warmup();
  const boxFrame=Object.fromEntries(boxGame.m.crews.map(c=>[c.id,idle]));
  boxFrame[operator.id]={...idle,buttons:Button.Use,action:{elementId:"d9-trench-box"}};
  await boxGame.step(boxFrame);
  for(const id of TRENCH_BOX.partIds)assert.equal(boxGame.m.model.elements[id]?.kind,"part",JSON.stringify(boxGame.m.log.at(-1)?.call));
  assert(boxGame.m.state.digZoneRegistries.protection.boxZoneIds.includes(TRENCH_BOX.zoneId));
  assert(boxGame.m.state.digZoneRegistries.trenchBoxParts.some((entry:any)=>entry.zoneId===TRENCH_BOX.zoneId&&entry.partIds.length===4));
  const idleFrame=Object.fromEntries(boxGame.m.crews.map(c=>[c.id,idle]));
  while(boxGame.m.tick<30)await boxGame.step(idleFrame);
  await boxGame.prepareDig(inspectDig);
  const boxedDigFrame=Object.fromEntries(boxGame.m.crews.map(c=>[c.id,idle]));
  boxedDigFrame[operator.id]={...idle,buttons:Button.Use,action:{elementId:"d9-dig"}};
  await boxGame.step(boxedDigFrame);
  const boxedPending=boxGame.m.state.earthwork?.pending;
  assert(boxedPending,JSON.stringify(boxGame.m.log.at(-1)?.call));
  assert.equal(boxedPending.kind,"cut");
  assert.ok(boxedPending.cutM3>0);
  while(boxGame.m.tick<=boxedPending.dueTick)await boxGame.step(idleFrame);
  assert.equal(boxGame.m.state.earthwork.open,true,"the protected excavation must finish");
  assert.equal(boxGame.m.state.earthwork.cut,boxedPending.cutM3);
  assert.equal(pitBarricades(boxGame.m.model).length,10);
  report.trenchBox={result:"four checked model parts placed and registered",zone:TRENCH_BOX.zoneId,operatorEdgeDistanceMm:4500,postBoxDig:"cut completed",cutM3:boxedPending.cutM3};
  console.log(JSON.stringify(report));
 }finally{boxGame.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
