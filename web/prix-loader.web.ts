import {assetUrl,fetchAssetBytes} from "./assets";
import type {BootPrixArgs} from "./prix-entry";
import type {PrixBootRequest} from "./prix-loader";

type PrixEntryMod=typeof import("./prix-entry");
export const preparePlan=async(bell:boolean)=>(await loadPrixRuntime()).preparePlan(bell);
export const prepareCrew=async()=>(await loadPrixRuntime()).prepareCrew();
export const prepareFleet=async(late:boolean)=>(await loadPrixRuntime()).prepareFleet(late);
let runtimeTask:Promise<PrixEntryMod>|undefined;

function loadPrixRuntime():Promise<PrixEntryMod>{
 if(runtimeTask)return runtimeTask;
 const rel=assetUrl("runtime/prix.js");
 if(!rel)return Promise.reject(new Error("Missing web asset: runtime/prix.js"));
 const href=new URL(rel,location.href).href;
 runtimeTask=(import(/* @vite-ignore */ href) as Promise<PrixEntryMod>).catch(err=>{
  runtimeTask=undefined;
  throw err;
 });
 return runtimeTask;
}

function preloadUrls(urls:readonly string[]){
 for(const rel of urls){
  if(!rel||document.querySelector(`link[rel="modulepreload"][href="${rel}"]`))continue;
  const link=document.createElement("link");
  link.rel="modulepreload";link.href=rel;
  document.head.append(link);
 }
}
function prixDepUrls():string[]{
 const rel=assetUrl("runtime/prix.js");
 const deps:string[]=rel?[rel]:[];
 const tag=document.getElementById("row-prix-deps");
 if(tag?.textContent){
  try{deps.push(...(JSON.parse(tag.textContent) as string[]))}catch{}
 }
 return deps;
}

export async function bootPrixMode(req:PrixBootRequest):Promise<void>{
 // Start fetching runtime + sibling chunks + works/site.bin + 5 LOD1 rigs + radio all in parallel.
 preloadUrls(prixDepUrls());
 void fetchAssetBytes("works/site.bin",{priority:"high"}).catch(()=>{});
 for(const k of ["flatbed","tender","broom","reach","telehandler"])void fetchAssetBytes(`yard/${k}-lod1.glb`,{priority:"high"}).catch(()=>{});
 const [mod,radio]=await Promise.all([loadPrixRuntime(),req.radioTask]);
 await mod.bootPrixWeb({
  tier:req.tier,watch:req.watch,pick:req.pick,test:req.test,radio,
  lod1Only:req.lod1Only,onProgress:req.onProgress,options:req.options,
 });
}

export function prefetchPrixRuntime():void{
 const conn=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
 if(conn?.saveData)return;
 preloadUrls(prixDepUrls());
}
