import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms();
try{
 const {origin}=await mf.ready;
 await withChrome(async host=>{
  const guest=await host.profile();
  const {call,evaluate,waitFor,product}=guest;
  const down=Number(process.env.DOWN??1600000);
  console.log("Guest CPU x4, latency 150 ms, down",down,"up 750000");
  await call("Emulation.setCPUThrottlingRate",{rate:4});
  await call("Network.enable");
  await call("Network.emulateNetworkConditions",{offline:false,latency:150,downloadThroughput:down/8,uploadThroughput:750000/8,connectionType:"cellular4g"});
  await call("Page.addScriptToEvaluateOnNewDocument",{source:`
   for(const n of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
    const p=WebGL2RenderingContext.prototype,f=p[n];
    p[n]=function(...args){
     const value=f.apply(this,args);
     if(this.canvas.id==="scene"&&!window.paintAt&&document.getElementById("net-card")?.hidden){
      window.paintAt=Date.now();requestAnimationFrame(()=>window.frameAt=Date.now());
     }
     return value;
    };
   }`});
  for(const cache of [process.env.WARM?"warm":"cold"]){
   if(cache==="warm"){
    const r=await (await fetch(origin+"/api/rooms",{method:"POST"})).json();
    await call("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await call("Page.navigate",{url:origin+"/?room="+r.room+"#ticket="+r.host});
    await waitFor("document.getElementById('net-grid')?.innerText.includes('Host')&&!document.getElementById('net-start').disabled");
    await call("Page.navigate",{url:"about:blank"});
    await call("Network.emulateNetworkConditions",{offline:false,latency:150,downloadThroughput:down/8,uploadThroughput:750000/8,connectionType:"cellular4g"});
   }
   const r=await (await fetch(origin+"/api/rooms",{method:"POST"})).json();
   await host.call("Page.navigate",{url:origin+"/?tier=low&room="+r.room+"#ticket="+r.host+"&invite="+(r.crew??r.seat)});
   await host.waitFor("document.getElementById('net-grid')?.innerText.includes('Host')");
   if(r.crew)await host.evaluate("document.getElementById('net-mode').value='dash';document.getElementById('net-mode').dispatchEvent(new Event('change'))");
   const url=await host.evaluate("document.getElementById('net-link').value");
   console.log(product,cache,"opening");
   await call("Page.navigate",{url});
   await waitFor("document.getElementById('net-grid')?.innerText.includes('Host')",290000);
   const lobby=await evaluate("Math.round(performance.now())");
   assert.equal(await evaluate("document.hidden"),false);
   console.log(cache,{lobby,visible:true});
   if(process.env.LOBBY_ONLY)return;
   await host.waitFor("document.getElementById('net-grid').innerText.includes('You') ? document.querySelectorAll('#net-grid .driver').length===2&&!document.getElementById('net-start').disabled : !document.getElementById('net-start').disabled",290000);
   const start=await host.evaluate("(()=>{const t=Date.now();(document.getElementById('net-dash')??document.getElementById('net-start')).click();return t})()");
   await waitFor("window.frameAt",60000);
   console.log(cache,{lobby,ready:await evaluate("Math.round("+start+"-performance.timeOrigin)"),firstFrame:await evaluate("window.frameAt-"+start)});
   await call("Page.navigate",{url:"about:blank"});
  }
 });
}finally{await mf.dispose()}
