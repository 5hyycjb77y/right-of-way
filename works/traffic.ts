import {nominalSpeedMmPerTick, parkedRigObstacles, r2Vehicle, type ParkedRig} from "./drive";
import {StrokeIndex} from "./spatial";
import {shiftM} from "./layout";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

export type Driver = ParkedRig & {
  pad:string; low:number; high:number; direction:1|-1; mmPerTick:number;
  moved:number; distance:number; holds:number; firstHold?:string;
};
type PadTable=Record<string,readonly number[]>;
/** Each bounded shuttle lies on a concrete pad. The pairs in Forge and Batch
 * approach each other and reverse before their stowed hulls overlap. */
export function worksCrews(pads:PadTable):Driver[]{
  const routes:[string,ParkedRig["type"],number,number,number][]=[
    ["zone-channel","tender",-28,4,-68], ["zone-crane-yard","broom",-144,-48,58],
    ["zone-rail-spur","flatbed",-144,-46,-74], ["zone-dig","telehandler",23,96,50],
    ["zone-forge","broom",23,42,-21], ["zone-forge","reach",54,81,-21],
    ["zone-batch","flatbed",23,47,-77], ["zone-batch","tender",57,94,-77],
  ];
  return routes.map(([pad,type,a,b,localY],i)=>{
    const vehicle=r2Vehicle(type,i===1?{brush:"wide"}:{});
    const [dx,dy]=shiftM(pad),y=localY+dy;
    const r=pads[pad], low=1000*(a+dx), high=1000*(b+dx);
    if(!r||vehicle.layers.some(l=>low+l.x[0]<1000*r[0]||high+l.x[1]>1000*r[2]||
      1000*y+l.y[0]<1000*r[1]||1000*y+l.y[1]>1000*r[3]))throw new Error("Traffic outside flat pad "+pad+" crew "+i);
    return {id:"crew-"+(i+1),pad,type,vehicle,low,high,x:i%2?high:low,y:1000*y,direction:i%2?-1:1,
      mmPerTick:nominalSpeedMmPerTick(type),moved:0,distance:0,holds:0};
  });
}
export interface LiveEquipment {
  step(crews:readonly PathObstacle[]):unknown;
  obstacles():readonly PathObstacle[];
  stats():unknown;
}

/** At each tick pose the machines for the mechanism referee. Then freeze the
 * accepted equipment and process the crews serially against the latest poses.
 * This also prevents two crews committing into the same gap in one tick. */
export function advanceTraffic(index:StrokeIndex, drivers:Driver[], bank?:LiveEquipment) {
  const start=performance.now();
  const posed=drivers.map(parkedRigObstacles);
  const event=bank?.step(posed.flat()) as {scheduled?:string;obstacles?:readonly PathObstacle[]}|undefined;
  const equipment=event?.obstacles??bank?.obstacles()??[];
  const afterBank=performance.now();
  let count=0;
  for(const [i,d] of drivers.entries()){
    if(d.x>=d.high)d.direction=-1;
    if(d.x<=d.low)d.direction=1;
    const mm=d.direction*Math.min(d.mmPerTick,d.direction===1?d.high-d.x:d.x-d.low);
    if(!Number.isFinite(mm)||!mm)throw new Error("Zero length step for "+d.id);
    const live=[...equipment];
    for(let j=0;j<posed.length;j++)if(j!==i)live.push(...posed[j]);
    const {nearby,answer}=index.check(d.vehicle,d.x,d.y,0,mm,live);
    count+=nearby.length;
    if(answer.state==="clear"){
      d.x+=mm;
      d.distance+=Math.abs(mm);
      d.moved++;
      posed[i]=parkedRigObstacles(d);
    }else{
      d.holds++;
      d.firstHold??=answer.firstContact?.obstacle??answer.touchPossible[0]?.obstacle??answer.halt?.reason??answer.state;
    }
  }
  const end=performance.now();
  return {tickMs:end-start,equipmentAndPoseMs:afterBank-start,crewsMs:end-afterBank,candidates:count,equipment,scheduled:event?.scheduled};
}
