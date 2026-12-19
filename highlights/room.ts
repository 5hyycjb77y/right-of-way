import {XLRoom} from "../works-xl/room";
import {observeXL,xlLog} from "../works-xl/observations";
import {createGame} from "../net/game";
import {demoLog,observeDemo} from "./demo";
import {checkedFrames} from "./tape";
import {DemoGame} from "../modes/demo-day/game";
import {Grid} from "../net/race";
import type {Rolling} from "../net/rolling";
import type {Tape} from "../net/protocol";
import {observePrix,observeRolling} from "./observe";
import {R} from "../royale/rules";
import {pick,type Observation,type ReplayLog,type Options} from "./pick";

export function observe(game:Grid|Rolling|XLRoom,rows:Observation[],old:number[]){
 if(game instanceof XLRoom)return observeXL(game,rows,old);
 if(game instanceof Grid)observePrix(game,rows,old);
 else observeRolling(game.match,rows);
}
export function roomLog(game:Grid|Rolling|XLRoom,observations:Observation[]):ReplayLog{
 if(game instanceof XLRoom)return xlLog(game,observations);
 return game instanceof Grid?{mode:"gp",seed:game.plan.seed,endTick:game.tick,rigs:game.runners.map(r=>r.c.def.type),gp:game.events,observations}:
  {mode:"rolling",seed:game.plan.seed,endTick:game.tick,rigs:game.match.crews.map(c=>R.roles[c.role]!),rolling:game.match.log,observations};
}
export function replayRoomLog(tape:Tape,onTick?:(tick:number)=>void){
 const game=tape.plan.version==="row-demo/1"?new DemoGame(tape.plan):createGame(tape.plan);
 const observations:Observation[]=[],old:number[]=[];
 for(const _ of checkedFrames(tape,game,onTick)){
  if(game instanceof DemoGame)observeDemo(game,observations);
  else observe(game,observations,old);
 }
 const log=game instanceof DemoGame?demoLog(game,observations):roomLog(game,observations);
 return {log,done:game.done,verified:tape.hashes.length};
}
export function pickRoomHighlights(tape:Tape,options:Options={}){
 return pick(replayRoomLog(tape).log,options);
}
