import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {startServer,withChrome} from "./web.mjs";

const args=process.argv.slice(2);
const html=resolve(args.find(x=>!x.startsWith("--"))??"ROW-Quick.html");
const outDir=resolve(process.env.ROW_RESULT_DIR??"checks/out/station9");
mkdirSync(outDir,{recursive:true});
const server=args.includes("--web")?await startServer():null;
try{
 await withChrome(async({call,evaluate,waitFor,errors})=>{
  const snap=async name=>{
    const {data}=await call("Page.captureScreenshot",{format:"jpeg",quality:88});
    assert(data.length>16000);writeFileSync(join(outDir,name),Buffer.from(data,"base64"));
  };
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=winter&bench=constrained&test=1"});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };
   const start=await step(0);await snap("start.jpg");
   assert.equal(start.station.pose.x,445);
   await tap("Escape");assert.equal((await step(60)).fairTick,start.fairTick);await tap("Escape");
   const park=await step(185,"KeyW");await snap("drive.jpg");
   assert(park.station.pose.y>65);
   const stop=await step(450,"KeyW");await snap("stop.jpg");
   assert.equal(stop.station.pose.x,445);
   assert(stop.station.pose.y>83&&stop.station.pose.y<94);
   await step(120);await tap("KeyE");
   const foot=await step(1);assert(foot.station.walk);await snap("walk.jpg");
   await tap("KeyE");assert(!(await step(1)).station.walk);
   await tap("KeyE");const again=await step(1);assert(again.station.walk);
   const back=await step(65,"KeyS");
   assert(back.station.walk.y<again.station.walk.y-2);
   const stroll=await step(240,"KeyW");
   assert.equal(stroll.fairTick,again.fairTick+305);
   // South edge at 93.5 m, with a .24 m avatar radius and one .0375 m step.
   assert(stroll.station.walk.y>93.22&&stroll.station.walk.y<=93.26);
   assert.equal((await step(60,"KeyW")).station.walk.y,stroll.station.walk.y);
   assert.deepEqual(errors,[]);
   console.log("Winter Wheel · drive, pause, wheel perimeter, cab exit and walking passed");
 });
}finally{await server?.close()}
