import {spillLedger} from "./ternwater-spill";
import power from "./ternwater-power.json";
import type {Unit} from "../machines/free";
import {blocksRig,clearRig} from "./cabs";
import {sha256Text} from "./flood-engine/hash.mjs";

// The same six-tick batch drives both water ledgers. Do not round a
// 29-second shower to an integer speed or the last litres go missing.
export type Plan=(cycle:number)=>{start:number;duration:number};
export function waterSlice(seen:number,plan:Plan){
 const local=seen%7200,{start,duration}=plan(Math.floor(seen/7200)),t=local-start;
 const wet=t>=0&&t<duration;
 const scale=wet?600/duration:1800/(7200-duration);
 const from=t<0?local:wet?t:local-duration;
 return {wet,seconds:Math.floor((from+6)*scale+1e-8)-Math.floor(from*scale+1e-8)};
}

export const layouts=[...new Set(power.rows.map(r=>r.name))];
export const faults=["west","east","main"];
export function circuit(name:string,fault:string){
 return power.rows.find(r=>r.name===name&&r.fault===fault);
}
import {capacity,hydraulics,duty,bores} from "./ternwater-hydraulics";
export {capacity};
const valid=(bore:number)=>bores.some(b=>b===bore);
type Row=typeof power.rows[number];
const available=(row:Row,i:number)=>!!row.routes[i]&&row.status[i]==="connected";
// Bore zero exists only for version 1/2 calls. Finish them under the original
// rates and binding. A new call always selects a physical discharge main.
const binding=(row:Row,bore:number)=>sha256Text(JSON.stringify([power.source,power.motors,row,...(bore?[hydraulics,bore]:[])]));
function start(row:Row,accepted:number,plan:Plan,bore:number,ongoing=false){
 const cycle=Math.floor(accepted/7200);
 const {start,duration}=plan(cycle);
 const on=cycle*7200+start,off=on+duration;
 // Join the rain if there is still time to respond. Otherwise dispatch on
 // the next shower. A visit never rolls the rest of Free Drive forward.
 const trip=accepted<=off-600||ongoing&&accepted<off?Math.max(accepted,on):(cycle+1)*7200+plan(cycle+1).start;
 return {version:bore?3:1,...(bore?{bore}:{}),model:binding(row,bore),name:row.name,fault:row.fault,accepted,trip,
  pressed:-1,inlet:0,pumped:0,litres:0,peak:0,spill:0,finished:-1};
}
type Run=ReturnType<typeof start>&{opening?:number};
function carry(r:Run,b:Book){
 r.opening=r.litres=r.peak=b.storedMl/1000;
}
function powered(row:Row,run:Run){
 return Number(available(row,0))+Number(available(row,1))+Number(run.pressed>=0&&available(row,2));
}
function balance(run:Run){
 if(Math.round((run.opening??0)*1000)+run.inlet*1000!==Math.round(run.pumped*1000)+Math.round(run.spill*1000)+Math.round(run.litres*1000))throw Error("Wet well out of balance");
}
type Pour=(ml:number)=>void;
function advance(run:Run,row:Row,tick:number,seconds:number,wet:boolean,plan:Plan,pour?:Pour){
 if(tick<run.trip||run.finished>=0)return;
 const count=powered(row,run);
 if(run.version===1){
  const q=seconds*(wet?100:20),pumped=Math.min(run.litres+q,60*count*seconds);
  run.inlet+=q;run.pumped+=pumped;run.litres+=q-pumped;
  const extra=Math.max(0,run.litres-capacity);
  run.spill+=extra;
  for(let i=0;i<seconds;i++)pour?.(i===seconds-1?extra*1000:0);
  run.litres=Math.min(run.litres,capacity);run.peak=Math.max(run.peak,run.litres);
 }else{
  const incoming=(wet?hydraulics.storm:hydraulics.dry)*1000;
  // Integer mL inside the balance. Rates are sampled at the start of
  // each water second and curtailed at cut-out. No negative inventory.
  for(let i=0;i<seconds;i++){
   const availableMl=Math.round(run.litres*1000)+incoming;
   const pumped=Math.min(availableMl,Math.round(duty(run.litres,count,run.bore).flow*1000));
   const spill=Math.max(0,availableMl-pumped-capacity*1000);
   run.inlet+=incoming/1000;
   run.pumped=(Math.round(run.pumped*1000)+pumped)/1000;
   run.spill=(Math.round(run.spill*1000)+spill)/1000;
   run.litres=(availableMl-pumped-spill)/1000;
   run.peak=Math.max(run.peak,run.litres);
   balance(run);pour?.(spill);
  }
 }
 balance(run);
 // Seal this shift after drawdown or a powerless storm. The live ledger continues.
 if((!wet&&!run.litres)||(!count&&wet&&!waterSlice(tick+6,plan).wet))run.finished=tick+6;
}
// Field calls travel with the existing Amber cab in the ordinary solo trip.
// The cabinet sits on the west face of Screen House 01. All distances in metres.
export const cabinet={x:-54.55,y:29.5};
export const bay={x:-60.6,y:28};
export type Crew={units:readonly Unit[];truck:string;flatbed:boolean;driving:boolean;stopped:boolean;x:number;y:number;heading:number;
 foot?:{x:number;y:number;z:number;lift:number;climb:string;heading:number}};
export function atBay(c:Crew){
 return c.truck==="Amber"&&c.flatbed&&c.stopped&&Math.abs(c.x-bay.x)<=2.25&&c.y>=21&&c.y<=35;
}
export function atPanel(c?:Crew){
 const p=c?.foot;
 return !!(c&&atBay(c)&&p&&!c.driving&&p.climb==="ground"&&Math.abs(p.z)<.25&&p.lift===0&&
  p.x<cabinet.x&&Math.hypot(p.x-cabinet.x,p.y-cabinet.y)<=2.25&&
  // The camera cast ignores a layer containing its origin. A control must not.
  !blocksRig(c.units,p,.04)&&clearRig(c.units,{...p,z:1.12},{...cabinet,z:1.12},0,.04)===1);
}
function dispatch(row:Row,bore:number){
 return {version:bore?4:2,...(bore?{bore}:{}),truck:"Amber",name:row.name,fault:row.fault,model:binding(row,bore)};
}
// A shift report is immutable once closed. The trip ledger keeps moving on
// the same water clock. Store integer millilitres, including the dry interval.
export const restartLitres=12000;
type Book={storms:number;inletMl:number;pumpedMl:number;spillMl:number;storedMl:number;lead:boolean;lastPeakMl:number};
const empty=():Book=>({storms:0,inletMl:0,pumpedMl:0,spillMl:0,storedMl:0,lead:false,lastPeakMl:0});
function balanced(b:Book){
 return [b.storms,b.inletMl,b.pumpedMl,b.spillMl,b.storedMl,b.lastPeakMl].every(n=>Number.isSafeInteger(n)&&n>=0)&&
  b.storedMl<=capacity*1000&&b.lastPeakMl<=capacity*1000&&typeof b.lead==="boolean"&&
  b.inletMl===b.pumpedMl+b.spillMl+b.storedMl;
}
function settle(base:Book,r:Run){
 const result={storms:base.storms+1,inletMl:base.inletMl+r.inlet*1000,pumpedMl:base.pumpedMl+Math.round(r.pumped*1000),
  spillMl:base.spillMl+Math.round(r.spill*1000),storedMl:Math.round(r.litres*1000),lead:false,lastPeakMl:Math.round(r.peak*1000)};
 if(!balanced(result))throw Error("Trip water out of balance");
 return result;
}
function between(b:Book,row:Row,bore:number,seconds:number,pour?:Pour){
 const supplied=available(row,0)||available(row,1);
 for(let i=0;i<seconds;i++){
  const q=hydraulics.dry*1000;
  const out=b.lead&&supplied?Math.min(b.storedMl+q,Math.round(duty(b.storedMl/1000,1,bore).flow*1000)):0;
  const spill=Math.max(0,b.storedMl+q-out-capacity*1000);
  b.inletMl+=q;b.pumpedMl+=out;b.spillMl+=spill;b.storedMl+=q-out-spill;
  b.lead=supplied&&(b.storedMl>=restartLitres*1000||b.lead&&b.storedMl>0);
  if(!balanced(b))throw Error("Dry interval out of balance");
  pour?.(spill);
 }
}
type Queued={name:string;fault:string;bore:number};
type Anchor={at:number;book:Book;closed:boolean};
const snapshot=(a:Anchor)=>({...a,book:{...a.book}});
type Memory={anchor:Anchor;book:Book;queued:Queued|null;at:number;seal:string};
export function wetWell(plan:Plan){
 let run:Run|undefined,row:Row|undefined,held:unknown,now=0;
 let field=false,bore=250;
 // Keep just the last boundary and replay at most one watch. Never walk
 // the entire trip on load. The first unclosed call keeps the v1–4 format.
 let book=empty(),anchor:Anchor|undefined,queued:Queued|null=null;
 function checkpoint(closed:boolean){
  anchor={at:now,book:{...book},closed};
 }
 function begin(next:Row,size:number,onsite:boolean){
  field=onsite;row=next;bore=size;queued=null;
  run=start(next,now,plan,size,book.storms>0);
  if(book.storms){
   book.lead=(available(next,0)||available(next,1))&&(book.lead||book.storedMl>=restartLitres*1000);
   checkpoint(false);
   if(run.trip===now)carry(run,book);
  }
 }
 function step(tick:number,seconds:number,wet:boolean,pour?:Pour){
  now=tick+6;
  if(!run||!row)return;
  if(run.finished>=0||tick<run.trip){
   if(book.storms){
    between(book,row,bore||250,seconds,pour);
    if(run.finished>=0&&waterSlice(now,plan).wet){
     if(queued)begin(circuit(queued.name,queued.fault)!,queued.bore,true);
     else begin(row,bore||250,field);
    }else if(now===run.trip)carry(run,book);
   }
   return;
  }
  advance(run,row,tick,seconds,wet,plan,pour);
  if(run.finished>=0){
   book=settle(book,run);
   checkpoint(true);
  }
 }
 function save(){
  const original=field&&row?{...dispatch(row,bore),call:run?{...run}:null}:run?{...run}:held;
  if(!anchor||!run||!row)return original;
  const data={...(original as object),version:field?6:5,anchor:snapshot(anchor),book:{...book},queued:queued?{...queued}:null,at:now};
  return {...data,seal:seal(data,now,row,bore)};
 }
 function seal(data:object,t:number,r:Row,size:number){
  const cycle=Math.floor(t/7200);
  return sha256Text(JSON.stringify(["well/1",restartLitres,hydraulics,binding(r,size),plan(cycle),data]));
 }
 function resumeMemory(saved:unknown,seen:number){
  const m=saved as Memory&Run&{call:Run;truck:string};
  const onsite=m.version===6,s=onsite?m.call:m,a=m.anchor;
  if(!s||!a||!a.book||!m.book||m.at!==seen||!Number.isSafeInteger(seen)||seen<0||seen%6||
   !Number.isSafeInteger(a.at)||a.at<0||a.at%6||a.at>seen||seen-a.at>14400||
   !balanced(a.book)||!balanced(m.book)||!a.book.storms)return false;
  const next=circuit(s.name,s.fault),size=s.bore??0;
  if(!next||(!valid(size)&&size!==0)||s.model!==binding(next,size))return false;
  const {seal:sum,...data}=m;
  if(sum!==seal(data,seen,next,size))return false;
  if(m.queued&&(!a.closed||!valid(m.queued.bore)||!circuit(m.queued.name,m.queued.fault)))return false;
  if(!Number.isSafeInteger(s.accepted)||s.accepted%6||s.accepted<0||s.accepted>a.at)return false;
  field=onsite;row=next;bore=size;now=a.at;book={...a.book};anchor=snapshot(a);
  if(a.closed){
   if(!Number.isSafeInteger(s.finished)||s.finished%6||s.finished<0||s.finished>a.at||s.finished-s.accepted>14400||s.finished<s.accepted)return false;
   const report=start(next,s.accepted,plan,size,s.opening!==undefined);
   if(s.opening!==undefined)carry(report,{...book,storedMl:Math.round(s.opening*1000)});
   for(let t=s.accepted;t<s.finished&&report.finished<0;t+=6){
    if(t===s.pressed&&t>=report.trip)report.pressed=t;
    const w=waterSlice(t,plan);advance(report,next,t,w.seconds,w.wet,plan);
   }
   if(report.finished!==s.finished||Math.round(report.litres*1000)!==book.storedMl||Math.round(report.peak*1000)!==book.lastPeakMl)return false;
   run=report;
  }else{
   if(a.at!==s.accepted||!valid(size))return false;
   begin(next,size,onsite);
  }
  queued=m.queued?{...m.queued}:null;
  for(let t=a.at;t<=seen;t+=6){
   if(!a.closed&&s.pressed===t&&t>=run!.trip)run!.pressed=t;
   if(t===seen)break;
   const w=waterSlice(t,plan);step(t,w.seconds,w.wet);
  }
  // Canonical comparison catches a late/lost command, wrong envelope,
  // edited totals, a stale weather schedule or an unexpected transition.
  return JSON.stringify(save())===JSON.stringify(saved);
 }
 let sample:ReturnType<typeof duty>|undefined,lastKey="";
 function reading(){
  if(!run||!row)return;
  const dry=now<run.trip||run.finished>=0;
  if(dry?!book.storms:!run.bore)return;
  const litres=dry?book.storedMl/1000:run.litres;
  const n=dry?Number(book.lead):powered(row,run),key=[n,litres,bore].join("/");
  if(lastKey!==key){sample=duty(litres,n,bore||250);lastKey=key}
  const inlet=waterSlice(now,plan).wet?hydraulics.storm:hydraulics.dry;
  const out=Math.min(litres+inlet,sample!.flow),overflow=Math.max(0,litres+inlet-out-capacity);
  return {...sample!,inlet,out,net:inlet-out-overflow,overflow};
 }
 function request(crew?:Crew){
  if(queued||field&&!atPanel(crew))return false;
  if(!run||!row||run.pressed>=0||now<run.trip||run.finished>=0)return false;
  run.pressed=now;
  return available(row,2);
 }
 function restore(saved:unknown,seen:number){
  now=seen;held=saved;run=row=undefined;field=false;
  book=empty();queued=null;anchor=undefined;bore=250;
  if(saved===undefined)return;
  const v=(saved as {version?:number})?.version;
  if(v===5||v===6){
   if(resumeMemory(saved,seen)){held=undefined;return}
   now=seen;run=row=undefined;field=false;anchor=undefined;book=empty();queued=null;
   return;
  }
  // Refuse a foreign model, lost command, invalid totals or newer format.
  // Preserve the original payload alongside the still usable trip.
  const service=saved as ReturnType<typeof dispatch>&{call:Run|null};
  const onsite=service?.version===2||service?.version===4;
  const size=service?.version===2||service?.version===1?0:service?.bore;
  if(size===undefined||size!==0&&!valid(size))return;
  if(onsite){
   const next=circuit(service.name,service.fault);
   if(!next||JSON.stringify({...dispatch(next,size),call:service.call})!==JSON.stringify(saved))return;
   if(service.call===null){field=true;bore=size;row=next;held=undefined;return}
   if(service.call?.name!==next.name||service.call.fault!==next.fault)return;
  }
  const s=onsite?service.call:saved as Run;
  if(!s||s.version!==(size?3:1)||!Number.isSafeInteger(s.accepted)||s.accepted<0||s.accepted%6||s.accepted>seen)return;
  const r=circuit(s.name,s.fault);
  if(!r)return;
  const check=start(r,s.accepted,plan,size);
  if(check.model!==s.model)return;
  // One countdown plus one shower and drawdown. Never replay the whole trip.
  for(let t=s.accepted;t<=seen&&check.finished<0;t+=6){
   if(t-s.accepted>14400)return;
   if(s.pressed===t&&t>=check.trip)check.pressed=t;
   if(t===seen)break;
   const {seconds,wet}=waterSlice(t,plan);
   advance(check,r,t,seconds,wet,plan);
  }
  if(JSON.stringify(check)!==JSON.stringify(s))return;
  row=r;run=check;held=undefined;field=onsite;bore=size;
  // A finished old save has no observations between finish and save.
  // Begin accounting at the saved clock, without inventing missed inflow.
  if(check.finished>=0){
   book=settle(empty(),check);checkpoint(true);
   if(waterSlice(seen,plan).wet)begin(r,size||250,onsite);
  }
 }
 const surface=spillLedger();
 function spilled(){
  return book.spillMl+(run&&run.finished<0?Math.round(run.spill*1000):0);
 }
 // Replay of the control log never emits a second copy of the spill.
 function reopen(payload:unknown,seen:number,imported?:readonly number[]){
  surface.reset();
  const attached=payload&&typeof payload==="object"&&Object.hasOwn(payload,"surface");
  const {surface:state,...call}=attached?payload as {surface:unknown}:{surface:undefined};
  restore(attached?call:payload,seen);
  const valid=held===undefined&&surface.restore(state,seen,spilled());
  const sent=surface.flow?.report().creek??[0,0];
  if(!valid||imported&&sent.some((v,i)=>v!==imported[i])){
   surface.reset();run=row=undefined;anchor=undefined;book=empty();field=false;queued=null;held=payload;
  }
 }
 return {
  get field(){return field||!!queued},
  get water(){
   if(!run)return;
   const live=run.finished<0&&now>=run.trip;
   const b=live?settle(book,run):book;
   return {storms:b.storms,litres:b.storedMl/1000,pumped:b.pumpedMl/1000,inlet:b.inletMl/1000,
    spill:b.spillMl/1000,lead:!live&&b.lead,opening:run.opening??0,previousPeak:book.lastPeakMl/1000};
  },
  send(name:string,fault:string,c:Crew,size=250){
   if(!valid(size))return false;
   const next=circuit(name,fault);
   if(queued||!next||held!==undefined||run&&run.finished<0||field&&!run||
    !c.driving||c.foot||!c.stopped||!c.flatbed||c.truck!=="Amber")return false;
   if(run)queued={name,fault,bore:size};
   else{field=true;bore=size;row=next}
   return true;
  },
  cancel(){
   if(queued){queued=null;return true}
   if(!field||run)return false;
   field=false;row=undefined;return true;
  },
  attend(c:Crew){
   if(!atPanel(c))return false;
   if(queued){begin(circuit(queued.name,queued.fault)!,queued.bore,true);return true}
   if(!field||!row||run)return false;
   begin(row,bore||250,true);return true;
  },
  arm(name:string,fault:string,size=250){
   if(!valid(size))return false;
   const next=circuit(name,fault);
   if(queued||held!==undefined||!next||run&&run.finished<0||field&&!run)return false;
   begin(next,size,false);return true;
  },
  request,
  surface,reading,restore:reopen,
  step(tick:number,seconds:number,wet:boolean,pour:Pour=surface.pour){step(tick,seconds,wet,pour)},
  save(){
   const state=surface.save(now,spilled()),call=save();
   return state?{...(call as object),surface:state}:call;
  },
  get now(){return now},get blocked(){return held!==undefined},
  get run():Readonly<Run>|undefined{return queued?undefined:run},
  get row(){return queued?circuit(queued.name,queued.fault):row},
  get raining(){return waterSlice(now,plan).wet},
  get running(){return !!(row&&run&&run.pressed>=0&&available(row,2)&&run.finished<0)},
  mark:()=>queued?"dispatch/"+queued.name+"/"+queued.fault+"/"+Math.floor(now/300):
   field&&!run?"dispatch/"+row!.name+"/"+row!.fault:run?[run.accepted,now>=run.trip,run.pressed,run.finished,book.lead,Math.floor(now/300)].join("."):""
 };
}
export type Well=ReturnType<typeof wetWell>;
