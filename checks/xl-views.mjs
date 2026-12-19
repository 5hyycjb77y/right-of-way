// Run from the game root after build.sh --web. Uses the existing CDP runner.
// --bench can also run from an unchanged R1 web build for paired measurements.
import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {join} from "node:path";
import {startServer,withChrome} from "./web.mjs";

const out=process.env.ROW_RESULT_DIR??"checks/out/xl-views";
mkdirSync(out,{recursive:true});
const server=await startServer();
try{
 await withChrome(async({call,evaluate,waitFor,product,errors})=>{
  const bench=process.argv.includes("--bench"),tier=bench?"low":"standard";
  const size=(width,height)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
  if(bench)await call("Page.addScriptToEvaluateOnNewDocument",{source:`
   window.calls=0;
   for(const name of ["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"]){
    const gl=WebGL2RenderingContext.prototype,draw=gl[name];
    gl[name]=function(...args){window.calls++;return draw.apply(this,args)};
   }`});
  await call("Page.navigate",{url:server.origin+"/?map=works-xl&test=1&bench="+tier+"&tier="+tier});
  await waitFor("!!window.xl");
  if(bench){
   const manifest=JSON.parse(readFileSync("dist/web/manifest.json","utf8"));
   const bytes=id=>manifest.files[id].bytes;
   const shell=bytes("index.html")+bytes(manifest.entry)+manifest.entryPreloads.reduce((n,id)=>n+bytes(id),0);
   const chunk=Object.keys(manifest.files).find(id=>id.includes("chunk-screen-")&&readFileSync(join("dist/web",id),"utf8").includes("launchXL"));
   assert(chunk&&!manifest.entryPreloads.includes(chunk));
   await evaluate("xl.go(1,5);xl.sample(700)");
   await call("Emulation.setCPUThrottlingRate",{rate:4});
   const info=await evaluate(`(()=>{
    const gl=document.querySelector('#xl canvas').getContext('webgl2');
    const renderer=gl.getExtension('WEBGL_debug_renderer_info');
    window.calls=0;xl.sample(701);
    return {calls:window.calls,renderer:renderer&&gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL),
     buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],stats:xl.stats?.()};
   })()`);
   const result={product,tier,shell,chunk,bytes:bytes(chunk),gzip:gzipSync(readFileSync(join("dist/web",chunk)),{level:9}).length,
    course:1,mask:5,tick:701,cpuThrottle:4,...info,...await evaluate("xl.bench()")};
   console.log(result);
   writeFileSync(join(out,"bench.json"),JSON.stringify(result,null,2)+"\n");
  }else{
   const still=async name=>{
    await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    const image=await call("Page.captureScreenshot",{format:"png"});
    writeFileSync(join(out,name+".png"),Buffer.from(image.data,"base64"));
   };
   await size(1520,940);
   await evaluate("document.querySelector('#xl article nav button:last-child').click();document.querySelector('#xlMap').click()");
   assert.equal(await evaluate("document.querySelectorAll('#xlGuide [data-site^=T]').length"),24);
   assert.equal(await evaluate("document.querySelectorAll('#xlDistrict option').length"),8);
   await still("08-map");
   await evaluate("document.querySelector('#xlGuide').close()");
   await size(1280,800);
   await evaluate("xl.go(4,0); xl.sample(2338)");
   assert.equal(await evaluate("xl.game.yard.cue(xl.game.drivers[0]).phase"),"warning");
   await still("09-warning");
   // The test-only chase camera has the same lens, height and lead as
   // the game. Sample a single cab at fixed poses without the HUD.
   const poses=[
    ["00-flyover",255,[-305,-353,276,0,10,0]],
    ["01-crane-yard",800,[-55,150,-1,.05]],
    ["02-crossdock",170,[-182,-34,-1,1]],
    ["03-rail-spur",1510,[-204,-132,0,-1]],
    ["04-channel",930,[-40,10,1,0]],
    ["05-forge",270,[183,10,1,-.02]],
    ["06-batch",1110,[163,-150,1,-.09]],
    ["07-dig",220,[188,150,32,24]],
    ["10-leaf-down",130,[-26,10,1,0]],
    ["11-gondola",245,[-126,150,-1,.06]],
    ["12-freight",1200,[-265,10,1,-.06]],
    ["13-rolling-rack",285,[-14,-68,1,0]],
    ["14-full-yard",300,[-498,-701,630,20,20,0]],
    ["16-tower",620,[-158,93,62,-224,161,32]],
    ["17-plant",560,[170,-206,41,237,-154,12]],
    ["18-crossing",1500,[-254,-103,36,-198,-163,3]]
   ];
   await evaluate("xl.go(4,0)");
   for(const [name,tick,pose] of poses.sort((a,b)=>a[1]-b[1])){
    const method=pose.length===4?"chase":"shot";
    await evaluate(`xl.sample(${tick});xl.${method}(${pose});xl.${method}(${pose})`);
    const url=await evaluate("document.querySelector('#xl canvas').toDataURL()");
    writeFileSync(join(out,name+".png"),Buffer.from(url.split(",")[1],"base64"));
   }
   console.log(product,poses.length,"yard views, map and amber warning");
  }
  assert.deepEqual(errors,[]);
 });
}finally{await server.close()}
