import {MACHINE_SPECS,toVehicle,type MachineConfig} from "../machines/spec";
import {machine} from "../garage";
import {judge,type Survey,type Proof} from "./course";
import {digest} from "../spine/history";

export const tools:Record<string,string[]>={flatbed:["beacon","rack","guard"],broom:["brush"],tender:[],reach:["spreader"],telehandler:["boom","bucket"]};
export const duration=84;
export const initial=(type:string):MachineConfig=>type==="telehandler"?{boom:"high"}:type==="reach"?{mast:"lowered"}:{};
export function toggle(type:string,parts:MachineConfig,index:number){
 const id=tools[type][index],slot=MACHINE_SPECS[type].attachments.find(s=>s.id===id)!;
 const [a,b]=slot.choices;
 return {...parts,[id]:(parts[id]??a.id)===a.id?b.id:a.id};
}
export function rig(type:string,parts:MachineConfig){
 return {...machine(type),...toVehicle(MACHINE_SPECS[type],parts)};
}
export function inspect(f:Survey,type:string,parts:MachineConfig,from=0){
 const d=rig(type,parts);
 const table=f.gates.map((g,i)=>i<from?[]:g.routes.map(r=>judge(r,d,f.obstacles)));
 return {table,id:digest({type,parts,from,table})};
}
export function panel(f:Survey,table:Proof[][]){
 return [table[f.fork][0],table[f.fork][1],...f.cuts.map(g=>table[g][0])];
}
export const verdict=(p:Proof)=>p.state==="clear"?"Clear":p.state==="blocked"?"Blocked":"Hold";
export const routeNames=(f:Survey)=>["Bridge","Causeway",...(f.bell?["Low Bay","Hatch","Rail"]:["Low Bay","Needle","Rack"])];
export function variants(f:Survey,type:string){
 let all=[initial(type)];
 tools[type].forEach((_,i)=>all.push(...all.map(p=>toggle(type,p,i))));
 return all.map(parts=>({parts,...inspect(f,type,parts)}));
}
const caches=new WeakMap<Survey,ReturnType<typeof inventory>>();
function inventory(f:Survey){
 return Object.fromEntries(Object.keys(tools).map(type=>{
  const rows=variants(f,type),stamps=rows.map(row=>panel(f,row.table).map(verdict).join("/"));
  return [type,{base:rows[0],changes:new Set(stamps).size>1,rows}];
 }));
}
export function paddock(f:Survey){
 if(!caches.has(f))caches.set(f,inventory(f));
 return caches.get(f)!;
}
export type Shop=ReturnType<typeof paddock>;
