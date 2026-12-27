import {section} from "./section-fit";
import {refineScenery} from "../spatial";
// Dot's placement list. World metres, not model-local coordinates. Include only
// wood or a slowing bush. A crown, a blade of grass or a painted card is soft.
export type TreeSolid={id:string;kind:"trunk"|"bush";x:number;y:number;bottom:number;top:number;radius:number;shape?:ReturnType<typeof section>};
import map from "./woodland.json";
import {roll} from "./hill-road";
import {isTouchViewport} from "../web/viewport";
import {plantEnabled,paved} from "./plant";
export const lightWoods=typeof location!=="undefined"&&(isTouchViewport()||new URLSearchParams(location.search).get("tier")==="low");
export const species=map.catalog;
export type Plant={id:string;model:number;art:string;x:number;y:number;bottom:number;yaw:number};
export function plants(low=lightWoods):Plant[]{
 const out:Plant[]=[];
 const yard=plantEnabled();
 map.rows.forEach(([model,x,y,z,a],i)=>{
  // Reduce density before building any of the three consumers. Retained
  // plants keep their positions, authored envelopes and stable index.
  if(low&&i%3===1)return;
  if(yard&&species[model].kind!=="trunk"&&paved(x/1000,y/1000))return;
  out.push({id:"dot-"+i,model,art:species[model].art,x:x/1000,y:y/1000,bottom:z/1000+roll(x/1000,y/1000),yaw:a/10000});
 });
 return out;
}
export const planting=plants();
const solids=(list:readonly Plant[]):TreeSolid[]=>list.flatMap(({id,x,y,bottom,model,yaw}):TreeSolid[]=>{
 const {kind,height,radius}=species[model];
 if(kind!=="trunk"&&kind!=="bush")return [];
 const shape=section(species[model].art,x,y,bottom-.018,yaw);
 return [{id,kind,x,y,bottom,top:bottom+height,radius,...shape?{shape}:{}}];
});

export function vegetation(list:readonly TreeSolid[]){
 const buckets=new Map<number,TreeSolid[]>(),key=(x:number,y:number)=>Math.floor(x/8)*4096+Math.floor(y/8);
 const trucks=[];
 for(const t of list){
  if(![t.x,t.y,t.bottom,t.top,t.radius].every(Number.isFinite)||t.radius<=0||t.top<=t.bottom)throw Error("Invalid tree "+t.id);
  const r=t.radius+2.4;
  for(let i=Math.floor((t.x-r)/8);i<=Math.floor((t.x+r)/8);i++)
   for(let j=Math.floor((t.y-r)/8);j<=Math.floor((t.y+r)/8);j++){
    const k=i*4096+j;let b=buckets.get(k);if(!b)buckets.set(k,b=[]);b.push(t);
   }
  if(t.kind==="trunk"){
   const span=(x:number):[number,number]=>[Math.floor((x-t.radius)*1000),Math.ceil((x+t.radius)*1000)];
   const truck={kind:"box" as const,id:"Tree "+t.id,x:span(t.x),y:span(t.y),z:[Math.floor(t.bottom*1000),Math.ceil(t.top*1000)] as [number,number]};
   if(t.shape){
    const parts=t.shape.trucks(truck.id);
    refineScenery(truck,()=>parts);
   }
   trucks.push(truck);
  }
 }
 function touches(kind:TreeSolid["kind"],x:number,y:number,z:number,top:number,r:number){
  const b=buckets.get(key(x,y));if(!b)return false;
  for(const t of b)if(kind===t.kind&&(t.shape?t.shape.touches(x,y,z,top,r):z<t.top&&top>t.bottom&&(x-t.x)**2+(y-t.y)**2<(r+t.radius)**2))return true;
  return false;
 }
 return {touches,trucks};
}
export const treeSolids:readonly TreeSolid[]=solids(planting);
// People meet a tree where it stands. Trucks meet it on the flat, which is where the driving is worked out.
const lifted=planting.some(p=>roll(p.x,p.y));
export const forest={touches:vegetation(treeSolids).touches,trucks:vegetation(lifted?solids(planting.map(p=>({...p,bottom:p.bottom-roll(p.x,p.y)}))):treeSolids).trucks};
