import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {startServer,withChrome} from "./web.mjs";

// Generate inputs with ROW_FREE_TAPES pointing at the same directory in free-fleet.
const dir=process.env.ROW_FREE_TAPES;
assert(dir,"Set ROW_FREE_TAPES to the generated replay directory");
const srv=await startServer();
try{
 await withChrome(async({call,waitFor,evaluate})=>{
  for(const name of ["original","untagged","quick","bad"]){
   await call("Page.navigate",{url:srv.origin+"/?bench=constrained&test=1&intro=0&map=works&mode=solo&shift=free&pick=ambulance&other=pumper&trial="+name});
   await waitFor("!!window.hero?.replay && !!document.querySelector('#free .tools')");
   const file=resolve(dir,name+".json");
   const doc=await call("DOM.getDocument");
   const picker=await call("DOM.querySelector",{nodeId:doc.root.nodeId,selector:"#replayFree"});
   await call("DOM.setFileInputFiles",{nodeId:picker.nodeId,files:[file]});
   await waitFor("!document.querySelector('#free .tools')");
   const result=await evaluate("(()=>{try{return hero.replay()}catch(e){return e.message}})()");
   if(name==="bad")assert.match(result,/Replay mismatch at tick 30/);
   else {
    assert.equal(result.tick,1200);
    assert.deepEqual(result.hashes,JSON.parse(readFileSync(file)).hashes);
   }
   console.log(name,"passed");
  }
 });
}finally{await srv.close()}
