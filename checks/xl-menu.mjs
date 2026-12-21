import assert from "node:assert/strict";
import {startServer,withChrome} from "./web.mjs";

const srv=await startServer();
try{
 for(const width of [390,1280])await withChrome(async({call,waitFor,evaluate,errors})=>{
  await call("Emulation.setDeviceMetricsOverride",{width,height:width===390?844:800,deviceScaleFactor:1,mobile:width===390});
  await call("Page.navigate",{url:srv.origin+"/"});
  await waitFor("Boolean(window.row?.ready)");
  await evaluate("document.querySelector('#moreBtn').click()");
  await waitFor("!!document.querySelector('#xlPartner')?.offsetWidth");
  assert.deepEqual(await evaluate("Array.from(document.querySelector('#xlPartner').options,x=>x.value).sort()"),
    ["ambulance","broom","hazmat","mixer","pumper","reach","telehandler","tender"]);
  assert.equal(await evaluate("document.querySelector('#xlPartner').value"),"pumper");
  assert(await evaluate("document.querySelector('#moreSheet .sheet-card').scrollWidth<=document.querySelector('#moreSheet .sheet-card').clientWidth+1"));
  const rig=width===390?"ambulance":"telehandler";
  await evaluate("document.querySelector('#xlPartner').value="+JSON.stringify(rig));
  await evaluate("document.querySelector('#moreStation').click()");
  await waitFor("!!document.querySelector('#free #goWalk')");
  assert.equal(await evaluate("new URLSearchParams(location.search).get('other')"),rig);
  await evaluate("document.querySelector('#directorFree').click()");
  assert.match(await evaluate("document.querySelector('#free .speedrow strong').textContent"),new RegExp(rig,"i"));
  await evaluate("document.querySelector('#goWalk').click()");
  await waitFor("!!document.querySelector('#free.walking')");
  assert.deepEqual(errors,[]);
  console.log("XL garage to",rig,"and on foot at",width,"px passed");
 });
}finally{await srv.close()}
