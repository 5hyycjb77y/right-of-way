import {withModelPacks} from "../../../moves-answer/packages/bim-kernel/src/packs";
import {posedDoorLeaves} from "../works/mech/door";
import type {Boot} from "./boot-checks";
export function bayDemo({scratch,rigs,door}:NonNullable<Boot["bay"]>){
 let previous=-4,steps=0,maxStepMs=0;
 for(const rig of rigs)rig.target=88;
 function status(){
  const angleDeg=Math.min(...rigs.map(r=>r.angle));
  const problem=rigs.map(r=>r.problem||r.unresolved?.text||r.stoppedBy?.name).find(Boolean);
  return {angleDeg,steps,maxStepMs,problem,certifiedClear:angleDeg===88&&!problem,ref:"bim-lint/src/move-chain.ts:325"};
 }
 function step(){
  if(steps>=44)return;
  const t=performance.now();
  withModelPacks(scratch.model.modelId,()=>door.preStep!(scratch));
  maxStepMs=Math.max(maxStepMs,performance.now()-t);
  scratch.tick++;steps++;
 }
 return {status,currentLeaves:()=>rigs.flatMap(posedDoorLeaves),
  stepFrame(t:number,frame:number){
   if(t>=15.8&&frame-previous>=4&&steps<1+(t-15.8)*15){step();previous=frame}
  },
  completeInstant(){while(steps<44)step()}};
}
