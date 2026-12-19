import {Race} from "../prix/race";
import {prixScene} from "../prix/scene";
import {createView} from "../view";
import type {QualityPreset} from "../render/quality";
import {observePrix} from "./observe";
import {pick,type Observation} from "./pick";
import {yieldFrame,type Highlight} from "./player";

export function prixView(canvas:HTMLCanvasElement,race:Race,seat:number,tier:QualityPreset|"auto"){
 const scene=prixScene(race),view=createView(canvas,tier,scene);
 return {paint(){
  scene.tick=race.tick;
  view.draw(scene,[race.runners[seat].c.id],false,false);
 },close:()=>view.dispose()};
}

export async function prixHighlight(result:Race,inputs:readonly number[],tier:QualityPreset|"auto",signal:AbortSignal):Promise<Highlight|undefined>{
 if(!result.done||inputs.length!==result.tick)return;
 const fresh=()=>new Race(result.config,result.fit,"",result.itemPolicy,[],result.shop);
 const observations:Observation[]=[],order:number[]=[];
 async function advance(game:Race,to:number,signal:AbortSignal,sample=false){
  signal.throwIfAborted();
  let slice=performance.now();
  while(game.tick<to){
   if(game.done)throw Error("Short GP replay");
   game.step(inputs[game.tick]);game.sync();
   if(sample&&(game.tick%3===0||game.done))observePrix(game,observations,order);
   if(performance.now()-slice>=8){await yieldFrame(signal);slice=performance.now()}
  }
 }
 const checked=fresh();
 await advance(checked,result.tick,signal,true);
 if(!checked.done||checked.fingerprint()!==result.fingerprint()||JSON.stringify(checked.events)!==JSON.stringify(result.events))return;
 const moment=pick({mode:"gp",seed:checked.config.seed,endTick:checked.tick,rigs:checked.runners.map(r=>r.c.def.type),
  gp:checked.events,observations})[0];
 if(!moment)return;
 return {moment,async open(canvas,signal){
  const replay=fresh();
  await advance(replay,moment.startTick,signal);
  const view=prixView(canvas,replay,moment.seat,tier);
  return {async draw(tick){await advance(replay,tick,signal);view.paint()},close:view.close};
 }};
}
