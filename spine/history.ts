import {canonicalJson} from "../../../moves-answer/packages/bim-kernel/src/canonical";
import {sha256HexOf} from "../../../moves-answer/packages/bim-kernel/src/authorship/canonical";
import type {Match} from "./contract";

// Avoid silently dropping Maps or changing the quadrant of atan2(-0,-1) at a JSON boundary.
export function encode(_:string,v:any) {
  if(v instanceof Map)return {$rowMap:[...v].sort(([a],[b])=>String(a)<String(b)?-1:String(a)>String(b)?1:0)};
  if(v instanceof Set)return {$rowSet:[...v].sort()};
  if(typeof v==="number" && (!Number.isFinite(v)||Object.is(v,-0)))return {$rowNumber:Object.is(v,-0)?"-0":String(v)};
  if(typeof v==="function")throw Error("Unexpected function in continuation");
  return v;
}
export function decode(_:string,v:any) {
  if(!v || typeof v!=="object")return v;
  if(v.$rowMap)return new Map(v.$rowMap);
  if(v.$rowSet)return new Set(v.$rowSet);
  if(v.$rowNumber)return Number(v.$rowNumber);
  return v;
}
export const digest=(v:unknown)=>sha256HexOf(canonicalJson(JSON.parse(JSON.stringify(v,encode))));
export function continuation(m:Match) {
  // Presentation SVG, immutable model cache references, replay feed and prior log do not decide future ticks.
  const {plan,...state}=m.state;
  const {svg,lastBuildTick,lastModel,lastPingModel,...sheet}=plan??{};
  return {tick:m.tick,seed:m.seed,rng:m.rng,seq:m.seq,crews:m.crews,mech:m.mech,modeState:m.modeState,scores:m.scores,last:m.last,
    state:{...state,plan:sheet},accepted:m.workerResults.filter(r=>r.tick<m.tick)};
}
// Kernel commands produce fresh ModelStates. Cache by object identity only,
// never by model ID or revision (two arenas can share a revision).
const modelHashes=new WeakMap<object,string>();
export function modelSha(model:Match["model"]){
 const cached=modelHashes.get(model);
 if(cached)return cached;
 const sha=sha256HexOf(canonicalJson(model));
 modelHashes.set(model,sha);
 return sha;
}
export function checkpoint(m:Match) {
 const sha=modelSha(m.model);
 const map=m.state.options?.map??"crossdock",mapSha=m.state.mapSha??sha;
 return {tick:m.tick,map,mapSha,sha,continuation:digest({map,mapSha,sha,...continuation(m)})};
}
