import {createLiveGame as race} from "./live";
import {DemoGame} from "../modes/demo-day/game";
import type {Plan} from "./protocol";
import {voice as calls} from "../voice/runtime";
export {catchUp} from "./game";

// The main room can move between the existing games without reconnecting.
// The separate Demo Day page still uses its own lightweight runtime.
export const createLiveGame=(plan:Plan)=>plan.version==="row-demo/1"?new DemoGame(plan):race(plan);
export const voice=calls&&{
 room(game:ReturnType<typeof createLiveGame>,seat:number,reset=false){
  if(!(game instanceof DemoGame))calls?.room(game,seat,reset);
 }
};
