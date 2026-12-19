import flatbedArt from "../machines/yard/flatbed.glb";
import flatbedFar from "../machines/yard/flatbed-lod1.glb";
import tenderArt from "../machines/yard/tender.glb";
import tenderFar from "../machines/yard/tender-lod1.glb";
import broomArt from "../machines/yard/broom.glb";
import broomFar from "../machines/yard/broom-lod1.glb";
import reachArt from "../machines/yard/reach.glb";
import reachFar from "../machines/yard/reach-lod1.glb";
import telehandlerArt from "../machines/yard/telehandler.glb";
import telehandlerFar from "../machines/yard/telehandler-lod1.glb";
import mixerArt from "../machines/yard/mixer.glb";
import mixerFar from "../machines/yard/mixer-lod1.glb";
import {installYard} from "../render/yard-rig";
import type {Kind} from "../machines/yard/motion";

let installed=false;
export async function ensureYardRigs(_kinds?:readonly Kind[],onProgress?:(done:number,total:number)=>void):Promise<void>{
 if(!installed){
  installYard({
   flatbed:[flatbedArt,flatbedFar],
   tender:[tenderArt,tenderFar],
   broom:[broomArt,broomFar],
   reach:[reachArt,reachFar],
   telehandler:[telehandlerArt,telehandlerFar],
   mixer:[mixerArt,mixerFar]
  });
  installed=true;
 }
 onProgress?.(1,1);
}
