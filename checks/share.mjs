import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Run under the supplied heavy.sh wrapper. All pages share one disposable test profile.
const args = process.argv.slice(2);
const clipPart=Number(args.find(a=>a.startsWith('--clip-part='))?.split('=')[1]??0);
assert.ok([0,1,2].includes(clipPart));
const smoke = args.includes('--smoke'),playOnly=args.includes('--playtest');
const only=args.find(a=>a.startsWith("--only="))?.slice(7).split(",");
const html = resolve(args.find(x => !x.startsWith('--')) ?? 'Right-of-Way.html');
mkdirSync("checks/out",{recursive:true});
const out = resolve(process.env.ROW_RESULT_DIR??'proof'); mkdirSync(out, { recursive: true });
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = mkdtempSync(join(tmpdir(),'row-v4-test-'));
const downloads=mkdtempSync(resolve('checks/out','save-'));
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

const race=args.includes('--prix'),clip=args.includes('--film'),tier=args.includes('--standard')?'standard':'constrained';
const frames=resolve('checks/out/frames-'+(race?'race':'relay'));mkdirSync(frames,{recursive:true});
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
 await send("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:downloads});
 const silent=args.includes("--silent-export");
 const run=async muted=>{
  await call('Page.navigate',{url:pathToFileURL(html).href+"?map=works&mode=watch&bench=constrained&test=1&shift=prix&muted="+Number(muted)});
  await pause(650);
  for(let n=0;n<220&&!await evaluate('Boolean(window.row?.ready)');n++)await pause(200);
  const end=await evaluate("row.endTick()");
  await evaluate("row.sound("+!muted+")");await pause(500);
  for(let t=300;t<end+300;t+=300){
   await evaluate("row.prix("+Math.min(t,end)+").length");
   if(t===300||t===900||t===9000)await pause(300);
  }
  const trace=await evaluate("row.trace"),tape=await evaluate("row.tape()");
  assert.equal(trace.length,end);
  console.log(muted?"muted":"audible",end,await evaluate("row.status()"));
  return {trace,tape};
 };
 if(args.includes("--muted")){
  const quiet=await run(true);writeFileSync("checks/out/quiet.json",JSON.stringify(quiet));console.log("Quiet reference saved");
 }else{
 const quiet=JSON.parse(readFileSync("checks/out/quiet.json","utf8")),live=await run(false);assert.deepEqual(quiet.trace,live.trace);assert.equal(quiet.tape,live.tape);
 console.log("Same inputs, events and every hash");
 writeFileSync(join(out,"prix-ticks.json.gz"),gzipSync(JSON.stringify(live.trace)));
 if(silent)await evaluate("AudioContext.prototype.createMediaStreamDestination=undefined");
 await evaluate("void row.finish()");
 for(let j=0;j<360&&!await evaluate("!!document.querySelector('#actions .go')");j++){
  if(j===35||j===70||j===95)writeFileSync(join(out,"replay-"+j+".jpg"),Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:88})).data,"base64"));
  await pause(200);
 }
 const state=await evaluate("row.status()");console.log(state);
 assert(state.bytes>50000);assert.deepEqual(state.failed,[]);assert(state.played.length);
 assert(await evaluate("document.querySelector('#actions .go').textContent.includes('Share')"));
 const label=await evaluate("document.querySelector('#actions .go').textContent");
 assert(label.includes(silent?"silent":"sound"),label);
 console.log(label);
 await evaluate("document.querySelector('#actions .go').click()");
 for(const file of ["Finish.webm","Finish.json"]){
  const p=join(downloads,file);for(let i=0;i<80&&!existsSync(p);i++)await pause(125);
  assert(existsSync(p),file);writeFileSync(silent?"checks/out/"+file:file,readFileSync(p));
 }
 const tape=readFileSync(silent?"checks/out/Finish.json":"Finish.json","utf8");assert.equal(tape,await evaluate("row.tape()"));
 writeFileSync(join(out,"prix.json.gz"),gzipSync(tape));
 assert.deepEqual(errors,[]);
 writeFileSync(join(out,silent?"silent.json":"export.json"),JSON.stringify({product,build:createHash("sha256").update(readFileSync(html)).digest("hex"),ticks:live.trace.length,sameMuted:true,share:true,state},null,2));
 console.log("Share produced both files");
 }
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
