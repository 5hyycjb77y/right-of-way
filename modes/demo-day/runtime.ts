// The independent Demo Day entry uses the common room transport with this
// runtime in place of the GP grid, radio and Rolling simulation bundle.
import {DemoGame} from "./game";
import type {Plan} from "../../net/protocol";
export const createLiveGame=(plan:Plan)=>new DemoGame(plan);
import type {CatchUp} from "../../net/game";
export function catchUp(game:DemoGame,data:CatchUp){
 game.restore(data.snapshot);
 const suffix=data.frames.flatMap(f=>game.play(f));
 return {suffix,matched:!data.hash||game.fingerprint()===data.hash};
}
export const voice=undefined;
