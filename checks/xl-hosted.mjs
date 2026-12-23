// After build.sh --web: the hosted page must start XL without the exhibits, then fetch each one when it's opened.
import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {startServer,withChrome} from "./web.mjs";
const out="checks/out/xl-hosted";mkdirSync(out,{recursive:true});
const server=await startServer(),report={};
const page=start=>server.origin+"/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&bench=constrained&test=1&start="+start;
try{
 await withChrome(async({call,evaluate,waitFor,errors,pause})=>{
  const shot=async name=>{const jpg=Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:80})).data,"base64");writeFileSync(`${out}/${name}.jpg`,jpg);return jpg.length};
  // "Ready" only means the page has loaded. An empty screen makes an 11 KB picture and a drawn one is over 40.
  const drawn=async(name,least=30000)=>{for(let i=0;i<40;i++){if(await shot(name)>least)return;await pause(250)}throw Error(name+" opened but stayed blank")};
  // The next exhibit only opens once this one has gone from the page, a moment after the button.
  const back=async()=>{await evaluate("document.querySelector('dialog[open] button').click()");await waitFor("!document.querySelector('dialog iframe')",5000)};
  const got=()=>evaluate("performance.getEntriesByType('resource').map(r=>r.name.split('/').pop())");
  const tap=async code=>{for(const type of ["keyDown","keyUp"])await call("Input.dispatchKeyEvent",{type,code,key:code.slice(-1).toLowerCase()})};
  await call("Page.addScriptToEvaluateOnNewDocument",{source:"performance.setResourceTimingBufferSize(2000)"});
  // The trip starts at Station 9. The exhibits open 546 m west, in the mint bay.
  await call("Page.navigate",{url:page("dig-west")});
  await waitFor("!!window.hero",60000);
  report.startMs=Math.round(await evaluate("performance.now()"));report.startMiB=+(server.getBytes()/1048576).toFixed(2);
  const before=await got();
  assert.deepEqual(before.filter(n=>/^station9-(civil|replay|ferry|moon|ring|yard)-/.test(n)),[],"an exhibit came down before anybody opened it");
  report.family=before.filter(n=>/^family-(arthur|esme|aly|ethel)-.*\.glb$/.test(n)).length;assert.equal(report.family,4);
  await shot("start");
  await call("Page.navigate",{url:page("dig")});
  await waitFor("!!window.hero&&location.search.endsWith('=dig')",60000);
  // That start is beside the excavator. The exhibits open in the mint bay, 131 m east, so take the truck and drive there.
  await tap("KeyV");
  await evaluate(`hero.driveKeys(${readFileSync("checks/trip/bay.json","utf8")})`);
  await waitFor("document.querySelector('#afterHours')?.disabled===false",20000).catch(async e=>{
   await shot("dig-not-ready");throw Error("Exhibits stayed shut at the mint bay: "+JSON.stringify(await evaluate("(()=>{const b=document.querySelector('#afterHours'),s=hero.driveState?.()??hero.state?.()??{};return {button:b&&{hidden:b.hidden,disabled:b.disabled,title:b.title},status:document.querySelector('#status')?.textContent,hud:document.body.innerText.slice(0,400),keys:Object.keys(hero).slice(0,30)}})()")),{cause:e})});
  for(const [name,code,title] of [["yard","KeyU","Machine yard"],["replay","KeyJ","Rain shift"]]){
   await tap(code);
   await waitFor(`document.querySelector('dialog[open] iframe[title="${title}"]')?.dataset.ready==="true"`,20000);
   assert((await got()).some(n=>n.startsWith("station9-"+name+"-")),name+" didn't come from the server");
   await drawn(name);
   await back();
  }
  // No connection: say so, and let the player go back.
  await call("Network.enable");await call("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await evaluate("document.querySelector('#civilPhases')?.click()");
  await waitFor("document.querySelector('dialog[open] iframe')?.srcdoc.includes('didn’t download')",8000).catch(async e=>{
   await shot("civil-offline");throw Error("No message without a connection: "+JSON.stringify(await evaluate("(()=>{const d=document.querySelector('dialog[open]'),b=document.querySelector('#civilPhases');return {button:b&&{hidden:b.hidden},dialog:d&&{label:d.ariaLabel,text:d.innerText.slice(0,120),frame:!!d.querySelector('iframe'),srcdoc:d.querySelector('iframe')?.srcdoc.slice(0,200)}}})()")),{cause:e})});
  await drawn("civil-offline",8000);
  await back();
  await call("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await evaluate("document.querySelector('#civilPhases').click()");
  await waitFor("document.querySelector('dialog[open] iframe')?.dataset.ready==='true'&&!document.querySelector('dialog[open] iframe').srcdoc.includes('didn’t download')",20000);
  await drawn("civil");
  report.errors=errors.filter(e=>!/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e));assert.deepEqual(report.errors,[]);
 });
 console.log(report);console.log("Hosted XL passed");
}finally{await server.close()}
