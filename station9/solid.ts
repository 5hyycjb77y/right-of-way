// The map and the people in free drive own one active field. Never let an old
// scene finishing an asynchronous load overwrite the next drive's field.
import {forest} from "./tree-solids";
export type Hit=(x:number,y:number,low:number,high:number,r:number)=>boolean;
let scene:Hit|undefined;
export function setSceneHit(hit:Hit){scene=hit}
export const solid:Hit=(x,y,low,high,r)=>forest.touches("trunk",x,y,low,high,r)||!!scene?.(x,y,low,high,r);
