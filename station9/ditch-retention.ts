// SPDX-License-Identifier: Apache-2.0
import {pocketBank} from "./pocket-bank";
import table from "./ditch-capacity.json";
import {sha256Text} from "./flood-engine/hash.mjs";
import {X} from "./creek-grade";
import {approaches,type Ditch} from "./ditch-grade";

const code=(d:Ditch)=>d.id+"-"+d.endOffset;
export const capacityOf=(d:Ditch)=>table[code(d) as keyof typeof table];
export function retention(jobs:boolean){
 const banks=approaches(jobs).map(d=>({
  id:d.id,reach:d.north===18?3:4,side:(d.north===18?"N":"S")+(d.east<X?"W":"E"),
  ...pocketBank(capacityOf(d).rows)
 }));
 const model=sha256Text(JSON.stringify(approaches(jobs).map(capacityOf)));
 let pump=-1,pumped=0;
 const total=()=>banks.reduce((a,b)=>a+b.total(),0);
 function route(i:number,runoff:number,area:number){
  let captured=0,lifted=0;
  // Effective local contributing area is the measured spill footprint
  // rounded up to m². Sub-microlitre remainders stay in mobile runoff.
  for(const b of banks)if(b.reach===i){
   if(runoff)captured+=b.admit(Math.floor(runoff/area));
   if(b===banks[pump]){
    lifted=b.lift(50000);pumped+=lifted;
    if(!b.total())pump=-1;
   }
  }
  if(captured>runoff)throw Error("Pocket allocation exceeds runoff");
  return {captured,lifted};
 }
 const save=()=>({model,held:banks.map(b=>b.save()),pump,pumped});
 type State=ReturnType<typeof save>;
 function valid(a:State){
  return a?.model===model&&Array.isArray(a.held)&&a.held.length===banks.length&&banks.every((b,i)=>b.valid(a.held[i]))&&
   Number.isSafeInteger(a.pumped)&&a.pumped>=0&&Number.isInteger(a.pump)&&a.pump>=-1&&a.pump<banks.length&&
   (a.pump===-1||a.held[a.pump].some(v=>v>0));
 }
 function restore(a:State){
  if(!valid(a))throw Error("Ditch survey changed");
  banks.forEach((b,i)=>b.restore(a.held[i]));pump=a.pump;pumped=a.pumped;
 }
 function select(i:number){
  if(i===-1||banks[i]?.total()>0)pump=i;
 }
 return {banks,model,total,route,select,save,valid,restore,get pump(){return pump},get pumped(){return pumped}};
}
export type Retention=ReturnType<typeof retention>;
