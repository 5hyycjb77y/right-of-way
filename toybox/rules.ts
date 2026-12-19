import {isBotPace,type BotPace} from "../bot-pace";

// Versioned toybox pack rules. Omitted means no new toys and every legacy pin holds.
export type ToyboxRule="toybox-1"|"toybox-2";
export function isToyboxRule(value:unknown):value is ToyboxRule{
 return value==="toybox-1"||value==="toybox-2";
}
// The menu remembers one preference. A pack belongs to a particular game.
export function toysEnabled(param:string|null,saved?:boolean){
 if(param==="off"||param==="0")return false;
 if(param==="on"||param==="1"||isToyboxRule(param))return true;
 return saved!==false;
}
export function toyRule(rollingOrDock:boolean,enabled:boolean):ToyboxRule|undefined{
 return enabled?(rollingOrDock?"toybox-2":"toybox-1"):undefined;
}
export interface ToyActionPrompt{
 readonly actionId:string;
 readonly label:string; // One uppercase word for the single A button.
 readonly code:string;  // Stock key code; room-valid.
}
export interface ToySpec{
 readonly id:string;
 readonly name:string;
 readonly actionId:string;
 readonly label:string;
 readonly decisionSec:number;
 readonly placement:string;
 readonly why:string;
}
export const toyboxGpVersion="row-gp/4" as const;
export const toyboxRollingVersion="row-rolling/3" as const;
export interface ToyboxGpPlan{
 readonly version:typeof toyboxGpVersion;
 readonly seed:number;
 readonly seats:readonly number[];
 readonly limit:number;
 readonly rules:{readonly items:"last-gate";readonly toys:ToyboxRule;readonly bots?:BotPace};
}
export interface ToyboxRollingPlan{
 readonly version:typeof toyboxRollingVersion;
 readonly seed:number;
 readonly seats:readonly number[];
 readonly limit:number;
 readonly rules:{readonly toys:ToyboxRule;readonly bots?:BotPace};
}
export function toyboxGpPlan(base:{seed:number;seats:number[];limit:number},toys:ToyboxRule,bots?:BotPace):ToyboxGpPlan{
 if(!isToyboxRule(toys))throw Error("Incompatible toys rule");
 if(bots!==undefined&&!isBotPace(bots))throw Error("Incompatible bot pace");
 return {...base,version:toyboxGpVersion,rules:bots===undefined?{items:"last-gate",toys}:{items:"last-gate",toys,bots}};
}
export function toyboxRollingPlan(base:{seed:number;seats:number[];limit:number},toys:ToyboxRule,bots?:BotPace):ToyboxRollingPlan{
 if(!isToyboxRule(toys))throw Error("Incompatible toys rule");
 if(bots!==undefined&&!isBotPace(bots))throw Error("Incompatible bot pace");
 return {...base,version:toyboxRollingVersion,rules:bots===undefined?{toys}:{toys,bots}};
}
export function validateToyboxGpPlan(plan:unknown):asserts plan is ToyboxGpPlan{
 const p=plan as Partial<ToyboxGpPlan>|null|undefined;
 if(!p||p.version!==toyboxGpVersion)throw Error("Incompatible toybox GP plan version");
 if(!Number.isSafeInteger(p.seed)||!Array.isArray(p.seats)||!p.seats.length||
   p.seats.some(i=>!Number.isInteger(i)||i<0||i>=8)||new Set(p.seats).size!==p.seats.length)
  throw Error("Incompatible toybox GP seats or seed");
 const r=p.rules as Record<string,unknown>|undefined;
 if(!r||r.items!=="last-gate"||!isToyboxRule(r.toys))throw Error("Incompatible toybox GP rules");
 const keys=Object.keys(r);
 const allowed=r.bots===undefined?2:3;
 if(keys.length!==allowed||(r.bots!==undefined&&!isBotPace(r.bots)))
  throw Error("Incompatible toybox GP rules");
}
export function validateToyboxRollingPlan(plan:unknown):asserts plan is ToyboxRollingPlan{
 const p=plan as Partial<ToyboxRollingPlan>|null|undefined;
 if(!p||p.version!==toyboxRollingVersion)throw Error("Incompatible toybox Rolling plan version");
 if(!Number.isSafeInteger(p.seed)||!Array.isArray(p.seats)||!p.seats.length||
   p.seats.some(i=>!Number.isInteger(i)||i<0||i>=8)||new Set(p.seats).size!==p.seats.length)
  throw Error("Incompatible toybox Rolling seats or seed");
 const r=p.rules as Record<string,unknown>|undefined;
 if(!r||!isToyboxRule(r.toys))throw Error("Incompatible toybox Rolling rules");
 const keys=Object.keys(r);
 const allowed=r.bots===undefined?1:2;
 if(keys.length!==allowed||(r.bots!==undefined&&!isBotPace(r.bots)))
  throw Error("Incompatible toybox Rolling rules");
}
