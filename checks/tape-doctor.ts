// checks/tape-doctor.ts: one command that finds where two runs of a tape split.
//   zsh checks/run.sh tape-doctor <tapeA> [<tapeB> | --live] [--sig] [options]
//   (or, once built: node checks/out/tape-doctor.cjs ...)
// Replays both sides tick by tick with hash checkpoints, narrows the first
// differing checkpoint window, restores snapshots where the sim has them and
// walks that window one tick at a time. At the first divergent tick it prints a
// field-level diff of sim state and names the likely cause: input, rules, math
// or state. Checks only: it imports game code and never changes it.
import {readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {Grid} from "../net/race";
import {Rolling} from "../net/rolling";
import {isRolling,type Frame,type Plan,type Tape as RoomTape} from "../net/protocol";
import {signature} from "../net/signature";
import {Match} from "../royale/match";
import {Driven,Input,replayInput} from "../royale/driven";
import {R,final} from "../royale/rules";
import {Heat,Key as XlKey} from "../works-xl/track";
import {Contraction} from "../works-xl/contraction";
import {encode,decode,digest} from "../spine/history";
import {shim,type Env} from "./tape-doctor-shims";

// ---------------------------------------------------------------- basics
export interface Sim{
 readonly tick:number;
 readonly done:boolean;
 step():void;
 hash():string;
 view():unknown;
 snapshot?():unknown;
 restore?(s:unknown):void;
}
export interface Tape{
 kind:string;
 label:string;
 header:unknown;               // what the tape says it is: plan, config, seed
 ticks:number;                 // ticks the tape covers
 input(t:number):unknown;      // input applied on tick t (1-based); null when the sim drives itself
 recorded:Map<number,string>;  // tick -> recorded hash (tick 0 is the start state)
 signatures?:string[];         // math signatures written into the tape, if any
 make():Sim;
}
export const native:Env={name:"native",run:fn=>fn(),wrapSim:s=>s};
export type Side={tape:Tape,env:Env,catchUp?:number};

const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const plain=(v:unknown)=>JSON.parse(JSON.stringify(v,encode)??"null");
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function read(path:string){
 const buf=readFileSync(path);
 return JSON.parse((buf[0]===31&&buf[1]===139?gunzipSync(buf):buf).toString());
}

// ---------------------------------------------------------------- floats
const bits=new DataView(new ArrayBuffer(8));
function ordered(x:number){
 bits.setFloat64(0,x);const b=bits.getBigInt64(0);
 return b<0n?-(b&0x7fffffffffffffffn):b;
}
// Units in the last place between two finite doubles (0 and -0 count as 0 apart).
export function ulps(a:number,b:number){
 if(!Number.isFinite(a)||!Number.isFinite(b))return undefined;
 const d=ordered(a)-ordered(b);return d<0n?-d:d;
}
export const hex=(x:number)=>{bits.setFloat64(0,x);return bits.getBigUint64(0).toString(16).padStart(16,"0")};

// ---------------------------------------------------------------- field diff
export type Change={path:string,a:unknown,b:unknown,ulps?:string};
export function diff(a:unknown,b:unknown,path="",out:Change[]=[],limit=400){
 if(out.length>=limit)return out;
 if(typeof a==="number"&&typeof b==="number"){
  if(!Object.is(a,b)){const u=ulps(a,b);out.push({path,a,b,...(u===undefined?{}:{ulps:u.toString()})})}
  return out;
 }
 if(a&&b&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)){
  if(Array.isArray(a)&&Array.isArray(b)){
   for(let i=0;i<Math.max(a.length,b.length);i++)
    if(i>=a.length||i>=b.length)out.push({path:`${path}[${i}]`,a:a[i],b:b[i]});
    else diff(a[i],b[i],`${path}[${i}]`,out,limit);
   return out;
  }
  const keys=[...new Set([...Object.keys(a as object),...Object.keys(b as object)])].sort();
  for(const k of keys){
   const x=(a as any)[k],y=(b as any)[k];
   if(x===undefined||y===undefined){if(x!==y)out.push({path:path?`${path}.${k}`:k,a:x,b:y});continue}
   diff(x,y,path?`${path}.${k}`:k,out,limit);
  }
  return out;
 }
 if(!same(a,b))out.push({path,a,b});
 return out;
}
// "runners[3].mm" -> crew 3 (flatbed) · mm
function describe(c:Change,view:any){
 const m=/^(runners|crews|drivers)\[(\d+)\]\.?(.*)$/.exec(c.path);
 let where=c.path;
 if(m){
  const row=view?.[m[1]]?.[+m[2]];
  const type=row?.type??row?.entry??(typeof row?.rig==="number"?"rig "+row.rig:undefined);
  where=`crew ${m[2]}${type?" ("+type+")":""} · ${m[3]||"(whole crew)"}`;
 }
 const show=(v:unknown)=>{const s=JSON.stringify(v);return s===undefined?"(missing)":s.length>80?s.slice(0,77)+"...":s};
 const near=c.ulps!==undefined&&BigInt(c.ulps)<1000000n;
 return `${where}: ${show(c.a)} vs ${show(c.b)}${near?`  (${c.ulps} ulp)`:""}`;
}

// ---------------------------------------------------------------- GP state view
// Same fields, same order, as Race.fingerprint(), with names. "extra" holds the
// runner numbers fingerprint() leaves out, so a snapshot that loses one still shows.
const hashed=["parts","receipt","service","work","job","queued","slot","pass","dust","bagged","gate","route","mm","speed","penalty","finish","item","reveal","held","miss","retry","verified","stamp","used","deposits","swap","pit"] as const;
function raceView(r:Race){
 return plain({
  items:r.items?r.items.snapshot():undefined,tick:r.tick,signals:r.signals,nextEntry:r.nextEntry,events:r.events.length,
  boarding:r.pit.boarding,driver:r.pit.driver,
  runners:r.runners.map(x=>({crew:x.i,...Object.fromEntries(hashed.map(k=>[k,(x as any)[k]??null])),type:x.c.def.type,pose:r.pose(x),
   extra:Object.fromEntries(Object.entries(x).filter(([k,v])=>typeof v!=="object"&&!(hashed as readonly string[]).includes(k)))}))
 });
}

// ---------------------------------------------------------------- tape kinds
function gpTape(path:string,t:any,tracePath?:string):Tape{
 const items=!!t.config.items;
 const trace:string[]|undefined=tracePath?read(tracePath):undefined;
 const recorded=new Map<number,string>();
 if(trace)trace.forEach((h,i)=>recorded.set(i+1,h));
 recorded.set(t.inputs.length,t.final);
 // The first items tapes (including Finish.json) predate the version field.
 if(items&&t.itemRules!==undefined&&t.itemRules!==1&&t.itemRules!==2)
  throw Error(`${path}: unsupported GP itemRules ${t.itemRules}`);
 const policy=items&&t.itemRules!==2?"archive-items1":"last-gate";
 return {kind:items?"gp-items (row/works-pit-1)":"gp (row/works-pit-1)",label:path,ticks:t.inputs.length,recorded,
  header:{format:t.format,config:t.config,course:t.course,prixRules:t.prixRules??null,itemRules:t.itemRules??null,policy},
  input:k=>t.inputs[k-1]??null,
  make(){
   const race=new Race(t.config,survey(!!t.config.bell),"",policy);
   return {get tick(){return race.tick},get done(){return race.tick>=t.inputs.length},
    step(){race.step(t.inputs[race.tick]);race.sync()},hash:()=>race.fingerprint(),view:()=>raceView(race),race} as Sim;
  }};
}
function frameInput(frames:Frame[],k:number){
 const f=frames[Math.floor((k-1)/3)],n=(k-1)%3;
 return f?{keys:f.keys.map(x=>x[n]),idle:f.idle}:null;
}
function roomTape(path:string,t:RoomTape):Tape{
 const recorded=new Map<number,string>();
 t.hashes.forEach((h,i)=>recorded.set(i+1,h));
 const rolling=isRolling(t.plan);
 const signatures=[...new Set([...(t.log??[]).map(m=>m.signature),t.referee].filter((s):s is string=>typeof s==="string"))];
 return {kind:"room "+t.plan.version,label:path,header:{plan:t.plan},ticks:t.frames.length*3,recorded,signatures,
  input:k=>frameInput(t.frames,k),
  make(){return rolling?rollingSim(t.plan,t.frames):gridSim(t.plan,t.frames)}};
}
// One tick of Grid.play(frame), unrolled so the doctor can stop inside a frame.
function gridSim(plan:Plan,frames:Frame[]):Sim{
 const g=new Grid(plan),controls:Map<number,number>=(g as any).controls;
 return {get tick(){return g.tick},get done(){return g.tick>=frames.length*3},
  step(){const f=frames[Math.floor(g.tick/3)],n=g.tick%3;plan.seats.forEach((s,j)=>controls.set(s,f.keys[j][n]));g.step();g.sync()},
  hash:()=>g.fingerprint(),view:()=>raceView(g),
  snapshot:()=>clone(g.snapshot()),restore:s=>g.restore(clone(s) as any),race:g} as Sim;
}
// One tick of Rolling.play(frame) (mask 0), unrolled the same way.
function rollingSim(plan:Plan,frames:Frame[]):Sim{
 const r=new Rolling(plan),order:number[]=(r as any).order,decisions:Map<number,unknown>=(r as any).decisions;
 const bits=[Input.Left,Input.Right,Input.Cab,Input.Safe];
 // Keep tick-wise diagnostics, but use the same order cap as the native room replay.
 const allowed=(r as unknown as {allowed(i:number):boolean}).allowed.bind(r);
 return {get tick(){return r.tick},get done(){return r.tick>=frames.length*3},
  step(){
   const f=frames[Math.floor(r.tick/3)],n=r.tick%3;
   for(const j of order){const i=r.plan.seats[j];decisions.delete(i);for(const b of bits)if(f.keys[j][n]&b&&allowed(i))r.match.order(i,b)}
   r.match.tick(f.keys.map(k=>k[n]&r.heldMask));
  },
  hash:()=>r.fingerprint(),view:()=>plain(r.match),
  snapshot:()=>clone(r.snapshot()),restore:s=>r.restore(clone(s) as any)} as Sim;
}
// Royale Classic and Driven one-second traces: {seed,trace,log}. trace[0] is the start state.
function matchSim(driven:boolean,seed:number,seats:number[]=[]):Sim{
 let m:Match=driven?new Driven(seed,seats):new Match(seed,seats);
 let steps=0;
 return {get tick(){return steps},get done(){return m.finished},
  step(){m.step();steps++},hash:()=>m.hash(),view:()=>plain(m),
  snapshot:()=>({steps,body:JSON.stringify(m,encode),lanes:driven?(m as Driven).laneOrder():undefined}),
  restore(s:any){
   const fresh:Match=driven?new Driven(seed,seats):new Match(seed,seats);
   Object.assign(fresh,JSON.parse(s.body,decode));if(driven)(fresh as Driven).restoreLanes(s.lanes);
   m=fresh;steps=s.steps;
  }};
}
function traceTape(path:string,seed:number,trace:string[],kind?:"royale"|"driven"):Tape{
 const driven=kind?kind==="driven":new Driven(seed).hash()===trace[0]?true:new Match(seed).hash()===trace[0]?false:undefined;
 if(driven===undefined)throw Error(`${path}: seed ${seed} trace matches neither Royale Classic nor Driven at its start state`);
 const recorded=new Map(trace.map((h,i)=>[i,h] as [number,string]));
 return {kind:driven?"driven trace":"royale classic trace",label:path,header:{seed,mode:driven?"driven":"classic"},ticks:trace.length-1,recorded,
  input:()=>null,make:()=>matchSim(driven,seed)};
}
// Driven clip tape {clip:{seed,i},tape}: 60 Hz pedals from replayInput, one hash per 60 frames.
const orderFrame=R.phases[final][0]*R.driven.hz;
function driverTape(path:string,t:any):Tape{
 const {seed,i}=t.clip,recorded=new Map<number,string>();
 t.tape.forEach((h:string,k:number)=>recorded.set(k*60,h));
 return {kind:"driven clip (60 Hz)",label:path,header:{seed,seat:i},ticks:R.end*R.driven.hz,recorded,
  input:k=>({seat:i,keys:"Gas",orders:k-1===orderFrame?"Left,Cab":""}),
  make(){
   let m=new Driven(seed,[i]);
   return {get tick(){return m.frame},get done(){return m.finished},step:()=>replayInput(m),hash:()=>m.hash(),view:()=>plain(m),
    snapshot:()=>({body:JSON.stringify(m,encode),lanes:m.laneOrder()}),
    restore(s:any){const f=new Driven(seed,[i]);Object.assign(f,JSON.parse(s.body,decode));f.restoreLanes(s.lanes);m=f}};
  }};
}
// Works XL corpus rows: per-tick running FNV over inputs, event count and crew numbers.
function xlTape(path:string,row:any,n:number):Tape{
 const recorded=new Map<number,string>();
 row.trace.forEach((h:number,k:number)=>recorded.set(k+1,String(h)));
 const key=(tick:number)=>row.interactive?(tick===10?XlKey.Pickup:tick>360&&tick<410?XlKey.Brake:XlKey.Gas):0;
 return {kind:"works-xl row",label:`${path}#${n}`,header:{index:row.index,mask:row.mask,interactive:row.interactive},ticks:row.tick,recorded,
  input:k=>key(k-1),
  make(){
   const session={d17Trench:"off"};
   const game:any=row.index===3?new Contraction(session,!row.interactive):new Heat(row.index,row.mask,session,!row.interactive);
   let hash=2166136261;
   const mix=(v:number)=>{hash=Math.imul(hash^(v|0),16777619)>>>0};
   const crewView=()=>game instanceof Heat?{drivers:game.drivers.map((c:any)=>({index:c.index,s:c.s,v:c.v,side:c.side,ammo:c.ammo,finish:c.finish}))}
    :{crews:game.crews.map((c:any)=>({pos:game.pos(c),out:c.out,score:c.score,shuttle:c.shuttle,ko:c.ko}))};
   return {get tick(){return game.tick},get done(){return game.done},
    step(){
     const input=key(game.tick);game.step(input);mix(input);mix(game.events.length);
     if(game instanceof Heat)for(const c of game.drivers){mix(c.index);mix(c.s*1000);mix(c.v*1000);mix(c.side*1000);mix(c.ammo);mix(c.finish)}
     else for(const c of game.crews){const p=game.pos(c);mix(p.x*1000);mix(p.y*1000);mix(c.out);mix(c.score);mix(+c.shuttle);mix(+c.ko)}
    },
    hash:()=>String(hash),view:()=>plain({tick:game.tick,events:game.events.length,...crewView()})};
  }};
}
// Load any tape kind on this base. "path+trace" pairs a GP tape with its per-tick trace;
// "path#n" picks one record from a corpus (XL rows, Royale/Driven cohort traces).
export function load(spec:string):Tape[]{
 const [base,pick]=spec.split("#") as [string,string|undefined];
 const [path,trace]=base.split("+") as [string,string|undefined];
 const t=read(path);
 let tapes:Tape[];
 if(t?.format==="row/works-pit-1")tapes=[gpTape(path,t,trace)];
 else if(t?.plan&&Array.isArray(t.frames)&&Array.isArray(t.hashes))tapes=[roomTape(path,t)];
 else if(t?.clip&&Array.isArray(t.tape))tapes=[driverTape(path,t)];
 else if(Number.isSafeInteger(t?.seed)&&Array.isArray(t.trace))tapes=[traceTape(path,t.seed,t.trace)];
 else if(Array.isArray(t)&&t.length&&t.every((r:any)=>Array.isArray(r?.trace)&&Number.isInteger(r.index)))tapes=t.map((r:any,n:number)=>xlTape(path,r,n));
 else if(Array.isArray(t)&&t.length&&t.every((r:any)=>Array.isArray(r)&&typeof r[0]==="string")){
  // proof/all-node.json.gz and proof/driven-all-node.json.gz: traces for seeds 384..447.
  const kind=new Driven(384).hash()===t[0][0]?"driven":"royale";
  tapes=t.map((tr:string[],n:number)=>traceTape(`${path}#${n}`,384+n,tr,kind));
 }
 else throw Error(`${path}: not a tape kind this base knows`);
 if(pick!==undefined){const n=+pick;if(!tapes[n])throw Error(`${spec}: no record ${pick}`);tapes=[tapes[n]]}
 return tapes;
}

// ---------------------------------------------------------------- math signature (X1 probe)
// Same eleven binary64 probes, in the same order, as net/signature.ts. Printed per probe so a
// split names the function. The digest is checked against signature() itself.
const probes:[string,()=>number][]=(()=>{
 const from=(h:string)=>{bits.setBigUint64(0,BigInt("0x"+h));return bits.getFloat64(0)};
 return [["cos(-pi/4)",()=>Math.cos(from("bfe921fb54442d17"))],["atan(pi)",()=>Math.atan(from("400921fb54442d18"))],
  ["sin(3.32)",()=>Math.sin(from("400a9165297d48d0"))],["cos(-6e5)",()=>Math.cos(from("c122782f4cc00000"))],["tan(1)",()=>Math.tan(1)],
  ["atan2(17,-23)",()=>Math.atan2(17,-23)],["hypot(3,7,11)",()=>Math.hypot(3,7,11)],["asin(.7)",()=>Math.asin(.7)],["acos(.3)",()=>Math.acos(.3)],
  ["pow(1.25,-3.75)",()=>Math.pow(1.25,-3.75)],["log10(17)",()=>Math.log10(17)]];
})();
export function mathSignature(env:Env){
 return env.run(()=>{
  const words=probes.map(([name,f])=>({name,bits:hex(f())}));
  const sig=signature();
  if(digest(words.map(w=>w.bits)).slice(0,16)!==sig)throw Error("Doctor probe list drifted from net/signature.ts");
  return {signature:sig,words};
 });
}

// ---------------------------------------------------------------- replay engine
const K=60; // checkpoint spacing in ticks
function start(side:Side):Sim{
 try{return side.env.wrapSim(side.env.run(()=>side.tape.make()))}catch(e){return crashed(-1,e)}
}
// A sim that throws stops there; the throw itself becomes that side's hash and view.
function crashed(prev:number,e:unknown):Sim{
 const msg=`threw: ${(e as Error)?.message??String(e)}`;
 return {tick:prev+1,done:true,step(){},hash:()=>msg,view:()=>({threw:msg})};
}
// Catch-up: a side that joins at tick S restores a snapshot taken there, as room clients do.
function advance(side:Side,sim:Sim):Sim{
 const prev=sim.tick;
 try{side.env.run(()=>sim.step())}catch(e){return crashed(prev,e)}
 if(side.catchUp!==undefined&&sim.tick===side.catchUp&&sim.snapshot&&sim.restore){
  const snap=side.env.run(()=>sim.snapshot!());
  const fresh=start(side);side.env.run(()=>fresh.restore!(snap));return fresh;
 }
 return sim;
}
const H=(side:Side,sim:Sim)=>side.env.run(()=>sim.hash());
const V=(side:Side,sim:Sim)=>side.env.run(()=>sim.view());
function replayTo(side:Side,tick:number){let s=start(side);while(s.tick<tick&&!s.done)s=advance(side,s);return s}
export type Loss={tick:number,fields:Change[]};
// A snapshot taken at this tick, restored into a fresh sim: which fields come back different?
function roundTrip(side:Side,sim:Sim,tick:number):Loss|undefined{
 if(!sim.snapshot||!sim.restore)return;
 const snap=side.env.run(()=>sim.snapshot!());
 const fresh=start(side);side.env.run(()=>fresh.restore!(snap));
 const fields=diff(V(side,sim),V(side,fresh));
 return fields.length?{tick,fields}:undefined;
}
type Mark={tick:number,hash:string,snap?:unknown,view?:unknown};
type Pass={end:number,done:boolean,threw?:string,self?:{from:number,to:number}};
// Lockstep pass over both sides. Each side is hashed every K ticks (and at its last tick) and
// checked against its own recording. The pair's first common checkpoint that differs closes the
// window; the checkpoint before it keeps a snapshot and field view so the window can be walked
// from a restore instead of from tick 0. A side that throws closes the window at its throw.
function lockstep(A:Side,B:Side){
 const pass=(side:Side)=>{
  let s=start(side);
  const mark=(x:Sim):Mark=>({tick:x.tick,hash:H(side,x),snap:x.snapshot?side.env.run(()=>x.snapshot!()):undefined,view:x.snapshot?V(side,x):undefined});
  const marks=[mark(s)],p:Pass={end:0,done:false};
  let last=0;
  while(!s.done&&s.tick<side.tape.ticks){
   s=advance(side,s);
   if(s.tick%K===0||s.done||s.tick>=side.tape.ticks){
    const m=mark(s);marks.push(m);
    const r=side.tape.recorded.get(m.tick);
    if(r!==undefined){if(!p.self&&r!==m.hash)p.self={from:last,to:m.tick};last=m.tick}
   }
  }
  p.end=s.tick;p.done=s.done;const h=s.hash();if(h.startsWith("threw: "))p.threw=h;
  return {p,marks};
 };
 const ra=pass(A),rb=pass(B);
 const byTick=new Map(rb.marks.map(m=>[m.tick,m]));
 let window:{from:[Mark,Mark],to:number}|undefined;
 let prev:[Mark,Mark]|undefined;
 for(const m of ra.marks){
  const n=byTick.get(m.tick);if(!n)continue;
  if(m.hash!==n.hash){window={from:prev??[m,n],to:m.tick};break}
  prev=[m,n];
 }
 const crash=[ra.p.threw?ra.p.end:Infinity,rb.p.threw?rb.p.end:Infinity];
 const ct=Math.min(...crash);
 if(Number.isFinite(ct)&&(!window||window.to>ct))window={from:prev&&prev[0].tick<ct?prev:[ra.marks[0],rb.marks[0]],to:ct};
 if(window&&window.from[0].tick>=window.to&&window.to>0){
  // find the last common checkpoint strictly before the window end
  const before=ra.marks.filter(m=>m.tick<window!.to&&byTick.has(m.tick)).at(-1);
  if(before)window.from=[before,byTick.get(before.tick)!];
 }
 return {pa:ra.p,pb:rb.p,window};
}
// Walk a window one tick at a time from restored snapshots. A restore that does not give back
// the checkpoint's own field view is a state finding, and that side replays from tick 0 instead.
function walk(A:Side,B:Side,w:{from:[Mark,Mark],to:number},losses:Loss[]){
 const resume=(side:Side,m:Mark)=>{
  if(m.snap!==undefined&&m.tick>0&&(side.catchUp===undefined||m.tick>side.catchUp)){
   const s=start(side);side.env.run(()=>s.restore!(m.snap));
   const lost=diff(m.view,V(side,s));
   if(!lost.length)return s;
   if(!losses.some(l=>l.tick===m.tick))losses.push({tick:m.tick,fields:lost});
  }
  return replayTo(side,m.tick);
 };
 let a=resume(A,w.from[0]),b=resume(B,w.from[1]);
 const from=a.tick;
 if(H(A,a)===H(B,b))while(a.tick<w.to&&!a.done&&!b.done){
  a=advance(A,a);b=advance(B,b);
  if(H(A,a)!==H(B,b))break;
 }
 return {a,b,from};
}
// Live replay against a side's own recording, narrowed to the tick when it has per-tick hashes.
function selfTick(side:Side,w:{from:number,to:number}):number|string{
 let s=replayTo(side,w.from);
 while(s.tick<w.to&&!s.done){s=advance(side,s);const r=side.tape.recorded.get(s.tick);if(r!==undefined&&r!==H(side,s))return s.tick}
 return `${w.from+1}..${w.to}`;
}

export type Report={
 a:string,b:string,kindA:string,kindB:string,
 rules:Change[],defaults:Change[],input?:{tick:number,a:unknown,b:unknown},
 recorded?:{tick:number,note:string},replay:{a?:number|string,b?:number|string},
 split?:{tick:number,window:[number,number],fields:Change[],labelled:string[]},
 losses:Loss[],signatures:{a:ReturnType<typeof mathSignature>,b:ReturnType<typeof mathSignature>,taped:string[]},
 cause:"none"|"input"|"rules"|"math"|"state",why:string[],ticks:number
};
function firstInput(a:Tape,b:Tape,upTo:number){
 for(let t=1;t<=upTo;t++){const x=a.input(t),y=b.input(t);if(!same(x,y))return {tick:t,a:x,b:y}}
}
export function doctor(A:Side,B:Side,opts:{live?:boolean}={}):Report{
 const ticks=Math.min(A.tape.ticks,B.tape.ticks);
 const why:string[]=[];
 const rules=diff(plain(A.tape.header),plain(B.tape.header));
 const sigA=mathSignature(A.env),sigB=mathSignature(B.env);
 const taped=[...new Set([...(A.tape.signatures??[]),...(B.tape.signatures??[])])];
 const {pa,pb,window}=lockstep(A,B);
 const replay={a:pa.threw?`threw at tick ${pa.end} (${pa.threw.slice(7)})`:pa.self?selfTick(A,pa.self):pa.end<A.tape.ticks&&!pa.done?`ended at ${pa.end} of ${A.tape.ticks}`:undefined,
  b:B.tape===A.tape&&B.env===A.env&&B.catchUp===A.catchUp?undefined:pb.threw?`threw at tick ${pb.end} (${pb.threw.slice(7)})`:pb.self?selfTick(B,pb.self):pb.end<B.tape.ticks&&!pb.done?`ended at ${pb.end} of ${B.tape.ticks}`:undefined};
 // Recorded split: both tapes carry hashes for the same ticks.
 let recorded:Report["recorded"];
 if(A.tape!==B.tape)for(const [t,h] of [...A.tape.recorded].sort((x,y)=>x[0]-y[0])){
  const g=B.tape.recorded.get(t);
  if(g!==undefined&&g!==h){recorded={tick:t,note:"first tick where the two recordings differ"};break}
 }
 const losses:Loss[]=[];
 let split:Report["split"];
 if(window){
  const {a,b,from}=walk(A,B,window,losses);
  const va=V(A,a),vb=V(B,b),fields=diff(va,vb);
  const threw=[["A",va],["B",vb]].filter(([,v])=>(v as any)?.threw).map(([n,v])=>`side ${n} ${(v as any).threw} (state before the throw: replay to tick ${Math.max(0,a.tick-1)} with --dump)`);
  split={tick:a.tick,window:[from,window.to],fields:threw.length?[]:fields,labelled:threw.length?threw:fields.slice(0,12).map(c=>describe(c,va))};
 }
 const s0=[V(A,start(A)),V(B,start(B))] as any[];
 const at0=s0.some(v=>v?.threw)?[]:diff(s0[0],s0[1]);
 for(const [n,v] of [["A",s0[0]],["B",s0[1]]])if(v?.threw)why.push(`side ${n} ${v.threw} while building the sim`);
 const input=firstInput(A.tape,B.tape,ticks);
 const T=split?.tick??recorded?.tick??(typeof replay.a==="number"?replay.a:typeof replay.b==="number"?replay.b:undefined);
 // Snapshot round trips: every side that caught up, and the last checkpoint before the split.
 const check=(s:Side,tick:number)=>{
  if(losses.some(l=>l.tick===tick))return;
  const straight={...s,catchUp:undefined},sim=replayTo(straight,tick);if(sim.tick!==tick)return;
  const l=roundTrip(straight,sim,tick);if(l)losses.push(l);
 };
 for(const s of [A,B])if(s.catchUp!==undefined)check(s,s.catchUp);
 if(T!==undefined&&T>0&&!losses.length){const cp=Math.floor((T-1)/K)*K;if(cp>0)for(const s of [A,B])check(s,cp)}
 if(A.tape.kind!==B.tape.kind)why.push(`the tapes are different kinds (${A.tape.kind} vs ${B.tape.kind})`);
 let cause:Report["cause"]="none";
 if(T!==undefined){
  if(rules.length){cause="rules";why.push(`the tapes say different things: ${rules.slice(0,4).map(c=>c.path+" "+JSON.stringify(c.a)+" vs "+JSON.stringify(c.b)).join("; ")}`)}
  else if(at0.length&&sigA.signature===sigB.signature){cause="rules";why.push(`same header, but the sims start differently, so a constructor default differs: ${at0.slice(0,4).map(c=>describe(c,null)).join("; ")}`)}
  if(input&&input.tick<=T){if(cause==="none")cause="input";why.push(`inputs differ first at tick ${input.tick}: ${JSON.stringify(input.a)} vs ${JSON.stringify(input.b)}`)}
  if(cause==="none"&&losses.length){cause="state";why.push(`same inputs and rules, but a snapshot restored at tick ${losses[0].tick} loses ${losses[0].fields.slice(0,4).map(c=>c.path).join(", ")}`)}
  if(cause==="none"){
   cause="math";
   const moved=sigA.words.filter((w,i)=>w.bits!==sigB.words[i].bits).map(w=>w.name);
   why.push(moved.length?`same inputs, rules and snapshot round trip, yet the state drifts; the math probe differs on ${moved.join(", ")}`
    :sigA.signature!==sigB.signature?"same inputs, rules and snapshot round trip, yet the state drifts; the math signatures differ"
    :`same inputs, rules and snapshot round trip, yet the state drifts; both sides probe the same here, so suspect a Math function outside the probe set${taped.length?` or the runtime that wrote the tape (tape signatures ${taped.join(", ")})`:""}`);
  }
 }
 return {a:A.tape.label,b:B.tape===A.tape?A.tape.label+" (live here"+(B.env.name!=="native"?", "+B.env.name:"")+(B.catchUp!==undefined?", catch-up at "+B.catchUp:"")+")":B.tape.label,
  kindA:A.tape.kind,kindB:B.tape.kind,rules,defaults:at0,input,recorded,replay,split,losses,
  signatures:{a:sigA,b:sigB,taped},cause,why,ticks};
}

// ---------------------------------------------------------------- printing
export function print(r:Report,showSig:boolean){
 const out:string[]=[];
 out.push(`A ${r.a}  [${r.kindA}]`,`B ${r.b}  [${r.kindB}]`);
 const rep=(x:number|string|undefined)=>x===undefined?"reproduces its recording here":typeof x==="string"&&/^(threw|ended)/.test(x)?x:`differs from its recording at tick ${x}`;
 out.push(`replay here: A ${rep(r.replay.a)}${r.replay.b!==undefined||r.b!==r.a+" (live here)"?`; B ${rep(r.replay.b)}`:""}`);
 if(r.recorded)out.push(`recorded split: tick ${r.recorded.tick} (${r.recorded.note})`);
 if(r.split){
  out.push(`FIRST DIVERGENT TICK ${r.split.tick}  (checkpoints ${r.split.window[0]}..${r.split.window[1]}, walked tick by tick)`);
  if(r.split.fields.length)out.push(`fields that differ at tick ${r.split.tick}: ${r.split.fields.length}`);
  for(const l of r.split.labelled)out.push("  "+l);
  if(r.split.fields.length>r.split.labelled.length)out.push(`  ... ${r.split.fields.length-r.split.labelled.length} more`);
 }else if(!r.recorded&&typeof r.replay.a!=="number"&&typeof r.replay.b!=="number")out.push("NO SPLIT: both sides agree on every compared tick");
 if(r.rules.length&&!r.split)out.push(`headers differ (${r.rules.slice(0,3).map(c=>c.path).join(", ")}) but the replays do not split`);
 for(const l of r.losses)out.push(`snapshot round trip at tick ${l.tick} loses: ${l.fields.slice(0,6).map(c=>describe(c,null)).join("; ")}`);
 out.push(`CAUSE: ${r.cause}`);
 for(const w of r.why)out.push("  "+w);
 if(showSig||r.cause==="math"){
  out.push(`math signature A ${r.signatures.a.signature}  B ${r.signatures.b.signature}${r.signatures.taped.length?`  tape ${r.signatures.taped.join(", ")}`:""}`);
  for(const [i,w] of r.signatures.a.words.entries()){
   const v=r.signatures.b.words[i].bits;
   out.push(`  ${w.name.padEnd(16)} ${w.bits}${v!==w.bits?"  vs "+v+"  <-":""}`);
  }
 }
 return out.join("\n");
}

// ---------------------------------------------------------------- CLI
function usage():never{
 console.error(`usage: node tape-doctor.cjs <tapeA> [<tapeB> | --live] [--sig]
       [--shim <spec>] [--catch-up <tick>] [--dump <tick>] [--json <file>]
 tape:  any tape on this base; "gp.json.gz+ticks.json.gz" adds a GP per-tick trace;
        "corpus.gz#n" picks record n (XL rows, Royale/Driven cohorts).
 --live         replay tapeA here as side B (default with one tape).
 --shim <spec>  test-only change to side B: math:<fn>[:<fromTick>] flips the last bit of
                every Math.<fn> result; snapshot-drop:<field> drops a field from snapshots.
 --catch-up <t> side B restores a snapshot at tick t, as a room client does.
 --dump <t>     print side A's field view at tick t as JSON; pass two dump files
                (one per machine) as tapeA and tapeB to diff them field by field.`);
 process.exit(2);
}
function main(argv:string[]){
 const args:string[]=[],flags:Record<string,string|true>={};
 for(let i=0;i<argv.length;i++){
  const a=argv[i];
  if(a==="--live"||a==="--sig")flags[a.slice(2)]=true;
  else if(["--shim","--catch-up","--dump","--json"].includes(a)){if(argv[i+1]===undefined)usage();flags[a.slice(2)]=argv[++i]}
  else if(a.startsWith("--"))usage();
  else args.push(a);
 }
 if(!args.length||args.length>2)usage();
 // Two --dump outputs (one per machine): diff the field views directly.
 const asDump=(p:string)=>{try{const d=read(p);return d?.tapeDoctorDump===1?d:undefined}catch{return undefined}};
 const da=asDump(args[0]),db=args[1]?asDump(args[1]):undefined;
 if(da&&db){
  const fields=diff(da.view,db.view);
  console.log(`dumps of ${da.tape} at tick ${da.tick} and ${db.tape} at tick ${db.tick}: ${da.hash===db.hash?"same hash":"hashes differ"}, ${fields.length} fields differ`);
  for(const c of fields.slice(0,40))console.log("  "+describe(c,da.view));
  return fields.length?1:0;
 }
 const as=load(args[0]),bs=args[1]?load(args[1]):as;
 const live=!args[1]||flags.live===true;
 if(flags.dump!==undefined){
  const t=+flags.dump,side={tape:as[0],env:native};let s=start(side);while(s.tick<t&&!s.done)s=advance(side,s);
  console.log(JSON.stringify({tapeDoctorDump:1,tape:as[0].label,tick:s.tick,hash:s.hash(),view:s.view()}));return 0;
 }
 const envB=typeof flags.shim==="string"?shim(flags.shim):native;
 const catchUp=typeof flags["catch-up"]==="string"?+flags["catch-up"]:envB.catchUp;
 if(as.length!==bs.length)throw Error(`A has ${as.length} records, B has ${bs.length}`);
 const reports:Report[]=[];
 for(let n=0;n<as.length;n++){
  const A:Side={tape:as[n],env:native};
  const B:Side=live&&!args[1]?{tape:as[n],env:envB,catchUp}:{tape:bs[n],env:envB,catchUp};
  const r=doctor(A,B,{live});reports.push(r);
  if(r.cause!=="none"||n===as.length-1){
   if(as.length>1)console.log(`record ${n} of ${as.length}`);
   console.log(print(r,flags.sig===true));
   if(r.cause!=="none")break;
  }
 }
 if(typeof flags.json==="string")writeFileSync(flags.json,JSON.stringify(reports,null,1));
 return reports.some(r=>r.cause!=="none")?1:0;
}
if(require.main===module&&/tape-doctor(\.cjs)?$/.test(process.argv[1]??"")){
 try{process.exitCode=main(process.argv.slice(2))}
 catch(e){console.error("tape-doctor:",(e as Error).message);process.exitCode=2}
}
