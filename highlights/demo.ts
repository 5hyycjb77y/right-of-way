import {DemoGame} from "../modes/demo-day/game";
import type {Observation,ReplayLog} from "./pick";
import type {Tape} from "../net/protocol";
import {tapeHighlight,type Play} from "./tape";

// Calls is a 64-row HUD history. Keep the drops from each three-tick
// frame, even if later faults have scrolled them off the screen.
export function observeDemo(game:DemoGame,rows:Observation[]){
 const {calls,tick}=game.state;
 for(let i=calls.length-1;i>=0&&calls[i].tick>tick-3;i--){
  const c=calls[i];
  if(c.kind==="collapse")rows.push({tick:c.tick,seat:c.seat,kind:"collapse",value:c.points});
 }
}
export function demoLog(game:DemoGame,observations:Observation[]):ReplayLog{
 return {mode:"yard",seed:game.plan.seed,endTick:game.tick,rigs:game.state.machines.map(m=>m.rig),observations};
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
