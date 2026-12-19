import assert from "node:assert/strict";
import {Lockstep} from "../server/lockstep";
import {signature} from "../net/signature";
import {roomPlan,type Member,type Tape} from "../net/protocol";
import {createLiveGame} from "../net/live";
import {Key} from "../prix/race";
import {DemoGame,planFor} from "../modes/demo-day/game";
import {demoHighlight} from "../highlights/demo";
import {observe,roomLog,pickRoomHighlights} from "../highlights/room";
import {describe,tapeHighlight,type Play} from "../highlights/tape";
import {pick,type Observation} from "../highlights/pick";

const drivers:Member[]=[0,1].map(seat=>({seat,id:seat+1,engine:"V8",signature:signature()}));
const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function finish(seed:number,inside:boolean,props:boolean){
 const base={seed,seats:[0,1],limit:36000};
 // These two archived cuts must keep their original room rules forever.
 const plan=props?roomPlan(false,base,"fast","toybox-1"):
  {...base,version:"row-gp/4",rules:{items:"last-gate",bots:"fast",toys:"toybox-1",flag:3600}} as const;
 assert.equal(plan.version,props?"row-gp/5":"row-gp/4");
 let room=new Lockstep(plan,drivers,drivers);
 room.away(drivers[1],"hidden");
 const k=Key.Gas|(inside?Key.Inside:0);
 while(!room.ended){
  assert(room.input(drivers[0],room.seq,[k,k,k]));
  assert(room.advance());
  const tick=room.seq*3;
  if(!(tick%60))assert(room.report(drivers[0],tick,room.tape.hashes.slice(-60)));
  if(tick===9000){
   // A restart after the block must not discard its witness.
   const next=new Lockstep(plan,drivers,drivers);
   next.restore(copy(room.tape),copy(room.checkpoint()),copy(room.race.snapshot()),room.seq);
   room=next;
  }
 }
 assert.equal(room.tape.reason,"finish");
 const play=room.highlights.result(room.race,room.tape);
 assert(play);
 assert(!room.highlights.result(room.race,{...room.tape,reason:"disconnected"}));
 assert(room.race.tick<room.tape.hashes.length);
 return {room,play};
}

const signal=new AbortController().signal;
async function preview(tape:Tape,play?:Play){
 const samples:Observation[]=[],order:number[]=[];
 let painted=0;
 const clip=await tapeHighlight(tape,()=>createLiveGame(tape.plan),game=>roomLog(game,samples),
  (_,game,window)=>({paint(){
   painted++;
   assert(game.tick>=window.startTick&&game.tick<=window.endTick);
   assert.equal(game.fingerprint(),tape.hashes[game.tick-1]);
  },close(){}}),
  signal,play,game=>observe(game,samples,order));
 if(!clip)return;
 const {startTick,endTick}=clip.moment;
 const viewing=await clip.open({} as HTMLCanvasElement,signal);
 for(let t=startTick;t<=endTick;t+=3)await viewing.draw(t);
 viewing.close();
 assert.equal(painted,241);
 return clip.moment;
}
async function run(seed:number,inside:boolean,props=false){
 const {room,play}=finish(seed,inside,props);
 const tape=copy(room.tape),wire=JSON.stringify(tape),before=room.race.fingerprint();
 const [local]=pickRoomHighlights(tape);
 assert.deepEqual(play,describe(local));
 assert.deepEqual([local.cue,local.startTick,local.endTick,local.fact.value],props?
  ["carnage",674,1394,6]:inside?
  ["certified-block",6726,7446,52500]:["photo-finish",11561,12281,.2]);
 assert.deepEqual(await preview(tape,copy(play)),local);
 assert.deepEqual(await preview(tape),local);
 assert.equal(room.race.fingerprint(),before);assert.equal(JSON.stringify(tape),wire);
 if(!inside){
  assert.equal(await preview(tape,{...play,caption:"invented"}),undefined);
  tape.hashes[2]="different";await assert.rejects(preview(tape,play),/differs at tick 3/);
  assert.throws(()=>pickRoomHighlights({...tape,reason:"desync"}));
 }
 console.log(seed,play.caption,play.startTick,play.endTick,tape.hashes.length,"ticks, host / viewer / solo matched, result untouched");
}
async function demo(){
 const room=new Lockstep(planFor(5308,[0,1]),drivers,drivers);
 // Take the native bot controls for both occupied seats.
 for(const m of drivers)room.away(m,"hidden");
 while(!room.ended)assert(room.advance());
 assert(room.race instanceof DemoGame);
 assert.equal(room.tape.reason,"finish");
 const play=room.highlights.result(room.race,room.tape);
 assert(play);
 // The game keeps one "collapse" call (the best so far) and relabels the rest "drop".
 const drops=room.race.state.calls.filter(c=>c.kind==="collapse"||c.kind==="drop");
 const best=[...drops].sort((a,b)=>b.points-a.points||a.tick-b.tick)[0];
 assert(best&&drops.length>1&&best.kind==="collapse");
 assert.deepEqual([play.cue,play.seat,play.tick],["collapse",best.seat,best.tick]);
 const tape=copy(room.tape),before=JSON.stringify(tape);
 const local=await demoHighlight(tape,signal,{} as HTMLCanvasElement,()=>{},()=>{});
 assert(local);
 assert.deepEqual(describe(local.moment),play);
 assert.equal(JSON.stringify(tape),before);
 // A later HUD rollover must not remove the winning drop from the host's pick.
 const after=new DemoGame(room.tape.plan);
 after.restore(room.race.snapshot());after.state.calls=[];
 assert.deepEqual(room.highlights.result(after,room.tape),play);
 console.log("Demo Day",play.caption,"host and local matched across HUD rollover");
}
async function main(){
 assert.deepEqual(pick({mode:"gp",seed:1,endTick:900,rigs:["flatbed"]}),[]);
 const collapses:Observation[]=[-50,80,100].map((value,i)=>({kind:"collapse",tick:600+100*i,seat:0,value}));
 assert.equal(pick({mode:"yard",seed:1,endTick:1000,rigs:["flatbed"],observations:collapses})[0].tick,800);
 await run(7600,false);await run(7601,true);await run(7600,false,true);await demo();
}
main().catch(error=>{console.error(error);process.exitCode=1});
