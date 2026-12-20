import type {ModelState} from "../../moves-answer/packages/bim-kernel/src/index";
import {asStair,checkStairArrival} from "../../moves-answer/packages/bim-pack-architecture/src/index";
import type {PathObstacle} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {moveSegment,poseAfter,type ChairMove,type ChairPose,type ChairStair} from "./avatar/wheelchair";

const EPS=1e-5, RAD=Math.PI/180;
export interface GarageFlight {
 readonly flight: ChairStair;
 readonly floorMm: number;
 readonly slab: { readonly from:number; readonly to:number; readonly left:number; readonly right:number; readonly thickness:number };
}
export interface GarageFootPose extends ChairPose {
 /** Height is derived from the authored tread index, not integrated. */
 readonly stair?: { readonly id:string; readonly riser:number; readonly heightMm:number };
}
export function stairLocal(f:ChairStair,p:{x:number;y:number}){
 const c=Math.cos(f.ascentDeg*RAD),s=Math.sin(f.ascentDeg*RAD),x=p.x-f.foot.x,y=p.y-f.foot.y;
 return {along:c*x+s*y, across:-s*x+c*y};
}
export function readGarageFlights(model:ModelState, stairs:readonly ChairStair[]):GarageFlight[]{
 return stairs.flatMap(f=>{
  const e=model.elements[f.id],record=e?asStair(e):null;
  if(!record||f.risers<2||!f.riserMm||f.riserMm<=13||f.riserMm>180||f.treadMm<=0)return [];
  const floor=model.elements[record.levelId],slab=record.arrivalSlabId?model.elements[record.arrivalSlabId]:undefined;
  if(floor?.kind!=="level"||slab?.kind!=="slab"||slab.outline.length!==4||slab.placement?.kind==="area"&&slab.placement.holes?.length)return [];
  const run=(f.risers-1)*f.treadMm;
  if(checkStairArrival(model.elements,record,EPS).status!=="valid")return [];
  const corners=slab.outline.map(p=>stairLocal(f,p)),xs=corners.map(p=>p.along),ys=corners.map(p=>p.across);
  const from=Math.min(...xs),to=Math.max(...xs),left=Math.min(...ys),right=Math.max(...ys);
  // Only support a complete flat rectangular landing, meeting the binding's exact exit.
  if(Math.abs(from-run)>EPS||left>-f.width/2+EPS||right<f.width/2-EPS||
   new Set(corners.map(p=>[Math.abs(p.along-from)<EPS, Math.abs(p.across-left)<EPS].join(","))).size!==4||
   corners.some(p=>Math.min(Math.abs(p.along-from),Math.abs(p.along-to))>EPS||
    Math.min(Math.abs(p.across-left),Math.abs(p.across-right))>EPS))return [];
  return [{flight:f,floorMm:floor.elevationMm,slab:{from,to,left,right,thickness:slab.thickness}}];
 });
}
export function ownedRiser(f:ChairStair,o:PathObstacle){
 return o.kind==="box"&&Array.from({length:f.risers},(_,i)=>f.id+" · riser "+(i+1)+(i+1===f.risers?" (upper floor edge)":"")).includes(o.id);
}
function index(f:ChairStair,along:number){
 return along < -EPS ? 0 : Math.min(f.risers,Math.floor((along+EPS)/f.treadMm)+1);
}
export type FlightMove={readonly kind:"unsupported"}|
 {readonly kind:"supported"; readonly flight:GarageFlight; readonly startHeight:number; readonly endHeight:number;
 readonly end:GarageFootPose["stair"]; readonly changed:boolean};

/** Select an ascent/descent only when supported at both ends and everywhere between.
 * Straight rolls stay within the authored flight width; the narrow landing
 * continuation keeps the walker in that same guarded corridor.
 */
export function planFlight(p:GarageFootPose,m:ChairMove,flights:readonly GarageFlight[],reach:number):FlightMove|undefined{
 const next=poseAfter(p,moveSegment(m)), owner=p.stair?.id;
 for(const g of flights){
  const f=g.flight,a=stairLocal(f,p),b=stairLocal(f,next);
  if(owner!==f.id){
   if(owner||m.kind!=="roll"||a.along>=0||b.along < -reach||b.along<=a.along||
    Math.abs(a.across)+reach>=f.width/2||Math.abs(b.across)+reach>=f.width/2)continue;
  }
  if(m.kind==="spin"&&owner===f.id)
   return {kind:"supported",flight:g,startHeight:p.stair!.heightMm,endHeight:p.stair!.heightMm,end:p.stair,changed:false};
  if(m.kind!=="roll"||Math.abs(a.across)+reach>=f.width/2||Math.abs(b.across)+reach>=f.width/2||
   b.along+reach>g.slab.to||Math.abs(b.across-a.across)>Math.abs(b.along-a.along)*Math.tan(15*RAD))return {kind:"unsupported"};
  const r0=index(f,a.along),r1=index(f,b.along);
  return {kind:"supported",flight:g,startHeight:r0*f.riserMm,endHeight:r1*f.riserMm,
   // The centre reaches floor level before the back of the walking circle
   // clears riser one. Keep the flight at height zero until the full exit.
   end:b.along < -reach?undefined:{id:f.id,riser:r1,heightMm:r1*f.riserMm},changed:r0!==r1};
 }
 return owner?{kind:"unsupported"}:undefined;
}
