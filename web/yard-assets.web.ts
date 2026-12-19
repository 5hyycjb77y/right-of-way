import {installYardLod} from "../render/yard-rig";
import type {Kind} from "../machines/yard/motion";
import {fetchAssetBytes} from "./assets";

export const ALL_YARD_KINDS:readonly Kind[]=["flatbed","tender","broom","reach","telehandler","mixer"];
export const GP_YARD_KINDS:readonly Kind[]=["flatbed","tender","broom","reach","telehandler"];
const loadedLod0=new Set<Kind>();
const loadedLod1=new Set<Kind>();

export interface EnsureYardOptions{
 readonly lod1Only?:boolean;
 readonly priority?:"high"|"low";
}

export async function ensureYardRigs(
 kinds:readonly Kind[]=ALL_YARD_KINDS,
 onProgress?:(done:number,total:number)=>void,
 opts?:EnsureYardOptions,
):Promise<void>{
 const unique=[...new Set(kinds)];
 const wantLod0=!opts?.lod1Only;
 const jobs:{kind:Kind;lod:0|1;key:string}[]=[];
 for(const kind of unique){
  if(!loadedLod1.has(kind))jobs.push({kind,lod:1,key:`yard/${kind}-lod1.glb`});
  if(wantLod0&&!loadedLod0.has(kind))jobs.push({kind,lod:0,key:`yard/${kind}.glb`});
 }
 if(!jobs.length){onProgress?.(1,1);return}
 let done=0;
 const total=jobs.length;
 onProgress?.(0,total);
 const fetchOpts=opts?.priority?{priority:opts.priority}:undefined;
 await Promise.all(jobs.map(async job=>{
  const bytes=await fetchAssetBytes(job.key,fetchOpts);
  installYardLod(job.kind,job.lod,bytes);
  if(job.lod===0)loadedLod0.add(job.kind);else loadedLod1.add(job.kind);
  done++;
  onProgress?.(done,total);
 }));
}

export async function upgradeYardRigsLod0(kinds:readonly Kind[]=GP_YARD_KINDS):Promise<void>{
 const missing=[...new Set(kinds)].filter(k=>!loadedLod0.has(k));
 if(!missing.length)return;
 await Promise.all(missing.map(async kind=>{
  try{
   const bytes=await fetchAssetBytes(`yard/${kind}.glb`,{priority:"low"});
   installYardLod(kind,0,bytes);
   loadedLod0.add(kind);
  }catch{/* Keep LOD1 smoothly if offline or cancelled. */}
 }));
}
