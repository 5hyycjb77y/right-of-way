// Sample a real, drawn frame stream. Chrome emulation is not a physical phone.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {startServer,withChrome} from "./web.mjs";
const server=await startServer(),dir=process.env.ROW_SHOTS??"checks/out/ultra";
mkdirSync(dir,{recursive:true});
try{
 await withChrome(async({call,evaluate,waitFor,pause,errors,product})=>{
  const nav=path=>call("Page.navigate",{url:server.origin+"/"+path});
  const size=(width,height,mobile)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
  const snap=async name=>writeFileSync(dir+"/"+name+".png",Buffer.from((await call("Page.captureScreenshot",{format:"png"})).data,"base64"));
  await call("Page.addScriptToEvaluateOnNewDocument",{source:`
    let draws=0;
    for(const name of ["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"]){
     const proto=WebGL2RenderingContext.prototype,original=proto[name];
     proto[name]=function(...args){draws++;return original.apply(this,args)};
    }
    window.sample=()=>new Promise(resolve=>{
     let previous,rows=[];
     function frame(t){
      if(previous!==undefined)rows.push([t-previous,draws]);
      draws=0;previous=t;
      if(rows.length===180)resolve(rows);else requestAnimationFrame(frame);
     }
     requestAnimationFrame(frame);
    });
   `});
  const software=process.argv.includes("--software");
  await size(1366,768,false);await nav("?tier=low&intro=0");
  await waitFor("window.row?.ready");await pause(2300);await snap("garage");
  await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
  await size(390,844,true);await call("Emulation.setCPUThrottlingRate",{rate:4});
  await nav("?tier=low&intro=0");await waitFor("window.row?.ready");await pause(2700);await snap("phone");
  async function sample(name){
   const rows=await evaluate("window.sample()"),pct=(i,p)=>+rows.map(r=>r[i]).sort((a,b)=>a-b)[Math.ceil(p*rows.length)-1].toFixed(1);
   assert(rows.some(r=>r[1]>0),"No game draws");
   const data={product,name,viewport:"390x844",cpu:4,tier:"low",frames:rows.length,p50:pct(0,.5),p95:pct(0,.95),max:pct(0,1),
    drawCallsP50:pct(1,.5),drawCallsP95:pct(1,.95),drawn:rows.filter(r=>r[1]).length,
    fps:+(1000*rows.filter(r=>r[1]).length/rows.reduce((s,r)=>s+r[0],0)).toFixed(1)};
   console.log(JSON.stringify(data));writeFileSync(dir+"/"+name+".json",JSON.stringify({data,rows}));
  }
  if(!software){
  await evaluate("window.pressed=performance.now();document.getElementById('solo').click()");
  await waitFor("document.querySelector('#stage')?.hidden&&!!document.querySelector('#gp')",80000);
  console.log("Play to GP control ms",Math.round(await evaluate("performance.now()-window.pressed")));
  await pause(2200);await snap("gp");await sample("gp");await snap("gp-driving");
  }
  await nav("?map=works-xl&tier=low");await waitFor("!!document.querySelector('#xl.touch #xlMap')");
  await evaluate("document.querySelector('#xl article nav button:last-child').click();document.querySelector('#go').click()");
  await waitFor("document.querySelector('#xlPad')?.hidden===false");
  await pause(3400);
  const point=await evaluate("(()=>{const r=document.querySelector('#xlPad button:last-child').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await pause(1200);await snap("xl");await sample("xl");await snap("xl-driving");
  console.log("Renderer",await evaluate("(()=>{const c=document.querySelector('#xl>canvas'),gl=c.getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()"));
  await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  assert.deepEqual(errors,[]);
 },{software:process.argv.includes("--software")});
}finally{await server.close()}
