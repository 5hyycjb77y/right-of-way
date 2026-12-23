import flatbed from "../machines/yard/flatbed.glb";
import tender from "../machines/yard/tender.glb";
import broom from "../machines/yard/broom.glb";
import reach from "../machines/yard/reach.glb";
import telehandler from "../machines/yard/telehandler.glb";
import mixer from "../machines/yard/mixer.glb";
import ambulance from "../machines/art/ambulance.glb";
import pumper from "../machines/art/pumper.glb";
import hazmat from "../machines/art/hazmat.glb";
import arthur from "../family/arthur.glb";
import esme from "../family/esme.glb";
import aly from "../family/aly.glb";
import ethel from "../family/ethel.glb";
import * as T from "three";
import {decode} from "../machines/yard/decode";
import {actions,pose} from "../machines/yard/motion";
import {isWheel,transforms} from "../machines/rig";
import {isYardRig,type FreeRig} from "../machines/free-fleet";
export const familyBytes={arthur,esme,aly,ethel};
export const responseBytes={ambulance,pumper,hazmat};
export const yardBytes={flatbed,tender,broom,reach,telehandler,mixer};

export type Vertex=[forward:number,left:number,up:number];
/** The truck as drawn at rest, wheels ahead: its tyre bottoms and every body vertex under 700 mm. Metres. */
export function drawnRig(t:FreeRig):{tyre:number;body:Vertex[]}{
 const body:Vertex[]=[],m=new T.Matrix4(),v=new T.Vector3();let tyre=Infinity;
 const put=(wheel:boolean)=>{if(wheel)tyre=Math.min(tyre,v.y);else if(v.y<.7)body.push([v.x,-v.z,v.y])};
 if(isYardRig(t)){
  for(const o of decode(yardBytes[t]).nodes){
   if(/^(brush|wing)/.test(o.id)&&t==="broom")continue; // bristles are meant to press on the ground
   pose(m,o.p,actions(t,o.id,o.p),{});
   const wheel=/^(case|steer|axle)/.test(o.id);
   for(let i=0;i<o.positions.length;i+=3){v.fromArray(o.positions,i).applyMatrix4(m);put(wheel)}
  }
 }else{
  // Bounds are enough here: the parts are boxes and round tyres, axis aligned at rest.
  const bytes=responseBytes[t],view=new DataView(bytes.buffer,bytes.byteOffset),doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+view.getUint32(12,true))));
  const at=transforms(t,{},0,0);
  for(const n of doc.nodes){
   if(n.mesh===undefined)continue;
   if(at[n.name]){m.copy(at[n.name]);for(const k of [12,13,14])m.elements[k]/=1000}else m.makeTranslation(...((n.translation??[0,0,0]) as [number,number,number]));
   for(const q of doc.meshes[n.mesh].primitives){
    const a=doc.accessors[q.attributes.POSITION];
    for(let f=0;f<=4;f++)for(const y of [a.min[1],a.max[1]])for(const z of [a.min[2],0,a.max[2]]){v.set(a.min[0]+(a.max[0]-a.min[0])*f/4,y,Math.min(a.max[2],Math.max(a.min[2],z))).applyMatrix4(m);put(isWheel(n.name))}
   }
  }
 }
 return {tyre,body};
}
