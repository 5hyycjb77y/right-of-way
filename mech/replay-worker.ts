import type {PathObstacle,Vehicle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type {Pose} from "../spine/contract";
import {digest} from "../spine/history";
import {proveTrap,type TrapResult} from "./trap";

export const TRAP_RECEIPTS="trap-recheck/1";
export const MAX_WORKER_RECEIPTS=256;
export const MAX_WORKER_KEY=65_536;
export type TrapInput={vehicle:Vehicle;pose:Pose;obstacles:readonly PathObstacle[]};
export type WorkerReceipt={tick:number;crew:string;key:string;geometryDigest:string;result:TrapResult};

export class WorkerReceiptNotRechecked extends Error{
 constructor(reason:string){super("Worker evidence imported, not rechecked · "+reason)}
}

export const trapGeometryDigest=({vehicle,pose,obstacles}:TrapInput)=>digest([vehicle,pose,obstacles]);

/** Recompute saved worker evidence only against the reconstructed match's current geometry. */
export function replayWorker(receipts:readonly WorkerReceipt[]){
 const byTick=new Map<number,Map<string,WorkerReceipt>>();
 if(receipts.length>MAX_WORKER_RECEIPTS)throw new WorkerReceiptNotRechecked("receipt limit exceeded");
 for(const receipt of receipts){
  if(!Number.isSafeInteger(receipt.tick)||receipt.tick<0||!receipt.crew||!receipt.key||receipt.key.length>MAX_WORKER_KEY)
   throw new WorkerReceiptNotRechecked("unsupported worker receipt");
  let crews=byTick.get(receipt.tick);
  if(!crews)byTick.set(receipt.tick,crews=new Map());
  if(crews.has(receipt.crew))throw new WorkerReceiptNotRechecked("duplicate crew receipt");
  crews.set(receipt.crew,receipt);
 }
 return {
  due(tick:number,crew:string){return !!byTick.get(tick)?.has(crew)},
  take(tick:number,crew:string,key:string,input:TrapInput):WorkerReceipt|undefined{
   const crews=byTick.get(tick),saved=crews?.get(crew);
   if(!saved)return;
   const geometryDigest=trapGeometryDigest(input);
   if(saved.key!==key||saved.geometryDigest!==geometryDigest)
    throw new WorkerReceiptNotRechecked("current trap geometry differs at tick "+tick);
   if(saved.result.reason==="worker-unavailable")
    throw new WorkerReceiptNotRechecked("original worker was unavailable at tick "+tick);
   const result=proveTrap(input.vehicle,input.pose,input.obstacles);
   if(digest(result)!==digest(saved.result))
    throw new WorkerReceiptNotRechecked("local trap result differs at tick "+tick);
   crews!.delete(crew);
   if(crews!.size===0)byTick.delete(tick);
   return {tick,crew,key,geometryDigest,result};
  },
  finishTick(tick:number){
   if(byTick.has(tick))throw new WorkerReceiptNotRechecked("no matching trap check at tick "+tick);
  }
 };
}
