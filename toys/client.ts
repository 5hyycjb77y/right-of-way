import type {Plan,Job} from "./plant";
import type {Order} from "./seat";
import {assetUrl} from "../web/assets";
export async function studio(count:number,seed:number,history:Job[]=[]){
 const hosted=assetUrl("worker/toys-worker.js");
 let worker:Worker;
 if(hosted){
  worker=new Worker(hosted);
 }else{
  const binary=atob(document.getElementById("row-toys")!.textContent!);
  const stream=new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"));
  const url=URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:"text/javascript"}));
  worker=new Worker(url);URL.revokeObjectURL(url);
 }
 function post(o:Order|{init:true,count:number,seed:number,history:Job[]}){
  return new Promise<Plan>((resolve,reject)=>{
   const fail=(why:string)=>{worker.terminate();clearTimeout(timer);reject(Error(why))};
   const timer=setTimeout(()=>fail("Preparation timed out"),"init" in o?30000:3000);
   worker.onerror=e=>fail(e.message||"Worker unavailable");
   worker.onmessage=({data:d})=>{
    clearTimeout(timer);
    if(d.error||("n" in o?o.n!==d.n:!d.init))fail(d.error??"Stale request");
    else resolve(d.plan);
   };
   worker.postMessage(o);
  });
 }
 await post({init:true,count,seed,history});
 return {post,close:()=>worker.terminate()};
}
