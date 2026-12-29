// SPDX-License-Identifier: Apache-2.0
// One roof, one ordered pipe, one Civil depression. The common trip snapshot
// is the commit boundary. Time is model seconds and every stored volume is µL.
import {fascia} from "./plant";
import {evaluateOutletDischarge} from "./roof-hydraulics";
import {sha256Text} from "./flood-engine/hash.mjs";
import type {Retention} from "./ditch-retention";

const deck=fascia(5);
const areaMM2=Math.round(deck.width*1000)*Math.round(deck.depth*1000);
const scupper={id:"OC-SW",kind:"overflow_scupper",widthMm:300,invertAboveLowPointMm:2} as const;
const delay=12,crest=areaMM2*2,rim=areaMM2*6; // mm² × mm = µL
export const roofSite={
 east:-87,north:18.25,bed:-.0974,sourceE:deck.x-4,sourceN:deck.n-deck.depth/2,sourceZ:deck.top,
 deck,areaMM2,scupper,delay,reach:3,ditch:"swale-18-E",low:1263,capacity:2405070
} as const;
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const sum=(a:number[])=>a.reduce((v,x)=>v+x,0);
function empty(model:string,start:number){
 return {model,start,second:start,rain:0,areaCarry:0,held:0,flowCarry:0,scupper:0,edge:0,
  flight:Array<number>(delay).fill(0),pending:0,received:0,captured:0,through:0,delivered:0,awaiting:""};
}
type State=ReturnType<typeof empty>;
export function roofDrain(pools:Retention,seed=5308){
 const bank=pools.banks.find(b=>b.id===roofSite.ditch),pocket=bank?.cells.find(c=>c.low===roofSite.low);
 if(!bank||bank.reach!==roofSite.reach||!pocket||pocket.capacity!==roofSite.capacity)throw Error("North Road receiver changed");
 const cell=pocket;
 const model=sha256Text(JSON.stringify(["OC-1",seed,roofSite,pools.model]));
 let a=empty(model,0);
 const packet=(s:State,id:number,ul:number)=>JSON.stringify([model,s.start,id,ul]);
 // The source retains the last sent bytes until the next step. The receiver
 // keeps a high-water mark and exact last credit. An old, changed, rerouted
 // or out-of-order record cannot reach the pocket. No fuzzy equality.
 function receive(bytes:string){
  if(a.through>0&&bytes===packet(a,a.through,a.delivered))return {status:"duplicate",spill:0};
  const id=a.second-a.start-delay,due=a.flight[0];
  if(id!==a.through+1||bytes!==packet(a,id,due))return {status:"refused",spill:0};
  const kept=Math.min(due,cell.capacity-cell.held);
  cell.held+=kept;a.captured+=kept;
  a.received+=due;a.through=id;a.delivered=due;
  return {status:"accepted",spill:due-kept};
 }
 function valid(v:State,second:number){
  if(!v||v.model!==model||v.second!==second||!whole(v.start)||v.start>second||
   ![v.second,v.rain,v.areaCarry,v.held,v.scupper,v.edge,v.pending,v.received,v.captured,v.through,v.delivered].every(whole)||
   v.areaCarry>=1e6||!Number.isFinite(v.flowCarry)||v.flowCarry<0||v.flowCarry>=1||v.held>rim||
   !Array.isArray(v.flight)||v.flight.length!==delay||!v.flight.every(whole)||sum(v.flight)!==v.pending||
   v.through!==Math.max(0,second-v.start-delay)||v.captured>v.received||v.delivered>v.received||
   v.received+v.pending!==v.scupper+v.edge||v.held+v.pending+v.received!==v.rain)return false;
  if(v.flight.slice(0,Math.max(0,delay-(second-v.start))).some(Boolean))return false;
  return v.through?v.awaiting===packet(v,v.through,v.delivered):v.awaiting===""&&!v.received;
 }
 function restore(raw:State|undefined,second:number){
  if(raw===undefined){a=empty(model,second);return}
  if(!valid(raw,second))throw Error("Roof receipt mismatch");
  a={...raw,flight:raw.flight.slice()};
  // Simulate the lost acknowledgement on a receiver restart. Retry the
  // original bytes only. No hydrology is recomputed to rebuild the event.
  if(a.awaiting&&receive(a.awaiting).status!=="duplicate")throw Error("Roof retry mismatch");
 }
 function step(gauge:number){
  if(!whole(gauge)||gauge>1e6)throw Error("Invalid roof forcing");
  const raw=gauge*areaMM2+a.areaCarry;
  const masked=Math.floor(raw/1e6);
  a.areaCarry=raw%1e6;a.rain+=masked;
  // The footprint is debited from the original rain before ground soak.
  // Split odd units once. Carry sub-µL discharge, never a negative store.
  let release=0;
  for(const part of [Math.floor(masked/2),Math.ceil(masked/2)]){
   a.held+=part;
   const available=Math.max(0,a.held-crest);
   const rate=evaluateOutletDischarge(scupper,available/(areaMM2*1000)).flowM3PerS;
   const demand=rate*5e8+a.flowCarry;
   const moved=Math.min(available,Math.floor(demand));a.flowCarry=demand-Math.floor(demand);
   a.held-=moved;a.scupper+=moved;
   // The emergency lip and the scupper share a collector in this game.
   const over=Math.max(0,a.held-rim);a.held-=over;a.edge+=over;
   release+=moved+over;
  }
  // Closed lateral, fixed travel time. Never infer capacity or slope from
  // the roadway. Bootstrapping zeros are not historical transfers.
  const due=a.flight[0];
  a.second++;const id=a.second-a.start-delay;
  let spill=0;
  if(id>0){
   a.awaiting=packet(a,id,due);
   const credit=receive(a.awaiting);
   if(credit.status!=="accepted")throw Error("Roof delivery order");
   spill=credit.spill;
  }
  a.flight.shift();a.flight.push(release);a.pending+=release-due;
  if(!Number.isSafeInteger(a.rain)||a.held+a.pending+a.received!==a.rain||a.received+a.pending!==a.scupper+a.edge)throw Error("Roof imbalance");
  return {masked,spill};
 }
 const save=()=>({...a,flight:a.flight.slice()});
 return {step,receive,valid,restore,save,
  get stock(){return a.held+a.pending},get delivered(){return a.delivered},get pending(){return a.pending}};
}
