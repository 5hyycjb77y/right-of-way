import type {RoomGame} from "../net/game";
import {xlVersion,reportTicks,type Tape} from "../net/protocol";
import {pick,type Moment,type ReplayLog} from "./pick";
import {yieldFrame,type Highlight,type Player} from "./player";

// Only a description travels with the room result. Evidence stays on the tape.
export type Play=Pick<Moment,"cue"|"tick"|"seat"|"startTick"|"endTick"|"caption">;
export function describe({cue,tick,seat,startTick,endTick,caption}:Moment):Play{
 return {cue,tick,seat,startTick,endTick,caption};
}
export function* checkedFrames(tape:Tape,game:RoomGame,onTick?:(tick:number)=>void){
 const max=tape.plan.limit,total=tape.hashes.length;
 if(tape.plan.version==="row-demo/1"&&total<600&&(tape.reason!=="finish"||total%reportTicks))
  throw Error("Unsealed short demolition tape");
 if(tape.plan.version===xlVersion&&(tape.reason!=="finish"||total%reportTicks))throw Error("Unsealed XL highlight tape");
 if(tape.split||tape.reason&&tape.reason!=="finish"||!Number.isSafeInteger(max)||max<600||max>36000||
    !tape.frames.length||tape.frames.length*3!==total||total>max+2)
  throw Error("Invalid highlight tape bounds or result");
 for(const [i,f] of tape.frames.entries()){
  // A sealed GP may continue sending the frozen finish through the next
  // report boundary. Check every hash, but never sample that finish twice.
  const frozen=game.done&&tape.plan.version!=="row-demo/1";
  if(f.seq!==i||frozen&&(tape.reason!=="finish"||total!==Math.ceil(game.tick/reportTicks)*reportTicks))
   throw Error("Highlight tape has an unordered or trailing frame");
  const actual=game.play(f);
  if(actual.length!==3)throw Error("Highlight replay frame was incomplete");
  for(const [j,h] of actual.entries()){
   const t=3*i+j;
   if(h!==tape.hashes[t])throw Error("Highlight replay differs at tick "+(t+1));
   onTick?.(t+1);
  }
  if(!frozen)yield game.tick;
 }
 if(!game.done&&game.tick<max)throw Error("Highlight tape ended before the result or room limit");
}

type Renderer<G>=(canvas:HTMLCanvasElement,game:G,moment:Moment)=>{paint:()=>void;close:Player["close"]};
// Shared by local tapes and room clients. A supplied pick must be reproduced
// exactly. A viewer never substitutes another play or uses local pick history.
export async function tapeHighlight<G extends RoomGame>(tape:Tape,create:()=>G,log:(game:G)=>ReplayLog,
 render:Renderer<G>,signal:AbortSignal,host?:Play,observe?:(game:G)=>void):Promise<Highlight|undefined>{
 signal.throwIfAborted();
 const game=create();
 let slice=performance.now(),from=0,saved:ReturnType<RoomGame["snapshot"]>|undefined;
 for(const tick of checkedFrames(tape,game)){
  observe?.(game);
  if(host&&tick===host.startTick-host.startTick%3){saved=game.snapshot();from=tick/3}
  if(performance.now()-slice>=8){await yieldFrame(signal);slice=performance.now()}
 }
 const moment=pick(log(game))[0];
 if(!moment||host&&Object.entries(describe(moment)).some(([key,value])=>host[key as keyof Play]!==value))return;
 return {moment,async open(canvas,signal){
  signal.throwIfAborted();
  const replay=create();
  if(saved){
   replay.restore(saved);
   if(replay.fingerprint()!==tape.hashes[from*3-1])throw Error("Replay checkpoint differs");
  }
  let seq=from;
  async function advance(tick:number){
   let slice=performance.now();
   // Display complete native frames inside the window. The final GP
   // frame may stop on its first or second tick at the flag.
   const last=tick===game.tick?Math.ceil(tick/3):Math.floor(tick/3);
   const target=Math.max(Math.ceil(moment.startTick/3),last);
   while(seq<target){
    const frame=tape.frames[seq];
    if(!frame||replay.play(frame).some((h,j)=>h!==tape.hashes[seq*3+j]))throw Error("Replay window differs");
    seq++;
    if(performance.now()-slice>=8){await yieldFrame(signal);slice=performance.now()}
   }
  }
  await advance(moment.startTick);signal.throwIfAborted();
  const view=render(canvas,replay,moment);
  return {async draw(tick){await advance(tick);signal.throwIfAborted();view.paint()},close:view.close};
 }};
}
