import {isBotPace,type BotPace} from "../bot-pace";
import {isToyboxRule,toyboxGpVersion,toyboxRollingVersion,type ToyboxRule} from "../toybox/rules";

// The lobby uses one transport. The host chooses a game at start.
export const roomVersion="row-room/3";
export const wheelGP="row-gp/6";
export const wheelRolling="row-rolling/4";
export const rollingVersion="row-rolling/1";
export const version="row-gp/2";
export const rules={items:"last-gate"} as const;
export const pacedVersion="row-gp/3";
export const pacedRollingVersion="row-rolling/2";
export const toyboxVersion=toyboxGpVersion;
export const propsVersion="row-gp/5";
export const toyboxRolling=toyboxRollingVersion;
export const engines=["V8","JavaScriptCore","SpiderMonkey","unknown"] as const;
export type Engine=typeof engines[number];
export type Member={agent?:boolean,id:number,seat:number,engine:Engine,signature:string};
// Ephemeral room messages have no frame, tape or simulation fields.
export type CrewCall={type:"hype",id:import("../hype/model").Cue,from:number,seat:number};
// Lobby-only extensions. Nothing below the start boundary depends on a night.
export type NightCommand=import("../night/playlist").Choice & {type:"night",round:number,revision:number};
export type NightLobby={night?:import("../night/playlist").Board};
type RacePlan={seed:number,seats:number[],limit:number};
type BotRules={bots:BotPace};
type ToyRules={toys:ToyboxRule};
export type RollingPlan=RacePlan & ({version:typeof wheelRolling,rules:BotRules & {toys?:ToyboxRule;orders:8}}|{version:typeof rollingVersion}|{version:typeof pacedRollingVersion,rules:BotRules & {orders?:8}}|{version:typeof toyboxRolling,rules:Partial<BotRules> & ToyRules & {orders?:8}});
export type DemoPlan=RacePlan & {version:"row-demo/1"};
// Only the room plan selects the online R2 rule. Solo recordings keep their own header.
export const xlVersion="row-xl/2";
export const xlLimit=36000;
export type XLPlan=RacePlan & {version:typeof xlVersion};
export function xlPlan(seed:number,seats:number[]):XLPlan{
 const plan:XLPlan={version:xlVersion,seed,seats,limit:xlLimit};
 validatePlan(plan);
 return plan;
}
export type Plan=DemoPlan|RollingPlan|RacePlan & (
 {version:typeof wheelGP,rules:typeof rules & BotRules & {toys?:ToyboxRule;flag:3600}}|
 {version:typeof xlVersion}|
 {version:"row-gp/1"}|{version:typeof version,rules:typeof rules}|{version:typeof pacedVersion,rules:typeof rules & BotRules & {flag?:3600}}|
 {version:typeof toyboxVersion|typeof propsVersion,rules:typeof rules & Partial<BotRules> & ToyRules & {flag?:3600}});
export function isRolling(plan:Plan):plan is RollingPlan{
 return plan.version===wheelRolling||plan.version===rollingVersion||plan.version===pacedRollingVersion||plan.version===toyboxRolling;
}
// Old starts and recordings retain their original plan shape. Only the host
// chooses a rule. Clients, spectators and replays always take it from the plan.
export function roomPlan(rolling:boolean,base:RacePlan,bots?:BotPace,toys?:ToyboxRule):Plan{
 const common={bots:bots??"steady",...(toys?{toys}:{})};
 if(rolling)return {...base,version:wheelRolling,rules:{...common,orders:8}};
 return {...base,version:wheelGP,rules:{...rules,...common,flag:3600}};
}
// Archive plans omit the bound. No other values or extra rule keys are valid.
function bounded(r:object,key:"orders"|"flag",size:number){
 const value=(r as Record<string,unknown>)[key];
 return Object.keys(r).length===size+Number(value!==undefined)&&
  (value===undefined||value===(key==="orders"?8:3600));
}
export function validatePlan(plan:Plan):asserts plan is Exclude<Plan,DemoPlan>{
 if(plan.version===wheelGP||plan.version===wheelRolling){
  const r=plan.rules;
  if(!r||!isBotPace(r.bots)||!Number.isSafeInteger(plan.seed)||!Number.isSafeInteger(plan.limit)||plan.limit<=0||
    !Array.isArray(plan.seats)||!plan.seats.length||plan.seats.length>8||new Set(plan.seats).size!==plan.seats.length||
    Array.from(plan.seats).some(s=>!Number.isInteger(s)||s<0||s>=8)||
    Object.keys(r).length!==(plan.version===wheelGP?3:2)+Number(r.toys!==undefined)||
    r.toys!==undefined&&r.toys!==(plan.version===wheelGP?"toybox-1":"toybox-2")||
    (plan.version===wheelGP?plan.rules.items!==rules.items||plan.rules.flag!==3600:plan.rules.orders!==8))
   throw Error("Incompatible steering plan");
  return;
 }
 if(plan.version===xlVersion){
  if(!Number.isSafeInteger(plan.seed)||plan.seed<0||plan.seed>0xffffffff||plan.limit!==xlLimit||
     !Array.isArray(plan.seats)||plan.seats.length<2||plan.seats.length>8||new Set(plan.seats).size!==plan.seats.length||
     Array.from(plan.seats).some(s=>!Number.isInteger(s)||s<0||s>=8)||Object.keys(plan).length!==4)
   throw Error("Incompatible XL room");
  return;
 }
 if(isRolling(plan)){
  if(plan.version===toyboxRolling){
   const allowed=plan.rules?.bots===undefined?1:2;
   if(!isToyboxRule(plan.rules?.toys)||(plan.rules.bots!==undefined&&!isBotPace(plan.rules.bots))||!bounded(plan.rules,"orders",allowed))
    throw Error("Incompatible Rolling rules");
  }
  if(plan.version===pacedRollingVersion&&(!isBotPace(plan.rules?.bots)||!bounded(plan.rules,"orders",1)))
   throw Error("Incompatible Rolling rules");
  if(!Number.isSafeInteger(plan.seed)||!Array.isArray(plan.seats)||!plan.seats.length||
    plan.seats.some(i=>!Number.isInteger(i)||i<0||i>=8)||new Set(plan.seats).size!==plan.seats.length)
   throw Error("Incompatible Rolling seats or seed");
  return;
 }
 if(plan.version==="row-gp/1")return;
 if(plan.version===toyboxVersion||plan.version===propsVersion){
  if(plan.version===propsVersion&&plan.rules?.toys!=="toybox-1")throw Error("Incompatible race rules");
  const allowed=plan.rules?.bots===undefined?2:3;
  if(plan.rules?.items!==rules.items||!isToyboxRule(plan.rules.toys)||
    (plan.rules.bots!==undefined&&!isBotPace(plan.rules.bots))||!bounded(plan.rules,"flag",allowed))
   throw Error("Incompatible race rules");
  return;
 }
 if(plan.version===pacedVersion){
  if(plan.rules?.items!==rules.items||!isBotPace(plan.rules.bots)||!bounded(plan.rules,"flag",2))
   throw Error("Incompatible race rules");
  return;
 }
 if(plan.version!==version||plan.rules?.items!==rules.items||Object.keys(plan.rules).length!==1)
  throw Error("Incompatible race version or rules");
}
export type AwayReason="close"|"hidden"|"silent"|"repair";
export type Transfer={id:number,seat:number,tick:number}&(
 {rule:"takeover",reason:AwayReason}|{rule:"handback"});
export type Assistance={assisted:boolean,awayTicks:Record<number,number>};
export function assistance(seats:number[],changes:Transfer[],ticks:number):Assistance{
 const awayTicks:Record<number,number>=Object.fromEntries(seats.map(s=>[s,0]));
 // Transfers name the first affected tick (1-based). Intervals are half-open.
 for(const c of changes)awayTicks[c.seat]+=(c.rule==="takeover"?1:-1)*Math.max(0,ticks+1-c.tick);
 return {assisted:changes.some(c=>c.rule==="takeover"),awayTicks};
}
export type Keys=[number,number,number];
// idle marks a missed deadline, including frames with held driving input.
export type Frame={seq:number,keys:Keys[],idle:number};
export type Group={hash:string,clients:Member[],referee:boolean};
export type Split={tick:number,groups:Group[]};
export type Resync={rule:"resync",id:number,seat:number,tick:number,signature:string,referee:string,snapshotTick:number,
 confirmTick:number,outcome?:"confirmed"|"mismatch"|"timeout"|"away"};
export type SeatStats={late:number,takeovers:number,handbacks:number,idles:number,rttMs:number|null};
export type Counters=Record<number,SeatStats>;
export const emptyStats=():SeatStats=>({late:0,takeovers:0,handbacks:0,idles:0,rttMs:null});
export type Tape={plan:Plan,log:Member[],frames:Frame[],hashes:string[],counters?:Counters,split?:Split,reason?:string,unreported?:Member[],
 referee?:string,resyncs?:Resync[],transfers?:Transfer[]}&Partial<Assistance>;
export const lead=3, interval=50, reportTicks=60, maxLead=8;
export const validKey=(k:number)=>Number.isInteger(k)&&k>=0&&k<=511&&!(k&32);
export function validHashes(h:unknown):h is string[]{
 return Array.isArray(h)&&h.length===reportTicks&&h.every(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x));
}
// Compare the entire window. A transient difference can vanish before tick 60.
// Never name a culprit by majority vote. Preserve every distinct observation.
export function compare(first:number,expected:string[],reports:Map<Member,string[]>,referee:string):Split|undefined{
 for(let i=0;i<reportTicks;i++){
  const hash=expected[first+i];
  const seen=new Map([[referee,hash]]);
  let conflict=false;
  for(const [client,values] of reports){
   const previous=seen.get(client.signature);
   if(previous!==undefined&&previous!==values[i]){conflict=true;break}
   seen.set(client.signature,values[i]);
  }
  if(!conflict)continue;
  const groups=new Map<string,Group>([[hash,{hash,clients:[],referee:true}]]);
  for(const [client,values] of reports){
   const h=values[i];
   if(!groups.has(h))groups.set(h,{hash:h,clients:[],referee:false});
   groups.get(h)!.clients.push(client);
  }
  if(groups.size>1)return {tick:first+i+1,groups:[...groups.values()]};
 }
}
