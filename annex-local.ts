import type {ModelState} from "../../moves-answer/packages/bim-kernel/src/index";
import {shedObstacles} from "./world-shed";

// These readers cannot resolve an RF1 stair, railing or door opening. A local
// proof may omit them only if the actual RF1 solids are strictly east of every
// point in the padded motion envelope. No id-only exemptions.
const cache=new WeakMap<ModelState,{west:number;local:ModelState}>();
export function withoutRemoteAnnex(model:ModelState,maxX:number):ModelState{
 if(!model.elements["shed-front"]||!Number.isFinite(maxX))return model;
 let entry=cache.get(model);
 if(!entry){
  const records=Object.entries(model.elements).filter(([id])=>id.startsWith("shed-"));
  const shed={...model,elements:Object.fromEntries(records)};
  let west=Infinity;
  try{
   const pieces=shedObstacles(shed);
   if(!pieces.length)return model;
   for(const o of pieces){
    if(o.kind!=="box")return model;
    // Radius bounds the projection under every heading, including oblique doors.
    west=Math.min(west,(o.x[0]+o.x[1]-Math.hypot(o.x[1]-o.x[0],o.y[1]-o.y[0]))/2);
   }
   const base=shed.elements["shed-base"];
   if(base?.kind!=="slab"||base.placement?.kind!=="area"||!base.placement.outline.length)return model;
   for(const p of base.placement.outline)west=Math.min(west,p.x);
   if(!Number.isFinite(west))return model;
  }catch{return model}
  const omit=new Set(records.filter(([,e])=>["opening","architecture.railing","architecture.stair"].includes(e.kind)).map(([id])=>id));
  if(model.connections.some(c=>omit.has(c.a.elementId)||omit.has(c.b.elementId)))return model;
  entry={west,local:{...model,elements:Object.fromEntries(Object.entries(model.elements).filter(([id])=>!omit.has(id)))}};
  cache.set(model,entry);
 }
 return entry.west>maxX?entry.local:model;
}
