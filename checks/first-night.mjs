import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms();
try{
 const {origin}=await mf.ready;
 const {mkdirSync,writeFileSync}=await import("node:fs");
 const dir="checks/out/first-night";mkdirSync(dir,{recursive:true});
 const snap=async(p,name)=>writeFileSync(dir+"/"+name+".png",Buffer.from((await p.call("Page.captureScreenshot",{format:"png"})).data,"base64"));
 const lobby="document.querySelector('#net-grid')?.innerText.includes('Host')";
 const go=(p,url)=>p.call("Page.navigate",{url});
 const click=(p,id)=>p.evaluate("document.getElementById("+JSON.stringify(id)+").click()");
 await withChrome(async host=>{
  await go(host,origin+"/?intro=0&tier=low");
  await host.waitFor("window.row?.ready");
  await click(host,"net-create");await click(host,"solo");await host.waitFor(lobby);
  const link=await host.evaluate("document.getElementById('net-link').value");
  const friends=[];
  for(let n=1;n<=8;n++){
   const p=await host.profile();friends.push(p);
   if(n===1){
    await p.call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await p.call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
   }
   await go(p,link);await p.waitFor(lobby,7000);
   assert(await p.evaluate("!location.hash&&!location.search.includes('ticket')&&!document.hidden"));
   if(n===1){
    await host.waitFor("document.getElementById('net-start').disabled && document.getElementById('net-start').textContent.includes('Waiting')",3000);
    await snap(host,"loading");await snap(p,"phone");
    assert(await p.evaluate("document.getElementById('net-help').textContent.includes('Swipe')"));
   }
   if(n===4)await snap(host,"four-friends");
  }
  await host.waitFor("document.querySelectorAll('#net-grid .driver').length===8&&!document.getElementById('net-start').disabled",10000);
  const ids=await Promise.all([host,...friends].map(p=>p.evaluate("document.querySelector('#net-grid .me')?.innerText.split(' · ')[0]??'watch'")));
  assert.equal(new Set(ids).size,9);assert.equal(ids[8],"watch");
  assert(await friends[7].evaluate("document.getElementById('net-info').textContent.includes(\"Room's full\")"));
  await snap(friends[0],"phone-full");await snap(host,"full");await snap(friends[7],"watch");
  console.log(host.product,ids,"one link, nine profiles, phone and automatic watch passed");
  await host.evaluate("const mode=document.getElementById('net-mode');mode.value='dash';mode.dispatchEvent(new Event('change'))");
  await host.waitFor("document.getElementById('net-title').textContent.includes('Dash')&&!document.getElementById('net-start').disabled");
  await click(host,"net-start");
  await Promise.all([host,...friends].map(p=>p.waitFor("document.querySelector('#net-card').hidden",8000)));
  await friends[0].waitFor("document.querySelector('#touchPad')&&!document.querySelector('#touchPad').hidden");
  await friends[7].waitFor("document.querySelector('#net-status').textContent.includes('Watching')");
  await snap(friends[0],"touch-race");await snap(friends[7],"watch-race");
  console.log("All nine entered Dock Dash, touch controls and live spectator confirmed");
  await host.waitFor("document.getElementById('net-title').textContent.includes('Flag down')",20000);
  await snap(host,"finish");console.log("Dock Dash finished");
 });
}finally{await mf.dispose()}
