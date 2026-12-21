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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=yard&other=telehandler&bench=constrained&test=1"});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };
   const start=await step(0);assert.equal(start.yard.props.length,18);await snap("start.jpg");
   const hit=await step(195,"KeyW");await snap("hit.jpg");
   assert.equal(hit.yard.props.filter(p=>!p.resting).length,6);
   const flight=await step(30,"KeyW");await snap("flight.jpg");
   assert(flight.yard.props.some(p=>!p.resting));
   await tap("Escape");await tap("KeyY");assert.deepEqual((await step(100)).yard,flight.yard);await tap("Escape");
   const park=await step(400);await snap("park.jpg");
   assert.equal(park.yard.round.generation,0);
   await tap("KeyE");const foot=await step(1);assert(foot.station.walk);
   await evaluate("document.getElementById('rerack').click()");
   const reset=await step(1);await snap("reset.jpg");
   assert.equal(reset.yard.round.generation,1);
   assert.deepEqual(reset.station.walk,foot.station.walk);
   assert.deepEqual(reset.units.map(u=>u.pose),foot.units.map(u=>u.pose));
   assert(reset.yard.props.every(p=>p.resting));
   assert.deepEqual(reset.yard.props.map(p=>[p.east,p.north]),start.yard.props.map(p=>[p.east,p.north]));
   await tap("KeyE");await step(2);await key("KeyY");assert.equal((await step(30)).yard.round.generation,2);
   await key("KeyY",false);
   assert.deepEqual(errors,[]);
   console.log("Scatter drive, pause, on-foot reset, reboard and held-key isolation passed");
 });
}finally{await server?.close()}
