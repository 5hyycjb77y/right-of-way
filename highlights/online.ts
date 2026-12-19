import {XLRoom} from "../works-xl/room";
import {scene} from "../works-xl/scene";
import {isTouchViewport} from "../web/viewport";
import {createLiveGame} from "../net/live";
import {Grid} from "../net/race";
import type {QualityPreset} from "../render/quality";
import {observe,roomLog} from "./room";
import {prixView} from "./prix";
import {rollingView} from "./rolling";
import {tapeHighlight,type Play} from "./tape";
import type {Observation} from "./pick";
import type {Tape} from "../net/protocol";

export function onlineHighlight(tape:Tape,host:Play,tier:QualityPreset|"auto",signal:AbortSignal){
 const samples:Observation[]=[],order:number[]=[];
 return tapeHighlight(tape,()=>createLiveGame(tape.plan),game=>roomLog(game,samples),
  (canvas,game,moment)=>{
   if(game instanceof XLRoom){
    const render=scene(canvas,tier==="low"||tier==="auto"&&isTouchViewport());
    return {paint:()=>{render.resize();render(game.heat,moment.seat)},close:render.dispose};
   }
   return game instanceof Grid?prixView(canvas,game,moment.seat,tier):
   {paint:rollingView(canvas,game.match,moment.seat),close(){}};
  },
  signal,host,game=>observe(game,samples,order));
}
