import assert from "node:assert/strict";
import {DEFAULT_SETTINGS,type ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {connect} from "../spine/sync";
async function main(){
 const ids=Array.from({length:8},(_,i)=>"crew-"+i);
 const sync=await connect({modelId:"yard-check",revision:0,elements:{},connections:[],settings:DEFAULT_SETTINGS} as ModelState,ids);
 const times:number[]=[], edits:number[]=[];
 try{
  const t0=performance.now();
  for(let i=0;i<20;i++){
   const start=performance.now();
   const ticks=Array.from({length:3},(_,k)=>Object.fromEntries(ids.map((id,j)=>[id,{buttons:k,throttle:j/8,steer:i/20}])));
   sync.inputBundle({firstTick:i*3,ticks});
   sync.presence(ids.map((id,j)=>({id,pose:{x:100*i,y:j*100,z:0,h:10,level:"yard"},v:3000} as any)));
   times.push(performance.now()-start);
   assert.deepEqual(sync.lastPacket,{firstTick:i*3,ticks});
   if(i%2===0){
    const t=performance.now(),id="level-"+i;
    const r=await sync.apply([{type:"create_level",levelId:id,name:"Level "+i,elevationMm:1000*i}],ids[i%8]);
    assert.equal(r.model.elements[id]?.kind,"level");assert.equal(r.seq,edits.length+1);edits.push(performance.now()-t);
   }
   await new Promise(r=>setTimeout(r,Math.max(0,t0+1000*(i+1)/20-performance.now())));
  }
  const stats=(v:number[])=>{v.sort((a,b)=>a-b);return {median:v[Math.floor(v.length/2)],p95:v[Math.ceil(v.length*.95)-1],max:v.at(-1)}};
  console.log(JSON.stringify({...sync.metrics,elapsedMs:performance.now()-t0,commitsMs:stats(edits),presenceFrameMs:stats(times)}));
  assert.equal(sync.metrics.received,1120);assert.equal(sync.metrics.referee,160);
  assert.equal(sync.metrics.bundles,20);assert.equal(sync.metrics.bundledTicks,60);
  assert.throws(()=>sync.inputBundle(sync.lastPacket!),/Noncontiguous/);
  assert.throws(()=>sync.inputBundle({firstTick:60,ticks:[{}]}),/three ticks/);
 }finally{sync.close()}
}
main().catch(e=>{console.error(e);process.exit(1)});
