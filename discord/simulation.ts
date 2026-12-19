// The hosted game and the standalone demolition page use the same socket
// transport. Only the Activity has a lobby that can change simulation families.
import * as road from "../net/simulation";
import type {Plan} from "../net/protocol";
export {catchUp} from "../net/game";

export function createLiveGame(plan:Plan){
 const quays=window.rowActivity?.session?.quays;
 return plan.version==="row-demo/1"&&quays?new quays.DemoGame(plan):road.createLiveGame(plan);
}
export const voice={
 room(game:ReturnType<typeof createLiveGame>,seat:number,reset=false){
  if("match" in game||"runners" in game)road.voice?.room(game,seat,reset);
 }
};
