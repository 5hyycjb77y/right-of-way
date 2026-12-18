import {certifyChain,type PlanarChain,type ChainJoint,type Pose,type P2} from "../../../moves-answer/packages/bim-lint/src/geometry/chain";
import {checkChainWitness} from "../../../moves-answer/packages/bim-lint/src/geometry/chain-witness";
import {responseHardware as H,type ResponseType} from "./spec";
import {cut,specs,isDoor,doorAngle,drop,rad} from "./rig";

const pin=(id:string,a:string,b:string,x:P2=[0,0],y:P2=[0,0]):ChainJoint=>({kind:"R",id,a,b,at:{a:x,b:y}});
const slider=(id:string,a:string,b:string,dir:P2=[1,0]):ChainJoint=>({kind:"P",id,a,b,line:{at:[0,0],dir},point:[0,0]});
const pose=(x=0,y=0,deg=0):Pose=>({x,y,deg});
type Stroke={chain:PlanarChain,from:number,to:number,start:Record<string,Pose>};
function stroke(joints:ChainJoint[],from:number,to:number,start:Record<string,Pose>):Stroke{
  return {chain:{ground:"fixed",driver:joints[0].id,links:["fixed",...Object.keys(start)].map(id=>({id})),joints},from,to,start};
}
function hinge(id:string,to:number,from=0){
  return stroke([pin(id,"fixed","leaf")],from,to,{leaf:pose(0,0,from)});
}
const slide=(id:string,to:number)=>stroke([slider(id,"fixed","carriage")],0,to,{carriage:pose()});
// Project onto the working plane. Each parallel-crank coupler stays level.
// The rack's second ground pin is below and slightly outboard of the first.
function fourBar(id:string,len:number,base:P2,angle:number){
  return stroke([pin(id,"fixed","crank"),pin("follower","fixed","second",base),
    pin("wrist","crank","carrier",[0,len]),pin("heel","second","carrier",[0,len],base)],0,angle,
    {crank:pose(),second:pose(...base),carrier:pose(0,len)});
}
function hydraulic(id:string,angle:number,base:P2,tip:P2){
  // A pin-ended ram: two revolutes and one free extension under the hinge.
  const dx=tip[0]-base[0],dy=tip[1]-base[1],deg=Math.atan2(dy,dx)/rad;
  return stroke([pin(id,"fixed","rocker"),pin("heel","fixed","tube",base),
    slider("extension","tube","rod"),pin("wrist","rocker","rod",tip)],0,angle,
    {rocker:pose(),tube:pose(...base,deg),rod:pose(...tip,deg)});
}
export function linkages(t:ResponseType,id:string):Stroke[]{
  if(id==="entry")return [hydraulic("strut",-H.entry[0],[-50,-157.6],[-530,0])];
  if(isDoor(id))return [hinge(id,doorAngle(id))];
  if(id.startsWith("shutter"))return [slide("travel",drop(id))];
  if(id==="cot")return [slide("carriage",H.cotReach[0]),fourBar("cot",H.cotLength[0],[-H.cotBase[0],0],H.cotAngle[0])];
  if(id==="ladder")return [fourBar("rack",H.liftLength[0],[62,-H.liftBase[0]],-H.liftAngle[0]),
    hydraulic("jack",-H.liftAngle[0],[0,-H.jackBelow[0]],[0,H.crankPin[0]])];
  if(id==="tilt")return [hydraulic(id,-H.tilt[0],[-3066.6,-95],[-3066.6,H.ramLength[0]-95])];
  if(id==="slew")return [hinge(id,H.slew[0])];
  if(id==="depress"||id==="elevation")return [slide("waterway",H.gunRise[0]),hinge(id,id==="depress"?H.depression[0]:-H.nozzle[0])];
  if(id==="steerL"||id==="steerR"){
    const lock=specs[t].maxSteerDeg-1;
    return [hinge(id,cut(t,lock,id==="steerL"),cut(t,-lock,id==="steerL"))];
  }
  if(id==="mast"||id==="lamp"||id.startsWith("slide"))return [slide(id,(id==="mast"?H.mastTravel:id==="lamp"?H.lampTravel:H.slideTravel)[0])];
  throw Error("Unknown mechanism "+id);
}
export function receipts(t:ResponseType,id:string){
  return linkages(t,id).map(({chain,from,to,start})=>{
    const result=certifyChain(chain,{from,to,start});
    const check=checkChainWitness(chain,{from,to},result.segments);
    if(result.state!=="certified"||!check.ok||check.to!==to)throw Error(JSON.stringify({t,id,driver:chain.driver,state:result.state,check,halt:result.state==="not-proven"?result.reason:undefined}));
    return {chain,from,to,start,check,segments:result.segments};
  });
}
const verified=new Set<string>();
export function requireLink(t:ResponseType,id:string){
  const key=t+"/"+id;
  if(!verified.has(key)){receipts(t,id);verified.add(key)}
}
