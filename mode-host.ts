import {
 commissioning,createBeacon,createPour,createTimeTrial,createYardTag,trialLeaderboards,
 type Basis,type BeaconBoard,type BeaconState,type Clock,type CommissionState,type CrewInfo,
 type EventData,type MatchEvent,type Mode,type ModeResult,type Pad,type Point,type PourState,
 type TagState,type TrialState,
} from "./modes";
import {checkSweptPath,type PathObstacle,type PathResult,type PathSegment,type Vehicle} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type {CrewState,LogEntry,Match} from "./spine/contract";
import type {WorksPoint} from "./works-map";

export type ModeId="capture-the-beacon"|"yard-tag"|"the-pour"|"commissioning"|"certified-time-trial";
export type ModeStateValue=BeaconState|TagState|PourState|CommissionState|TrialState;
export interface ModeConfig {
 readonly beaconBoard?:BeaconBoard;
 readonly beaconOvertimeTicks?:number;
 readonly variant?:"classic"|"infection";
 readonly firstOffense?:string;
 readonly scanGate?:number;
 readonly roles?:Readonly<Record<string,"surveyor"|"runner">>;
}
export interface HostModeState {
 readonly mode:ModeId;
 /** Last host mode event ordinal, in the same sequence as ordered LogEntry ordinals. */
 readonly ordinal:number;
 readonly config:ModeConfig;
 readonly state:ModeStateValue;
}
export type HostEvent=EventData & {readonly basis:Basis;readonly tick?:number};
export interface EmitOptions {readonly log?:boolean;readonly call?:LogEntry["call"]}
export interface ModeOption {readonly id:ModeId;readonly label:string;readonly variant?:"classic"|"infection"}

/** Options for the game menu. The two Yard Tag variants share D11's reducer id. */
export const MODE_OPTIONS:readonly ModeOption[]=[
 {id:"capture-the-beacon",label:"Capture the Beacon"},
 {id:"yard-tag",variant:"classic",label:"Yard Tag · Classic"},
 {id:"yard-tag",variant:"infection",label:"Yard Tag · Infection"},
 {id:"the-pour",label:"The Pour"},
 {id:"commissioning",label:"Commissioning"},
 {id:"certified-time-trial",label:"Certified Time Trial"},
];

/** Build the Beacon board from the game's authored pickup and team-indexed home pads. */
export function beaconBoardForTeams(
 pickup:Point & {readonly r:number}, pads:readonly Pad[], teams:readonly string[],
):BeaconBoard {
 const mapped:Record<string,Pad>={};
 for(const team of teams){
  const index=Number(team),pad=Number.isSafeInteger(index)&&index>=0?pads[index]:undefined;
  if(!pad)throw new Error("Missing game home pad for team "+team);
  mapped[team]={x:pad.x,y:pad.y,half:pad.half};
 }
 return {pickup:{x:pickup.x,y:pickup.y,r:pickup.r},pads:mapped};
}

function crewRoster(crews:readonly CrewInfo[],roles?:ModeConfig["roles"]):CrewInfo[]{
 return crews.map(c=>({id:c.id,team:c.team,machine:c.machine,...(roles?.[c.id]?{role:roles[c.id]}:{})}))
  .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
function makeReducer(mode:ModeId,config:ModeConfig):Mode<ModeStateValue>{
 let reducer:Mode<BeaconState|TagState|PourState|CommissionState|TrialState>;
 switch(mode){
  case "capture-the-beacon":
   if(!config.beaconBoard)throw new Error("Capture the Beacon needs the authored game board");
   reducer=createBeacon(config.beaconBoard,config.beaconOvertimeTicks===undefined?{}:{overtimeTicks:config.beaconOvertimeTicks});break;
  case "yard-tag": reducer=createYardTag(config.variant??"classic");break;
  case "the-pour": reducer=createPour(config.firstOffense);break;
  case "commissioning": reducer=commissioning;break;
  case "certified-time-trial": reducer=createTimeTrial(config.scanGate??5);break;
 }
 return reducer as Mode<ModeStateValue>;
}
function asHost(m:Match):HostModeState{
 const host=m.modeState as unknown as HostModeState;
 if(!host||!host.mode||!host.state||!Number.isSafeInteger(host.ordinal))throw new Error("Match mode state is not initialized");
 return host;
}
function reducerFor(host:HostModeState){return makeReducer(host.mode,host.config)}
function allows(mode:ModeId,kind:EventData["kind"]):boolean{
 switch(mode){
  case "capture-the-beacon":return kind==="beacon-frame"||kind==="beacon-drop";
  case "yard-tag":return kind==="tag";
  case "the-pour":return kind==="pour";
  case "commissioning":return kind==="commission";
  case "certified-time-trial":return kind==="travel"||kind==="mast-scan"||kind==="gate"||kind==="path-verified";
 }
}
function nextOrdinal(m:Match,host:HostModeState){
 const value=m.state.eventOrdinal;
 const current=Number.isSafeInteger(value)&&value>=0?value:host.ordinal;
 return current+1;
}
function modeState(m:Match,host:HostModeState,state:ModeStateValue,ordinal:number){
 m.modeState={...host,state,ordinal};
}

/** Create JSON-ready reducer continuation state. Beacon callers pass `beaconBoardForTeams(PICKUP, PADS, teams)` from game.ts. */
export function createModeState(
 id:ModeId,seed:number,crewInfos:readonly CrewInfo[],config:ModeConfig={},
):HostModeState{
 if(!["capture-the-beacon","yard-tag","the-pour","commissioning","certified-time-trial"].includes(id))throw new Error("Unknown game mode");
 const roster=crewRoster(crewInfos,config.roles),reducer=makeReducer(id,config);
 const state=reducer.init(seed,roster);
 return {mode:id,ordinal:0,config:{...config},state};
}

/** Apply a host-created typed event. The host owns the tick, ordinal and evidence basis. */
export function emitModeEvent(m:Match,input:HostEvent,options:EmitOptions={}):MatchEvent|undefined{
 const host=asHost(m),tick=input.tick??m.tick;
 if(!allows(host.mode,input.kind)||host.state.end||!Number.isSafeInteger(tick)||tick<host.state.tick)return;
 const ordinal=nextOrdinal(m,host);
 const event={...input,tick,seq:ordinal} as MatchEvent;
 const next=reducerFor(host).onEvent(host.state,event);
 if(options.log===false){m.state.eventOrdinal=ordinal;}
 else {
  const entry:LogEntry={tick,modeEvent:event,...("crew" in event?{crew:event.crew}:{}),...(options.call?{call:options.call}:{})};
  m.log.push(entry);
  const written=m.log[m.log.length-1]?.ordinal;
  if(written!==ordinal)throw new Error("Mode event ordinal diverged from ordered log");
 }
 modeState(m,host,next,ordinal);
 modeScore(m);
 return event;
}

/** Advance the selected reducer's simulation clock after that tick's accepted events. */
export function advanceMode(m:Match,tick=m.tick):ModeStateValue{
 const host=asHost(m);
 if(!host.state.end){
  const next=reducerFor(host).onTick?.(host.state,tick)??host.state;
  modeState(m,host,next,host.ordinal);
  modeScore(m);
  return next;
 }
 return host.state;
}

/** Keep the legacy numeric HUD projection aligned with D11's serialized score map. */
export function modeScore(m:Match):number[]{
 const host=asHost(m),record=reducerFor(host).score(host.state),teams=Object.keys(record)
  .map(Number).filter(n=>Number.isSafeInteger(n)&&n>=0);
 const scores=Array.from({length:Math.max(m.scores.length,...teams.map(n=>n+1),1)},()=>0);
 for(const [team,score] of Object.entries(record)){
  const index=Number(team);
  if(Number.isSafeInteger(index)&&index>=0&&Number.isFinite(score))scores[index]=score;
 }
 m.scores=scores;
 return scores;
}

export function modeResult(m:Match):ModeResult{
 const host=asHost(m);
 return reducerFor(host).result(host.state);
}

function syncBeacon(m:Match):BeaconState{
 const host=asHost(m);
 if(host.mode!=="capture-the-beacon")throw new Error("Beacon sync requested for a non-Beacon mode");
 const state=host.state as BeaconState,token=state.token,beacon=m.state.beacon as Record<string,unknown>|undefined;
 const projection={x:token.x,y:token.y,carrier:token.carrier,dwell:{...token.dwell},lock:{...token.lock}};
 if(beacon)Object.assign(beacon,projection);else m.state.beacon=projection;
 for(const crew of m.crews)crew.carrying=token.carrier===crew.id;
 m.rng=state.rng;
 modeScore(m);
 return state;
}
function beaconBedPoint(c:CrewState,crewShift=false):Point{
 const h=c.pose.h*Math.PI/180,d=c.def.type==="walker"||crewShift&&c.def.type==="chair"?0:1500;
 return {x:Math.round((c.pose.x+Math.cos(h)*d)*1e6)/1e6,y:Math.round((c.pose.y+Math.sin(h)*d)*1e6)/1e6};
}
function call(m:Match,c:CrewState,text:string,detail?:unknown){
 m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:c.id+" "+text,...(detail===undefined?{}:{detail})}});
}

/** Submit the full stable roster frame once after movement; omit its redundant payload from the event log. */
export function beaconFrame(m:Match):BeaconState|undefined{
 const host=asHost(m);
 if(host.mode!=="capture-the-beacon")return;
 const before=host.state as BeaconState,byId=new Map(m.crews.map(c=>[c.id,c]));
 const crews=before.crews.map(info=>{
  const c=byId.get(info.id);
  if(!c)throw new Error("Beacon frame is missing crew "+info.id);
  return {id:c.id,x:c.pose.x,y:c.pose.y,h:c.pose.h,v:c.v,holdUntil:c.holdUntil,...(m.state.fleet?{onFoot:["walker","chair"].includes(c.def.type)}:{})};
 });
 const event=emitModeEvent(m,{kind:"beacon-frame",crews,rng:m.rng,basis:"game rule",tick:m.tick},{log:false});
 if(!event)return;
 const after=syncBeacon(m),oldCarrier=before.token.carrier,newCarrier=after.token.carrier;
 if(oldCarrier===null&&newCarrier!==null){
  const c=byId.get(newCarrier);if(c)call(m,c,"picked up the Beacon");
 }else if(oldCarrier!==null&&newCarrier===null){
  const c=byId.get(oldCarrier);
  if(c){
   const oldScore=before.points[c.team.toString()]??0,newScore=after.points[c.team.toString()]??0;
   if(newScore>oldScore)call(m,c,"delivered the Beacon",{team:c.team,score:newScore});
   else if(after.token.lock[c.id]===m.tick+120)call(m,c,"dropped the Beacon · survey hold");
  }
 }
 return after;
}

/** Host-forced Beacon drop used by accepted tag-outs and any other accepted host hold. */
export function forceDrop(m:Match,c:CrewState,why:string):boolean{
 const host=asHost(m);
 if(host.mode!=="capture-the-beacon"||(host.state as BeaconState).token.carrier!==c.id)return false;
 const point=beaconBedPoint(c,!!m.state.fleet),text="dropped the Beacon · "+why;
 const event=emitModeEvent(m,{kind:"beacon-drop",crew:c.id,point,basis:"game rule",tick:m.tick},{
  call:{basis:"game-rule",text:c.id+" "+text},
 });
 if(!event)return false;
 syncBeacon(m);
 return true;
}

/** Convenience projection for a mode that exposes a class-specific board (Time Trial). */
export function modeLeaderboards(m:Match){
 const host=asHost(m);
 return host.mode==="certified-time-trial"?trialLeaderboards(host.state as TrialState):undefined;
}

interface TrialRunProgress {
 readonly coveredTo:number;
 readonly lastMotionSeq:number;
 readonly gates:number;
 readonly invalid:boolean;
 readonly scanned:boolean;
 readonly finishedAt:number|null;
 readonly verifiedTicks:number|null;
}
interface TrialHostState {readonly runs:Record<string,TrialRunProgress>}
interface TrialFrame {
 readonly fromTick:number;
 readonly tickEnd:number;
 readonly start:{readonly x:number;readonly y:number;readonly headingDeg:number};
 readonly segments:readonly PathSegment[];
 readonly vehicle:Vehicle;
 readonly obstacles:readonly PathObstacle[];
 readonly expected:{readonly state:PathResult["state"];readonly margin:number;readonly contact:string|null;readonly layer:string|null};
 readonly receipt:string;
}
interface TrialProof {
 readonly frames:TrialFrame[];
 coveredTo:number;
 digest:string;
 lastMotionSeq:number;
}
interface WorksTrialEvidence {
 readonly crew:CrewState;
 readonly tickEnd:number;
 readonly fromTick:number;
 readonly start:{readonly x:number;readonly y:number;readonly headingDeg:number};
 readonly segments:readonly PathSegment[];
 readonly vehicle:Vehicle;
 readonly result:PathResult;
 readonly obstacles:readonly PathObstacle[];
 readonly receipt:string;
}
const trialProofs=new WeakMap<Match,Map<string,TrialProof>>();
const WORKS_GATE_RADIUS_MM=5000;
const NO_OBSTACLE_CLEARANCE=Number.MAX_SAFE_INTEGER;
const trialRun=(m:Match,id:string)=>((asHost(m).state as unknown as TrialHostState).runs[id]);
const pointDistance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
function trialMargin(result:PathResult){
 return result.clearance.length?Math.min(...result.clearance.map(c=>c.lower)):NO_OBSTACLE_CLEARANCE;
}
function hashText(text:string,initial=0x811c9dc5){
 let hash=initial>>>0;
 for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),0x01000193)>>>0;
 return hash.toString(16).padStart(8,"0");
}
function proofFor(m:Match,id:string):TrialProof{
 let all=trialProofs.get(m);
 if(!all){all=new Map();trialProofs.set(m,all)}
 let proof=all.get(id);
 if(!proof){
  proof={frames:[],coveredTo:0,digest:hashText(String(m.state.mapSha??"works")+"/"+id),lastMotionSeq:-1};
  all.set(id,proof);
 }
 return proof;
}
function proofState(m:Match,id:string,proof:TrialProof,run:TrialRunProgress|undefined,verified=false){
 const layout=m.state.worksMap as Record<string,any>|undefined;
 if(!layout)return;
 const all=layout.trialEvidence??(layout.trialEvidence={});
 all[id]={steps:proof.frames.length,digest:proof.digest,lastTick:proof.coveredTo,lastMotionSeq:proof.lastMotionSeq,
  gates:run?.gates??0,scanned:!!run?.scanned,verified:verified||!!run&&run.verifiedTicks!==null};
}
function sameResult(result:PathResult,expected:TrialFrame["expected"]){
 const margin=trialMargin(result),contact=result.firstContact;
 if(result.state!==expected.state||(contact?.obstacle??null)!==(expected.contact??null)||
   (contact?.layer??null)!==(expected.layer??null))return false;
 if(result.state==="clear"&&(Math.abs(margin-expected.margin)>1e-6||margin<60))return false;
 return true;
}
function independentlyRecheck(proof:TrialProof,tickEnd:number){
 let covered=0;
 for(const frame of proof.frames){
  if(frame.fromTick!==covered||frame.tickEnd!==frame.fromTick+1)return false;
  const result=checkSweptPath({vehicle:frame.vehicle,start:frame.start,segments:frame.segments,obstacles:frame.obstacles});
  if(!sameResult(result,frame.expected))return false;
  covered=frame.tickEnd;
 }
 return covered===tickEnd&&proof.coveredTo===tickEnd;
}
function trialGate(m:Match,index:number):WorksPoint|undefined{
 const gates=(m.state.worksMap as {gates?:readonly WorksPoint[]}|undefined)?.gates;
 return gates?.[index];
}
function emitTrialGate(m:Match,c:CrewState,gate:number,tick:number){
 const event=emitModeEvent(m,{kind:"gate",crew:c.id,gate,receipt:`${m.state.mapSha}/${c.id}/gate/${gate}/${tick}`,basis:"certified",tick});
 return event;
}

/**
 * Consume one post-drive Works trial frame. Travel uses the referee's checker
 * result; ordered gates, the stopped scan and a private whole-run recheck are
 * host-controlled before the unchanged D11 reducer can award a time.
 */
export function recordWorksTrialStep(m:Match,evidence:WorksTrialEvidence):void{
 const host=asHost(m);
 if(host.mode!=="certified-time-trial"||m.state.options?.map!=="works")return;
 const {crew,tickEnd,fromTick,start,segments,vehicle,result,obstacles}=evidence;
 if(!Number.isSafeInteger(tickEnd)||!Number.isSafeInteger(fromTick)||tickEnd!==fromTick+1||
   tickEnd!==m.tick+1||![start.x,start.y,start.headingDeg].every(Number.isFinite))return;
 const before=trialRun(m,crew.id);
 if(!before||before.invalid||before.verifiedTicks!==null)return;
 const proof=proofFor(m,crew.id);
 if(fromTick!==proof.coveredTo||fromTick!==before.coveredTo)return;
 const margin=trialMargin(result),contact=result.firstContact;
 const motion=emitModeEvent(m,{
  kind:"travel",crew:crew.id,fromTick,
  verdict:result.state, ...(result.state==="clear"?{marginMm:margin}:{}),
  ...(result.state==="blocked"&&contact?{firstContact:contact.obstacle}:{}),
  receipt:evidence.receipt,basis:"certified",tick:tickEnd,
 });
 if(!motion)return;
 const frame:TrialFrame={fromTick,tickEnd,start:{...start},segments:segments.map(s=>({...s})),vehicle,
  obstacles:[...obstacles],expected:{state:result.state,margin,contact:contact?.obstacle??null,layer:contact?.layer??null},receipt:evidence.receipt};
 proof.frames.push(frame);proof.coveredTo=tickEnd;proof.lastMotionSeq=motion.seq;
 const signature=[tickEnd,fromTick,start.x,start.y,start.headingDeg,JSON.stringify(segments),result.state,margin,
  contact?.obstacle??"",contact?.layer??"",obstacles.map(o=>o.id).join(",")].join("|");
 proof.digest=hashText(signature,parseInt(proof.digest,16));
 let run=trialRun(m,crew.id);proofState(m,crew.id,proof,run);
 if(!run||run.invalid||run.finishedAt!==null)return;

 const scanGate=host.config.scanGate??5;
 const nextGate=trialGate(m,run.gates);
 const atGate=nextGate!==undefined&&pointDistance(crew.pose,nextGate)<=WORKS_GATE_RADIUS_MM;
 if(run.gates===scanGate-1&&atGate&&!run.scanned&&Math.abs(crew.v)<=50){
  emitModeEvent(m,{kind:"mast-scan",crew:crew.id,gate:scanGate,parked:true,
   receipt:`${m.state.mapSha}/${crew.id}/parked-scan/${tickEnd}/${proof.digest}`,basis:"certified",tick:tickEnd});
  run=trialRun(m,crew.id);proofState(m,crew.id,proof,run);
 }
 if(!atGate||run?.gates===undefined||run.invalid||run.gates>=10)return;
 const gate=run.gates+1;
 if(gate===scanGate&&!run.scanned)return;
 const event=emitTrialGate(m,crew,gate,tickEnd);
 if(!event)return;
 run=trialRun(m,crew.id);proofState(m,crew.id,proof,run);
 if(gate!==10||!run||run.finishedAt!==tickEnd||!independentlyRecheck(proof,tickEnd))return;
 const witness=`${m.state.mapSha}/${crew.id}/path/${proof.digest}/${tickEnd}`;
 const verified=emitModeEvent(m,{kind:"path-verified",crew:crew.id,lastMotionSeq:proof.lastMotionSeq,
  receipt:witness,basis:"certified",tick:tickEnd});
 if(verified){
  proofState(m,crew.id,proof,trialRun(m,crew.id),true);
  proof.frames.length=0;
 }
}
