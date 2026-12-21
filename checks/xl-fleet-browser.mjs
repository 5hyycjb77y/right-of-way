import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {startServer,withChrome} from "./web.mjs";

const dir=resolve(process.env.ROW_RESULT_DIR??"checks/out/xl-fleet");
mkdirSync(dir,{recursive:true});
const server=process.argv.includes("--web")?await startServer():null;
const url=server?server.origin+"/":pathToFileURL(resolve("ROW-Quick.html")).href;
try{
 await withChrome(async({call,evaluate,waitFor})=>{
  const snap=async name=>{
   const {data}=await call("Page.captureScreenshot",{format:"jpeg",quality:86});
   assert(data.length>16000);writeFileSync(join(dir,name+".jpg"),Buffer.from(data,"base64"));
  };
  const key=(k,d=true)=>call("Input.dispatchKeyEvent",{type:d?"keyDown":"keyUp",code:"Key"+k,key:k.toLowerCase()});
  const tap=async k=>{await key(k);await key(k,false)};
  const step=n=>evaluate("hero.stepTicks("+n+")");
  const rigs=["pumper","ambulance","hazmat","tender","reach","broom","telehandler","mixer"];
  for(const [i,rig] of rigs.entries()){
   await call("Page.navigate",{url:url+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed&bench=constrained&test=1"+(i?"&other="+rig:"")});
   await waitFor("window.hero?.state().units[1].t==='"+rig+"'");
   const start=await step(0);assert.equal(start.follow,0);
   await tap("V");let state=await step(1);assert.equal(state.follow,1);
   assert(await evaluate("!document.querySelector('#goWalk').disabled"));
   await key("W");state=await step(120);await key("W",false);state=await step(240);
   assert(state.units[1].pose.y>start.units[1].pose.y);assert.equal(state.units[1].v,0);
   assert.deepEqual(state.units[0].pose,start.units[0].pose);
   const parked=state.units[1].pose;
   await tap("E");state=await step(1);
   assert.equal(state.station.walk?.near,1,"cab on "+rig);
   await tap("E");state=await step(1);
   assert.equal(state.follow,1);assert(!state.station.walk);
   if(i<3){
    await evaluate("document.querySelector('#free .pit').click()");
    for(const type of ["keyDown","keyUp"])await call("Input.dispatchKeyEvent",{type,code:"Space",key:" "});
    state=await step(240);
    assert(Object.values(state.units[1].q).some(v=>v>0),"equipment failed on "+rig);
    assert(await evaluate("document.querySelector('#free .gates span').textContent.includes('Station 9')"));
    if(rig==="ambulance"){
     await evaluate("document.querySelector('[data-tool=doorR]').click()");state=await step(120);
     await evaluate("document.querySelector('[data-tool=cot]').click()");state=await step(120);
     assert.equal(state.units[1].q.cot,1);
    }
    await snap("xl-"+rig);
    await tap("H");assert(await evaluate("getComputedStyle(document.querySelector('#free footer')).display==='none'"));await tap("H");
    await evaluate("document.querySelector('#free .stow').click()");
    if(rig==="ambulance"){
     state=await step(45);const q=state.units[1].q;
     assert(q.cot>0&&q.cot<1&&q.doorL>=1/3&&q.doorR>=1/3);
    }
    state=await step(240);
    assert(!state.units[1].locked&&Object.values(state.units[1].q).every(v=>v===0));
   }
   await tap("V");state=await step(1);assert.equal(state.follow,0);assert.deepEqual(state.units[1].pose,parked);
   assert(await evaluate("!!document.querySelector('#goWalk')"));
   console.log("PASS",rig,parked.y,state.units[1].q);
  }
 });
}finally{await server?.close()}
