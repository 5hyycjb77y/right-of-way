import assert from "node:assert/strict";
import {Driven,Input} from "../royale/driven";
import {R} from "../royale/rules";
import {recordRolling} from "../highlights/rolling";
import {observeRolling} from "../highlights/observe";
import {pick,type Observation} from "../highlights/pick";

async function check(seats:number[]){
 const make=()=>new Driven(7699,seats.slice(),true,"fast","toybox-2");
 const live=make(),reference=make(),tape=recordRolling(live,"fast","toybox-2");
 const observations:Observation[]=[],signal=new AbortController().signal;
 assert.equal(await tape.highlight(signal),undefined);
 while(!reference.finished){
  const tick=reference.frame;
  if(tick%1703===0)for(const i of seats){
   for(const key of [Input.Right,Input.Right,Input.Left,Input.Cab]){
    reference.order(i,key);tape.order(i,key);
   }
  }
  const controls=[tick%447<30?Input.Brake:Input.Gas,tick%561<43?0:Input.Gas];
  reference.tick(controls);tape.tick(controls);
  observeRolling(reference,observations);
  if(reference.frame%60===0)assert.equal(live.hash(),reference.hash());
 }
 const before=live.hash(),expected=pick({mode:"rolling",seed:reference.seed,endTick:reference.frame,
  rigs:reference.crews.map(c=>R.roles[c.role]),rolling:reference.log,observations})[0];
 const clip=await tape.highlight(signal);
 assert(clip);assert.deepEqual(clip.moment,expected);
 assert.equal(live.hash(),before);assert.equal(before,reference.hash());
 await assert.rejects(tape.highlight(AbortSignal.abort()),{name:"AbortError"});
 console.log("Rolling",seats.length,"seats",live.frame,"ticks",clip.moment.cue,"at",clip.moment.tick);
}
(async()=>{for(const seats of [[0],[1,3],[]])await check(seats)})();
