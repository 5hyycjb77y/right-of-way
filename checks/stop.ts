import assert from "node:assert/strict";
import {Race,Key,elapsed} from "../prix/race";
import {survey} from "../prix/course";
import {tools,panel,verdict,duration} from "../prix/pit";
for(const bell of [false,true]){
 const f=survey(bell);
 function drive(type:string,wide:boolean,pit:boolean,index=0){
  const race=new Race({seed:5308,human:true,pick:type,round:1,bell,off:true},f),p=race.runners[0];
  let old="",frames=0,first=-1;
  while(!race.done&&race.tick<33000){
   let key=Key.Gas|(race.tick===0&&pit?Key.Box:0)|(wide&&p.gate===f.fork?Key.Wide:0);
   if(p.service&&p.held<=race.tick){
    if(first<0){first=race.tick;old=p.receipt}
    if(p.job){assert.equal(p.speed,0);assert.equal(p.mm,0);assert.equal(p.receipt,old);frames++;key|=Key.Leave}
    else if(p.work)key|=Key.Leave;else key|=Key.One<<index;
   }
   race.step(key);
  }
  assert(race.done);assert.equal(p.verified,11);
  if(pit){
   assert.equal(frames,duration);assert.notEqual(p.receipt,old);
   assert.equal(race.events.find(e=>e.kind==="inspected"&&!e.i)!.tick-first,duration);
   assert.equal(race.events.find(e=>e.kind==="inspected"&&!e.i)!.proofs?.length,5);
  }
  return elapsed(p)/60;
 }
 for(const [type,list] of Object.entries(tools))for(const [i,name] of list.entries()){
  console.log(bell?"Bell":"Works",type,name,drive(type,false,true,i),"s · held",duration,"ticks, five fresh receipts");
 }
 const fast=drive("telehandler",false,true),permanent=drive("telehandler",true,false);
 console.log("Matched telehandler, shortcut including pit / no-stop causeway",fast,permanent,"difference %",100*(permanent/fast-1));
 const results=Object.keys(tools).map(type=>[type,drive(type,false,false),drive(type,true,false)]);
 console.log("No-stop times bridge / causeway",results);
}
