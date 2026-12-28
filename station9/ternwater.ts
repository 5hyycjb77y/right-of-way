import power from "./ternwater-power.json";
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
export const capacity=60000;
type Row=typeof power.rows[number];
const available=(row:Row,i:number)=>!!row.routes[i]&&row.status[i]==="connected";
const binding=(row:Row)=>sha256Text(JSON.stringify([power.source,power.motors,row]));
function start(row:Row,accepted:number,plan:Plan){
 const cycle=Math.floor(accepted/7200);
 const {start,duration}=plan(cycle);
 const on=cycle*7200+start,off=on+duration;
 // Join the rain if there is still time to respond. Otherwise dispatch on
 // the next shower. A visit never rolls the rest of Free Drive forward.
 const trip=accepted<=off-600?Math.max(accepted,on):(cycle+1)*7200+plan(cycle+1).start;
 return {version:1,model:binding(row),name:row.name,fault:row.fault,accepted,trip,
  pressed:-1,inlet:0,pumped:0,litres:0,peak:0,spill:0,finished:-1};
}
type Run=ReturnType<typeof start>;
function advance(run:Run,row:Row,tick:number,seconds:number,wet:boolean,plan:Plan){
 if(tick<run.trip||run.finished>=0)return;
 // Game rates in L/s. Mutiny decides supply, the operator commands S.
 // Constant inflow and capacity make the batch equivalent to unit steps.
 const count=Number(available(row,0))+Number(available(row,1))+Number(run.pressed>=0&&available(row,2));
 const q=seconds*(wet?100:20),pumped=Math.min(run.litres+q,60*count*seconds);
 run.inlet+=q;run.pumped+=pumped;run.litres+=q-pumped;
 run.spill+=Math.max(0,run.litres-capacity);
 run.litres=Math.min(run.litres,capacity);run.peak=Math.max(run.peak,run.litres);
 if(run.inlet!==run.pumped+run.spill+run.litres)throw Error("Wet well out of balance");
 // The exercise ends after drawdown. With no supply leave the water
 // accounted for in a terminal report, never discharge to the creek.
 if((!wet&&!run.litres)||(!count&&wet&&!waterSlice(tick+6,plan).wet))run.finished=tick+6;
}
export function wetWell(plan:Plan){
 let run:Run|undefined,row:Row|undefined,held:unknown,now=0;
 function request(){
  if(!run||!row||run.pressed>=0||now<run.trip||run.finished>=0)return false;
  run.pressed=now;
  return available(row,2);
 }
 function restore(saved:unknown,seen:number){
  now=seen;held=saved;run=row=undefined;
  if(saved===undefined)return;
  // Refuse a foreign model, lost command, invalid totals or newer format.
  // Preserve the original payload alongside the still usable trip.
  const s=saved as Run;
  if(!s||s.version!==1||!Number.isSafeInteger(s.accepted)||s.accepted<0||s.accepted%6||s.accepted>seen)return;
  const r=circuit(s.name,s.fault);
  if(!r)return;
  const check=start(r,s.accepted,plan);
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
  row=r;run=check;held=undefined;
 }
 return {
  arm(name:string,fault:string){
   const next=circuit(name,fault);
   if(held!==undefined||!next||run&&run.finished<0)return false;
   run=start(next,now,plan);row=next;return true;
  },
  request,restore,
  step(tick:number,seconds:number,wet:boolean){
   if(run&&row)advance(run,row,tick,seconds,wet,plan);
   now=tick+6;
  },
  get now(){return now},get blocked(){return held!==undefined},
  get run():Readonly<Run>|undefined{return run},
  get row(){return row},
  get raining(){return waterSlice(now,plan).wet},
  get running(){return !!(row&&run&&run.pressed>=0&&available(row,2)&&run.finished<0)},
  save:()=>run?{...run}:held,
  mark:()=>run?[run.accepted,now>=run.trip,run.pressed,run.finished,run.finished<0?Math.floor(now/300):0].join("."):""
 };
}
export type Well=ReturnType<typeof wetWell>;
