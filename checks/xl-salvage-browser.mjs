import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {startServer,withChrome} from "./web.mjs";

import {execFileSync} from "node:child_process";
// Replay the actual steering commands from the drive test through the keyboard.
const log=execFileSync("zsh",["checks/run.sh","xl-salvage-drive"],{encoding:"utf8",env:{...process.env,ROW_SITE_TRACE:"1"}});
const commands=JSON.parse(log.split("\n").find(line=>line.startsWith("[[")));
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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=salvage&bench=constrained&test=1"});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };
   const initial=await step(0);
   assert.equal(initial.station.pose.x,73);assert.equal(initial.station.pose.y,10);
   await snap("start.jpg");
   await tap("KeyM");await step(0);await snap("map.jpg");await tap("KeyM");
   const drive=cmds=>evaluate("("+((list)=>{
    let state;
    for(const [ticks,throttle,steer] of list){
     const pressed=[throttle?"KeyW":"",steer>0?"KeyA":steer<0?"KeyD":""].filter(Boolean);
     for(const code of pressed)window.dispatchEvent(new KeyboardEvent("keydown",{code,key:code.slice(-1).toLowerCase()}));
     state=window.hero.stepTicks(ticks);
     for(const code of pressed)window.dispatchEvent(new KeyboardEvent("keyup",{code,key:code.slice(-1).toLowerCase()}));
    }
    return state;
   }).toString()+")("+JSON.stringify(cmds)+")");
   let at=0,goal=0,hit;
   for(const [tick,name] of [[510,"road"],[1120,"turn"],[1450,"approach"],[Infinity,"contact"]]){
    const start=at;
    while(at<commands.length&&goal<tick)goal+=commands[at++][0];
    hit=await drive(commands.slice(start,at));await snap(name+".jpg");
   }
   assert.equal(hit.salvage.down,1);assert.equal(hit.freight.hits,0);
   await tap("Escape");assert.deepEqual((await step(50)).salvage,hit.salvage);await tap("Escape");
   assert.equal((await step(42)).salvage.down,2);await snap("collapse.jpg");
   await step(20);await snap("dust.jpg");
   const end=await step(165);assert(end.salvage.bays.slice(0,2).every(b=>b.settled));await snap("end.jpg");
   await tap("KeyE");assert((await step(1)).station.walk);await snap("walk.jpg");
   await tap("KeyE");assert(!(await step(1)).station.walk);
   assert((await step(140,"KeyS")).station.pose.y<83);
   assert.deepEqual(errors,[]);
   console.log("Station 9 drive to East Salvage, pause, collapse, exit, board and reverse passed");
 });
}finally{await server?.close()}
