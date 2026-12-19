import {XLRoom} from "../works-xl/room";
import {reportTicks,xlVersion} from "./protocol";
import {Grid} from "./race";
import {Rolling} from "./rolling";
import {isRolling,validatePlan,type Frame,type Plan,type Tape} from "./protocol";

export interface RoomGame{
 readonly plan:Plan;
 readonly tick:number;
 readonly done:boolean;
 readonly heldMask:number;
 validKey(k:number):boolean;
 play(frame:Frame):string[];
 record(frame:Frame,bots:number):string[];
 fingerprint():string;
 snapshot():{tick:number};
 restore(state:{tick:number}):void;
}
export function createGame(plan:Plan){
 validatePlan(plan);
 if(plan.version===xlVersion)return new XLRoom(plan);
 return isRolling(plan)?new Rolling(plan):new Grid(plan);
}
export type CatchUp={snapshot:ReturnType<RoomGame["snapshot"]>,frames:Frame[],hash?:string};
// The renderer holds the same live instance across handback and repair.
export function catchUp(game:RoomGame,data:CatchUp){
 game.restore(data.snapshot);
 const suffix=data.frames.flatMap(f=>game.play(f));
 return {suffix,matched:!data.hash||game.fingerprint()===data.hash};
}
export function replay(tape:Tape){
 const game=createGame(tape.plan);
 if(tape.frames.length*3!==tape.hashes.length)throw Error("Incomplete tape");
 for(const [i,frame] of tape.frames.entries()){
  if(i!==frame.seq)throw Error("Out of order tape");
  game.play(frame).forEach((hash,j)=>{
   if(hash!==tape.hashes[3*i+j])throw Error("Replay differs at tick "+(3*i+j+1));
  });
 }
 if(game instanceof XLRoom&&tape.reason==="finish"&&(!game.done||tape.hashes.length!==Math.ceil(game.tick/reportTicks)*reportTicks))
  throw Error("Incomplete XL result");
 return game;
}
