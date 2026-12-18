import assert from "node:assert/strict";
import {switchPower,glare} from "../spine/power";
import {newMatch} from "../spine/match";
import {Button} from "../spine/contract";
async function run(){
 const g=await newMatch(),m=g.m;
 try{
  const c=m.crews[0],d=m.state.doors["bay-w-south"];
  const use=(elementId:string)=>g.step({[c.id]:{buttons:Button.Use,throttle:0,steer:0,action:{elementId}}});
  assert.equal(d.powered,true);
  await use("lp-y");
  assert.equal(m.state.outage,true);assert.equal(d.powered,false);
  switchPower(m,"wl-w",c.id);assert.equal(m.state.towerOff["wl-w"],true);
  switchPower(m,"lp-y",c.id);assert.equal(d.powered,true);assert.equal(m.state.towerOff["wl-w"],true);
  for(let i=0;i<2;i++){
   switchPower(m,"lp-y",c.id,false);switchPower(m,"wl-w",c.id,true);
   assert.equal(d.powered,false);assert.equal(m.state.towerOff["wl-w"],false);
  }
  const a=glare([{eyeLux:10,thetaDeg:0}],0),b=glare([{eyeLux:10,thetaDeg:1.5}],1);
  assert.deepEqual(a,b);assert.equal(a.effect,"washout");assert.ok(Number.isFinite(a.rating));
  assert.equal(glare([],0).effect,"clear");assert.throws(()=>glare([{eyeLux:-1,thetaDeg:10}],1));
  console.log("Mains, manual fallback, independent tower state and both GR clamps passed",a);
 }finally{g.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
