// Test-only environments for checks/tape-doctor.ts. Nothing here is imported by the game.
// A shim changes one side's runtime, never a pinned file: the Math binding is swapped only
// while that side's sim code runs, and snapshots are filtered on the way out.
import type {Sim} from "./tape-doctor";

export type Env={
 name:string;
 run<T>(fn:()=>T):T;          // run sim code (construction, step, hash, view, snapshot) in this env
 wrapSim(sim:Sim):Sim;        // e.g. filter snapshots
 catchUp?:number;             // default catch-up tick for shims that need a restore to bite
};

const mathFns=["sin","cos","tan","atan","atan2","asin","acos","hypot","pow","log10","exp","log","sqrt","cbrt","round","floor","ceil","trunc","min","max","abs","sign","imul","fround"] as const;

// math:<fn>[:<fromTick>] flips the lowest mantissa bit of every finite Math.<fn> result
// (exactly 1 ulp, or the next double for integers) once the sim has reached fromTick.
function mathShim(fn:string,from:number):Env{
 if(!(mathFns as readonly string[]).includes(fn))throw Error(`--shim math: unknown Math function ${fn}`);
 const original=(Math as any)[fn] as (...a:number[])=>number;
 const buf=new DataView(new ArrayBuffer(8));
 const wrapped=Object.create(Math);
 let tick=0,armed=true;
 wrapped[fn]=(...args:number[])=>{
  const v=original(...args);
  if(!armed||tick<from||!Number.isFinite(v))return v;
  buf.setFloat64(0,v);buf.setUint32(4,buf.getUint32(4)^1);return buf.getFloat64(0);
 };
 return {
  name:`math:${fn}${from?":"+from:""}`,
  run<T>(f:()=>T){
   const native=globalThis.Math;
   try{globalThis.Math=wrapped;return f()}finally{globalThis.Math=native}
  },
  wrapSim(sim:Sim){
   // Track the tick being stepped so the flip starts where asked; construction counts as tick 0.
   // The signature probe always sees the flip.
   const step=sim.step.bind(sim);
   return new Proxy(sim,{get(t,k,r){
    if(k==="step")return ()=>{tick=t.tick+1;try{step()}finally{tick=0}};
    if((k==="hash"||k==="view"||k==="snapshot")&&(t as any)[k]){const f=(t as any)[k].bind(t);return (...a:unknown[])=>{armed=false;try{return f(...a)}finally{armed=true}}}
    const v=Reflect.get(t,k,r);return typeof v==="function"?v.bind(t):v;
   }});
  }
 };
}
// snapshot-drop:<field> deletes one field from every snapshot this side writes: a runner field
// for GP rooms, or a top-level field of the match body for Rolling and Royale snapshots.
function dropShim(field:string):Env{
 const strip=(s:any)=>{
  const c=JSON.parse(JSON.stringify(s));
  if(Array.isArray(c?.runners))for(const r of c.runners)delete r[field];
  else if(field in (c??{}))delete c[field];
  else if(typeof c?.body==="string"){const b=JSON.parse(c.body);delete b[field];c.body=JSON.stringify(b)}
  return c;
 };
 return {
  name:`snapshot-drop:${field}`,catchUp:120,
  run:f=>f(),
  wrapSim(sim:Sim){
   if(!sim.snapshot)throw Error("--shim snapshot-drop: this tape kind has no snapshot");
   return new Proxy(sim,{get(t,k,r){
    if(k==="snapshot")return ()=>strip(t.snapshot!());
    const v=Reflect.get(t,k,r);return typeof v==="function"?v.bind(t):v;
   }});
  }
 };
}
export function shim(spec:string):Env{
 const [kind,a,b]=spec.split(":");
 if(kind==="math"&&a)return mathShim(a,b?+b:0);
 if(kind==="snapshot-drop"&&a)return dropShim(a);
 throw Error(`unknown --shim ${spec} (use math:<fn>[:<fromTick>] or snapshot-drop:<field>)`);
}
