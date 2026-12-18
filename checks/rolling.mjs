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
const frames=resolve('checks/out/rolling');mkdirSync(frames,{recursive:true});
try {
 const product=(await send('Browser.getVersion')).product;
 const {targetId}=await send("Target.createTarget",{url:"about:blank"});
 const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
 const call=(method,params={})=>send(method,params,sessionId);
 await call("Runtime.enable");await call("Page.enable");
 await call("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 const evaluate=async expression=>{
  const r=await call('Runtime.evaluate',{expression,userGesture:true,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'evaluation failed');
  return r.result.value;
 };
 const expected=JSON.parse(readFileSync(join(out,"node.json")));
 const url=pathToFileURL(html).href+"?map=works&shift=royale&seed="+expected.seed;
 async function open(suffix,condition){
  await call("Page.navigate",{url:url+suffix});await pause(520);
  for(let i=0;i<80;i++){if(await evaluate(condition))return;await pause(100)}
  throw Error("No playable surface");
 }
 await open("&mode=solo","!!document.querySelector('#rolling #seats')");
 await evaluate("document.querySelector('#seats').value='4';document.querySelector('#seats').dispatchEvent(new Event('change'))");
 assert.equal(await evaluate("document.querySelectorAll('#crewSelect select').length"),4);
 await evaluate("document.querySelector('#rolling .start').click()");
 await pause(120);
 for(const key of ["1","w","a","x","v"])await call("Input.dispatchKeyEvent",{type:"keyDown",key});
 writeFileSync(join(out,"local.jpg"),Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:91})).data,"base64"));
 await open("&mode=watch&bench=constrained&test=1","Boolean(window.row?.ready)");
 const sample=async (t,i=0)=>Buffer.from(await evaluate("row.screen("+t+","+i+")"),"base64");
 const preview=args.includes("--preview");
 if(!preview){
  const all=JSON.parse(gunzipSync(readFileSync(join(out,"all-node.json.gz"))));
  const browser=[];
  for(let j=0;j<64;j++){
   const hashes=await evaluate("row.runTrace("+(384+j)+")");
   assert.deepEqual(hashes,all[j],"Diverged at seed "+(384+j));browser.push(hashes);
  }
  writeFileSync(join(out,"all-chrome.json.gz"),gzipSync(JSON.stringify(browser)));
  console.log("All",browser.length,"runs matched",browser.flat().length,"snapshots");
 }
 for(let frame=0;frame<720;frame++){
  const s=frame/12,t=s<18?229*s/18:s<28?229+(s-18)*5.3:s<53?282+(s-28):Math.min(330,307+(s-53)*4.6);
  if(preview&&![0,120,220,350,545,575,710].includes(frame))continue;
  const data=await sample(t);
  if([0,120,220,350,545,575,710].includes(frame))writeFileSync(join(out,"shift-"+frame+".jpg"),data);
  if(!preview)writeFileSync(join(frames,String(frame).padStart(5,"0")+".jpg"),data);
 }
 const trace=await evaluate("row.trace"),state=await evaluate("row.state()");
 assert.equal(state.t,330);assert.deepEqual(state.log,expected.log);assert.deepEqual(trace,expected.trace);
 assert.deepEqual(errors,[]);
 writeFileSync(join(out,"chrome.json"),JSON.stringify({product,build:createHash("sha256").update(readFileSync(html)).digest("hex"),seed:expected.seed,trace,state}));
 console.log(product,trace.length,"hashes and",state.log.length,"events matched",state.winner);
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
