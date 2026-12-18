import {walker} from "../garage";
import {site,prepare} from "../toys/plant";
import {trial,topology} from "../toys/trial";
import {valid} from "../toys/seat";
import {writeFileSync,readFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {cpus} from "node:os";
async function main(){
 const replay=process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8")):null;
 const results=[],records:unknown[]=[];
 for(const count of [2,8]){
  const seed=count===2?5308:5319,shadow=await site(count,seed);
  const expected=replay?.results.find((r:any)=>r.count===count);
  const r=await trial(count,seed,o=>prepare(shadow,{id:o.id,far:o.far}),expected?.availability,p=>{
   const {samples,frames,poses,...rest}=p;
   records.push({count,seed,...rest,frames:frames.map(({model,...f})=>f)});
   console.log(count,p.job.id,p.witness,p.duration);
  });
  shadow.game.close();results.push(r);console.log(r.hash,r.warm,r.swap);
  if(expected){assert.deepEqual(r.events,expected.events);assert.equal(r.hash,expected.hash)}
 }
 const far=await site(2),plan=await prepare(far,{id:"T01",far:true});assert(valid(plan));far.game.close();
 const foot=await site(2);foot.m.crews[1].def=walker;foot.m.crews[1].pose.y=169750;
 const ride=await prepare(foot,{id:"T06"});assert(valid(ride));foot.game.close();
 const blocked=await site(2);blocked.m.crews[0].pose.x=-6000;
 await assert.rejects(()=>prepare(blocked,{id:"T04"}),/held/);assert.equal(blocked.y.state.bridge.angleDeg,0);blocked.game.close();
 writeFileSync("proof/motions.json.gz",gzipSync(JSON.stringify({records,far:plan.evidence,foot:ride.frames.map(f=>[f.at,f.lift,f.rider.z,f.gates]),occupiedBridge:"held at 0",topology:topology()})));
 writeFileSync("proof/toys-node.json",JSON.stringify({cpu:cpus()[0].model,results,matched:!!replay},null,2));
}
main().catch(e=>{console.error(e);process.exit(1)});
