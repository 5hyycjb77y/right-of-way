// What the game's TypeScript uses of Malahat 05's far terminal. Its trial, replay and report are exported too; they are not declared here.
// Same frame and units as First Crossing 02's core: millimetres, radians and 60 Hz ticks.
import FC from "../../station9/klitsa/core.js";
declare namespace Malahat{
 type Note=(id:string,data?:object)=>void;
 interface Limits{yaw:number;side:number}
 interface Settings{
  gate:"fold"|"shut"|"fixed";ramp:"auto"|"high";landing:boolean;street:boolean;yaw:number;side:number;water:number;
  drift:{mm:number;tick:number;over:number}|null;sea:"swell"|"still";trim:number;response:"play"|"study";
 }
 /** Every declared size and place at the far end, and how long its machinery takes. */
 const SITE:{
  id:string;rev:number;shift:number;level:number;hinge:number;gateX:number;apron:{s0:number;s1:number;l0:number;l1:number};front:number;back:number;
  rail:number;stop:number;bay:{s:number;half:number;nose:FC.P2;turn:number};align:Limits&{keep:Limits};
  time:Record<"gate"|"fold"|"ramp"|"settle"|"raise",number>;
 };
 /** Rails, shed and posts that never move. */
 const SHORE:FC.Box[];
 /** The same, less the west rail and shed when the street is open. */
 function shoreOf(set:{street?:boolean}):FC.Box[];
 /** The far gate's four leaves on the deck D, q from 0 shut to 1 folded aside. */
 function farLeaves(D:FC.Frame,q:number,pin?:number):FC.Box[];
 class Terminal{
  constructor(set:Settings,note?:Note);
  set:Settings;tick:number;
  /** Deck gate at this end: 0 shut, 1 folded aside. */
  q:number;
  angle:number;phase:FC.Phase;
  /** Green. */
  released:boolean;
  settled:number;toe:{over:number[]}|null;aside:number|null;catch:number|null;above:boolean;gateBlocked:boolean;rampBlocked:boolean;
  mode:"open"|"closing"|"away";
  /** Null once she is free to go. */
  hold:{by:string;since:number;why:string}|null;
  /** Notes that are only ever made once. */
  once:Set<string>;
  landing():FC.Phase|"lost"|"short"|"over"|"bearing";
  /** Why she may not leave. Only an empty list lets her sail. body is the truck's solved frame, or false without one. */
  blocks(D:FC.Frame,body:FC.Frame|false|null|undefined,tyres:readonly FC.Contact[],v:number):string[];
  castOff(D:FC.Frame,body:FC.Frame|false|null|undefined,tyres:readonly FC.Contact[],v:number):string[];
 }
}
export = Malahat;
