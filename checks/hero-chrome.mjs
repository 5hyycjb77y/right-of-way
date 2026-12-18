import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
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
const out = resolve(process.env.ROW_RESULT_DIR??'proof'); mkdirSync(out, { recursive: true });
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

const frames=resolve("checks/out/film");mkdirSync(frames,{recursive:true});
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
 const open=async(query,ready="!!window.hero",w=1280,h=720)=>{
   await call("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:false});
   await call("Page.navigate",{url:pathToFileURL(html).href+"?map=works&bench=constrained&test=1&"+query});
   await pause(440);
   for(let i=0;i<150;i++){
     if(errors.length)throw Error(errors.at(-1).slice(0,500));
     if(await evaluate(ready))return;
     await pause(150);
   }
   throw Error("Loading timed out "+await evaluate("document.querySelector('#load').textContent"));
 };
 const snap=async(t,shot,name)=>{
   const result=await evaluate("hero.at("+t+","+shot+")");
   const b=await evaluate("hero.frame()");
   writeFileSync(name,Buffer.from(b,"base64"));
   return result;
 };
 if(args.includes("--legacy")||args.includes("--crossdock")){
   if(!args.includes("--crossdock")){
   await open("shift=prix&mode=watch&muted=1","!!window.row?.ready");
   await evaluate("row.prix(row.endTick()).length");
   const trace=await evaluate("row.trace");
   const hashes=JSON.parse(gunzipSync(readFileSync("proof/prix-ticks.json.gz")));
   assert.equal(trace.length,hashes.length);
   for(const [i,h] of hashes.entries())assert.equal(trace[i],h,"Grand Prix tick "+i);
   summary.prix={ticks:trace.length,final:trace.at(-1)};
   console.log("Chrome B4-5 Add2",summary.prix);
   }
   assert(existsSync("checks/out/hero-legacy.js"),"Bundle checks/hero-legacy.ts before the browser regression run");
   {
     await call("Page.navigate",{url:"about:blank"});await pause(400);
     await evaluate(readFileSync("checks/out/hero-legacy.js","utf8")+";true");
     summary.legacy={};
     for(const k of args.includes("--crossdock")?["crossdock-18000"]:["works-events","works-18000"]){
       const tape=gunzipSync(readFileSync("../b41/results/"+k+".json.gz")).toString();
       summary.legacy[k]=await evaluate("Legacy.verify("+JSON.stringify(tape)+")");
       console.log(k,summary.legacy[k]);
     }
   }
 }else if(args.includes("--smoke")){
   const waitFor=async expression=>{
     for(let i=0;i<160;i++){
       await pause(100);
       if(errors.length)throw Error(errors.at(-1));
       if(await evaluate(expression))return;
     }
     throw Error("Timed out on "+expression+" "+await evaluate('document.body.innerText.slice(-500)'));
   };
   const key=async code=>{
     for(const type of ["keyDown","keyUp"])await call("Input.dispatchKeyEvent",{type,code});
   };
   for(const [file,mode] of [["Watch.html","watch"],["Free-drive.html","solo"]]){
     await call("Page.navigate",{url:pathToFileURL(resolve(file)).href});
     await waitFor("new URL(location.href).searchParams.get('mode')==='"+mode+"'&&!!document.querySelector('#free .prompt')");
     summary[mode+"Shortcut"]=await evaluate("document.querySelector('#free header').textContent");
   }
   await call("Page.navigate",{url:pathToFileURL(html).href+"?map=works&shift=prix"});
   await waitFor("document.querySelector('#solo')?.disabled===false");
   assert.equal(await evaluate("document.querySelectorAll('#pick option[value=ambulance]').length"),0);
   const list=await evaluate("(()=>{let s=document.getElementById('event');s.value='free';s.dispatchEvent(new Event('change'));return [...document.getElementById('pick').options].map(o=>o.value)})()");
   assert.deepEqual(list.slice().sort(),["ambulance","hazmat","pumper"]);
   await evaluate("document.getElementById('solo').click()");
   await waitFor("!!document.querySelector('#free .prompt')");
   const status="document.querySelector('#free .prompt').textContent";
   await key("KeyE");await waitFor(status+".includes('90°')");
   summary.door=await evaluate(status);
   await key("KeyE");await waitFor(status+".includes('deployed')");
   await key("KeyV");
   await evaluate("document.querySelector('.pit').click();document.querySelector('[data-tool=tilt]').click()");
   await waitFor(status+".includes('deployed')");
   summary.cab=await evaluate(status);
   await call("Page.navigate",{url:pathToFileURL(html).href+"?map=works&shift=free&mode=solo&pick=hazmat&other=pumper"});
   await waitFor("document.querySelector('#free strong')?.textContent==='Hazmat walk-in'");
   await evaluate("document.querySelector('.pit').click()");
   const gates="document.querySelector('.gates span').textContent";
   await waitFor(gates+".includes('Low Bay clear')");
   summary.nested=await evaluate(gates);
   await evaluate("document.querySelector('[data-tool=mast]').click()");
   await waitFor(status+".includes('deployed')");
   await evaluate("document.querySelector('[data-tool=slideL]').click()");
   await waitFor(gates+".includes('Needle blocked')");
   summary.raised=await evaluate(gates);assert(summary.raised.includes("Low Bay blocked"));
   await open("shift=free&mode=solo");
   const doc=await call("DOM.getDocument");
   const picker=await call("DOM.querySelector",{nodeId:doc.root.nodeId,selector:"#replayFree"});
   await call("DOM.setFileInputFiles",{nodeId:picker.nodeId,files:[resolve("proof/Free-drive.json")]});
   await waitFor("!document.querySelector('#free .tools')");
   const played=await evaluate("hero.replay()");
   assert.deepEqual(played.hashes,JSON.parse(readFileSync("proof/Free-drive.json")).hashes);
   summary.loadedRun={ticks:played.tick,checkpoints:played.hashes.length,final:played.hashes.at(-1)};
   console.log(summary);
 }else if(args.includes("--bench")){
   for(const mode of ["solo","split"]){
     await open("shift=free&mode="+mode);
     const stats=await evaluate("hero.bench(360)");
     const a=stats.times.slice().sort((x,y)=>x-y);
     stats.fps=1000*a.length/a.reduce((x,y)=>x+y,0);stats.p95=a[Math.floor(.95*a.length)];stats.median=a[a.length/2];stats.over20=a.filter(v=>v>20).length;
     console.log(mode,stats.renderer,stats.fps,stats.p95,stats.over20);
     summary[mode]=stats;
     writeFileSync("checks/out/"+mode+".jpg",Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:90})).data,"base64"));
   }
 }else{
   const full=args.includes("--film"),large=args.includes("--stills");
   await open("shift=free&mode=watch&press","!!window.hero",large?1920:1280,large?1080:720);
   if(full){
     for(let i=0;i<600;i++){
       await snap(2*i,-1,join(frames,String(i).padStart(4,"0")+".jpg"));
       if(i%100===0)console.log("frame",i);
     }
   }else{
     for(const [t,shot] of [[0,7],[0,6],[0,5],[100,0],[194,1],[260,1],[355,1],[431,2],[558,2],[665,3],[995,4],[1090,4],[1190,4]]){
       await snap(t,shot,"checks/out/shot-"+t+"-"+shot+".jpg");
     }
   }
   const info=await evaluate("hero.at(1200)"),run=JSON.parse(readFileSync("proof/Free-drive.json"));
   summary.free=info;assert.deepEqual(info.hashes,run.hashes);console.log("Matched",info.hashes.length,info.hashes.at(-1));
 }
 assert.deepEqual(errors,[]);
 writeFileSync(join(out,args.includes("--smoke")?"controls.json":args.includes("--crossdock")?"chrome-crossdock.json":args.includes("--legacy")?"chrome-legacy.json":args.includes("--bench")?"fps.json":"chrome-free.json"),JSON.stringify(summary,null,2));
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
