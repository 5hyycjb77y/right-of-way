import type {PathObstacle, Vehicle, PathResult} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {checkBotTick} from "./drive";

// One rigid straight stroke in site millimetres. After projection each corner
// translates affinely, so all coordinate extrema occur at one of the two ends.
// Keep a 1 m neighbourhood for close calls and numerical enclosure. The grid
// never makes a travel decision. The engine checks every retained solid.
type Bounds = {left:number; right:number; bottom:number; top:number};
const CELL=16000, GUARD=1000;
const all:Bounds={left:-Infinity,right:Infinity,bottom:-Infinity,top:Infinity};
const inSite=(v:number)=>Math.abs(v)<=1e7;
const intersects=(a:Bounds,b:Bounds)=>a.left<=b.right&&a.right>=b.left&&a.bottom<=b.top&&a.top>=b.bottom;
function normal(r:readonly number[]) {return r.length===2 && r.every(inSite) && r[0]<r[1];}

export function solidBounds(o:PathObstacle):Bounds {
  const clearance=o.clearance??0;
  if(!inSite(clearance)||clearance<0||!normal(o.z))return all;
  if(o.kind==="post") {
    if(!o.at.every(inSite)||!inSite(o.radius)||o.radius<=0)return all;
    const [x,y]=o.at, r=o.radius+clearance;
    return {left:x-r,right:x+r,bottom:y-r,top:y+r};
  }
  if(!normal(o.x)||!normal(o.y)||Math.abs(o.rotDeg??0)>3600||!Number.isFinite(o.rotDeg??0))return all;
  const theta=(o.rotDeg??0)*Math.PI/180, c=Math.abs(Math.cos(theta)),s=Math.abs(Math.sin(theta));
  const x=(o.x[0]+o.x[1])/2, y=(o.y[0]+o.y[1])/2;
  const u=(o.x[1]-o.x[0])/2, v=(o.y[1]-o.y[0])/2;
  const dx=c*u+s*v+clearance, dy=s*u+c*v+clearance;
  return {left:x-dx,right:x+dx,bottom:y-dy,top:y+dy};
}

export function strokeBounds(v:Vehicle,x:number,y:number,headingDeg:number,mm:number):Bounds {
  // A trailer can leave the tractor's envelope. Fall back to the whole scene.
  if(v.trailer||!v.layers.length||![x,y,headingDeg,mm].every(inSite)||Math.abs(headingDeg)>3600)return all;
  const t=headingDeg*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const l of v.layers) {
    if(!normal(l.x)||!normal(l.y)||!normal(l.z))return all;
    for(const a of l.x)for(const b of l.y){
      const u=x+c*a-s*b,w=y+s*a+c*b;
      left=Math.min(left,u);right=Math.max(right,u);
      bottom=Math.min(bottom,w);top=Math.max(top,w);
    }
  }
  return {left:left+Math.min(0,c*mm)-GUARD,right:right+Math.max(0,c*mm)+GUARD,
    bottom:bottom+Math.min(0,s*mm)-GUARD,top:top+Math.max(0,s*mm)+GUARD};
}

function cells(b:Bounds,visit:(key:string)=>void):boolean {
  const x=Math.floor(b.left/CELL),u=Math.floor(b.right/CELL),y=Math.floor(b.bottom/CELL),v=Math.floor(b.top/CELL);
  if(!((u-x+1)*(v-y+1)<=4096))return false;
  for(let i=x;i<=u;i++)for(let j=y;j<=v;j++)visit(i+","+j);
  return true;
}

/** Construct once per static snapshot. Rebuild after committed edits.
 * Live poses are queried separately on every stroke, never left in a stale cell. */
export class StrokeIndex {
  private readonly grid=new Map<string,number[]>();
  private readonly global:number[]=[];
  private readonly bounds:Bounds[];
  constructor(readonly solids:readonly PathObstacle[]){
    const ids=new Set<string>();
    this.bounds=solids.map((o,i)=>{
      if(ids.has(o.id))throw new Error("Duplicate obstacle "+o.id);
      ids.add(o.id);
      const b=solidBounds(o);
      if(!cells(b,k=>{
        let bucket=this.grid.get(k);
        if(!bucket)this.grid.set(k,bucket=[]);
        bucket.push(i);
      }))this.global.push(i);
      return b;
    });
  }
  near(b:Bounds,live:readonly PathObstacle[]=[]):PathObstacle[]{
    const indices=new Set(this.global);
    if(!cells(b,k=>{for(const i of this.grid.get(k)??[]) indices.add(i)}))return [...this.solids,...live];
    // Sort back to source order for equal-time first contacts.
    const out:PathObstacle[]=[];
    for(const i of [...indices].sort((a,b)=>a-b))if(intersects(b,this.bounds[i]))out.push(this.solids[i]);
    for(const o of live)if(intersects(b,solidBounds(o)))out.push(o);
    return out;
  }
  check(vehicle:Vehicle,x:number,y:number,headingDeg:number,mm:number,live:readonly PathObstacle[]=[]){
    const nearby=this.near(strokeBounds(vehicle,x,y,headingDeg,mm),live);
    return {nearby,answer:checkBotTick(vehicle,x,y,headingDeg,mm,nearby)};
  }
}

// Public travel answer. A complete table of distances to absent objects is
// intentionally unavailable on this fast path. Use checkBotTick for that audit.
export function travelDecision(r:PathResult){
  const {clearance,segments,...decision}=r;
  return {...decision,segments:segments.map(({pairs,...motion})=>motion),
    shortOrTouching:clearance.filter(c=>c.lower<=c.required)};
}
