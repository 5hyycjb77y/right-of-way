import assert from "node:assert/strict";
import {startingGrid} from "../seats";
import {garage,walker} from "../garage";
import {newMatch} from "../spine/match";
async function run(){
 const types=[...garage,walker].map(c=>c.type);
 assert.equal(new Set(types).size,6);
 const g=await newMatch();
 try{
  let n=0;
  for(const a of types)for(const b of types){
   const {crews,ids}=startingGrid([a,b]);
   assert.equal(ids.length,2);
   assert.deepEqual(crews.filter(c=>c.human).map(c=>c.def.type),[a,b]);
   // Reuse the same stationary yard and door poses. warmup reads every current crew.
   crews.forEach((c,i)=>Object.assign(g.m.crews[i],c));
   try{g.warmup()}catch(e){throw Error(a+" vs "+b+": "+e)}
   n++;
  }
  console.log(n,"split-screen selections cleared with all eight crews and the 60 mm margin.");
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
