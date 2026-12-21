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
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+"&start=salvage&other=telehandler&bench=constrained&test=1"});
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
   const flatbed=end.units[0].pose;
   let p=(await step(0)).station.walk;
   const walkTo=async (x,y)=>{
    for(let n=0;n<10;n++){
     const a=flatbed.h*Math.PI/180,dx=x-p.x,dy=y-p.y;
     const f=dx*Math.cos(a)+dy*Math.sin(a),l=dy*Math.cos(a)-dx*Math.sin(a);
     if(Math.hypot(dx,dy)<.1)return;
     const forward=Math.abs(f)>Math.abs(l);
     p=(await step(Math.max(1,Math.round(Math.abs(forward?f:l)*60/2.25)),forward?f>0?"KeyW":"KeyS":l>0?"KeyA":"KeyD")).station.walk;
    }
    throw Error(JSON.stringify(p));
   };
   await walkTo(213.7,72.35);await snap("loader.jpg");await walkTo(219.3,72.35);
   assert.equal(p.near,1);await tap("KeyE");
   assert.equal((await step(0)).follow,1);await snap("board.jpg");
   await step(250,"KeyW");assert((await step(5)).cleanup.ready);
   await step(10,"Space");await tap("KeyY");
   assert.match((await step(1)).yard.message,/scoop/);await step(1);assert.equal((await step(0)).cleanup.carry,null);
   await step(25,"Space");assert.equal((await step(30)).cleanup.carry,1);
   await tap("KeyY");const carrying=await step(1);assert.match(carrying.yard.message,/Deliver/);
   assert.equal(carrying.cleanup.carry,1);assert.equal(carrying.yard.round.generation,0);
   await snap("scoop.jpg");await step(180,"KeyS");await step(120);await snap("carry.jpg");
   await key("KeyA");await step(74,"KeyW");await key("KeyA",false);await step(54,"KeyW");
   const stopped=await step(90);assert(stopped.cleanup.ready,JSON.stringify(stopped.cleanup));await snap("ring.jpg");
   await step(1,"Space");const result=await step(45);await snap("delivered.jpg");
   assert.equal(result.cleanup.delivered,1);assert.equal(result.cleanup.carry,null);
   assert.deepEqual(result.units[0].pose,flatbed);
   await tap("KeyY");const hold=await step(1);
   assert.equal(hold.yard.round.generation,1);assert.deepEqual(hold.units.map(u=>u.pose),result.units.map(u=>u.pose));
   const rebuilt=await step(1);assert.equal(rebuilt.yard.round.generation,1);
   assert.equal(rebuilt.cleanup.delivered,0);assert.equal(rebuilt.salvage.down,0);
   assert.equal(rebuilt.yard.round.lastSummary.delivered,1);await snap("rebuilt.jpg");
   assert.deepEqual(errors,[]);
   console.log("Station 9 to demolition, on-foot transfer, scoop cancellation, pickup and delivery passed");
 });
}finally{await server?.close()}
