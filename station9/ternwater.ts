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
function start(row:Row,accepted:number,plan:Plan,bore:number){
 const cycle=Math.floor(accepted/7200);
 const {start,duration}=plan(cycle);
 const on=cycle*7200+start,off=on+duration;
 // Join the rain if there is still time to respond. Otherwise dispatch on
 // the next shower. A visit never rolls the rest of Free Drive forward.
 const trip=accepted<=off-600?Math.max(accepted,on):(cycle+1)*7200+plan(cycle+1).start;
 return {version:bore?3:1,...(bore?{bore}:{}),model:binding(row,bore),name:row.name,fault:row.fault,accepted,trip,
  pressed:-1,inlet:0,pumped:0,litres:0,peak:0,spill:0,finished:-1};
}
type Run=ReturnType<typeof start>;
function powered(row:Row,run:Run){
 return Number(available(row,0))+Number(available(row,1))+Number(run.pressed>=0&&available(row,2));
}
function balance(run:Run){
 if(run.inlet*1000!==Math.round(run.pumped*1000)+Math.round(run.spill*1000)+Math.round(run.litres*1000))throw Error("Wet well out of balance");
}
function advance(run:Run,row:Row,tick:number,seconds:number,wet:boolean,plan:Plan){
 if(tick<run.trip||run.finished>=0)return;
 const count=powered(row,run);
 if(run.version===1){
  const q=seconds*(wet?100:20),pumped=Math.min(run.litres+q,60*count*seconds);
  run.inlet+=q;run.pumped+=pumped;run.litres+=q-pumped;
  run.spill+=Math.max(0,run.litres-capacity);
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
   balance(run);
  }
 }
 balance(run);
 // The exercise ends after drawdown. With no supply leave the water
 // accounted for in a terminal report, never discharge to the creek.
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
export function wetWell(plan:Plan){
 let run:Run|undefined,row:Row|undefined,held:unknown,now=0;
 let field=false,bore=250;
 let sample:ReturnType<typeof duty>|undefined,lastKey="";
 function reading(){
  if(!run||!row||!run.bore||now<run.trip||run.finished>=0)return;
  const n=powered(row,run),key=[n,run.litres,run.bore].join("/");
  if(lastKey!==key){sample=duty(run.litres,n,run.bore);lastKey=key}
  const inlet=waterSlice(now,plan).wet?hydraulics.storm:hydraulics.dry;
  const out=Math.min(run.litres+inlet,sample!.flow);
  return {...sample!,inlet,out,net:inlet-out};
 }
 function request(crew?:Crew){
  if(field&&!atPanel(crew))return false;
  if(!run||!row||run.pressed>=0||now<run.trip||run.finished>=0)return false;
  run.pressed=now;
  return available(row,2);
 }
 function restore(saved:unknown,seen:number){
  now=seen;held=saved;run=row=undefined;field=false;
  if(saved===undefined)return;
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
 }
 return {
  get field(){return field},
  send(name:string,fault:string,c:Crew,size=250){
   if(!valid(size))return false;
   const next=circuit(name,fault);
   if(!next||held!==undefined||run&&run.finished<0||field&&!run||
    !c.driving||c.foot||!c.stopped||!c.flatbed||c.truck!=="Amber")return false;
   field=true;bore=size;row=next;run=undefined;return true;
  },
  cancel(){
   if(!field||run)return false;
   field=false;row=undefined;return true;
  },
  attend(c:Crew){
   if(!field||!row||run||!atPanel(c))return false;
   bore=bore||250;run=start(row,now,plan,bore);return true;
  },
  arm(name:string,fault:string,size=250){
   if(!valid(size))return false;
   const next=circuit(name,fault);
   if(held!==undefined||!next||run&&run.finished<0||field&&!run)return false;
   field=false;bore=size;run=start(next,now,plan,bore);row=next;return true;
  },
  request,restore,
  step(tick:number,seconds:number,wet:boolean){
   if(run&&row)advance(run,row,tick,seconds,wet,plan);
   now=tick+6;
  },
  reading,
  get now(){return now},get blocked(){return held!==undefined},
  get run():Readonly<Run>|undefined{return run},
  get row(){return row},
  get raining(){return waterSlice(now,plan).wet},
  get running(){return !!(row&&run&&run.pressed>=0&&available(row,2)&&run.finished<0)},
  save:()=>field&&row?{...dispatch(row,bore),call:run?{...run}:null}:run?{...run}:held,
  mark:()=>field&&!run?"dispatch/"+row!.name+"/"+row!.fault:run?[run.accepted,now>=run.trip,run.pressed,run.finished,run.finished<0?Math.floor(now/300):0].join("."):""
 };
}
export type Well=ReturnType<typeof wetWell>;
