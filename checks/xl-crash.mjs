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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=short&other=pumper&bench=constrained&test=1"});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };

   const start=await step(0);assert.equal(start.station.pose.x,270);
   await snap("short.jpg");
   const air=await step(502,"KeyW");assert.equal(air.jump.phase,"air");await snap("short-air.jpg");
   const strike=await step(20,"KeyW");assert(strike.wrecked);assert.equal(strike.salvage.down,1);await snap("strike.jpg");
   const hit=await step(39);await snap("collapse.jpg");
   await tap("Escape");assert.deepEqual((await step(50)).jump,hit.jump);await tap("Escape");
   const end=await step(220);assert.equal(end.jump.phase,"held");assert.equal(end.salvage.down,1);await snap("wreck.jpg");
   assert.deepEqual(errors,[]);console.log("Short launch, roof failure, pause and wreck passed");
 });
}finally{await server?.close()}
