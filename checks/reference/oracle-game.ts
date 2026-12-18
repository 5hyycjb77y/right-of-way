/** Fixed synthetic map data supplied to both oracle and reducer. Not a production map assertion. */
export const PADS=[{x:-9000,y:0,half:1000},{x:9000,y:0,half:1000}];
export const PICKUP={x:0,y:0,r:4200};
export interface CrewState {
 id:string;team:number;def:{type:string};pose:{x:number;y:number;h:number};
 v:number;holdUntil:number;carrying:boolean;
}
export interface Match {
 tick:number;rng:number;crews:CrewState[];scores:number[];
 state:{beacon:{x:number;y:number;carrier:string|null;dwell:Record<string,number>;lock:Record<string,number>}};
 log:{tick:number;crew:string;call:{basis:"game-rule";text:string;detail?:unknown}}[];
}
