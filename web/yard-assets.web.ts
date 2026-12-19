import {installYardPartial} from "../render/yard-rig";
import type {Kind} from "../machines/yard/motion";
import {fetchAssetBytes} from "./assets";

export const ALL_YARD_KINDS:readonly Kind[]=["flatbed","tender","broom","reach","telehandler","mixer"];
const loaded=new Set<Kind>();

export async function ensureYardRigs(
 kinds:readonly Kind[]=ALL_YARD_KINDS,
 onProgress?:(done:number,total:number)=>void,
):Promise<void>{
 const needed=[...new Set(kinds)].filter(k=>!loaded.has(k));
 if(!needed.length){onProgress?.(1,1);return}
 let done=0;
 const total=needed.length*2;
 onProgress?.(0,total);
 const pairs=await Promise.all(needed.map(async kind=>{
  const [lod0,lod1]=await Promise.all([
   fetchAssetBytes(`yard/${kind}.glb`).then(b=>{done++;onProgress?.(done,total);return b}),
   fetchAssetBytes(`yard/${kind}-lod1.glb`).then(b=>{done++;onProgress?.(done,total);return b}),
  ]);
  return [kind,[lod0,lod1]] as const;
 }));
 const patch:Partial<Record<Kind,[Uint8Array,Uint8Array]>>={};
 for(const [kind,pair] of pairs){patch[kind]=pair;loaded.add(kind)}
 installYardPartial(patch);
}
