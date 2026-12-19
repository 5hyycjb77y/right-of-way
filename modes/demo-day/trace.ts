import {yard,step,bot} from "./game";
export function trace(emit:(s:string)=>void){
 const state=yard(5308);
 for(let t=0;t<600;t++){
  const keys=state.machines.map(b=>bot(state,b.id));
  if(t===210)keys[3]=256;
  if(t>260&&t<470)keys[6]=10;
  step(state,keys);
  emit(JSON.stringify({keys,state},(_,v)=>{
   if(typeof v==="number"&&(!Number.isFinite(v)||Object.is(v,-0)))throw Error("Invalid state at "+t);
   return v;
  }));
 }
}
