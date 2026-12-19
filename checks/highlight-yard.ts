import assert from "node:assert/strict";
import {yardHighlight} from "../highlights/yard";
import {roster} from "../spine/bots";
import {Button,type Match} from "../spine/contract";
import {digest} from "../spine/history";
import {idle,newMatch} from "../spine/match";
import {saveRecord} from "../spine/record";

async function check(){
 const crews=roster();
 crews.forEach(c=>c.human=true);
 const game=await newMatch(5308,crews);
 try{
  const id=crews[1].id,m=game.m;
  let copy:Match|undefined,disposed=0;
  const view=()=>({
   draw(replay:Match,ids:string[]){
    assert.notEqual(replay,m);
    assert.deepEqual(ids,[id]);
    copy=replay;
   },
   dispose(){disposed++}
  });
  while(m.tick<720)await game.step();
  assert.equal(yardHighlight(m,view),undefined,"Idle yard should have no play");
  await game.step({[id]:{...idle,buttons:Button.Foam}});
  while(m.tick<900)await game.step({[id]:idle});
  const before=digest(saveRecord(m)),clip=yardHighlight(m,view);
  assert(clip);
  const {moment}=clip;
  assert.deepEqual([moment.cue,moment.tick,moment.startTick,moment.endTick],["foam",720,180,900]);
  const canvas={} as HTMLCanvasElement;
  const controller=new AbortController();
  const player=await clip.open(canvas,controller.signal);
  try{
   await player.draw(moment.startTick);
   assert(copy);
   assert.equal(copy.tick,moment.startTick);
   await player.draw(moment.endTick);
   assert.equal(digest(saveRecord(copy)),before);
   assert.equal(yardHighlight(copy,view),undefined,"No highlights inside replays");
   controller.abort();
   await assert.rejects(async()=>player.draw(moment.endTick),{name:"AbortError"});
  }finally{player.close()}
  assert.equal(disposed,1);
  await assert.rejects(clip.open(canvas,controller.signal),{name:"AbortError"});
  const divergent=yardHighlight({...m,hashes:m.hashes.map(h=>({...h,continuation:"different"}))},view);
  assert(divergent);
  const bad=await divergent.open(canvas,new AbortController().signal);
  try{await assert.rejects(async()=>bad.draw(300),/differs at tick 300/)}
  finally{bad.close()}
  assert.equal(disposed,2);
  assert.equal(digest(saveRecord(m)),before,"Reading the play must leave the result and hashes intact");
  console.log("Yard highlight verified from native foam deployment, 900 ticks, 3 checkpoints, result unchanged");
 }finally{game.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1});
