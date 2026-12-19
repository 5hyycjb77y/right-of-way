import {DemoGame} from "../modes/demo-day/game";
import {verdict} from "../modes/demo-day/rivals";
import type {Observation,ReplayLog} from "./pick";
import type {Tape} from "../net/protocol";
import {tapeHighlight,type Play} from "./tape";

// Calls is a 64-row HUD history. Keep the drops from each three-tick
// frame, even if later faults have scrolled them off the screen.
// Rival quays: sample both banks, tagged, and keep only the winning bank's
// drops once the result is known (state alone is bank 0 until then).
export function observeDemo(game:DemoGame,rows:Observation[]){
 (game.pair??[game.state]).forEach(({calls,tick},bank)=>{
  for(let i=calls.length-1;i>=0&&calls[i].tick>tick-3;i--){
   const c=calls[i];
   if(c.kind==="collapse")rows.push({tick:c.tick,seat:c.seat,kind:"collapse",value:c.points,...(game.pair?{bank}:{})});
  }
 });
}
export function demoLog(game:DemoGame,observations:Observation[]):ReplayLog{
 const win=game.pair?(verdict(game.pair).winner===1?1:0):-1;
 return {mode:"yard",seed:game.plan.seed,endTick:game.tick,rigs:game.state.machines.map(m=>m.rig),
  completedDemo:game.done?true:undefined,
  observations:win<0?observations:observations.filter(o=>o.bank===win)};
}

// The Demo Day renderer owns the wharf and its camera. Borrow its canvas for
// the dialog and restore the finished scene before handing it back.
export function demoHighlight(tape:Tape,signal:AbortSignal,screen:HTMLCanvasElement,
 draw:(game:DemoGame,seat:number,snap:boolean)=>void,restore:()=>void,host?:Play){
 const rows:Observation[]=[];
 return tapeHighlight(tape,()=>new DemoGame(tape.plan),g=>demoLog(g,rows),(canvas,game,moment)=>{
  const anchor=document.createComment("Demo Day");
  screen.before(anchor);canvas.replaceWith(screen);
  let first=true;
  return {paint(){draw(game,moment.seat,first);first=false},close(){anchor.replaceWith(screen);restore()}};
 },signal,host,g=>observeDemo(g,rows));
}
