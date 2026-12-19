import assert from "node:assert/strict";
import {startServer,withChrome} from "./web.mjs";

const server=await startServer();
try{
 await withChrome(async({call,evaluate,waitFor,product})=>{
  await call("Page.addScriptToEvaluateOnNewDocument",{source:`
   const fetchReal=window.fetch;
   const reason=new URLSearchParams(location.search).get("failure");
   window.apiCalls=0;
   window.fetch=(input,opts)=>{
    if(String(input).includes("/api/rooms")){
     window.apiCalls++;
     return Promise.resolve(reason==="1103"?new Response("Cloudflare error 1103",{status:503}):
      Response.json({mode:"offline_fallback"},{status:429}));
    }
    return fetchReal(input,opts);
   };
   window.WebSocket=class{
    static OPEN=1;readyState=1;
    constructor(){setTimeout(()=>this.onclose({code:reason==="1013"?1013:1000,reason}),5)}
    close(){} send(){}
   };
  `});
  for(const reason of ["1103","1013","room_expired","429"]){
   const room=reason==="1013"||reason==="room_expired";
   const params="?map=works&shift=prix&tier=low&pick=telehandler&toys=off&bots=steady&intro=0&failure="+reason;
   await call("Page.navigate",{url:server.origin+"/"+params+(room?"&room="+"a".repeat(32)+"#ticket=test":"")});
   if(!room){
    await waitFor("window.row?.ready && !document.getElementById('solo').disabled");
    await evaluate("document.getElementById('net-create').click()");
    assert.equal(await evaluate("window.apiCalls"),0);
    await evaluate("document.getElementById('solo').click()");
   }
   await waitFor("document.querySelector('#rooms-resting')?.open");
   assert.equal(await evaluate("document.querySelector('#rooms-resting button').textContent"),"Play solo");
   assert.equal(await evaluate("document.querySelector('#rooms-resting h2').textContent"),
    reason==="room_expired"?"This room has ended":"Online rooms are resting");
   if(reason==="429"){
    await evaluate("document.querySelector('#rooms-resting button').click()");
    await waitFor("!!document.getElementById('gp') && document.getElementById('stage')?.hidden");
    const chosen=await evaluate("Object.fromEntries(new URLSearchParams(location.search))");
    assert.equal(chosen.mode,"solo");assert.equal(chosen.pick,"telehandler");
    assert.equal(chosen.toys,"off");assert.equal(chosen.bots,"steady");assert.equal(chosen.room,undefined);
    assert.equal(await evaluate("window.apiCalls"),0);
   }
   console.log(product,reason,"room message passed");
  }
 });
}finally{await server.close()}
