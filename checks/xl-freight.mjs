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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=freight&bench=constrained&test=1"});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };
   assert.equal((await step(0)).freight.hits,0);await snap("start.jpg");
   const hit=await step(260,"KeyW");assert.equal(hit.freight.hits,1);await snap("hit.jpg");
   await tap("Escape");assert.deepEqual((await step(50)).freight,hit.freight);await tap("Escape");
   await tap("KeyY");const denied=await step(1);
   assert.match(denied.yard.message,/collapse/);assert.equal(denied.yard.round.generation,0);
   const chain=await step(123);assert(chain.freight.hits>1&&chain.freight.falling);await snap("chain.jpg");
   await step(105);await snap("drop.jpg");
   const end=await step(130);assert.equal(end.freight.hits,5);assert(!end.freight.falling);await snap("end.jpg");
   await step(95);await tap("KeyE");assert((await step(1)).station.walk);await snap("walk.jpg");
   await tap("KeyE");assert(!(await step(1)).station.walk);
   assert((await step(105,"KeyS")).station.pose.y<62);
   const backed=await step(240);await tap("KeyY");const fresh=await step(1);
   assert.equal(fresh.yard.round.generation,1);assert.equal(fresh.yard.round.lastSummary.freightDown,5);
   assert.equal(fresh.freight.hits,0);assert.deepEqual(fresh.station.pose,backed.station.pose);
   assert.equal(fresh.tick,backed.tick+1);await snap("restored.jpg");
   const again=await step(480,"KeyW");assert(again.freight.hits>0);
   assert.equal((await step(440)).freight.hits,5);await snap("second.jpg");
   assert.deepEqual(errors,[]);
   console.log("XL Freight · drive, pause, chain, settle, leave cab, reboard, reverse passed");
 });
}finally{await server?.close()}
