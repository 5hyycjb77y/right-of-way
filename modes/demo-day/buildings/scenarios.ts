import {building,type BuildingId} from "./index";

// [tick, group, part]. Both gable tests finish with the same three cuts.
export const scenarios:{
 name:string,id:BuildingId,cuts:number[][],starts:number[]
}[]=[
 {name:"domino",id:"silo",cuts:[[0,0,6]],starts:[0,28,56,84]},
 {name:"pancake",id:"deck",cuts:[[0,0,1]],starts:[0,-1,-1,-1,-1,-1]},
 {name:"bridge",id:"deck",cuts:[[0,1,4]],starts:[-1,-1,-1,-1,-1,-1]},
 {name:"zipper",id:"deck",cuts:[[0,3,1]],starts:[-1,-1,-1,0,28,-1]},
 {name:"outward",id:"portal",cuts:[[0,0,1],[0,0,8],[0,0,2]],starts:[0,-1,-1,-1,-1,-1,-1,-1]},
 {name:"inward",id:"portal",cuts:[[0,0,8],[12,0,1],[24,0,2]],starts:[24,-1,-1,-1,-1,-1,-1,-1]}
];

export function trace(emit:(line:string)=>void){
 for(const scenario of scenarios){
  const b=building(scenario.id,5308);
  for(let tick=0;tick<=210;tick++){
   for(const [t,i,p] of scenario.cuts)if(t===tick&&!b.remove(i,p,7))throw Error(scenario.name);
   const changed=b.fail(tick);
   emit(JSON.stringify([scenario.name,tick,b,changed?b.rubble():null]));
  }
 }
}
