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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=ramp&other=pumper&bench=constrained&test=1"});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };
   await step(145,"KeyW");const parked=await step(430);
   console.log(parked.station.pose,parked.units[0].v);
   assert(parked.station.pose.z>.3);assert.equal(parked.units[0].v,0);
   await tap("KeyE");const out=await step(1);assert(out.station.walk);
   const climb=await step(65,"KeyW");await snap("walk.jpg");assert(climb.station.walk.z>.2);
   assert.equal(climb.station.walk.rise,0);assert(Math.abs(climb.station.walk.z-out.station.walk.z)>.01);
   await step(65,"KeyS");await tap("KeyE");assert(!(await step(1)).station.walk);
   assert.deepEqual(errors,[]);console.log("Grade park, dismount, walk and reboard passed");
 });
}finally{await server?.close()}
