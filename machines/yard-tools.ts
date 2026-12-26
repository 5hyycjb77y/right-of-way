// The working parts of the six yard rigs, for Free drive. The models always had these joints. Nothing asked for them.
import {MACHINE_SPECS,toVehicle} from "./spec";
import type {Kind} from "./yard/motion";
import type {CrewState} from "../spine/contract";
import {labels,type Joints} from "./rig";

export const yardTools:Record<Kind,readonly string[]>={
 flatbed:["load","stake"],
 tender:["doorL","doorR","roofYaw","roofAim","bumperYaw","bumperAim"],
 broom:["spin","wide","yaw","fan"],
 reach:["lift","wide","lock","slew"],
 telehandler:["lift","tilt","wide","level"],
 mixer:["drum","swing","fold"]
};
const names:Record<Kind,Record<string,string>>={
 flatbed:{load:"Bed lift",stake:"Side stakes"},
 tender:{doorL:"Left crew door",doorR:"Right crew door",roofYaw:"Roof nozzle turn",roofAim:"Roof nozzle up",bumperYaw:"Front nozzle turn",bumperAim:"Front nozzle up"},
 broom:{spin:"Brush",wide:"Brush wings",yaw:"Brush angle",fan:"Blower"},
 reach:{lift:"Boom",wide:"Spreader",lock:"Twistlocks",slew:"Spreader turn"},
 telehandler:{lift:"Boom",tilt:"Fork tilt",wide:"Fork wings",level:"Frame level"},
 mixer:{drum:"Drum",swing:"Chute swing",fold:"Chute"}
};
export const toolName=(t:string,id:string)=>names[t as Kind]?.[id]??labels[id];

// Only these two change how much room a rig takes up. Every other stroke stays inside the outline it already has.
const wings:Partial<Record<Kind,Record<string,string>>>={broom:{brush:"wide"},telehandler:{bucket:"wide"},reach:{mast:"lowered",spreader:"40ft"}};
const open=new Map<Kind,CrewState["def"]["layers"]>();
/** The outline with these parts out. The wings count as fully out from the moment they start to move. */
export function yardLayers(t:Kind,q:Joints,stowed:CrewState["def"]["layers"]){
 const slots=wings[t];
 if(!q.wide||!slots)return stowed;
 let layers=open.get(t);
 if(!layers)open.set(t,layers=toVehicle(MACHINE_SPECS[t],slots).layers);
 return layers;
}
/** Where the mast or boom stands for this much lift. */
export function mastTop(c:CrewState,q:Joints){
 const m=c.def.mast;
 return m?m.loweredTop+(q.lift||0)*(m.raisedTop-m.loweredTop):c.mast;
}
