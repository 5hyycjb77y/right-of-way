// Fictional working volume above cut-out. Water at 15 °C is a game proxy.
// Mutiny supplies stage integration, inversion, pump head and Darcy friction.
// XL couples identical parallel pumps to their common main once per water second.
import {buildStageStorageTable} from "../../../moves-answer/packages/bim-pack-civil/src/detention";
import {lookupTable1D} from "../../../moves-answer/packages/bim-kernel/src/math/table-lookup";
import {evaluatePerformanceCurve,type PerformanceCurve} from "../../../moves-answer/packages/bim-pack-plumbing/src/routing/pipe/hydraulics-extras";
import {darcyWaterPsiPer100Ft,waterDensity} from "../../../moves-answer/packages/bim-pack-plumbing/src/routing/pipe/hydraulics";

const ft=.3048,gpm=60/3.785411784,tempF=59;
const geometry=[[0,16],[1.5,20],[3,24]];
const curve={kind:"quadratic",independentVar:"flow_gpm",dependentVar:"head_ft",
 coefficients:[16/ft,0,-8/(ft*(70*gpm)**2)],minX:0,maxX:95*gpm} satisfies PerformanceCurve;
export const bores=[250,200] as const;
const mainLength=145,branch={length:15,bore:200};
const lift=8,roughness=.1,subdivisions=30;
export const hydraulics={revision:1,geometry,subdivisions,curve,tempF,lift,roughness,branch,mainLength,bores,storm:100,dry:20};
const storage=buildStageStorageTable({kind:"pond",method:"average_end_area",subdivisions,
 stages:geometry.map(([z,a])=>({stageFt:z/ft,areaFt2:a/(ft*ft)}))})
 .map(r=>({x:Math.round(r.storageFt3*ft**3*1e6),y:r.stageFt*ft}));
export const capacity=storage[storage.length-1].x/1000;
export function depth(litres:number){
 const stage=lookupTable1D(storage,Math.round(litres*1000),{outOfRange:"null"});
 if(!stage)throw Error("Outside wet well storage curve");
 return stage.value;
}
const metresPerPsi=6894.757293168/(waterDensity(tempF)*9.80665);
function loss(q:number,pipe:typeof branch){
 return darcyWaterPsiPer100Ft(q*gpm,pipe.bore,roughness,tempF)*pipe.length/30.48*metresPerPsi;
}
export function duty(litres:number,n:number,bore=250){
 if(!bores.some(b=>b===bore)||!Number.isInteger(n)||n<0||n>2)throw Error("Unknown pump configuration");
 const main={length:mainLength,bore};
 const level=depth(litres),rise=lift-level;
 if(!n)return {level,rise,head:0,branchLoss:0,mainLoss:0,flow:0};
 // q is flow per machine. Only the common main sees their combined flow.
 function at(q:number){
  const pump=evaluatePerformanceCurve(curve,q*gpm);
  if(pump.extrapolated)throw Error("Pump outside curve");
  const head=pump.value*ft,branchLoss=loss(q,branch),mainLoss=loss(n*q,main);
  return {level,rise,head,branchLoss,mainLoss,flow:n*q};
 }
 const residual=(p:ReturnType<typeof at>)=>p.head-p.rise-p.branchLoss-p.mainLoss;
 let lo=0,hi=curve.maxX/gpm;
 if(residual(at(lo))<=0||residual(at(hi))>=0)throw Error("Unbracketed pump duty");
 for(let i=0;i<28;i++){
  const mid=(lo+hi)/2;
  if(residual(at(mid))>0)lo=mid;else hi=mid;
 }
 const result=at((lo+hi)/2);
 if(!(Math.abs(residual(result))<.000001))throw Error("Unbalanced pump head");
 return result;
}
