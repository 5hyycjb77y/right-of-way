import {createGame} from "../net/game";
import {replayDemo} from "../modes/demo-day/game";
import {Grid} from "../net/race";
import type {Rolling} from "../net/rolling";
import type {Tape} from "../net/protocol";
import {position} from "../royale/match";
import {R} from "../royale/rules";
import {pick,type Observation,type ReplayLog,type Options} from "./pick";

export function observe(game:Grid|Rolling,rows:Observation[],old:number[]){
 const tick=game.tick;
 if(game instanceof Grid){
  const order=game.standings().map(r=>r.i);
  if(old.length&&old[0]!==order[0]&&old[1]===order[0]&&order[1]===old[0]){
   const a=game.runners[order[0]!]!,b=game.runners[order[1]!]!,gates=game.fit.gates;
   const route=gates[a.gate]?.routes[a.route];
   if(route&&a.gate===b.gate&&a.route===b.route&&a.speed>0&&b.speed>0&&!a.finish&&!b.finish){
    const bound=Math.ceil((route.length-a.mm+gates.slice(a.gate+1).reduce((n,g)=>n+Math.max(...g.routes.map(r=>r.length)),0))/1000);
    if(bound>0&&bound<=200)rows.push({tick,seat:a.i,rival:b.i,kind:"late-pass",value:bound});
   }
  }
  old.splice(0,old.length,...order);
  if(tick%60===0&&game.runners.every(r=>r.gate>0&&!r.finish)){
   const seat=order.at(-1)!;
   if(!rows.some(r=>r.kind==="last-place"&&r.seat===seat))rows.push({tick,seat,kind:"last-place",value:order.length});
  }
  if(tick<600||tick%120!==0)return;
  const active=game.runners.filter(r=>r.speed>1000&&!r.finish).map(r=>({i:r.i,...game.pose(r)}));
  for(const a of active){
   const n=active.filter(b=>Math.abs(a.z-b.z)<1000&&Math.hypot(a.x-b.x,a.y-b.y)<=8000).length;
   if(n>=3){rows.push({tick,seat:a.i,kind:"crew-group",value:n});break}
  }
 }else if(tick>=600&&tick%120===0){
  const active=game.match.live.filter(c=>c.trip).map(c=>({i:c.i,...position(c,tick/60)}));
  for(const a of active){
   const n=active.filter(b=>Math.hypot(a.x-b.x,a.y-b.y)<=8).length;
   if(n>=3){rows.push({tick,seat:a.i,kind:"crew-group",value:n});break}
  }
 }
}
export function roomLog(game:Grid|Rolling,observations:Observation[]):ReplayLog{
 return game instanceof Grid?{mode:"gp",seed:game.plan.seed,endTick:game.tick,rigs:game.runners.map(r=>r.c.def.type),gp:game.events,observations}:
  {mode:"rolling",seed:game.plan.seed,endTick:game.tick,rigs:game.match.crews.map(c=>R.roles[c.role]!),rolling:game.match.log,observations};
}
export function replayRoomLog(tape:Tape,onTick?:(tick:number)=>void){
 const max=tape.plan.limit;
 if(!Number.isSafeInteger(max)||max<600||max>36000||!tape.frames.length||
   tape.frames.length*3!==tape.hashes.length||tape.frames.length*3>max+2)
  throw Error("Invalid highlight tape bounds");
 if(tape.plan.version==="row-demo/1"){
  const game=replayDemo(tape);
  for(let i=1;i<=game.tick;i++)onTick?.(i);
  if(!game.done)throw Error("Incomplete Demo Day tape");
  return {done:true,verified:game.tick,log:{mode:"yard" as const,seed:tape.plan.seed,endTick:game.tick,rigs:game.state.machines.map(m=>m.rig),
   observations:game.state.calls.filter(c=>c.kind==="collapse").map(c=>({tick:c.tick,seat:c.seat,kind:"collapse" as const,value:c.points}))}};
 }
 const game=createGame(tape.plan),observations:Observation[]=[],old:number[]=[];
 let verified=0;
 for(const [i,f] of tape.frames.entries()){
  if(f.seq!==i||game.done)throw Error("Highlight tape has an unordered or trailing frame");
  const actual=game.play(f);
  if(actual.length!==3)throw Error("Highlight replay frame was incomplete");
  for(const [j,h] of actual.entries()){
   if(h!==tape.hashes[3*i+j])throw Error("Highlight replay differs at tick "+(3*i+j+1));
   verified++;onTick?.(verified);
  }
  observe(game,observations,old);
 }
 if(!game.done&&game.tick<max)throw Error("Highlight tape ended before the result or room limit");
 return {log:roomLog(game,observations),done:game.done,verified};
}
export function pickRoomHighlights(tape:Tape,options:Options={}){
 return pick(replayRoomLog(tape).log,options);
}
