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
assert.ok([0,1,2,3].includes(clipPart));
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


 const base=pathToFileURL(html).href+"?map=works&shift=prix&mode=solo&tier=constrained&pick=flatbed";
 const open=async()=>{
  await call("Page.navigate",{url:base});await pause(650);
  for(let i=0;i<120&&!await evaluate("!!document.querySelector('#itemsSwitch')");i++)await pause(100);
  assert(await evaluate("document.querySelector('#itemsSwitch').checked"));
 };
 const snapshot=async name=>writeFileSync(join(out,name+".jpg"),Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:87})).data,"base64"));
 await open();await snapshot("setup");
 await evaluate("document.querySelector('#gp details').open=true");
 assert.equal(await evaluate("document.querySelectorAll('[data-bind]').length"),6);
 await evaluate("document.querySelector('[data-bind]').value='KeyY';document.querySelector('[data-bind]').dispatchEvent(new Event('change'))");
 assert(await evaluate("document.querySelector('[data-item-guide]').innerText.includes('Y / R / T')"));
 await evaluate("document.querySelector('#otherTrack').click()");
 assert(await evaluate("document.querySelector('#gp h2').innerText.toUpperCase().includes('FIRST BELL')"));
 await evaluate("document.querySelector('#otherTrack').click();document.querySelector('#actions .go').click()");
 await pause(700);
 const press=async code=>call('Input.dispatchKeyEvent',{type:'keyDown',code,key:code.replace('Key','')});
 await press('KeyW');await pause(1200);await press('KeyL');await pause(100);
 await snapshot("driver");
 await open();await evaluate("Array.from(document.querySelectorAll('#actions button')).find(b=>b.innerText.includes('Yard Cup')).click()");
 await pause(750);await snapshot("cup");
 assert.deepEqual(errors,[]);console.log(product,"Casual defaults, six bindings, remapping, course selection, driver and cup started");
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
