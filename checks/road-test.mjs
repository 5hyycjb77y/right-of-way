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
const frames=resolve('checks/out/road');mkdirSync(frames,{recursive:true});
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
 const expected=JSON.parse(readFileSync(join(out,"driver.json")));
 const {seed}=expected.clip;
 const base=pathToFileURL(html).href+"?map=works&shift=driven&bench=constrained&test=1&seed="+seed;
 async function open(mode,pick="broom",other="chair"){
  await call("Page.navigate",{url:base+"&mode="+mode+"&pick="+pick+"&other="+other});
  await pause(550);
  for(let n=0;n<170;n++){if(await evaluate("!!window.row?.sample"))return;await pause(125)}
  throw Error("Startup failed "+await evaluate("document.body.innerText.slice(-550)"));
 }
 const snapshot=async name=>writeFileSync(join(out,name+".jpg"),Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:90})).data,"base64"));
 const key=(code,type="keyDown")=>call("Input.dispatchKeyEvent",{type,code});
 if(args.includes("--live")){
  await call("Page.navigate",{url:pathToFileURL(html).href+"?map=works&shift=driven&tier=constrained"});
  await pause(900);
  for(let n=0;n<100&&!await evaluate("!document.querySelector('#split').disabled");n++)await pause(125);
  assert(await evaluate("['driven','royale'].every(id=>Array.from(document.querySelector('#event').options).some(o=>o.value===id))"));
  await evaluate("document.querySelector('#pick').value='mixer';document.querySelector('#other').value='walker';document.querySelector('#split').click()");
  await pause(800);
  for(let n=0;n<100&&!await evaluate("!!document.querySelector('#drive .go')");n++)await pause(125);
  const title=await evaluate("document.querySelector('#drive article').innerText");
  assert(title.includes("Mixer")&&title.includes("Walker"),title);
  await evaluate("document.querySelector('#drive .go').click()");
  await key("KeyW");await key("ArrowUp");await pause(1500);await snapshot("live");
  await key("Tab");await pause(300);await snapshot("live-board");await key("Tab");await key("Escape");await pause(300);
  assert.equal(await evaluate("document.querySelector('#drive h2').textContent"),"On hold");
  console.log("Live garage, split mixer and walker, both throttle keys, Tab and pause passed");
 }else if(args.includes("--fps")){
  const results=[];
  for(const mode of ["solo","split"]){
   await open(mode);
   await key("KeyW");await key("KeyD");if(mode==="split"){await key("ArrowUp");await key("ArrowLeft")}
   const r=await evaluate("row.bench()");console.log(mode,JSON.stringify(r));results.push(r);
   assert(r.frames>=20);assert.equal(r.picks[0],1);assert.equal(r.inputs[0],1);
   if(mode==="split")assert.equal(r.inputs[1],1);
   await snapshot(mode);await key("Tab");await evaluate("row.sample(0).length");await snapshot(mode+"-map");
  }
  writeFileSync(join(out,"fps.json"),JSON.stringify({product,results},null,2));
 }else{
  await open("solo");
  const preview=args.includes("--preview");
  if(!preview){
   const all=JSON.parse(gunzipSync(readFileSync(join(out,"driven-all-node.json.gz")))),browser=[];
   for(let j=0;j<64;j++){
    const hashes=await evaluate("row.drivenTrace("+(384+j)+")");
    assert.deepEqual(hashes,all[j],"Diverged at seed "+(384+j));browser.push(hashes);
   }
   writeFileSync(join(out,"driven-all-chrome.json.gz"),gzipSync(JSON.stringify(browser)));
   console.log("All",browser.length,"Driven matches agreed",browser.flat().length,"snapshots");
  }
  for(let frame=0;frame<720;frame++){
   const s=frame/12;
   // Travel out of each close, hold on the kiosk and run the decisive return in real time.
   const stops=[[0,0],[7,30],[9,58],[15,82],[17,115],[22,141],[24,172],[29,200],[31,229],[37,246],[40,284],[46,292],[58,304],[59,330],[60,330]];
   const n=stops.findIndex(a=>a[0]>s),[u,a]=stops[n-1],[v,b]=stops[n];
   const t=a+(s-u)*(b-a)/(v-u);
   const keep=[0,38,131,300,390,430,475,524,620,670,688,719].includes(frame);
   if(preview&&!keep)continue;
   const data=Buffer.from(await evaluate("row.sample("+t+")"),"base64");
   if(keep)writeFileSync(join(out,"road-"+frame+".jpg"),data);
   if(!preview)writeFileSync(join(frames,String(frame).padStart(5,"0")+".jpg"),data);
  }
  await evaluate("row.sample(330).length");
  const trace=await evaluate("row.trace"),state=await evaluate("row.state()");
  assert.deepEqual(trace,expected.tape);assert.deepEqual(state.log,expected.log);assert.equal(state.winner,expected.clip.winner);
  writeFileSync(join(out,"driver-chrome.json"),JSON.stringify({product,build:createHash("sha256").update(readFileSync(html)).digest("hex"),seed,trace,state}));
  console.log(product,trace.length,"driving hashes and",state.log.length,"events matched",state.winner);
 }
 assert.deepEqual(errors,[]);
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
