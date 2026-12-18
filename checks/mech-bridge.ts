import assert from "node:assert/strict";
import {newMatch,idle} from "../spine/match";
import {roster} from "../spine/bots";
import {Button} from "../spine/contract";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {garage} from "../garage";
async function main(){
 assert.equal(garage.length,5,"bridge route gate must cover all five canonical machines");
 const crews=roster().map(c=>({...c,human:true})),a=await newMatch(5308,crews),m=a.m;
 try{
  const c=m.crews.find(c=>c.def.type==="reach")!;
  const rack=a.mechanics[1].obstaclesFor!(m,c);
  for(const v of garage){
   const r=checkSweptPath({vehicle:v,start:{x:-18000,y:-18000,headingDeg:0},segments:[{kind:"straight",length:14000}],obstacles:rack});
   const expected=["reach","tender","broom"].includes(v.type)?"blocked":"clear";
   console.log(v.type,r.state);assert.equal(r.state,expected);
   assert.equal(r.firstContact?.grade,expected==="blocked"?"exact":undefined,`${v.type} rack verdict must be exact`);
  }
  // Full reach of the 20-foot head now overlaps the east rack at the
  // old lift mark. Keep that blocked lift as a negative control.
  c.pose={x:-2000,y:-18000,h:0,z:0,level:"yard"};
  await a.step({[c.id]:{...idle,buttons:Button.Mast,action:{raise:true}}});
  for(let i=0;i<35;i++)await a.step({[c.id]:idle});
  assert.equal(c.mast,c.def.mast!.loweredTop);
  assert(m.log.some(e=>e.crew===c.id&&e.call?.basis==="certified"&&e.call.text.includes("Mast stopped")));
  c.pose={x:-6200,y:-18000,h:0,z:0,level:"yard"};
  const lift={...idle,buttons:Button.Mast,action:{raise:true}};
  await a.step({[c.id]:lift});
  const costs=[];
  for(let i=0;i<102;i++){const t=performance.now();await a.step({[c.id]:idle});costs.push(performance.now()-t)}
  costs.sort((a,b)=>a-b);console.log("Mast",c.mast,"tick ms",costs[51],costs[96],costs.at(-1),JSON.stringify(m.log.filter(x=>x.crew===c.id)).slice(0,550));assert.equal(c.mast,c.def.mast!.raisedTop);
  await a.step({[c.id]:{...lift,action:{raise:false}}});for(let i=0;i<102;i++)await a.step({[c.id]:idle});assert.equal(c.mast,c.def.mast!.loweredTop);
 }finally{a.close()}
}
main().catch(e=>{console.error(e);process.exit(1)});
