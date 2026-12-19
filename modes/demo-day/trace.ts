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
  emit(JSON.stringify({keys,state,inputs,rivals:race.pair},(_,v)=>{
   if(typeof v==="number"&&(!Number.isFinite(v)||Object.is(v,-0)))throw Error("Invalid state at "+t);
   return v;
  }));
 }
}
