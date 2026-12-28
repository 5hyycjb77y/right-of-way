// How quick each rig is on the big map. A game rule. The size, wheelbase and steering lock still come from the drawing.
import type {CrewState} from "../spine/contract";
import type {FreeRig} from "./free-fleet";

/** Top speed and pull in m/s and m/s², before the shared handling scale. grip is the hardest it will corner, in g. stop is the brake, in m/s², for the rigs with a tuned one. Foot off is two fifths of it. */
export type Boost={top:number;pull:number;grip:number;stop?:number};
export const quick:Record<FreeRig,Boost>={
 pickup:{top:32,pull:8,grip:1.45},
 ambulance:{top:62,pull:15,grip:2.4,stop:24},
 tender:{top:31,pull:8.5,grip:1.6},
 pumper:{top:27,pull:7.5,grip:1.5,stop:13},
 flatbed:{top:25,pull:7.5,grip:1.5},
 hazmat:{top:24,pull:6.5,grip:1.4,stop:12},
 broom:{top:22,pull:7,grip:1.5},
 mixer:{top:21,pull:6,grip:1.3},
 telehandler:{top:18,pull:7,grip:1.4},
 reach:{top:18,pull:6,grip:1.3}
};
export const boosted=(def:CrewState["def"],b?:Boost):CrewState["def"]=>b?{...def,maxSpeed:b.top*1000,accel:b.pull*1000}:def;
/** How much of the wheel a driver gets at this speed, 0 to 1. At a crawl it is all of it. */
export function wheel(c:CrewState,b:Boost){
 const v=Math.abs(c.v)/1000;if(v<3)return 1;
 return Math.min(1,Math.atan(c.def.wheelbase/1000*b.grip*9.81/v**2)*180/Math.PI/(c.def.maxSteerDeg-1));
}
