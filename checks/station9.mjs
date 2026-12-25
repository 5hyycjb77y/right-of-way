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
  const live=args.includes("--live");
  await call("Page.navigate",{url:(server?server.origin+"/":pathToFileURL(html).href)+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed"+(live?"":"&bench=constrained&test=1")});
  const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.startsWith("Key")?code.slice(-1).toLowerCase():code});
  const tap=async code=>{await key(code);await key(code,false)};
  if(live){
   await waitFor("document.querySelector('#free .prompt')?.textContent.includes('Park in bay')");
   await key("KeyW");await waitFor("document.querySelector('.prompt')?.textContent.includes('Release W now')");await key("KeyW",false);
   await waitFor("!document.getElementById('goWalk').disabled");await snap("live-park.jpg");
   await tap("KeyE");await waitFor("document.querySelector('#free.walking')");
   await key("KeyW");await waitFor("document.getElementById('goDrive').hidden");await key("KeyW",false);
   await key("KeyS");await waitFor("!document.getElementById('goDrive').hidden");await key("KeyS",false);
   await tap("KeyE");await waitFor("!document.querySelector('#free.walking')");
   console.log("Live park, exit, leave cab range, return and reboard passed");
  }else{
   await waitFor("!!window.hero");
   const step=async(n,k)=>{
    if(k)await key(k);const state=await evaluate("hero.stepTicks("+n+")");
    if(k)await key(k,false);
    return state;
   };
   const walk=async(axis,target)=>{
    let p=(await step(0)).station.walk;
    for(let i=0;i<8;i++){
     const diff=target-p[axis];if(Math.abs(diff)<.035)return p;
     const speed=p.y>63.4&&p.y<68?1.32:2.25;
     const count=Math.max(1,Math.round(Math.abs(diff)*60/speed));
     const state=await step(count,"Key"+(axis==="x"?(diff>0?"D":"A"):(diff>0?"W":"S")));
     if(Math.abs(state.station.walk[axis]-p[axis])<.001)break;
     p=state.station.walk;
    }
    await snap("blocked.jpg");throw Error("Blocked walking "+axis+" to "+target+" at "+JSON.stringify(p));
   };
   const x=v=>walk("x",v),y=v=>walk("y",v);
   const start=await step(0);await snap("road.jpg");
   await tap("KeyE");let p=(await step(1)).station.walk;
   assert.equal(p.near,0);await snap("exit.jpg");
   await step(60,"KeyD");assert((await step(0)).station.walk.x<72,"cannot walk through flatbed");
   await y(18);await x(79);await tap("KeyE");assert((await step(1)).station.walk,"no remote boarding");
   await tap("KeyM");await step(0);await snap("map.jpg");await tap("KeyM");
   await x(85.5);await y(23.76);await snap("board.jpg");
   await tap("KeyE");let state=await step(1);assert.equal(state.follow,1);assert(!state.station.walk);
   await step(100,"KeyW");await tap("KeyE");assert(!(await step(1)).station.walk);
   state=await step(240);assert(state.units[1].pose.y>start.units[1].pose.y);
   await tap("KeyE");p=(await step(1)).station.walk;assert.equal(p.near,1);
   await x(79);await y(18);await x(71.28);await y(15.17);await tap("KeyE");state=await step(1);
   assert.equal(state.follow,0);assert.deepEqual(state.units[0].pose,start.units[0].pose);assert(!state.station.walk);
   console.log("Roadside exit, walk around flatbed, board and drive pumper, park, walk back and reclaim flatbed passed");
   // Bay 3's door folds for the truck on the way in and again on the way out, and the driver may have to wait for it.
   for(let i=0;i<60&&(await step(0)).units[0].pose.y<49500;i++)await step(20,"KeyW");state=await step(250);assert(state.station.parked);const park=state.units[0].pose;
   for(const [id,door,lower,turn,upper,end] of [[1,61.431,64.73,67.45,66.09,62.55],[2,84.57,66.05,89.6,64.73,84.85]]){
    await tap("KeyE");const cab=(await step(1)).station.walk;
    await y(61.8);await x(door);await y(lower);
    await x(turn-2.0);await step(4);await snap("stairs"+id+".jpg");
    await x(turn);await y(upper);p=await x(end);
    assert.equal(p.z,3.962);assert.equal(p.rise,23);await step(12);await snap("top"+id+".jpg");
    await tap("KeyE");assert((await step(0)).station.walk);
    await x(turn);await y(lower);await x(door);await y(61.8);await x(cab.x);await y(cab.y);
    await tap("KeyE");state=await step(1);assert(!state.station.walk);assert.deepEqual(state.units[0].pose,park);
    console.log("Stair",id,"free ascent and descent passed");
   }
   assert((await step(720,"KeyS")).units[0].pose.y<45000);
   assert.deepEqual(errors,[]);
  }
 });
}finally{await server?.close()}
