import type {Match} from "../spine/contract";
import {worksSite} from "../works-site";
import type {Race} from "./race";

// A GP view needs the static Works model and the race's live crews and
// fleet. Keep the same model when solo switches race or replay.
export function prixScene(race:Race,model=worksSite().model){
 return {
  model,crews:race.runners.map(r=>r.c),mech:new Map(),tick:race.tick,
  scores:[0,0],modeState:{mode:"yard-tag",state:{}},
  state:{options:{map:"works",mode:"yard-tag"},foam:[],shots:[],pings:[],beacon:{x:0,y:0,z:0},prix:race,fleet:race.pit},
 } as unknown as Match;
}
