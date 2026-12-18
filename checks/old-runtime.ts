// Diagnostic only. Bundle with --alias:big1=<absolute v0.2 game source>.
import {newMatch} from "big1/spine/match";
import {roster} from "big1/spine/bots";
import {machine,walker} from "big1/garage";
import {decode} from "big1/spine/history";
export async function trace(json:string){
 const save=JSON.parse(json,decode), crews=roster();
 for(const [i,c] of crews.entries()){
  const r=save.roster[i];c.human=r.human;c.def=r.type==="walker"?walker:machine(r.type);
  c.mast=c.def.mast?.loweredTop??0;
 }
 const g=await newMatch(save.seed,crews,undefined,save.worker);
 const trajectory:any[]=[];
 try{
  g.warmup();
  for(const input of save.inputs.slice(0,83)){
   await g.step(input,true);
   trajectory.push(g.m.crews.map((c:any)=>{
    const h=c.pose.h*Math.PI/180;
    return [c.id,c.pose.x,c.pose.y,c.pose.h,c.v,c.steer,Math.sin(h),Math.cos(h),Math.tan(Math.abs(c.steer)*Math.PI/180)];
   }));
  }
  return {trajectory,event:g.m.log[8],recorded:save.events[8],workers:save.worker.length};
 }finally{g.close()}
}
