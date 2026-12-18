import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Run under the supplied heavy.sh wrapper. All pages share one disposable test profile.
const args = process.argv.slice(2);
const html = resolve(args.find(x => !x.startsWith('--')) ?? 'Right-of-Way.html');
mkdirSync("checks/out",{recursive:true});
const out = resolve(process.env.ROW_RESULT_DIR??'proof/light'); mkdirSync(out, { recursive: true });
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = mkdtempSync(join(tmpdir(),'row-v4-test-'));
const proc = spawn(chrome, [
  '--headless=new', '--enable-automation', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--log-level=3',
  '--user-data-dir=' + profile, '--remote-debugging-pipe',
  '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-component-update', '--window-size=1280,800', 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
proc.stderr.on("data",chunk=>{if(!String(chunk).includes("DEPRECATED_ENDPOINT")) console.error(String(chunk).slice(0,500))});
let seq = 0, buffer = '';
const exited=once(proc,'exit');
proc.stdio[4].setEncoding('utf8');
const pending = new Map(), errors = [];
proc.once("exit",(code,signal)=>{
  console.log("Chrome exit",code,signal);
  for(const callback of [...pending.values()])callback({error:{message:"Chrome exited",code,signal}});
  pending.clear();
});
proc.stdio[4].on('data', chunk => {
  buffer += chunk.toString();
  for (let i; (i = buffer.indexOf('\0')) >= 0;) {
    const msg = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1);
    if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); }
    if(msg.method==='Runtime.consoleAPICalled' && msg.params.type==='warning')
      console.warn('Browser warning',msg.params.args.map(a=>a.value??a.description).join(' ').slice(0,500));
    if (msg.method === 'Runtime.exceptionThrown' || (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')) {
      const detail = msg.params.exceptionDetails?.exception?.description || msg.params.args?.map(a => a.value).join(' ') || JSON.stringify(msg.params);
      errors.push(detail); console.error('Browser error:', detail.slice(0, 1400));
    }
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  if(proc.exitCode!==null||proc.signalCode!==null)return reject(Error('Chrome has exited'));
  const id = ++seq;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timed out"))},method==='Runtime.evaluate'?480000:30000);
  pending.set(id, m => {clearTimeout(timer);m.error ? reject(Error(JSON.stringify(m.error))) : resolve(m.result)});
  proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
});
const pause = ms => new Promise(r => setTimeout(r, ms));

const summary={sha256:createHash("sha256").update(readFileSync(html)).digest("hex")};
try {
 const product=(await send('Browser.getVersion')).product;
 const {targetId}=await send("Target.createTarget",{url:"about:blank"});
 const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
 const call=(method,params={})=>send(method,params,sessionId);
 await call("Runtime.enable");await call("Page.enable");
 await call("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 const evaluate=async expression=>{
  const r=await call('Runtime.evaluate',{expression,userGesture:true,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'evaluation failed');
  return r.result.value;
 };
 summary.product=product;
 const open=async(query,ready="!!window.row?.ready",w=1280,h=720)=>{
   await call("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:false});
   await call("Page.navigate",{url:pathToFileURL(html).href+"?map=works&"+query});
   await pause(440);
   for(let i=0;i<150;i++){
     if(errors.length)throw Error(errors.at(-1).slice(0,500));
     if(await evaluate(ready))return;
     await pause(150);
   }
   throw Error("Loading timed out "+await evaluate("document.querySelector('#load').textContent"));
 };
 const target=resolve("Stills");mkdirSync(target,{recursive:true});
 const screen=async file=>{
   const b=await call("Page.captureScreenshot",{format:"png",fromSurface:true});
   writeFileSync(file,Buffer.from(b.data,"base64"));
 };
 const base="shift=yard-tag&pick=flatbed&other=tender&muted=1&bench=constrained";
 const mode=args.find(a=>a.startsWith("--"))?.slice(2)??"stills";
 if(mode==="compare"){
   await call("Page.navigate",{url:pathToFileURL(resolve("Compare.html")).href});
   await pause(450);
   summary.cameras=await evaluate(`(async()=>{
     const checked=[];
     for(const b of document.querySelectorAll("button")){
       b.click();
       const images=[...document.images];await Promise.all(images.map(i=>i.decode()));
       if(!images.every(i=>i.naturalWidth===1920&&i.naturalHeight===1080&&i.src.includes(b.textContent+"-")))throw Error("Camera pair");
       checked.push(b.textContent);
     }
     const input=document.querySelector("input");
     input.value="20";input.dispatchEvent(new Event("input"));
     if(!getComputedStyle(document.querySelector("#before")).clipPath.includes("80%"))throw Error("Slider");
     document.querySelectorAll("button")[2].click();input.value="46";input.dispatchEvent(new Event("input"));
     return checked;
   })()`);
   assert.equal(summary.cameras.length,4);
   await pause(250);await screen(resolve("checks/out/comparison.png"));
   for(const n of [0,1]){
     await call("Page.navigate",{url:pathToFileURL(resolve("Compare.html")).href});await pause(320);
     await evaluate("document.querySelectorAll('a')["+n+"].click()");
     await pause(500);
     for(let i=0;i<200&&!await evaluate("!!window.row?.ready");i++)await pause(150);
     assert(await evaluate("!!window.row?.ready"));
     assert.equal(await evaluate("location.search.includes('lightmaps=off')"),n===0);
   }
 }else if(mode==="fps"){
   summary.warmup=90;summary.samples=360;
   for(const pass of ["Before","After"])for(const split of ["solo","split"]){
     const name=split+pass;
     await open(base+"&mode="+split+(pass==="Before"?"&lightmaps=off":""),"!!window.row?.ready",1280,720);
     const stats=await evaluate(`(async()=>{
       const raf=()=>new Promise(r=>requestAnimationFrame(r));
       for(let j=0;j<90;j++)await raf();
       const before=row.stats(),t0=performance.now(),ts=[];
       for(let i=0;i<360;i++){await raf();ts.push(performance.now())}
       const after=row.stats(),ms=ts.at(-1)-t0,dt=ts.slice(1).map((v,i)=>v-ts[i]).sort((a,b)=>a-b);
       return {ms,fps:(after.frames-before.frames)*1000/ms,frames:after.frames-before.frames,simTicks:after.tick-before.tick,p50:dt[179],p95:dt[341],
         draws:after.draws,triangles:after.triangles,crews:after.crews,quality:after.quality,width:document.getElementById('scene').width,height:document.getElementById('scene').height};
     })()`);
     assert(stats.frames>0&&stats.simTicks>0);
     console.log(name,stats);summary[name]=stats;
     await screen(join(out,name+".png"));
   }
 }else if(mode==="items"){
   const tape=JSON.parse(readFileSync("Finish.json"));
   const expected=JSON.parse(gunzipSync(readFileSync("proof/items-ticks.json.gz")));
   await open("shift=prix&mode=watch&test=1&bench=constrained&pick=flatbed&items=1&seed=640&muted=1","!!window.row?.ready");
   const hashes=await evaluate("row.prix(row.endTick());row.trace");
   assert.equal(hashes.length,expected.length);
   for(const [i,h] of hashes.entries())assert.equal(h,expected[i],"Items tick "+i);
   summary.items={ticks:hashes.length,final:hashes.at(-1)};assert.equal(summary.items.final,tape.final);
 }else{
   const cameras={Dock:[-196,19,4.8,-185,10,1.3,32],Bridge:[-26,26,4,-12,15,1.4,36],
     Forge:[173,-5,5.3,195,9,4.8,40],Overhead:[-48,-217,505,0,-30,0,57]};
   summary.cameras=cameras;summary.frames={};
   for(const pass of mode==="standard"?["Standard"]:["Before","After"]){
     const flags=pass==="Before"?"&lightmaps=off":"";
     await open(base.replace("constrained",mode==="standard"?"standard":"constrained")+"&mode=solo&test=1&lightcheck=1"+flags,"!!window.row?.ready&&!!window.lightProbe",1920,1080);
     await evaluate("lightProbe()");
     await evaluate(`document.querySelectorAll("body>*").forEach(e=>{if(e!==document.getElementById('scene')&&!e.contains(document.getElementById('scene')))e.style.setProperty("display","none","important")});true`);
     for(const [name,camera] of Object.entries(cameras)){
       await evaluate("window.lightCamera="+JSON.stringify(camera)+";row.stage('plate')");
       await pause(130);
       const state=await evaluate("lightProbe()");
       if(name==="Dock")console.log(pass,JSON.stringify(state).slice(0,950));
       assert.equal(state.gl,0);assert.equal(state.state,pass==="Before"?"off":"ready");
       if(pass!=="Before"){
         assert.equal(state.yard.matched+state.model.matched,8200);
         assert(state.sun.length>0&&state.sun.every(s=>s.every((v,i)=>Math.abs(v-[16,22,15][i]/Math.sqrt(965))<1e-5)));
       }
       if(pass==="After")assert.deepEqual(state.audit,summary.frames["Before"+name].audit);
       summary.frames[pass+name]=state;
       await screen(join(pass==="Standard"?out:target,name+"-"+pass+".png"));
     }
     if(pass==="After"){
       await send("Browser.setDownloadBehavior",{behavior:"deny"});
       summary.works=await evaluate("row.stage('works-events')");
       assert.equal(summary.works.ticks,900);
       summary.live=await evaluate("lightProbe()");assert.equal(summary.live.gl,0);
       await evaluate("row.stage('blackout')");summary.blackout=await evaluate("lightProbe()");assert.equal(summary.blackout.gl,0);
     }
   }
 }
 assert.deepEqual(errors,[]);
 writeFileSync(join(out,"chrome-"+mode+".json"),JSON.stringify(summary,null,2));
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
