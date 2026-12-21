import {bayBox, bayCount, bayX, bayZ, type Bay} from "../modes/demo-day/shed";
import type {SalvageBounds, SalvageState} from "./salvage";
import {salvageSite} from "./salvage-site";

// All gameplay tuning is here. Uses world East/North tool positions and local +Z south bounds.
export const RECLAIM_RULES = Object.freeze({
  stoppedMps: 0.125, reachM: 2, dwellTicks: 24, maxToolDriftM: 0.125,
  depot: Object.freeze({east:203,north:76,radiusM:3}),
});
export type ReclaimRig = Readonly<{id:number; east:number; north:number; speedMps:number; use:boolean}>;
export type ReclaimFrame = Readonly<{
  tick:number;
  salvage: Readonly<{tick:number; bays:readonly Readonly<Bay>[]; bounds:readonly Readonly<SalvageBounds>[]}>;
  rigs: readonly ReclaimRig[];
}>;
export type ReclaimEvent = {kind:"collected"|"delivered";tick:number;rig:number;bay:number};
export type ReclaimResult =
  | {ok:true;tick:number;events:ReclaimEvent[];bounds:SalvageBounds[]}
  | {ok:false;tick:number;reason:"invalid"|"stale"|"gap";events:[]};
type Work = {bay:number; ticks:number; east:number; north:number};
type Rig = {pressed:boolean; carry:number|null; work:Work|null};
type Claim = {bay:number; rig:number; delivered:boolean};
const fnd = Array.from({length:bayCount},(_,bay)=>{
  const box=bayBox(bay), x=box.x-bayX(0),z=box.z-bayZ(0);
  return {bay,minX:x-box.l,maxX:x+box.l,minZ:z-box.w,maxZ:z+box.w};
});
const level: Record<SalvageState,number> = {standing:0,falling:1,settled:2};
const id = (n:number) => Number.isSafeInteger(n)&&n>=0;
const asState = (b:Readonly<Bay>):SalvageState => b.settled?"settled":b.start>=0?"falling":"standing";
const dist2 = (x:number,z:number,r:Readonly<SalvageBounds>) =>
  Math.max(r.minX-x,0,x-r.maxX)**2+Math.max(r.minZ-z,0,z-r.maxZ)**2;
// Allow sub-nanometre cancellation when converting world East/North to local coordinates.
const POS_EPS=1e-9;
const square=(n:number)=>n*n;
const inside=(r:Readonly<SalvageBounds>,x:number,z:number)=>
  x>=r.minX-POS_EPS&&x<=r.maxX+POS_EPS&&z>=r.minZ-POS_EPS&&z<=r.maxZ+POS_EPS;

/** One isolated reclaim session. The caller applies each salvage tick first. */
export function createReclaim() {
  let tick=-1;
  let source:SalvageBounds[]=[];
  const rigs=new Map<number,Rig>();
  const claims=new Map<number,Claim>();
  function bounds():SalvageBounds[] {
    return source.map(r=>claims.has(r.bay)?{...fnd[r.bay],state:"settled"}:{...r});
  }
  function snapshot() {
    return {tick,
      rigs:[...rigs].sort((a,b)=>a[0]-b[0]).map(([id,r])=>({id,pressed:r.pressed,carry:r.carry,work:r.work?{...r.work}:null})),
      claims:[...claims.values()].sort((a,b)=>a.bay-b.bay).map(c=>({...c})),
      bounds:bounds(),
    };
  }
  function step(frame:ReclaimFrame):ReclaimResult {
    const reject=(reason:"invalid"|"stale"|"gap"):ReclaimResult=>({ok:false,tick,reason,events:[]});
    if(!frame||!id(frame.tick))return reject("invalid");
    if(frame.tick<=tick)return reject("stale");
    if(tick<0?frame.tick>1:frame.tick!==tick+1)return reject("gap");
    const s=frame.salvage;
    if(!s||s.tick!==frame.tick||!Array.isArray(s.bays)||!Array.isArray(s.bounds)||
      s.bays.length!==bayCount||s.bounds.length!==bayCount||!Array.isArray(frame.rigs))return reject("invalid");
    const next:SalvageBounds[]=[], seen=new Set<number>(), bayMap=new Map<number,Readonly<Bay>>();
    for(const b of s.bays){
      if(!b||!id(b.id)||b.id>=bayCount||bayMap.has(b.id)||
        !Number.isSafeInteger(b.start)||b.start< -1||b.start>frame.tick||typeof b.settled!=="boolean"||
        (b.settled&&b.start<0))return reject("invalid");
      bayMap.set(b.id,b);
    }
    for(const r of s.bounds){
      if(!r||!id(r.bay)||r.bay>=bayCount||seen.has(r.bay))return reject("invalid");
      const b=bayMap.get(r.bay)!;
      const f=fnd[r.bay], old=source[r.bay];
      if(r.state!==asState(b)||!([r.minX,r.maxX,r.minZ,r.maxZ].every(Number.isFinite))||
        r.minX>f.minX||r.maxX<f.maxX||r.minZ>f.minZ||r.maxZ<f.maxZ||
        (old&&level[asState(b)]<level[old.state]))return reject("invalid");
      seen.add(r.bay);
      next[r.bay]={bay:r.bay,state:r.state,minX:r.minX,maxX:r.maxX,minZ:r.minZ,maxZ:r.maxZ};
    }
    seen.clear();
    for(const r of frame.rigs){
      if(!r||!id(r.id)||seen.has(r.id)||!([r.east,r.north,r.speedMps].every(Number.isFinite))||
        typeof r.use!=="boolean")return reject("invalid");
      seen.add(r.id);
    }
    // No validation refusal can consume the clock, acknowledge release or produce events.
    tick=frame.tick;
    source=next;
    const events:ReclaimEvent[]=[];
    const occupied=bounds(); // Same start-of-step obstacles for all contenders.
    for(const [i,r] of rigs)if(!seen.has(i))r.work=null; // absence cancels, not a release
    const ready:{rig:number;bay:number}[]=[];
    for(const cmd of [...frame.rigs].sort((a,b)=>a.id-b.id)){
      const r=rigs.get(cmd.id)??{pressed:false,carry:null,work:null};
      rigs.set(cmd.id,r);
      const edge=cmd.use&&!r.pressed;
      r.pressed=cmd.use;
      if(!cmd.use){r.work=null;continue;}
      const stopped=Math.abs(cmd.speedMps)<=RECLAIM_RULES.stoppedMps;
      const x=cmd.east-salvageSite.east,z=salvageSite.north-cmd.north;
      if(!stopped||occupied.some(b=>inside(b,x,z))){r.work=null;continue;}
      if(r.carry!==null){
        const d=RECLAIM_RULES.depot;
        if(edge&&square(cmd.east-d.east)+square(cmd.north-d.north)<=square(d.radiusM+POS_EPS)){
          const c=claims.get(r.carry)!;
          c.delivered=true;
          events.push({kind:"delivered",tick,rig:cmd.id,bay:r.carry});
          r.carry=null;
        }
        continue;
      }
      const available=(b:Readonly<SalvageBounds>)=>b.state==="settled"&&!claims.has(b.bay)&&
        dist2(x,z,b)<=square(RECLAIM_RULES.reachM+POS_EPS);
      if(edge){
        const target=occupied.filter(available).sort((a,b)=>dist2(x,z,a)-dist2(x,z,b)||a.bay-b.bay)[0];
        r.work=target?{bay:target.bay,ticks:0,east:cmd.east,north:cmd.north}:null;
      }
      const work=r.work;
      if(!work)continue;
      if(!available(occupied[work.bay])||
        square(cmd.east-work.east)+square(cmd.north-work.north)>square(RECLAIM_RULES.maxToolDriftM+POS_EPS)){
        r.work=null;continue;
      }
      if(++work.ticks===RECLAIM_RULES.dwellTicks)ready.push({rig:cmd.id,bay:work.bay});
    }
    // Eligible completions were enumerated in ascending rig ID. Each bay carries one load ever.
    for(const {rig,bay} of ready){
      const r=rigs.get(rig)!;
      if(claims.has(bay))continue;
      claims.set(bay,{bay,rig,delivered:false});
      r.carry=bay;
      events.push({kind:"collected",tick,rig,bay});
    }
    for(const r of rigs.values())if(r.work&&claims.has(r.work.bay))r.work=null;
    return {ok:true,tick,events,bounds:bounds()};
  }
  return {step,snapshot,bounds};
}
