import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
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
const out = resolve(process.env.ROW_RESULT_DIR??'proof/yard'); mkdirSync(out, { recursive: true });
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

const frames=resolve("checks/out/yard-film");mkdirSync(frames,{recursive:true});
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
 const open=async(query,ready="typeof window.yard?.snap === 'function'",w=1280,h=720)=>{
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
 const mode=args.find(a=>a.startsWith("--"))?.slice(2)??"stills";
 if(mode==="royale"||mode==="driven"){
   const driving=mode==="driven",base=driving?"driven-":"";
   const reference=JSON.parse(gunzipSync(readFileSync("proof/"+base+"all-node.json.gz")));
   await open("shift="+mode+"&mode=watch&seed=384&muted=1","!!window.row?.ready");
   const browser=[];
   for(let seed=384;seed<448;seed++){
     const trace=await evaluate("row."+(driving?"drivenTrace":"runTrace")+"("+seed+")");
     assert.deepEqual(trace,reference[seed-384],"Diverged at "+seed);browser.push(trace);
   }
   summary.matches=browser.length;summary.snapshots=browser.flat().length;
   console.log(mode,summary);
   writeFileSync(join(out,base+"all-chrome.json.gz"),gzipSync(JSON.stringify(browser)));
 }else if(mode==="controls"){
   await call("Page.navigate",{url:pathToFileURL(resolve("Yard-fleet.html")).href});
   for(let j=0;j<150;j++){await pause(125);if(await evaluate("!!document.querySelector('main select[aria-label=Machine]')"))break}
   summary.controls=await evaluate(`(()=>{
     const select=document.querySelector("main select[aria-label=Machine]"),counts=[];
     for(let i=0;i<=6;i++){
       select.selectedIndex=i;select.dispatchEvent(new Event('change'));
       const sliders=document.querySelectorAll('main input[type=range]');
       for(const s of sliders){s.value=".5";s.dispatchEvent(new Event("input"))}
       counts.push(sliders.length);
     }
     return counts;
   })()`);
   assert.deepEqual(summary.controls,[2,6,5,5,5,3,0]);
 }else{
   const big=mode==="stills",fit=JSON.parse(readFileSync("proof/yard/fit.json"));
   await open("fleet=1","typeof window.yard?.snap === 'function'",big?1920:1280,big?1080:720);
   summary.motionHash=await evaluate("yard.hash");assert.equal(summary.motionHash,fit.motionHash);
   const save=async(i,f,name,still=false)=>{
     const b=Buffer.from(await evaluate("yard.snap("+i+","+f+","+still+")"),"base64");
     assert(b.length>12000);writeFileSync(name,b);
   };
   if(mode==="film"){
     for(let i=0;i<576;i++){
       await save(Math.floor(i/96),i%96/95,join(frames,String(i).padStart(4,"0")+".jpg"));
       if(i%96===0)console.log("Shot",i/96+1);
     }
     summary.frames=576;
   }else if(mode==="bench"){
     for(const n of [1,2]){
       const row=await evaluate("yard.bench("+n+")");
       console.log(row);summary[n===1?"solo":"split"]=row;
       writeFileSync("checks/out/bench"+n+".jpg",Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:92})).data,"base64"));
     }
   }else if(mode==="preview"){
     for(let i=0;i<6;i++)for(const f of [0,.33,.68,.91])await save(i,f,"checks/out/pose-"+i+"-"+f+".jpg");
   }else{
     mkdirSync("Stills",{recursive:true});
     const names=["Flatbed","Crash-tender","Runway-broom","Reach-stacker","Telehandler","Transit-mixer","Lineup"];
     for(let i=0;i<7;i++){
       const name="Stills/0"+(i+1)+"-"+names[i]+".jpg";
       await save(i,[.64,.04,.48,.218,.32,.6,.1][i],name,true);
       console.log(name);
     }
   }
 }
 assert.deepEqual(errors,[]);
 writeFileSync(join(out,"chrome-"+mode+".json"),JSON.stringify(summary,null,2));
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
