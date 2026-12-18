// D13: synthetic Right of Way rail game. No real rail/signalling authority.
import { typicalOf, type Command, type ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { boxPart, snapshot } from "./parts";
import { obstacle, readBox, type LiveBox } from "./solids";
import type { ToyStraightMove } from "./movers";

export interface RailDatum {
  readonly startX: number; readonly endX: number; readonly y: number; readonly z: number;
  readonly gauge: number; readonly crossingX: number; readonly laneWidth: number;
  readonly approachEndY: number;
}
export type RailMap = {
  readonly slots: { readonly rail: { readonly trackM: readonly (readonly number[])[]; readonly gaugeM: number } };
  readonly lanes: readonly { readonly id: string; readonly polylineM: readonly (readonly number[])[]; readonly widthM: number }[];
};
export function readRailDatum(map: RailMap): RailDatum {
  const [w,e] = map.slots.rail.trackM;
  const lane = map.lanes.find(l=>l.id==="lane-crossdock-rail");
  const p=lane?.polylineM.at(-1), q=lane?.polylineM.at(-2);
  if (!w || !e || w.length!==3 || e.length!==3 || !p || !q || !lane ||
      ![...w,...e,...p,...q,lane.widthM,map.slots.rail.gaugeM].every(Number.isFinite) ||
      w[0]!>=e[0]! || w[1]!==e[1] || w[2]!==e[2] || p[0]!==q[0] ||
      p[1]!>=q[1]! || p[0]!<=w[0]! || p[0]!>=e[0]! || lane.widthM<=0 || map.slots.rail.gaugeM<=0)
    throw Error("D13 requires a level east-west spur and straight southbound crossing approach");
  return {startX:w[0]!*1000,endX:e[0]!*1000,y:w[1]!*1000,z:w[2]!*1000,
    gauge:map.slots.rail.gaugeM*1000,crossingX:p[0]!*1000,laneWidth:lane.widthM*1000,approachEndY:p[1]!*1000};
}

export const CAR_IDS = ["d13-shunter","d13-flatcar-1","d13-flatcar-2","d13-flatcar-3"] as const;
// Approximate game dimensions (not rolling-stock design): length x width x envelope height.
const SIZES = [[13000,3000,4000],[15000,2900,1000],[15000,2900,1000],[15000,2900,1000]] as const;
const GAP = 1000; // no certified coupler body; fixed kinematic spacing.
export const DECK_MM=1200, BELLY_MM=200, END_MARGIN_MM=500, RELEASE_MARGIN_MM=500;
const PROXY="d13-consist-proof";
const span = SIZES.reduce((n,s)=>n+s[0],0)+GAP*(SIZES.length-1);
const eastRoadEdge=(r:RailDatum)=>r.crossingX+r.laneWidth/2;
const westRoadEdge=(r:RailDatum)=>r.crossingX-r.laneWidth/2;
export function railFit(r:RailDatum) {
  const rear=r.startX+END_MARGIN_MM, front=rear+span;
  const maxStrokeMm=r.endX-END_MARGIN_MM-front;
  const throughStrokeMm=eastRoadEdge(r)+RELEASE_MARGIN_MM-rear;
  return {consistSpanMm:span, rear,front,maxStrokeMm,throughStrokeMm,
    homeClear:front<westRoadEdge(r),
    addedEastRunoutMm:Math.max(0,throughStrokeMm-maxStrokeMm),
    approachGapToRailCentreMm:Math.max(0,r.approachEndY-r.y),basis:"game-rule" as const};
}
export function consistParts(r:RailDatum,levelId="yard"):Command[] {
  let right = railFit(r).front;
  return CAR_IDS.map((id,i)=>{
    const sz=SIZES[i]!, z=r.z+BELLY_MM+sz[2]/2;
    const cmd=boxPart(id,[right-sz[0]/2,r.y,z],sz,0,levelId);
    right-=sz[0]+GAP;
    return cmd;
  });
}
/** Accepted model parts + one common state offset; no stored second list of solids. */
export function consistBoxes(model:ModelState,r:RailDatum,offset=0):LiveBox[] {
  const fit=railFit(r);
  if (!(fit.maxStrokeMm>=0 && fit.homeClear && Number.isFinite(offset) && offset>=0 && offset<=fit.maxStrokeMm))
    throw Error("D13 consist outside its commissioning envelope");
  let right=fit.front;
  return CAR_IDS.map((id,i)=>{
    const box=readBox(model,id), s=SIZES[i]!;
    if (typicalOf(model.elements,model.elements[id])) throw Error("D13 owned car cannot have typical copies: "+id);
    const expected=[right-s[0]/2,r.y,r.z+BELLY_MM+s[2]/2];
    if (box.yaw!==0 || !box.centre.every((x,j)=>x===expected[j]) || !box.size.every((x,j)=>x===s[j]))
      throw Error("D13 consist geometry or spacing edited: "+id);
    right-=s[0]+GAP;
    return {...box,centre:[box.centre[0]+offset,box.centre[1],box.centre[2]]};
  });
}
export const railObstacles=(model:ModelState,r:RailDatum,offset:number):PathObstacle[]=>
  consistBoxes(model,r,offset).map(obstacle);
export function trainIntersectsRoad(model:ModelState,r:RailDatum,offset:number) {
  return consistBoxes(model,r,offset).some(b=>b.centre[0]+b.size[0]/2>=westRoadEdge(r) &&
    b.centre[0]-b.size[0]/2<=eastRoadEdge(r));
}
/** Proof-only native compound part with the four exact boxes. Does not fill their gaps.
 * Refuse a source model with connections on individual owned cars; never silently drop host dependencies.
 */
export function consistProposal(model:ModelState,r:RailDatum,from:number,to:number):{scene:ModelState;move:ToyStraightMove} {
  const parked=consistBoxes(model,r);
  consistBoxes(model,r,from); consistBoxes(model,r,to);
  if (model.elements[PROXY] || model.elements[PROXY+"-type"] || model.connections.some(c=>
      parked.some(b=>b.id===c.a.elementId || b.id===c.b.elementId))) throw Error("D13 consist proof geometry has a conflicting identity or host connection");
  const head=model.elements[CAR_IDS[0]];
  if(head?.kind!=="part") throw Error("D13 head part unavailable");
  const compound=snapshot(model,[boxPart(PROXY,[r.startX,r.y,r.z],[1,1,1],0,head.levelId)]);
  const t=compound.elements[PROXY+"-type"];
  if(t?.kind!=="part_type") throw Error("D13 compound type missing");
  const type={...t,definition:{...t.definition,geometry:parked.map(b=>({
    kind:"box" as const,center:[b.centre[0]-r.startX,b.centre[1]-r.y,b.centre[2]-r.z] as [number,number,number],size:[...b.size] as [number,number,number]
  }))}};
  const elements={...compound.elements,[t.id]:type};
  for(const b of parked) delete elements[b.id];
  return {scene:{...compound,elements},move:{kind:"straight",mode:"slide",partId:PROXY,
    localAxis:[1,0,0],fromMm:from,toMm:to}};
}
