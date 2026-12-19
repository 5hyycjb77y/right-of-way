// A tiny worker-thread pool. The bundled driver re-enters itself as a worker.
import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {cpus} from "node:os";
export const isWorker=!isMainThread;
export function serve(handlers:Record<string,(arg:any)=>any>){
 if(isMainThread)return;
 parentPort!.on("message",({id,fn,arg})=>{
  try{parentPort!.postMessage({id,ok:handlers[fn](arg)})}catch(e){parentPort!.postMessage({id,err:String((e as Error)?.stack??e)})}
 });
}
export class Pool{
 private workers:Worker[]=[];private idle:Worker[]=[];private queue:{fn:string,arg:any,res:(v:any)=>void,rej:(e:any)=>void}[]=[];
 private live=new Map<Worker,{res:(v:any)=>void,rej:(e:any)=>void}>();
 constructor(n=Math.max(1,(Number(process.env.HUNT_THREADS)||cpus().length))){
  for(let i=0;i<n;i++){
   const w=new Worker(__filename,{workerData:{worker:i},argv:process.argv.slice(2)});
   w.on("message",m=>{const p=this.live.get(w)!;this.live.delete(w);m.err?p.rej(Error(m.err)):p.res(m.ok);this.idle.push(w);this.pump()});
   w.on("error",e=>{const p=this.live.get(w);if(p)p.rej(e)});
   this.workers.push(w);this.idle.push(w);
  }
 }
 private pump(){
  while(this.idle.length&&this.queue.length){
   const w=this.idle.pop()!,job=this.queue.shift()!;
   this.live.set(w,job);w.postMessage({id:0,fn:job.fn,arg:job.arg});
  }
 }
 run<T>(fn:string,arg:any):Promise<T>{
  return new Promise((res,rej)=>{this.queue.push({fn,arg,res,rej});this.pump()});
 }
 map<T>(fn:string,args:any[]):Promise<T[]>{return Promise.all(args.map(a=>this.run<T>(fn,a)))}
 close(){for(const w of this.workers)w.terminate()}
}
export {workerData};
