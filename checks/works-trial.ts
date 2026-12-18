import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {startingGrid} from "../seats";
import {modeLeaderboards} from "../mode-host";
import {checkpoint,digest,encode,decode} from "../spine/history";
import {saveRecord,validateArena} from "../spine/record";
async function run(){
 const racers=()=>startingGrid(["flatbed"],"works").crews;
 const g=await newMatch(5308,racers(),undefined,undefined,{map:"works",mode:"certified-time-trial"});
 const {m}=g,driver=m.crews[0];
 try{
  g.warmup();
  const progress=()=>m.modeState.state.runs[driver.id],course=m.state.worksMap;
  assert.equal(m.crews.length,8);assert.equal(course.trip.lengthM,376);
  console.log("Dock to Forge",course.trip,"first axle",driver.pose);
  const scan=course.gates[4];
  for(let t=0;t<5500&&!progress().invalid&&progress().verifiedTicks===null;t++){
   // The fifth gate needs an actual parked interval. Brake to a stop inside
   // it using normal controls. The other seven crews use live bot input.
   const stoppedDistance=driver.v**2/(2*1.8*driver.def.accel);
   const brake=progress().gates===4&&scan.x-driver.pose.x<=stoppedDistance+600;
   await g.step({[driver.id]:{...idle,throttle:brake?0:1}});
   if(t>100&&Math.abs(driver.v)<1&&progress().gates!==4&&m.state.blocked[driver.id]===t)break;
  }
  const result=progress();
  const trace=m.log.filter(e=>e.crew===driver.id&&(e.modeEvent?.kind!=="travel")).map(e=>[e.tick,e.modeEvent?.kind??e.call?.text]);
  console.log("Final axle",driver.pose,"gates",result.gates,"scan",result.scanned,"verified",result.verifiedTicks,trace.slice(-14));
  assert.equal(result.invalid,false);
  assert.equal(result.gates,10);assert(result.scanned);
  assert(result.verifiedTicks!==null&&result.verifiedTicks===result.coveredTo);
  assert.equal(m.scores[driver.team],10);assert(modeLeaderboards(m));
  assert.equal(trace.filter(x=>x[1]==="gate").length,10);
  assert.equal(trace.filter(x=>x[1]==="path-verified").length,1);
  const save=JSON.parse(JSON.stringify(saveRecord(m),encode),decode);
  const replay=await newMatch(m.seed,racers(),undefined,save.worker,save.options);
  try{
   validateArena(save,replay.m);
   for(const f of save.inputs)await replay.step(f,true);
   assert.deepEqual(checkpoint(replay.m),save.final);
   assert.equal(digest(replay.m.log),digest(save.events));
   console.log("Eight-body time trial replay matched",save.final);
  }finally{replay.close()}
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
