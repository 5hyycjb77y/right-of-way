// C1 is a stationary game test rig. The force and transfer schedule are authored
// after the North Yard example. No archived verdict is read. The two shoe limits
// and the beam allowable are XL assumptions, net of tare, not equipment ratings.
import {simpleBeam,SIMPLE_BEAM_CALC_VERSION} from '../../../../moves-answer/packages/bim-pack-structural/src/simple-beam';
import {qty,to} from '../../../../moves-answer/packages/bim-units/src/quantity';
import {proveLoadedHandover,checkLoadedHandoverForRequest} from '../../checks/out/order-07d7566d3/packages/bim-moves/src/index';
import {canonicalJson,sha256HexOf} from '../../checks/out/order-07d7566d3/packages/bim-kernel/src/index';
import {SHOE_MM,ORDER_PIN} from './moves.js';

export const RIG=Object.freeze({spanMm:2*SHOE_MM,shoeN:2600,allowNm:900,cradleN:4500,carrierN:4500,engage:4,release:5});
const PAYLOAD_N=3924,span=10;
const band=n=>[n,n];
const holder=(id,start,end,n)=>({id,engages:band(start),releases:band(end),capacityN:band(n)});
function check(n,holders){
 const q={domain:[0,span],loadN:band(n),holders};
 const proof=proveLoadedHandover(q);
 if(!checkLoadedHandoverForRequest(proof,q).accepted)return null;
 return {status:proof.result.verdict,digest:proof.digest};
}
const validSlot=i=>Number.isInteger(i)&&Math.abs(i)<=2;
const positive=v=>Number.isFinite(v)&&v>0&&v<=1e8;

// A point load on a simply supported transverse member. Never sum the shoe
// ratings. Each end carries its own calculated reaction, then Moves checks the
// entire declared load through the separate cradle-to-carrier changeover.
function beam(slot,forceN,rig){
 const offsetMm=slot*rig.spanMm/8;
 const result=simpleBeam({
  span:qty('length',rig.spanMm,'mm'),uniform:qty('line_load',0,'N/m'),
  pointLoads:[{load:qty('force',forceN,'N'),at:qty('length',rig.spanMm/2+offsetMm,'mm')}],
  allowableMoment:qty('moment',rig.allowNm,'N.m')
 });
 const nearN=to(result.startReaction,'N'),farN=to(result.endReaction,'N');
 const momentNm=to(result.maxMoment,'N.m'),ratio=result.utilisation;
 if(![nearN,farN,momentNm,ratio].every(positive))return null;
 return {offsetMm,nearN,farN,momentNm,ratio};
}
export function assess(slot,forceN,rig=RIG){
 try{
  if(!validSlot(slot)||!positive(forceN)||!rig||rig.spanMm!==RIG.spanMm||
    ![rig.shoeN,rig.allowNm,rig.cradleN,rig.carrierN].every(positive)||
    ![rig.engage,rig.release].every(t=>Number.isFinite(t)&&t>0&&t<span))return null;
  const b=beam(slot,forceN,rig);
  if(!b)return null;
  const path=check(forceN,[holder('cradle',0,rig.release,rig.cradleN),holder('carrier',rig.engage,span,rig.carrierN)]);
  const n=check(b.nearN,[holder('near-shoe',0,span,rig.shoeN)]);
  const f=check(b.farN,[holder('far-shoe',0,span,rig.shoeN)]);
  if(!path||!n||!f)return null;
  const statuses=[path.status,n.status,f.status,b.ratio<=1?'met':'short'];
  const verdict=statuses.every(v=>v==='met')?'met':statuses.includes('short')?'short':'not_proven';
  const key=sha256HexOf(canonicalJson({pin:ORDER_PIN,beam:SIMPLE_BEAM_CALC_VERSION,slot,rig,b,forceN,
   proofs:[path.digest,n.digest,f.digest]}));
  return Object.freeze({...b,slot,forceN,shoeN:rig.shoeN,allowNm:rig.allowNm,
   holder:path.status,near:n.status,far:f.status,verdict,key});
 }catch{return null}
}

// The fixed point and positive forces make the admitted payload monotone.
// Search whole newtons, then prove both sides of the boundary with the native
// checks. The browser displays rounded forces only after a decision is made.
const options=new Map();
export function capacity(slot){
 if(!validSlot(slot))return null;
 if(options.has(slot))return options.get(slot);
 try{
  const q=assess(slot,PAYLOAD_N);
  if(!q||q.verdict==='not_proven')return null;
  let lo=0,hi=Math.min(RIG.cradleN,RIG.carrierN)+1;
  while(hi-lo>1){
   const mid=Math.floor((hi+lo)/2),b=beam(slot,mid,RIG);
   if(!b)return null;
   if(b.ratio<=1&&Math.max(b.nearN,b.farN)<=RIG.shoeN)lo=mid;
   else hi=mid;
  }
  const last=assess(slot,lo),next=assess(slot,hi);
  if(last?.verdict!=='met'||next?.verdict!=='short'||(PAYLOAD_N<=lo)!==(q.verdict==='met'))return null;
  const a=Object.freeze({...q,limitN:lo,limitKey:last.key,aboveKey:next.key});
  options.set(slot,a);return a;
 }catch{return null}
}
