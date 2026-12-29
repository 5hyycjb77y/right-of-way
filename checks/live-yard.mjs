// Use real trip saves in Chrome's disposable profile. No game-side warps.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {writeFileSync,mkdirSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const {withChrome,startServer}=await import(pathToFileURL(resolve("checks/web.mjs")));
const hosted=process.argv.includes("web"),phone=process.argv.includes("phone");
const out=process.env.PROOF||"checks/out/yard-"+(hosted?"web":"offline")+(phone?"-phone":"");
mkdirSync(out,{recursive:true});
const server=hosted?await startServer():null;
const page=(server?server.origin+"/":pathToFileURL(resolve("Right-of-Way.html")).href)+"?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&other=pumper&start=dig-west&bench=constrained&test=1&seed=5308"+(phone?"&touch=1&tier=low":"");
try{await withChrome(async({call,evaluate:ev,waitFor,pause,errors})=>{
 if(!hosted){
  await call("Network.enable");
  await call("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 }
 await call("Emulation.setDeviceMetricsOverride",phone?{width:844,height:390,deviceScaleFactor:1,mobile:true}:{width:1360,height:820,deviceScaleFactor:1,mobile:false});
 if(phone)await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
 const ready=async()=>{await waitFor("!!window.hero&&!window.leaving&&!!document.querySelector('#xlMenu')",90000);await pause(240)};
 const open=async(save)=>{
  const {identifier}=await call("Page.addScriptToEvaluateOnNewDocument",{source:"localStorage.setItem('row.xl.drive.1',"+JSON.stringify(JSON.stringify(save))+")"});
  await ev("window.leaving=true");await call("Page.reload");await ready();
  await call("Page.removeScriptToEvaluateOnNewDocument",{identifier});
 };
 const save=async()=>JSON.parse(await ev("window.dispatchEvent(new Event('pagehide'));localStorage.getItem('row.xl.drive.1')"));
 const shot=async(name,pan,yaw,pitch,zoom)=>{
  await ev("hero.setCamera(0,"+JSON.stringify({mode:"manual",pan,yaw,pitch,zoom,wide:false})+");true");
  await pause(600);await ev("hero.stepTicks(0);true");await pause(170);
  const {data}=await call("Page.captureScreenshot",{format:"jpeg",quality:92});
  writeFileSync(out+"/"+name+".jpg",Buffer.from(data,"base64"));
 };
 await call("Page.navigate",{url:page});await ready();
 const run=async n=>await ev("hero.stepTicks("+n+").machinery");
 const initial=await run(45);
 assert.equal(initial.length,24);assert.equal(initial.filter(s=>s.joints>0).length,16);assert(initial.every(m=>m.t===45));
 const seed=await save();
 async function place(x,y,h,t){
  const body=JSON.parse(seed.body);Object.assign(body.units[0].c.pose,{x:x*1000,y:y*1000,h});
  body.machinery=Array(24).fill(t);body.fair=body.tick=Math.max(t,body.tick);
  if(t===0)delete body.machinery; // previous trips predate the station clocks
  const text=JSON.stringify(body);
  await open({...seed,body:text,sum:createHash("sha256").update(text).digest("hex")});
  const s=await ev("hero.state()");console.log("at",s.units[0].pose.x,s.units[0].pose.y,s.machinery[0].t);
  assert.equal(s.units[0].pose.x,x*1000);assert.equal(s.machinery[0].t,t);
 }
 await place(212,-141,0,0);
 await shot("plant",[8,6,.4],-.79,.31,13);
 const f=await run(480);console.log("held",f.filter(m=>m.held));
 await shot("plant-working",[8,6,.4],-.79,.31,13);
 const actual=await save(),read=JSON.parse(actual.body);
 assert.deepEqual(read.machinery,f.map(m=>m.t));await open(actual);
 assert.deepEqual((await run(0)).map(m=>m.t),read.machinery);
 assert.equal(await ev("hero.state().units[0].pose.x"),212000);
 if(!phone){
  await place(-7,10,0,809);
  const held=await run(30);assert(held[3].held);assert.equal(held[3].t,809);assert.equal(held[0].t,839);
  await shot("bridge-held",[3,0,0],1.32,.35,16);
  await place(-30,10,0,809);const up=await run(110);assert.equal(up[3].phase,"closed");
  await shot("bridge-up",[22,0,4],1.05,.37,36);
  await place(-204,-181,90,1240);await run(315);
  await shot("freight",[14,0,.5],-.72,.27,24);
  await place(-204,143,90,0);await run(76);
  await shot("hoist",[14,0,3],-.6,.19,25);
 }
 assert.deepEqual(errors,[]);console.log("PASS",out,"24 drives, real trip restore, errors",errors);
})}finally{if(server)await server.close()}
