// A local clearance check for the Winter Wheel boarding plate. Millimetres
// east, north, up from the centre of the lowered plate. The wheel, cabin
// latch, passengers and load rating are outside this particular check.
import {asElementId,asRevision,DEFAULT_SETTINGS,type Level,type PartInstance,type PartTypeElement} from "../../../moves-answer/packages/bim-kernel/src/types";
import {checkStraightMove,linkedMoveBounds} from "../../../moves-answer/packages/bim-lint/src/moves";

type Triple=[number,number,number];
export type LiftBox={kind:"box";center:Triple;size:Triple};
const box=(center:Triple,size:Triple):LiftBox=>({kind:"box",center,size});
export const liftStroke=940;
export const plateParts=[
 box([0,0,-40],[2100,2280,80]),
 ...[-1,1].flatMap(s=>[box([950*s,0,2],[120,2280,10]),box([820*s,0,2],[70,2280,10])])
];
export const pedestals=[-1,1].map(s=>box([1430*s,-80,350],[240,320,700]));
// A removable test pin. Its underside is 487 mm up. The raised edge of the
// plate, not the underlying slab, is first to reach it.
export const testPin=(inward:boolean)=>box([inward?1130:1740,-80,537],[660,140,100]);

export function checkPlate(inward:boolean){
 const elements:Record<string,Level|PartInstance|PartTypeElement>={};
 const base=(id:string)=>({id:asElementId(id),version:1,authoredRev:{}});
 elements.floor={...base("floor"),kind:"level",name:"Plate datum",elevationMm:0};
 function part(id:string,geometry:LiftBox[]){
  const typeId=asElementId(id+"-type");
  elements[typeId]={...base(typeId),kind:"part_type",definition:{
   familyName:"Winter Wheel",typeName:id,category:"generic",typeParams:[],typeValues:{},
   instanceParams:[],symbol:[],connectors:[],tagFields:[],
   source:{kind:"builtin",libraryVersion:"1"},geometry
  }};
  elements[id]={...base(id),kind:"part",typeId,levelId:asElementId("floor"),position:{x:0,y:0},
   offsetMm:0,rotationDeg:0,mark:id,values:{}};
 }
 part("plate",plateParts);
 part("west-post",[pedestals[0]]);
 part("east-post",[pedestals[1]]);
 part("test-pin",[testPin(inward)]);
 const model={modelId:"winter-wheel-plate",revision:asRevision(1),settings:DEFAULT_SETTINGS,elements,connections:[]};
 return checkStraightMove(model,{partId:"plate",kind:"slide",localAxis:[0,0,1],fromMm:0,toMm:liftStroke},
  linkedMoveBounds([],true));
}
