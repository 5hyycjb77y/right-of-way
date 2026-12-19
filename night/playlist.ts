import type {Play} from "../highlights/tape";

export const titles={
 dash:"Dock Dash",sprint:"30 s Sprint",prix:"Grand Prix",rolling:"Last Crew Rolling",
 demo:"Demolition Day · Rivals",coop:"Demolition Day · Co-op"
} as const;
export type Format=keyof typeof titles;
export const formats=Object.keys(titles) as Format[];
export const kinds={quick:"Quick night",full:"Full night",surprise:"Surprise me",custom:"Custom"};
export type Kind=keyof typeof kinds;
export type Choice={action:Kind|"off"|"skip"|"repeat",formats?:Format[]};
export type Standing={id:number,seat:number,points:number,away:boolean};
export type Lineup={kind:Kind,formats:Format[],seed:number,index:number,revision:number,rounds:number[],best?:{round:number,play:Play}};
export type Board=Lineup & {standings:Standing[],completed:number[]};
export const complete=(n:Lineup)=>n.index===n.formats.length;
export const upcoming=(n:Lineup)=>n.formats[n.index]??n.formats[0];
export const editable=(n:Lineup)=>!n.rounds.length||complete(n);

export function lineup(kind:Kind,seed:number,custom?:Format[]):Format[]|undefined{
 switch(kind){
  case "quick":return ["dash","prix","demo"];
  case "full":return ["dash","prix","coop","rolling","demo"];
  case "custom":
   if(Array.isArray(custom)&&custom.length>=1&&custom.length<=6&&custom.every(f=>formats.includes(f)))return custom.slice();
   return;
  case "surprise":{
   // A local shuffle. This never consumes a race's random stream.
   const pool=formats.slice();
   for(let i=pool.length-1;i>0;i--){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const j=Math.floor((i+1)*seed/4294967296);
    [pool[i],pool[j]]=[pool[j],pool[i]];
   }
   return pool.slice(0,5);
  }
 }
}
