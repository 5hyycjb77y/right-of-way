import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {withChrome,startServer} from "./web.mjs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const dir="checks/out/demo";mkdirSync(dir,{recursive:true});
const server=await startServer();
try{
 await withChrome(async({call,waitFor,evaluate,product,pause})=>{
  console.log(product);
  async function snap(name,format="png"){
   const r=await call("Page.captureScreenshot",{format,...(format==="jpeg"?{quality:91}:{})});
   writeFileSync(dir+"/"+name+"."+format,Buffer.from(r.data,"base64"));
  }
  await call("Page.navigate",{url:server.origin+"/"});
  await waitFor("window.row?.ready && document.querySelector('#demo-tile')");
  await pause(2800);await snap("door");
  await call("Page.navigate",{url:pathToFileURL(resolve("dist/Demolition-Day.html")).href+"?capture"});
  await waitFor("window.demo");await pause(350);await snap("menu");
  await evaluate("document.querySelector('#solo').click()");
  await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
  await waitFor("demo.stats().tick>145");await snap("drive");
  await call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
  await call("Page.navigate",{url:server.origin+"/demo-day.html?capture"});
  await waitFor("window.demo && demo.stats().tick===0");
  for(const [name,t] of [["row",48],["topple",180],["road",359],["shed",805],["clear",1260],["photo",1365]]){
   const result=await evaluate("demo.seek("+t+",'"+(name==="topple"||name==="shed"?"auto":"race")+"')");console.log(name,result);assert(result.calls<=8);
   if(name==="road")assert.deepEqual(result.chain,[5,5]);
   if(name==="photo")assert(result.photo&&result.gap===1);
   await snap(name);
  }
  const resources="performance.getEntriesByType('resource').filter(r=>/demolition-.*[.]json/.test(r.name)).map(r=>r.name)";
  assert.deepEqual(await evaluate(resources),[]);
  for(const [site,t,caption] of [["silo",586,"Silo domino"],["portal",526,"Gable falling outward"],["deck",522,"Deck pancake"]]){
   await call("Page.navigate",{url:server.origin+"/demo-day.html?capture&building="+site});
   await waitFor("window.demo && demo.stats().building==='"+site+"'");
   const urls=await evaluate(resources);
   assert.equal(urls.length,1);assert(urls[0].includes("demolition-"+site+"-"));
   const result=await evaluate("demo.seek("+t+",'auto')");
   assert(result.calls<=8);
   assert((await evaluate("document.querySelector('#call').textContent")).includes(caption));
   await snap(site);console.log("Verified one asset and caption",site,caption,result);
  }
  if(process.env.CAPTURE==="deck"){
   mkdirSync(dir+"/deck",{recursive:true});
   let i=0;
   for(const [start,n,mode,step] of [[125,54,"race",3],[368,38,"race",2],[444,126,"tide",1],[570,90,"auto",2],[750,43,"race",2],[1150,85,"race",2]]){
    for(let j=0;j<n;j++){
     await evaluate("demo.seek("+(start+j*step)+",'"+mode+"')");
     await snap("deck/"+String(i++).padStart(3,"0"),"jpeg");
    }
   }
   console.log("Deck frames",i);
  }
  await call("Page.navigate",{url:pathToFileURL(resolve("dist/Demolition-Day-deck.html")).href+"?capture"});
  await waitFor("window.demo && demo.stats().building==='deck'");
  // Advance the local watch clock in 100 ms steps. All replay and physics ticks
  // still run, including the photo timer and both halves of the reel.
  await evaluate(`{
   const next=window.requestAnimationFrame.bind(window);window.restoreClock=()=>window.requestAnimationFrame=next;
   let t=performance.now();
   window.requestAnimationFrame=cb=>next(()=>cb(t+=100));
   document.querySelector('#watch').click();
  }`);
  await waitFor("demo.stats().tick>30");
  assert.deepEqual(await evaluate(resources),[]);
  console.log("Standalone deck runs offline");
  await waitFor("!document.querySelector('#panel').hidden&&!document.querySelector('#reel').hidden",40000);
  assert.equal(await evaluate("document.querySelector('#title').textContent"),"Tide wins");
  await evaluate("window.restoreClock();document.querySelector('#reel').click()");
  for(const name of ["Tide","Amber"]){
   await waitFor("!document.querySelector('#film').hidden&&document.querySelector('#caption').textContent==='"+name+" • Deck pancake'",9000);
   await snap("local-"+name);
  }
  console.log("Local two-bank reel led with Tide, then Amber");
  await call("Page.navigate",{url:server.origin+"/demo-day.html"});
  await waitFor("!!document.querySelector('#solo')?.onclick");
  await evaluate("window.fetch=async()=>new Response('{}');document.querySelector('#site').value='portal';document.querySelector('#solo').click()");
  await waitFor("document.querySelector('#status').innerText.includes('verify')");
  assert(await evaluate("document.querySelector('#hud').hidden"));
  console.log("Altered building refused before play");
  if(process.env.CAPTURE==="rivals"){
   await call("Page.navigate",{url:server.origin+"/demo-day.html?capture"});
   await waitFor("window.demo");
   mkdirSync(dir+"/rivals",{recursive:true});
   let i=0;
   for(const [start,n,mode] of [[50,66,"race"],[182,57,"auto"],[365,40,"race"],[762,53,"auto"],[1190,90,"race"],[1365,66,"race"]]){
    for(let j=0;j<n;j++){
     await evaluate("demo.seek("+Math.min(1365,start+j*2)+",'"+mode+"')");
     await snap("rivals/"+String(i++).padStart(3,"0"),"jpeg");
    }
   }
  }
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await call("Page.navigate",{url:server.origin+"/demo-day.html?capture&tier=low"});
  await waitFor("window.demo && demo.stats().low");
  await call("Emulation.setCPUThrottlingRate",{rate:4});
  await evaluate("document.getElementById('solo').click()");
  await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
  const fps=await evaluate(`new Promise(resolve=>{const a=[];function sample(t){a.push(t);if(t-a[0]<5200)requestAnimationFrame(sample);else resolve({fps:(a.length-1)*1000/(t-a[0]),frames:a.length,...demo.stats()})}requestAnimationFrame(sample)})`);
  assert(fps.calls<=8);console.log("390x844, CPU 4x",fps);await snap("phone");
 });
}finally{await server.close()}
