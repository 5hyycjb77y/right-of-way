import {nextBay,type Yard} from "./game";
import {cutKey,type Quay} from "./rivals";
import {markedCut,siteOf,title} from "./sites";

// One source for the solo HUD, crew nights and the embedded Activity.
// A zero key is a real wait. Never suggest a cut between linked failures.
export function order(q:Yard){
 const label=(key:number,action:string)=>({key,action,text:key?(key===16?"E":key===256?"X":"R")+" • "+action:action});
 if(q.finished)return label(0,"Road clear");
 if(!q.stacks)return q.piles.some(p=>p.phase==="tip")?label(0,"Stand clear"):label(16,"Pull stack");
 if(q.shed){
  const left=q.piles.filter(p=>p.phase!=="clear").length;
  return left?label(128,"Recover ×"+left):label(0,"Road clear");
 }
 const site=siteOf(q);
 if(site!=="shed"){
  const cut=markedCut(q);
  return cut?label(cut.key,cut.name+" 0"+(cut.i+1)):label(0,title[site]+" settling");
 }
 const bay=nextBay(q);
 return bay?label("penalty" in q?cutKey(q as Quay):16,(bay.removed&256?"Cut supports":"Strip roof")+" 0"+(bay.id+1)):label(0,"Shed settling");
}
