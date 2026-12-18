import assert from "node:assert/strict";
import {crewLooks} from "../crew-state";
import {SAMPLE_SPECS} from "../avatar/spec";
import {writeFileSync} from "node:fs";
import {newMatch} from "../spine/match";
import {roster} from "../spine/bots";
import {garage} from "../garage";
import {checkpoint} from "../spine/history";
import type {Input} from "../spine/contract";
const ticks=3600;
async function run(measure:boolean){
 const crews=roster(),controls:Record<string,Input>={};
 // Two opposing four-lane convoys, north and south perimeter. No pose
 // injection during play. All eight constantly demand real movement.
 for(const [i,c] of crews.entries()){
  c.human=true;c.def=garage[i%garage.length];c.mast=c.def.mast?.loweredTop??0;
  const sign=i<4?1:-1;
  c.pose={x:-sign*242000,y:sign*(232000+(i%4)*7000),h:sign>0?0:180,z:0,level:"works-yard"};
  c.zones=[c.pose.level];
  controls[c.id]={buttons:0,steer:0,throttle:Math.min(1,8000/c.def.maxSpeed)};
 }
 const start=performance.now();
 const game=await newMatch(5308,crews,undefined,undefined,{map:"works",bodyMode:"ranked",crewLooks:crewLooks(crews,SAMPLE_SPECS[0]!),customGrid:true,busyRigs:true});
 const {m,yard}=game;
 try{
  assert(yard);game.warmup();
  const setupMs=performance.now()-start;
  const times=new Float64Array(ticks),prev=crews.map(c=>c.pose.x),moved=crews.map(()=>0);
  globalThis.gc?.();
  for(let i=0;i<ticks;i++){
   const a=performance.now();
   await game.step(controls);
   times[i]=performance.now()-a;
   for(let j=0;j<crews.length;j++){
    if(prev[j]!==crews[j].pose.x)moved[j]++;
    prev[j]=crews[j].pose.x;
   }
  }
  const stats=yard.stats(),ordered=Array.from(times).sort((a,b)=>a-b);
  const slow=Array.from(times).flatMap((ms,i)=>ms>4?[{tick:i+1,ms}]:[]);
  const summary={run:measure?"measurement":"warmup",node:process.version,setupMs,crews:crews.length,
   ticks:m.tick,moved,checks:moved.reduce((a,b)=>a+b,0),stats,metrics:game.metrics,
   mode:m.modeState.mode,checkpoints:m.hashes.length,events:m.log.length,final:checkpoint(m),
   medianMs:ordered[1799],p95Ms:ordered[3419],maxMs:ordered.at(-1),over4ms:slow.length,slow};
  console.log(JSON.stringify(summary));
  if(measure)writeFileSync("results/integrated.json",JSON.stringify({...summary,allTickMs:Array.from(times)},null,2)+"\n");
  assert.equal(m.tick,ticks);assert.equal(m.hashes.length,12);assert.equal(game.metrics.bundledTicks,ticks);
  assert.equal(game.metrics.sent,9600);assert.equal(game.metrics.received,67200);
  assert.equal(summary.checks,28800,"All eight crews must move on every tick");
  const busy=Object.values(stats.perRig).filter(r=>r.calls>0);
  assert.equal(busy.length,6);
  for(const rig of busy){
   assert.equal(rig.calls,600);assert.equal(rig.accepted,600);assert.equal(rig.busyTicks,3600);
  }
  if(measure)assert.equal(slow.length,0,"Every integrated tick must finish within 4 ms");
 }finally{game.close()}
}
// Settle the runtime on an independent, complete match. Measurements begin
// at tick 1 on a new hub, eight new crews and a freshly commissioned bank.
run(false).then(()=>run(true)).catch(e=>{console.error(e);process.exitCode=1});
