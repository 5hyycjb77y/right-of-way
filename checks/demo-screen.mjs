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
  if(process.env.CAPTURE){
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
