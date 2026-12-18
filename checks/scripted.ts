import assert from "node:assert/strict";
import {newMatch} from "../spine/match";
import {checkpoint} from "../spine/history";
import script from "../scripts/v02-reference.json";
async function run(){
 const windows=[0,1200,2700,4320,6000,7800,9480,11100,12720,14280,15900,17160,18000];
 const beats=windows.slice(0,-1).map((from,i)=>({beat:i+1,from,to:windows[i+1],observed:[] as any[]}));
 const g=await newMatch(script.seed),m=g.m;
 try{
  g.warmup();
  const blocks:Record<string,any>={},trace:any[]=[],distance=m.crews.map(()=>0),highest=m.crews.map(()=>0),events:any[]=[],counts:Record<string,number>={};
  while(m.tick<script.totalTicks && Math.max(...m.scores)<script.rules.scoreLimit){
   const n=m.log.length,prev=m.crews.map(c=>({...c.pose}));
   await g.step();
   m.crews.forEach((c,i)=>{distance[i]+=Math.hypot(c.pose.x-prev[i].x,c.pose.y-prev[i].y);highest[i]=Math.max(highest[i],c.pose.z)});
   for(const e of m.log.slice(n)){
    const line=e.call?.text??e.command?.type??(e.tagOut?"tag-out":"");
    if(!line)continue;
    if(e.crew&&/Blocked|60 mm|Not proven/.test(line))blocks[e.crew]=[e.tick,line];
    const window=beats.find(w=>w.from<=e.tick&&w.to>e.tick);
    if(window&&(/Beacon|stall|Boxed|tag-out|Through glass|Survey hold|Safety reverse|add_sheet_markup|deployed|cleared|Climbed|pending|opening|closing/.test(line)||/rack/.test(line)&&/Blocked|60 mm|Not proven/.test(line))){
      const sig=(e.crew??"")+" "+line;
      if(!window.observed.some(row=>row.sig===sig))window.observed.push({tick:e.tick,sig,basis:e.call?.basis??"game-rule",T:e.shot?.transmission});
    }
    const key=line.split(" · ")[0];counts[key]=(counts[key]??0)+1;
    if(/Blocked|60 mm|Escape check|No room|Move within|not proven|Survey pulse/.test(line)&&!e.shot)continue;
    events.push({tick:e.tick,id:e.crew,line,basis:e.call?.basis??"model",hit:e.shot?.hit,T:e.shot?.transmission,tag:e.shot?.tagged,carrier:m.state.beacon.carrier});
   }
   if(m.tick%300===0)trace.push([m.tick,...m.crews.map(c=>[Math.round(c.pose.x/100),Math.round(c.pose.y/100),Math.round(c.pose.h),Math.round(c.v),c.carrying])]);
  }
  assert.equal(m.seed,script.seed);
  assert.equal(m.crews.length,8);
  assert.equal(new Set(m.crews.map(c=>c.id)).size,8);
  assert.equal(m.inputs.length,m.tick);
  assert(m.tick===script.totalTicks||Math.max(...m.scores)===script.rules.scoreLimit);
  assert(m.scores.length===2&&m.scores.every(s=>Number.isInteger(s)&&s>=0&&s<=script.rules.scoreLimit));
  assert.equal(trace.length,Math.floor(m.tick/300));
  assert.equal(m.hashes.length,trace.length);
  m.hashes.forEach((h,i)=>{assert.equal(h.tick,300*(i+1));assert.match(h.sha,/^[0-9a-f]{64}$/);assert.match(h.continuation,/^[0-9a-f]{64}$/)});
  if(m.tick%300===0)assert.deepEqual(m.hashes.at(-1),checkpoint(m));
  assert(distance.every(n=>Number.isFinite(n)&&n>0)&&highest.every(Number.isFinite));
  assert(events.length>0&&events.every(e=>e.tick>=0&&e.tick<m.tick));
  assert.equal(beats.length,12);
  console.log(JSON.stringify({seed:m.seed,tick:m.tick,scores:m.scores,tags:m.state.tags,hash:checkpoint(m),crews:m.crews.map((c,i)=>({id:c.id,machine:c.def.type,metres:Math.round(distance[i]/1000),highest:highest[i]})),blocks,beats,counts,events,trace},null,0));
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
