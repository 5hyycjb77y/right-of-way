import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {checkpoint,digest,encode,decode} from "../spine/history";
import {saveRecord,validateArena} from "../spine/record";
import {startingGrid} from "../seats";
import {setupWorks} from "../works-map";
import site from "../works/works-map.v3.json";
import {districtTrips} from "../works/routes";
import {garage,walker} from "../garage";
import {chair} from "../chair";
import {Button} from "../spine/contract";

async function main(){
 const dock=await newMatch(),works=await newMatch(5308,undefined,undefined,undefined,{map:"works"});
 const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x,encode),decode);
 try{
  for(const g of [dock,works])g.warmup();
  const a=saveRecord(dock.m),b=saveRecord(works.m);
  validateArena(a,dock.m);validateArena(b,works.m);
  assert.notEqual(a.final.map,b.final.map);assert.notEqual(a.final.mapSha,b.final.mapSha);
  assert.throws(()=>validateArena(a,works.m));assert.throws(()=>validateArena(b,dock.m));
  assert.throws(()=>validateArena({...b,mapSha:a.mapSha},works.m));
  assert.throws(()=>validateArena({...b,final:{...b.final,map:"crossdock"}},works.m));
  assert.throws(()=>validateArena({...a,hashes:[b.final]},dock.m));
  assert.throws(()=>validateArena({...a,options:{...a.options,map:"works"}},dock.m));
  console.log("Rejected both swapped maps, bad model, substituted final, checkpoint and option.",a.final.mapSha,b.final.mapSha);
  const use=(elementId:string)=>({[works.m.crews[0].id]:{...idle,buttons:Button.Use,action:{elementId}}});
  for(let i=0;i<600;i++){
   const id=({0:"d10-bridge-leaf",110:"d10-bridge-leaf",220:"works-bay",320:"d10-scissor-platform",460:"works-train"} as Record<number,string>)[i];
   await works.step(id?use(id):{});
  }
  assert.equal(works.m.crews.length,8);
  assert(works.m.crews.some((c,i)=>Math.hypot(c.pose.x-works.m.state.spawn[i].x,c.pose.y-works.m.state.spawn[i].y)>1000));
  assert.equal(works.m.hashes.length,2);
  assert.ok(works.m.hashes.every(h=>h.map==="works"&&h.mapSha===b.mapSha));
  const saved=copy(saveRecord(works.m));
  const replay=await newMatch(saved.seed,undefined,undefined,saved.worker,saved.options);
  try{
   validateArena(saved,replay.m);
   for(const f of saved.inputs)await replay.step(f,true);
   assert.deepEqual(checkpoint(replay.m),saved.final);
   assert.equal(digest(replay.m.log),digest(saved.events));
   console.log("600-tick live equipment replay matched",saved.final);
  }finally{replay.close()}
 }finally{works.close();dock.close()}
 const types=[...garage,walker,chair].map(d=>d.type);
 const game=await newMatch(5308,undefined,undefined,undefined,{map:"works"});
 let n=0;
 try{
  function test(grid:ReturnType<typeof startingGrid>,options:Parameters<typeof setupWorks>[2]){
   setupWorks(grid.crews,5308,options);
   grid.crews.forEach((c,i)=>Object.assign(game.m.crews[i],c));
   try{game.warmup()}catch(e){throw Error(JSON.stringify({options,crews:grid.crews.map(c=>[c.id,c.def.type,c.pose])})+" "+e)}
   n++;
  }
  for(const district of [undefined,...site.districts.map(d=>d.zoneId)]){
   for(const a of types)for(const b of types)test(startingGrid([a,b],"works"),{map:"works",district});
  }
  for(const [trip] of districtTrips(true).trips.entries())test(startingGrid(["flatbed","reach"],"works"),{map:"works",mode:"certified-time-trial",trip});
  test(startingGrid(["broom","tender"],"works"),{map:"works",mode:"the-pour"});
  console.log(n,"eight-crew grid checks, including 49 split-screen pairings per district and all 21 time trials.");
 }finally{game.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
