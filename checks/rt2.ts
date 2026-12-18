import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {roster} from "../spine/bots";
import {newMatch} from "../spine/match";
import {checkpoint,decode,digest} from "../spine/history";
import {machine,walker} from "../garage";
import {Button} from "../spine/contract";

async function main(){
 // Normal local UI adapter reuses a pointer object after submitting a legitimate plan click.
 // A host-owned past input must remain fixed after later pointer movement.
 const crews=roster();crews[0]!.human=true;
 const game=await newMatch(5308,crews,undefined,undefined,{map:"works"});
 try{
  const actor=crews[0]!.id,paper={x:210,y:140};
  const input={throttle:0,steer:-0,buttons:Button.Ping,aimYaw:45,aimPitch:-6,action:{paper}};
  await game.step({[actor]:input});
  const initial=game.m.inputs[0]![actor]!, first=digest(initial);
  assert.equal(initial.action?.paper?.x,210);
  paper.x=235;paper.y=145; // ordinary movement of the caller's current draft
  assert.equal(digest(initial),first,"closed host input must not follow the current UI draft");
  assert.equal(game.m.last[actor]!.action?.paper?.x,210);
  await game.step(); // intentional sparse local frame: active human keeps prior control
  assert.equal(game.m.inputs[1]![actor]!.action?.paper?.x,210);
  await game.step({[actor]:input}); // now the user commits the changed controls
  assert.equal(game.m.inputs[2]![actor]!.action?.paper?.x,235);
  assert.ok(Object.is(game.m.inputs[2]![actor]!.steer,-0));
  assert.equal(game.metrics.bundles,1);assert.equal(game.metrics.bundledTicks,3);
  assert.equal(digest(game.lastPacket?.ticks),digest(game.m.inputs));
  const entries=game.m.log;
  assert.ok(entries.every((e,n)=>Number.isSafeInteger(e.ordinal)&&e.ordinal!>(entries[n-1]?.ordinal??0)));
  console.log(JSON.stringify({case:"legitimate local input ownership",crews:crews.length,ticks:game.m.tick,acceptedBundle:game.metrics.bundledTicks,heldPaperX:210,updatedPaperX:235,ordinalsMonotone:true}));
  assert(Object.isFrozen(initial)&&Object.isFrozen(initial.action?.paper)&&Object.isFrozen(game.lastPacket?.ticks));
  await assert.rejects(game.step({[actor]:{...input,throttle:1.01}}));
  await assert.rejects(game.step({},true));
  assert.equal(game.m.tick,3);
  const firstTick=game.step();
  await assert.rejects(game.step(),/already processing/);
  await firstTick;
  assert.equal(game.m.tick,4);
  console.log("Normal hold, bounded values, complete replay frames and serial execution verified.");
 }finally{game.close()}

}
main().catch(e=>{console.error(e);process.exitCode=1});
