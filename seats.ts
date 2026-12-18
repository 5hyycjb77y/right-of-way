import {machine,walker} from "./garage";
import {chair} from "./chair";
import {roster} from "./spine/bots";
import type {CrewState} from "./spine/contract";

export function seatDef(type:string,map="crossdock"){
 if(type==="chair"&&map==="works")return chair;
 return type==="walker"?walker:machine(type);
}
export function selectSeat(crews:CrewState[],team:number,type:string,map="crossdock"){
 const c=crews[type==="walker"||type==="chair"?team*4+3:team?5:0];
 c.def=seatDef(type,map);
 c.mast=c.def.mast?.loweredTop??0;
 c.human=true;
 return c.id;
}
export function startingGrid(types:string[],map="crossdock"){
 const crews=roster();
 const ids=types.map((type,i)=>selectSeat(crews,i,type,map));
 return {crews,ids};
}
