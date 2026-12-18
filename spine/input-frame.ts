// RT2. Shared snapshot boundary for live controls, echoes and v4 replay.
import {Button,type Input} from "./contract";

export const IDLE_INPUT:Input=Object.freeze({throttle:0,steer:0,buttons:0});
const BUTTON_MASK=Button.Laser|Button.Foam|Button.Mast|Button.Use|Button.Ping|Button.Walk;
type Fields=Record<string,unknown>;
const own=(data:Fields,key:string):unknown=>Object.hasOwn(data,key)?data[key]:undefined;

function object(value:unknown,name:string):Fields{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Expected input record: "+name);
 const proto=Object.getPrototypeOf(value);
 if(proto!==Object.prototype&&proto!==null)throw Error("Expected plain input record: "+name);
 return value as Fields;
}
function finite(value:unknown,name:string,min=-Infinity,max=Infinity):number{
 if(typeof value!=="number"||!Number.isFinite(value)||value<min||value>max)
  throw Error("Input field outside declared range: "+name);
 return value;
}

/** Copy only the fixed-step controls. Identity, receipt ordinals, timing and model commands
 * are never taken from a control record. This is a local host API, not client authentication. */
export function snapshotInput(value:unknown):Input{
 const data=object(value,"controls");
 const throttle=finite(own(data,"throttle"),"throttle",-1,1),steer=finite(own(data,"steer"),"steer",-1,1);
 const buttons=finite(own(data,"buttons"),"buttons",0,BUTTON_MASK);
 if(!Number.isSafeInteger(buttons)||(buttons&BUTTON_MASK)!==buttons)throw Error("Invalid input button mask");
 const aimYaw=own(data,"aimYaw"),aimPitch=own(data,"aimPitch");
 const rawAction=own(data,"action");
 let action:Input["action"];
 if(rawAction!==undefined){
  const raw=object(rawAction,"action"),out:NonNullable<Input["action"]>={};
  const paper=own(raw,"paper"),id=own(raw,"elementId"),slot=own(raw,"slot");
  if(paper!==undefined){
   const point=object(paper,"paper");
   out.paper=Object.freeze({x:finite(own(point,"x"),"paper.x"),y:finite(own(point,"y"),"paper.y")});
  }
  if(id!==undefined){
   if(typeof id!=="string"||!id.length||id.length>512)throw Error("Invalid input element ID length");
   out.elementId=id;
  }
  if(slot!==undefined){
   if(typeof slot!=="number"||!Number.isSafeInteger(slot)||slot<0)throw Error("Invalid input slot");
   out.slot=slot;
  }
  for(const key of ["raise","open","crank","power"] as const){
   const v=own(raw,key);
   if(v===undefined)continue;
   if(typeof v!=="boolean")throw Error("Expected boolean input flag: "+key);
   out[key]=v;
  }
  action=Object.freeze(out);
 }
 return Object.freeze({throttle,steer,buttons,
  ...(aimYaw===undefined?{}:{aimYaw:finite(aimYaw,"aimYaw",-360,360)}),
  ...(aimPitch===undefined?{}:{aimPitch:finite(aimPitch,"aimPitch",-90,90)}),
  ...(action===undefined?{}:{action})});
}

/** Only own entries tied to the captured match roster may enter a tick. Local input
 * may be sparse (existing hold/bot semantics); replay and echoed bundles must be complete. */
export function snapshotInputFrame(value:unknown,crewIds:ReadonlySet<string>,requireComplete:boolean):Readonly<Record<string,Input>>{
 const data=object(value,"frame"),out:Record<string,Input>=Object.create(null);
 for(const id of Object.keys(data)){
  if(!crewIds.has(id))throw Error("Input frame includes an unregistered crew");
  out[id]=snapshotInput(data[id]);
 }
 if(requireComplete&&Object.keys(out).length!==crewIds.size)throw Error("Input frame missing registered crew controls");
 return Object.freeze(out);
}
