import {inspectDig} from "./earthwork";
import {encode,decode} from "./spine/history";
self.onmessage=async({data:{start,head,registries}})=>{
 try{
  // A Civil preview includes a read-only model proxy. Return its value
  // graph, retaining signed zero and Maps across the worker boundary.
  const answer=await inspectDig(start,head,registries);
  self.postMessage({result:JSON.parse(JSON.stringify(answer,encode),decode)});
 }
 catch(e){self.postMessage({error:String(e)})}
};
