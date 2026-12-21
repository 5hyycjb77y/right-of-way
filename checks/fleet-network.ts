import assert from "node:assert/strict";
import {createGame} from "../net/game";
import {createLiveGame} from "../net/live";
import {Rolling,rollingLimit} from "../net/rolling";
import {roomPlan,rollingVersion,validatePlan,type Frame} from "../net/protocol";
import {Grid} from "../net/race";
import {seat} from "../royale/driven";
for(const rolling of [false,true]){
 const seats=rolling?[seat(404,2),seat(404,3)]:[0,1];
 const plan=roomPlan(rolling,{seed:404,seats,limit:rolling?rollingLimit:36000},"fast",rolling?"toybox-2":"toybox-1");
 validatePlan(plan);
 const host=createLiveGame(plan),client=createGame(plan),join=createLiveGame(plan);
 assert.equal(host.heldMask,15);assert.equal(host.fingerprint(),client.fingerprint());
 let snapshot=false;
 const original=host instanceof Rolling?host.match.crews[seats[0]].pick:0;
 for(let seq=0;seq<245;seq++){
  const a=seq<37?1:seq<54?5:seq<85?9:seq<112?2:1;
  const frame:Frame={seq,idle:0,keys:[[a|(rolling&&seq===29?128:0),a,a],[seq<42?1:9,1,1]]};
  const hashes=host.record(frame,seq>=52&&seq<90?1<<seats[0]:0);
  assert.deepEqual(client.play(structuredClone(frame)),hashes,"peer "+seq);
  if(snapshot)assert.deepEqual(join.play(structuredClone(frame)),hashes,"join "+seq);
  if(seq===46||seq===63||seq===91){
   const snap=JSON.parse(JSON.stringify(host.snapshot()));join.restore(snap);
   assert.equal(join.fingerprint(),host.fingerprint(),"restore "+seq);snapshot=true;
   if(seq===46){
    const c=host instanceof Rolling?host.match.wheelFor(seats[0])!.c:(host as Grid).runners[0].c;
    assert(c.steer>0);if(host instanceof Rolling)assert.equal(host.match.crews[seats[0]].pick,original+1);
   }
  }
 }
 console.log(plan.version,"735 ticks matched, three JSON restores, bot takeover + return");
}
const old=new Rolling({version:rollingVersion,seats:[6],seed:404,limit:rollingLimit});
assert.equal(old.heldMask,3);assert(!old.validKey(128));assert(!old.match.physical);
const classic=new Grid({version:"row-gp/1",seats:[0],seed:404,limit:36000});assert.equal(classic.wheels.size,0);
console.log("legacy input isolation passed");
