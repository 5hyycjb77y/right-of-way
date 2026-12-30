// Kept out of the renderer. The scene is Opus's slice 56 rail assembly,
// including the eight named supports, carriage proxies and the low light.
import {checkMoveSequence,checkTurnMove} from "../../checks/out/order-7b5634460/packages/bim-moves/src/index";
import kit from "./stand-kit.json";
import {sha256Bytes} from "../flood-engine/hash.mjs";

export function prove({model,steps,locked}){
 const covered={...model,elements:{...model.elements,...locked}};
 const limits=steps.slice(0,2).map(s=>{
  const a=checkTurnMove(covered,{kind:"turn",partId:s.partId,localAxis:s.localAxis,
   restsOn:s.restsOn,fromDeg:0,toDeg:s.byDeg},[]);
  if(a.state==="clear"||a.prefix.includesLimit||a.prefix.travelDeg>=.02||
    !a.prefix.limits.some(l=>l.obstacleId==="covers"))throw Error("Cover interlock lost");
  return a.prefix.travelDeg;
 });
 const a=checkMoveSequence(model,{kind:"sequence",steps},[]);
 if(a.state!=="clear"||a.firstNotClear!=null||a.steps.length!==4||
    a.basis.geometryKey!==kit.basis.geometryKey||a.basis.moveKey!==kit.basis.moveKey)
   throw Error("Rail sequence unproved");
 const turns=a.steps.map((r,i)=>{
  const s=steps[i];
  if(r.state!=="clear"||!r.prefix.includesLimit||r.prefix.travelDeg!==Math.abs(s.byDeg))
   throw Error("Partial swing");
  return {stand:s.partId,deg:Math.sign(s.byDeg)*r.prefix.travelDeg};
 });
 return {turns,limits,key:a.basis.moveKey};
}
if(typeof self!=="undefined")self.onmessage=async()=>{
 try{
  const packed=Uint8Array.from(atob(kit.rail),c=>c.charCodeAt(0));
  const raw=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  if(sha256Bytes(new Uint8Array(raw))!==kit.rigHash)throw Error("Stale rail model");
  self.postMessage(prove(JSON.parse(new TextDecoder().decode(raw))));
 }catch(error){self.postMessage({error:String(error)})}
};
