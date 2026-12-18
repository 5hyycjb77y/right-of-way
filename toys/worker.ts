import {site,prepare,bound,type Job} from "./plant";
let scene:Awaited<ReturnType<typeof site>>;
self.onmessage=async({data})=>{
 try{
  if(data.init){
   scene=await site(data.count,data.seed);
   for(const job of data.history as Job[])await prepare(scene,job);
   self.postMessage({init:true});return;
  }
  const plan=await prepare(scene,bound(scene.m,data));
  self.postMessage({n:data.n,plan});
 }catch(e){self.postMessage({n:data.n,error:String(e)})}
};
