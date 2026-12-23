import FC from "../../station9/klitsa/core.js";
import Malahat from "../src/far.js";
declare namespace FarEnd{
 /** One tick of the terminal. B is the host's berth with the far ramp, gate and apron added. */
 interface Tick{B:FC.Berth;green:boolean;landing:ReturnType<Malahat.Terminal["landing"]>;hold:Malahat.Terminal["hold"];phase:Malahat.Terminal["mode"]}
 /** The rule that stopped a step: no floor, no green, or steel in the way. */
 type Refusal={rule:"support";tyre:FC.Tyre;at:FC.P3}|{rule:"release";tyre:FC.Tyre;at:FC.P3}|{rule:"contact";pair:FC.Pair};
}
declare class FarEnd{
 constructor(set?:Partial<Malahat.Settings>,note?:Malahat.Note);
 gear:Malahat.Terminal;
 /** For each tyre on the crossing: did it come from the deck, and has it been green since? A save keeps it. */
 trail:({deck:boolean;ok:boolean}|null)[];
 tick(host:FC.Berth,body?:FC.Frame|false|null,tyres?:readonly FC.Contact[],v?:number):FarEnd.Tick;
 /** Someone is under the steel, or she is away. The deck still moves; nothing at the terminal does. */
 freeze(host:FC.Berth):FarEnd.Tick;
 refuse(from:FC.Measure,to:FC.Measure,steer?:number):FarEnd.Refusal|null;
 sail():string[];
}
export = FarEnd;
