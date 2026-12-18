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
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'evaluation failed');
  return r.result.value;
 };
 await call('Page.navigate',{url:pathToFileURL(html).href+'?map=works&mode=watch&test=1&pitclip=1&bench='+tier+'&shift='+(race?'prix':'relay')});
 for(let j=0;j<180&&!await evaluate('Boolean(window.row?.ready)');j++)await pause(200);
 assert(await evaluate('Boolean(window.row?.ready)'),await evaluate("document.getElementById('load').textContent"));
 const run=race?'prix':'relay',steps=[],shots=[];
 const bench=await evaluate(`(async()=>{
  const frames=[],step=[],draw=[];let last=0;
  for(let j=0;j<210;j++){
   const t=await new Promise(requestAnimationFrame);
   if(j>=30)frames.push(t-last);last=t;
   const start=performance.now();const sample=await row.${run}(row.stats().tick+1);
   if(j>=30){step.push(...sample);draw.push(performance.now()-start-sample[0])}
  }return {frames,step,draw}
 })()`);
 const stats=a=>{a.sort((a,b)=>a-b);return {n:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1),mean:a.reduce((x,y)=>x+y,0)/a.length}};
 const result={product,build:createHash("sha256").update(readFileSync(html)).digest("hex"),tier,ms:Object.fromEntries(Object.entries(bench).map(([k,v])=>[k,stats(v)]))};
 console.log(result);
 writeFileSync(join(out,run+"-"+tier+".json"),JSON.stringify(result,null,2));
 if(clip){
  await call("Page.reload");
  await pause(900);for(let j=0;j<180&&!await evaluate('Boolean(window.row?.ready)');j++)await pause(200);
  const ranges=race?await evaluate("row.cuts()"):[[0,1210,5]];
  console.log(ranges);
  let n=0;
  for(const [start,end,stride] of ranges)for(let tick=start;tick<end;tick+=stride){
   const part=Number(args.find(a=>a.startsWith("--part="))?.slice(7)??0);
   if(part&&Math.floor(n/300)!==part-1){n++;continue}
   steps.push(...await evaluate("row."+run+"("+tick+")"));
   const shot=await call('Page.captureScreenshot',{format:'jpeg',quality:86});
   writeFileSync(join(frames,String(n++).padStart(5,"0")+".jpg"),Buffer.from(shot.data,"base64"));
   shots.push(tick);
  }
  writeFileSync(join(out,run+"-shots"+(args.find(a=>a.startsWith("--part="))?.slice(7)??"")+".json"),JSON.stringify(shots));
 }
 const end=race?await evaluate('row.endTick()'):1230;
 steps.push(...await evaluate("row."+run+"("+end+")"));
 const tape=await evaluate("row.tape()");
 const trace=await evaluate("row.trace");
 assert.equal(trace.length,end);writeFileSync(join(out,run+"-ticks.json.gz"),gzipSync(JSON.stringify(trace)));
 writeFileSync(join(out,run+".json.gz"),gzipSync(tape));
 console.log("Recorded",end,stats(steps),tape.length);
 assert.deepEqual(errors,[]);
}catch(error){console.error("Capture failure",error);process.exitCode=1}finally{
 if(proc.exitCode===null)await send('Browser.close').catch(()=>{});
 await exited;proc.stderr.destroy();rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
}
