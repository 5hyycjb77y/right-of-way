// From a patched, rebuilt XL tree run zsh heavy.sh node checks/pumper-ditch.mjs
import assert from "node:assert/strict";
import {startServer,withChrome} from "./web.mjs";
const server=await startServer();
const query="/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&other=pumper&start=west&seed=5308&resume=off&bench=constrained&test=1";
try{await withChrome(async({call,evaluate:ev,errors,pause})=>{
 await call("Page.navigate",{url:server.origin+query});
 for(let i=0;i<600&&!errors.length;i++){
  if(await ev("!!window.hero").catch(()=>false))break;
  await pause(100);
 }
 assert.deepEqual(errors,[]);assert(await ev("!!window.hero"),"Free Drive did not open");
 const tap=async selector=>{
  const sel=JSON.stringify(selector);
  await ev("document.querySelector("+sel+").scrollIntoView({block:'nearest'});true");
  await pause(100);
  const [x,y,visible]=await ev("(()=>{const el=document.querySelector("+sel+"),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [x,y,el.contains(document.elementFromPoint(x,y))]})()");
  assert(visible,"Covered or hidden control "+selector);
  for(const type of ["mousePressed","mouseReleased"])await call("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1});
  await pause(100);
 };
 for(const type of ["keyDown","keyUp"])await call("Input.dispatchKeyEvent",{type,code:"Digit2",key:"2"});
 const route=[[108,1,1],[79,1,0],[15,1,-1],[87,1,0],[13,1,-1],[107,1,0],[112,-1,0]];
 const arrival=await ev("hero.driveKeys("+JSON.stringify(route)+")");
 assert.equal(arrival.follow,1);assert.equal(arrival.units[1].t,"pumper");
 assert.equal(arrival.units[1].v,0);assert(arrival.station.pose.supported);
 assert(Math.abs(arrival.station.pose.x+92)<.1&&Math.abs(arrival.station.pose.y-11)<.1,JSON.stringify(arrival.station.pose));
 await tap("#xlMenu");await tap("[data-xl-tab=drive]");
 await tap("#free footer .pit");await tap('[data-tool="shutterTail"]');
 assert.equal(await ev("hero.stepTicks(61).units[1].q.shutterTail"),1);
 await tap("#free footer .pit");
 await ev("hero.stepTicks(3018-hero.state().fairTick);true");
 await tap("[data-xl-tab=town]");await tap("#creek > summary");await tap("#ditchSurvey > summary");
 const text=sel=>ev("document.querySelector("+JSON.stringify(sel)+").textContent");
 assert.match(await text("#deployDitch"),/NE · 13.77 L/);
 await tap("#deployDitch");
 assert.equal(await text("#pumpDitch"),"Stop pump");
 assert.equal(await ev("document.querySelector('#deployDitch').hidden"),true);
 await ev("hero.stepTicks(36);true");
 assert.match(await text("#ditchSurvey small"),/held · 0\.60 L pumped/);
 await tap("#ditchSurvey > summary");await ev("hero.stepTicks(6600-hero.state().fairTick);true");
 await tap("#ditchSurvey > summary");
 assert.equal(await text("#ditchSurvey small"),"26.75 L held · 13.77 L pumped");
 assert.equal(await text("#pumpDitch"),"Pump to creek");
 assert.deepEqual(errors,[]);console.log("PASS North Road Pumper delivery",arrival.station.pose,"13.77 L pumped");
})}finally{await server.close()}
