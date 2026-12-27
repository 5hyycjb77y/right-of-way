// One stockpile strip inside the North hollow water grid. Local metres.
// A tipped cone uses the same loose volume and 1:2 slope as the existing piles.
import type {Bowl,Truck} from "./bowl";
import {tile} from "./crawler";
import {supported} from "../overnight/civil/site-ground";
import {dome} from "./dome";
import type {Site} from "../machines/free";
export type Heap={x:number;y:number;litres:number;side?:boolean;pad?:true};
export const radius=(litres:number,swell:number)=>Math.cbrt(litres*swell/1000*6/Math.PI);
export const strip=(x:number,y:number)=>x>=-155&&x<=-110&&y>=12&&y<=22;
export function pad(j:Bowl,t:Truck){
 if(!j.tooth||!j.bed||j.excavating)return;
 const x=t.x-4.25*Math.cos(t.h),y=t.y-4.25*Math.sin(t.h);
 if(!strip(x,y))return;
 const r=radius(j.bed,j.swell),m=j.crawler!,l=j.tooth.loader;
 if(Math.hypot(x-m.x,y-m.y)<r+2.8||Math.hypot(x-l.x,y-l.y)<r+3.4)return;
 if(j.piles.some(p=>Math.hypot(x-p.x,y-p.y)<r+radius(p.litres,j.swell)+.15))return;
 for(let a=Math.floor(x-r);a<=x+r;a++)for(let b=Math.floor(y-r);b<=y+r;b++){
  if(!supported(tile(a,b))||j.layers[tile(a,b)])return;
 }
 return {x,y,r};
}
// Distribute the loose volume across 1 m water cells. Every micrometre
// of mean fill over one cell corresponds to exactly one millilitre.
export function fillCells(piles:Heap[],swell:number,index:(x:number,y:number)=>number){
 const out=new Map<number,number>();
 for(const p of piles)if(p.pad){
  if(!strip(p.x,p.y)||p.side||p.litres>3000)throw Error("Invalid local tip");
  const r=radius(p.litres,swell),weights=new Map<number,number>();
  let sum=0;
  for(let x=Math.floor(p.x-r);x<=p.x+r;x++)for(let y=Math.floor(p.y-r);y<=p.y+r;y++){
   let weight=0;
   for(let a=.0625;a<1;a+=.125)for(let b=.0625;b<1;b+=.125)
    weight+=Math.max(0,r-Math.hypot(x+a-p.x,y+b-p.y));
   if(weight){weights.set(index(x,y),weight);sum+=weight}
  }
  if(!sum){weights.set(index(p.x,p.y),1);sum=1}
  let done=0,partial=0;
  for(const [i,w] of weights){
   partial+=w;
   const total=Math.round(1000*p.litres*swell*partial/sum);
   out.set(i,(out.get(i)??0)+total-done);done=total;
  }
 }
 return out;
}
// Rebuild the truck stops only on a placement, loader scoop or restore.
export function mountFill(j:Bowl,world:Site){
 const entries=new Set<Site["obstacles"][number]>();
 const sync=()=>{
  for(const o of entries){const i=world.obstacles.indexOf(o);if(i>=0)world.obstacles.splice(i,1)}
  entries.clear();
  for(const p of j.piles)if(p.pad){
   const r=radius(p.litres,j.swell);
   const o={kind:"post" as const,id:"Hollow fill "+entries.size,at:[(p.x+dome.x)*1000,(p.y+dome.y)*1000] as const,
    z:[-1000,Math.ceil(500*r)] as const,radius:Math.ceil(1000*r)};
   entries.add(o);world.obstacles.push(o);
  }
 };
 j.tooth!.onFill=sync;sync();
}
