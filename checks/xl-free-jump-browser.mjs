import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {startServer,withChrome} from "./web.mjs";

import {execFileSync} from "node:child_process";
// Replay the actual steering commands from the drive test through the keyboard.
const log=execFileSync("zsh",["checks/run.sh","xl-free-jump-drive"],{encoding:"utf8",env:{...process.env,ROW_SITE_TRACE:"1"}});
const {approachTape,tape}=JSON.parse(log.split("\n").find(line=>line.startsWith("{\"approachTape\"")));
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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed&bench=constrained&test=1"});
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
     const pressed=[throttle<0?"KeyS":throttle?"KeyW":"",steer>0?"KeyA":steer<0?"KeyD":""].filter(Boolean);
     for(const code of pressed)window.dispatchEvent(new KeyboardEvent("keydown",{code,key:code.slice(-1).toLowerCase()}));
     state=window.hero.stepTicks(ticks);
     for(const code of pressed)window.dispatchEvent(new KeyboardEvent("keyup",{code,key:code.slice(-1).toLowerCase()}));
    }
    return state;
   }).toString()+")("+JSON.stringify(cmds)+")");
   const approach=await drive(approachTape);
   assert(approach.station.pose.x>300&&approach.station.pose.x<305);await snap("approach.jpg");
   for(const [n,phase] of [[300,"ramp"],[181,"air"],[60,"roof"],[159,"ground"]]){
    const segment=[];
    for(let remaining=n;remaining>0;){
     const row=tape[0],count=Math.min(remaining,row[0]);
     segment.push([count,row[1],row[2]]);
     remaining-=count;row[0]-=count;if(!row[0])tape.shift();
    }
    const state=await drive(segment);
    assert.equal(state.jump.phase,phase,JSON.stringify(state.station.pose));
    assert.equal(state.salvage.down,0);await snap(phase+".jpg");
   }
   assert.deepEqual(errors,[]);console.log("Keyboard drive from standard XL spawn through roof landing and roll-off passed");
 });
}finally{await server?.close()}
