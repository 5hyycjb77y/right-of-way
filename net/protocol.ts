// The lobby uses one transport. The host chooses a game at start.
export const roomVersion="row-room/1";
export const rollingVersion="row-rolling/1";
export const version="row-gp/2";
export const rules={items:"last-gate"} as const;
export const engines=["V8","JavaScriptCore","SpiderMonkey","unknown"] as const;
export type Engine=typeof engines[number];
export type Member={id:number,seat:number,engine:Engine,signature:string};
type RacePlan={seed:number,seats:number[],limit:number};
export type RollingPlan=RacePlan & {version:typeof rollingVersion};
export type Plan=RollingPlan|RacePlan & ({version:"row-gp/1"}|{version:typeof version,rules:typeof rules});
export function validatePlan(plan:Plan){
 if(plan.version===rollingVersion){
  if(!Number.isSafeInteger(plan.seed)||!Array.isArray(plan.seats)||!plan.seats.length||
    plan.seats.some(i=>!Number.isInteger(i)||i<0||i>=8)||new Set(plan.seats).size!==plan.seats.length)
   throw Error("Incompatible Rolling seats or seed");
  return;
 }
 if(plan.version==="row-gp/1")return;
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
export type Frame={seq:number,keys:Keys[],idle:number};
export type Group={hash:string,clients:Member[],referee:boolean};
export type Split={tick:number,groups:Group[]};
export type Resync={rule:"resync",id:number,seat:number,tick:number,signature:string,referee:string,snapshotTick:number,
 confirmTick:number,outcome?:"confirmed"|"mismatch"|"timeout"|"away"};
export type Tape={plan:Plan,log:Member[],frames:Frame[],hashes:string[],split?:Split,reason?:string,unreported?:Member[],
 referee?:string,resyncs?:Resync[],transfers?:Transfer[]}&Partial<Assistance>;
export const lead=3, interval=50, reportTicks=60;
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
