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
   await step(0);await snap("start.jpg");
   const crest=await step(220,"KeyW");assert(crest.station.pose.z>1.4);await snap("grade.jpg");
   const ramp=await step(450,"KeyW");assert.equal(ramp.jump.phase,"ramp");assert(ramp.station.pose.pitch>.3);await snap("lip.jpg");
   const air=await step(45,"KeyW");assert.equal(air.jump.phase,"air");assert(air.jump.up>7.3);await snap("air.jpg");
   await tap("Escape");assert.deepEqual((await step(120)).jump,air.jump);await tap("Escape");
   await tap("KeyE");await tap("KeyV");await tap("KeyY");
   const roof=await step(160,"KeyS");assert.equal(roof.jump.phase,"roof");
   assert.equal(roof.station.pose.z,6.475);assert.equal(roof.units[0].v,0);
   assert.equal(roof.follow,0);assert(!roof.station.walk);assert.equal(roof.yard.round.generation,0);
   assert(roof.station.pose.x>=218.49&&roof.station.pose.x<=233.5);
   assert.equal((await step(90)).station.pose.x,roof.station.pose.x);await snap("park.jpg");
   const off=await step(200,"KeyW");assert.equal(off.jump.phase,"ground");assert(off.station.pose.x<205);assert.equal(off.station.pose.z,0);
   assert.equal(off.salvage.down,0);await snap("return.jpg");
   console.log("Graded approach, takeoff, pause, full roof stop, restart and ground return passed");
   assert.deepEqual(errors,[]);
 });
}finally{await server?.close()}
