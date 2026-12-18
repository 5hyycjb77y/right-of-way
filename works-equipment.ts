import type {PathObstacle} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {checkSweptPath} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type {CrewState,Match,Mechanic,MachineDef} from "./spine/contract";
import {Button} from "./spine/contract";
import {posedVehicle} from "./mech/bodies";

// This test poses the UNION of every layer's full vertical stroke, including
// the bucket/spreader. It does not infer clearance from two endpoint tests.
export function worksMast(obstacles:(c:CrewState)=>readonly PathObstacle[]):Mechanic{
 return {id:"works-vertical-stroke",
  onAction(m,c,button,input){
   if(button!==Button.Mast)return {};
   const axis=c.def.mast;
   if(!axis||Math.abs(c.v)>0)return {calls:[{basis:"game-rule",text:axis?"Park before raising the mast":"No moving mast on this rig"}]};
   const state=m.state.mastGoals??={};
   const raise=input.action?.raise??((state[c.id]??c.mast)===axis.loweredTop);
   state[c.id]=raise?axis.raisedTop:axis.loweredTop;
   return {calls:[{basis:"game-rule",text:raise?"Raising equipment":"Lowering equipment"}]};
  },
  preStep(m){
   const targets=m.state.mastGoals;
   if(!targets)return [];
   for(const c of m.crews){
    const axis=c.def.mast;
    if(!axis||!(c.id in targets)||c.v!==0)continue;
    const d=targets[c.id]-c.mast;
    const next=c.mast+Math.sign(d)*Math.min(Math.abs(d),axis.speed/60);
    const a=posedVehicle(c),b=posedVehicle({...c,mast:next});
    const vehicle:MachineDef={...a,layers:a.layers.map((layer,i)=>({...layer,
     z:[Math.min(layer.z[0],b.layers[i].z[0]),Math.max(layer.z[1],b.layers[i].z[1])] as const}))};
    const result=checkSweptPath({vehicle,start:{x:c.pose.x,y:c.pose.y,headingDeg:c.pose.h},
     segments:[{kind:"straight",length:0}],obstacles:obstacles(c)});
    if(result.state!=="clear"||result.clearance.some(w=>w.lower<60)){
     delete targets[c.id];
     m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:"Equipment held · stroke clearance not established"}});
     continue;
    }
    c.mast=next;
    if(next===targets[c.id]){
     delete targets[c.id];
     m.log.push({tick:m.tick,crew:c.id,call:{basis:"certified",text:next===axis.raisedTop?"Equipment raised":"Equipment stowed",ref:"bim-lint/src/geometry/swept-path.ts:1040",detail:{topMm:next,method:"Full vertical envelope, stationary footprint"}}});
    }
   }
   return [];
  }};
}
