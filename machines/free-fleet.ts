import {responseName,responseTypes,type ResponseType} from "./spec";
import type {Kind} from "./yard/motion";

export type FreeRig=ResponseType|Kind;
const yardNames:Record<Kind,string>={
 flatbed:"Yard flatbed",tender:"Crash tender",broom:"Runway broom",reach:"Reach stacker",
 telehandler:"Telehandler",mixer:"Transit mixer"
};
export const freeNames:Record<FreeRig,string>={...responseName,...yardNames};
export const freeChoices=[...responseTypes,...Object.keys(yardNames) as Kind[]]
 .map(type=>({type,name:freeNames[type]}));
export function isResponseRig(t:unknown):t is ResponseType{
 return responseTypes.some(known=>known===t);
}
export function isYardRig(t:unknown):t is Kind{
 return typeof t==="string"&&Object.hasOwn(yardNames,t);
}
export function isFreeRig(t:unknown):t is FreeRig{
 return isResponseRig(t)||isYardRig(t);
}
