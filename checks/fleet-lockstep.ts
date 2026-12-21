import {Lockstep} from "../server/lockstep";
import {roomPlan,type Member} from "../net/protocol";
import {signature} from "../net/signature";
import {rollingLimit} from "../net/rolling";
import {createGame,replay} from "../net/game";
import assert from "node:assert/strict";
for(const rolling of [false,true]){
 const seats=rolling?[6,7]:[0,1];
 const players:Member[]=seats.map((seat,id)=>({seat,id:id+1,engine:"V8",signature:signature()}));
 const plan=roomPlan(rolling,{seed:404,seats,limit:rolling?rollingLimit:36000},"fast");
 const room=new Lockstep(plan,players,players);
 const peer=createGame(plan),[a,b]=players;
 const grant=room.seats.issue(a)!;room.seats.issue(b);
 let at=0;
 for(let n=0;n<120;n++){
  if(n===42)room.away(a,"hidden");
  if(n===78){at=room.resume(a.id,a.seat,grant,a.signature)!.at;assert(at>=78)}
  if(n<42||at&&n>=at){
   const held=n<25?1:n<42?5:2;
   if(n!==32)assert(room.input(a,n,[held|(rolling&&n===31?128:0),held,held]));
  }
  assert(room.input(b,n,[1,1,1]));
  const frame=room.advance()!;
  if(n===32)assert.deepEqual(frame.keys[0],[5,5,5]);
  if(n===at&&at)assert.deepEqual(frame.keys[0],[2,2,2]);
  const hashes=peer.play(structuredClone(frame));
  assert.deepEqual(hashes,room.tape.hashes.slice(-3));
  if(room.seq%20===0)for(const player of players)if(room.seats.owes(player,room.seq*3))
   assert(room.report(player,room.seq*3,room.tape.hashes.slice(-60)));
 }
 assert.equal(room.tape.transfers.length,2);
 assert.equal(replay(structuredClone(room.tape)).fingerprint(),peer.fingerprint());
 console.log(plan.version,"lockstep, bounded steer hold, no repeated taps, handback and replay",room.seq*3);
}
