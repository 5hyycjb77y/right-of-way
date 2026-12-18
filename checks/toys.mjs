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
const frames=resolve('checks/out/toys-frames');mkdirSync(frames,{recursive:true});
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
 const base=pathToFileURL(html).href+"?map=works&shift=toys&mode=solo&bench=constrained&test=1";
 await call("Page.navigate",{url:base});
 await pause(500);
 for(let i=0;i<145;i++){
  if(await evaluate("!!window.row?.sample"))break;
  if(i===144||errors.length)throw Error(await evaluate("document.body.innerText.slice(-650)"));
  await pause(140);
 }
 console.log(product,"desk opened");
 const build=createHash("sha256").update(readFileSync(html)).digest("hex");
 if(!clip&&!smoke){
  const results=[];
  for(const n of [2,8]){
   const r=await evaluate("row.trial("+n+")");results.push(r);console.log(n,r.hash,r.warm,r.swap,r.prep);
  }
  writeFileSync(join(out,"toys-chrome.json"),JSON.stringify({product,build,results},null,2));
 }
 const angles=async(label,t,target,eyes)=>{
  if(!args.includes("--angles"))return;
  for(const [i,eye] of eyes.entries()){
   const data=Buffer.from(await evaluate("row.sample("+t+","+JSON.stringify([eye,target])+")"),"base64");
   writeFileSync(join(frames,"alt-"+label+i+".jpg"),data);
  }
 };
 await evaluate("document.querySelector('#signals button').click()");
 for(const i of clip?Array.from({length:240},(_,i)=>i):[0,20,55,101,112,136,144,164,174,196,212,238]){
  if(i===212)await evaluate("row.key('a')");
  const data=Buffer.from(await evaluate("row.sample("+i*5+")"),"base64");
  if(i===136)await angles("a",680,[214.5,5,3.55],[[218.5,10,5.9],[217,9.7,4.8],[211,-1.8,5.2],[217.3,1.9,4.6]]);
  if(clip)writeFileSync(join(frames,String(i).padStart(5,"0")+".jpg"),data);
  else writeFileSync(join(frames,i+".jpg"),data);
 }
 const info=await evaluate("row.info()");console.log(JSON.stringify(info).slice(-1250));
 assert.equal(info.decision,"DETOUR");assert.deepEqual(info.done.map(j=>j.id),["T01","T03"]);
 assert.equal(info.events.find(e=>e[1]==="release"&&e[2]===2)[0],840);
 writeFileSync(join(out,clip?"set-piece.json":"desk-preview.json"),JSON.stringify({product,build,info},null,2));
 if(!clip){
  let at=info.tick;
  for(const [digit,floor,offset,end] of [[2,1500,48,184],[3,570,1450,3080],[4,480,75,800],[5,300,57,190]]){
   await evaluate("row.key('"+digit+"')");
   const data=Buffer.from(await evaluate("row.sample("+(at+floor+offset)+")"),"base64");
   if(digit===4)await angles("b",at+floor+offset,[222,-135,2],[[218,-130,5],[226,-131,5],[219,-138,6],[225,-138,6]]);
   if(digit===5)await angles("c",at+floor+offset,[-284,169.75,3.4],[[-284,166,4.5],[-283,167,4.9],[-285,172,5],[-287,169.8,3.9]]);
   writeFileSync(join(out,"station-"+digit+".jpg"),data);
   at+=floor+end;await evaluate("row.sample("+at+").then(()=>0)");
   const current=await evaluate("row.info()");
   console.log("desk",digit,current.last,current.notice);
   assert.equal(current.done.length,digit+1);
  }
  writeFileSync(join(out,"desk.json"),JSON.stringify(await evaluate("row.info()"),null,2));
 }
 assert.deepEqual(errors,[]);
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
