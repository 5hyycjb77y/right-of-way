import {rivalPlan} from "./rivals";
import {yard,step,bot,DemoGame} from "./game";
export function trace(emit:(s:string)=>void){
 const state=yard(5308),race=new DemoGame(rivalPlan(5312,[0,1]));
 for(let t=0;t<600;t++){
  const keys=state.machines.map(b=>bot(state,b.id));
  if(t===210)keys[3]=256;
  if(t>260&&t<470)keys[6]=10;
  step(state,keys);
  const inputs=[1,t<29?0:1];
  race.advance(inputs);
  emit(JSON.stringify({keys,state,inputs,rivals:race.pair,hash:race.fingerprint()},(_,v)=>{
   if(typeof v==="number"&&(!Number.isFinite(v)||Object.is(v,-0)))throw Error("Invalid state at "+t);
   return v;
  }));
 }
}
import {markedCut,type Site} from "./sites";
// Accelerate human cuts so the trace covers every settlement and both roads.
export function traceSite(emit:(s:string)=>void,id:Site){
 const race=new DemoGame(rivalPlan(5312,[0,1],1,id));
 for(let t=0;t<960;t++){
  const inputs=race.pair!.map(q=>!q.stacks?1:q.shed?128:t%12===0?markedCut(q)?.key??0:0);
  race.advance(inputs);
  emit(JSON.stringify({inputs,rivals:race.pair,hash:race.fingerprint()},(_,v)=>{
   if(typeof v==="number"&&(!Number.isFinite(v)||Object.is(v,-0)))throw Error("Invalid "+id+" state at "+t);
   return v;
  }));
 }
 if(!race.pair!.every(q=>q.shed&&q.finished))throw Error("Incomplete "+id+" trace");
}
export {snapshotHash} from "./snapshot-hash";
