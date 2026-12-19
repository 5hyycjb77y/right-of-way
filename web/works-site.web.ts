import type {ModelState} from "../../moves-answer/packages/bim-kernel/src/index";
import {fetchAssetBytes,inflateDeflate} from "./assets";

export interface WorksSiteData{
 readonly base:ModelState;
 readonly model:ModelState;
}

let cached:WorksSiteData|undefined;
let pending:Promise<WorksSiteData>|undefined;

export function ensureWorksSite(opts?:{priority?:"high"|"low"}):Promise<WorksSiteData>{
 if(cached)return Promise.resolve(cached);
 return pending??=fetchAssetBytes("works/site.bin",opts)
  .then(inflateDeflate)
  .then(buf=>{
   const parsed=JSON.parse(new TextDecoder().decode(buf)) as WorksSiteData;
   cached=parsed;
   return parsed;
  })
  .catch(err=>{pending=undefined;throw err});
}

export function worksSite():WorksSiteData{
 if(!cached)throw new Error("Works site data not loaded; await ensureWorksSite() first");
 return cached;
}
export function roomBase(){return worksSite().base}
