import {MACHINE_SPECS,partBoxes} from "../machines/spec";
import {isWheel,vehicle} from "../machines/rig";
import {isResponseRig,type FreeRig} from "../machines/free-fleet";
import {MIXER} from "../works/mech/toys/pour";
import {pickupContacts} from "../machines/pickup";
export type Contact=readonly [forward:number,left:number];
const cache=new Map<FreeRig,Contact[]>();
export function wheelContacts(t:FreeRig):readonly Contact[]{
 if(t==="pickup")return pickupContacts;
 const known=cache.get(t);if(known)return known;
 let points:Contact[];
 if(isResponseRig(t)){
  // Use the same tyre band centres and steering pivots as the Civil sweep.
  const boxes=partBoxes(t);
  points=vehicle(t,{}).layers.filter(l=>isWheel(l.id)).map(l=>[boxes[l.id][0][0]/1000,(l.y[0]+l.y[1])/2000]);
 }else if(t==="mixer"){
  points=[0,MIXER.wheelbase/1000].flatMap(x=>[-1,1].map(side=>[x,side*MIXER.track/2000] as const));
 }else{
  points=MACHINE_SPECS[t].parts.filter(p=>p.id.startsWith("wheel-")).map(({bounds:{x,y}})=>[(x[0]+x[1])/2000,(y[0]+y[1])/2000]);
 }
 if(points.length<4)throw Error("Missing wheel contacts for "+t);
 cache.set(t,points);return points;
}
