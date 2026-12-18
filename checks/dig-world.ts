import assert from "node:assert/strict";
import {newMatch} from "../spine/match";
import {DIG_SITE,digSiteMove} from "../dig/site";
import {PAD,pitBarricades} from "../mech/dig";
import {nativeDig} from "../mech/excavator";

async function main(){
 const game=await newMatch();
 try{
  const model=game.m.model;
  assert.equal(model.elements[PAD]?.kind,"civil.grading_surface");
  assert.equal(pitBarricades(model).length,0);
  const proof=nativeDig(model,digSiteMove(),[]);
  assert.equal(proof.state,"clear",proof.summary+" "+proof.unresolved.join(", "));
  assert.equal(proof.everyPoseClear,true);
  assert.equal(proof.count.notProven,0);
  console.log("Full yard excavator check",proof.summary,{rig:DIG_SITE.rig,pad:DIG_SITE.pad});
 }finally{game.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
