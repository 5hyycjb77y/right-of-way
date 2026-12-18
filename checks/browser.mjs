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
const out = resolve(process.env.ROW_RESULT_DIR??'results'); mkdirSync(out, { recursive: true });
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
const playTest={name:"playtest",tier:"constrained",view:"lobby"};
const previous=process.env.ROW_BASELINE;
const runs=playOnly?[playTest]:smoke?[{name:'smoke',tier:'standard',view:'dusk'}]:[
  {name:"endurance",tier:"constrained",view:"endurance",stage:true,map:"works"},
  {name:"crossdock-endurance",tier:"constrained",view:"endurance",stage:true,map:"crossdock"},
  {name:"rt3-director",tier:"standard",view:"rt3-director",map:"crossdock"},
  {name:"works-events",tier:"standard",view:"works-events",map:"works",stage:true},
  {name:"works-lobby",tier:"standard",view:"garage",map:"works"},
  {name:"works-chair",tier:"constrained",view:"chair",map:"works"},
  ...["the-pour","yard-tag","infection","certified-time-trial"].map(shift=>({name:shift,tier:"constrained",view:"mode",map:"works",shift})),
  playTest,{...playTest,name:"works-play",map:"works"},{name:'solo',tier:'constrained',view:'solo'},
  ...['dusk','blackout','laser','reversal','guardrail','dig','annex','bridge','lift'].map(view=>({name:view,tier:view==='blackout'?'constrained':'standard',view,stage:true})),
  ...['standard','constrained'].map(tier=>({name:'works-'+tier,tier,view:'drive',map:"works"})),
  {name:'clip',tier:'standard',view:'clip',map:'works'}
];
const failures=[];
try {
  const product=(await send('Browser.getVersion')).product;
  const build=createHash('sha256').update(readFileSync(html)).digest('hex');
  console.log(product);
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  const lastRun=only&&existsSync(join(out,"frames.json"))?JSON.parse(readFileSync(join(out,"frames.json"),"utf8")):null;
  const all = lastRun?.build===build ? lastRun.all :
    Object.fromEntries(Object.entries(lastRun?.all??{}).filter(([key])=>key.startsWith('v2-')));
  if(lastRun?.build===build)failures.push(...lastRun.failures.filter(f=>!only.some(name=>f.startsWith(name+" "))));
  const selection=only?runs.filter(run=>only.includes(run.name)):runs;
  assert.ok(selection.length&&(!only||selection.length===only.length),"Unknown browser run");
  for (const run of selection) {
    const play=run.view==='lobby', arena=run.map??'crossdock';
    console.log("Checking",run.name);
    errors.length = 0;
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    try{
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params = {}) => send(method, params, sessionId);
    await call('Runtime.enable'); await call('Page.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const params=new URLSearchParams({map:arena,tier:run.tier});
    if(run.view==='solo'||run.view==='chair'){
     params.set('mode','solo');params.set('pick',run.view==='chair'?'chair':'walker');
    }else if(run.view==='clip'||run.view==="rt3-director"){params.set("mode","watch")}
    else if(!play&&run.view!=='garage'){
     params.set('bench',run.tier);
     if(run.stage)params.set('test','1');
     if(run.shift)params.set("shift",run.shift);
    }
    await call("Page.navigate",{url:pathToFileURL(html).href+"?"+params});
    const evaluate = async expression => {
      const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'page evaluation failed');
      return r.result.value;
    };
    const deadline = Date.now() + (smoke ? 10000 : 30000);
    while (Date.now() < deadline && !(await evaluate('Boolean(window.row?.ready)'))) await pause(250);
    if (!(await evaluate('Boolean(window.row?.ready)'))) {
      const shot = await call('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, 'browser-failure.png'), Buffer.from(shot.data, 'base64'));
      throw Error('window.row.ready did not become true: '+await evaluate("document.getElementById('load')?.textContent"));
    }
    assert.equal(await evaluate("row.stats().map"),arena);
    assert.ok(await evaluate("new Set(Array.from(document.querySelectorAll('[id]'),el=>el.id)).size===document.querySelectorAll('[id]').length"),"Duplicate DOM id");
    const screenshot=async name=>writeFileSync(join(out,name+".png"),Buffer.from((await call("Page.captureScreenshot",{format:"png"})).data,"base64"));
    if(run.view==="rt3-director"){
      for(let i=0;i<150&&await evaluate('row.stats().tick')<90;i++)await pause(100);
      const summary=await evaluate("({...row.stats(),director:document.getElementById('director').textContent})");
      assert.match(summary.director,/Auto/);assert.ok(summary.tick>0);
      assert.equal(summary.duplicateLeaves,0);assert.equal(summary.projectedLeaves,16);
      await screenshot(run.name);all[run.name]=summary;console.log("Director leaf projection",summary);continue;
    }
    if(run.view==='garage'||run.view==='chair'||run.view==='mode'){
     if(run.view==='chair'){
      for(let i=0;i<90&&!await evaluate("row.stats().tick>0");i++)await pause(100);
      await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w"});
      await pause(1000);
      const result=await evaluate("({speed:Number(document.querySelector('.speed').textContent),tick:row.stats().tick,status:document.querySelector('.driver .status').textContent,seat:document.querySelector('.driver .squad').textContent})");
      await call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyW",key:"w"});
      console.log("Chair motion",result);
      assert(result.speed>0&&result.speed<=7&&/chair/i.test(result.seat),"Chair must drive at walker speed "+JSON.stringify(result));
     }
     if(run.view==='mode')await pause(1400);
     if(run.view==='garage'){
      assert.equal(await evaluate("document.querySelector('#works').getAttribute('aria-pressed')"),"true");
      assert.equal(await evaluate("document.querySelectorAll('#event option').length"),5);
      await evaluate("document.getElementById('event').value='certified-time-trial';document.getElementById('event').onchange()");
      assert.equal(await evaluate("document.querySelectorAll('#route option').length"),21);
      await evaluate("document.getElementById('event').value='capture-the-beacon';document.getElementById('event').onchange()");
     }
     await screenshot(run.name);all[run.name]=await evaluate("row.stats()");
     if(run.shift)assert.equal(all[run.name].mode,run.shift==="infection"?"yard-tag":run.shift);
     continue;
    }
    if(play||run.view==='solo'){
      const downloadPath=downloads;
      await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath});
      const snap=async name=>writeFileSync(join(out,name+'.png'),Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
      const key=(code,down)=>call('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key:code});
      const tap=async code=>{await key(code,true);await key(code,false)};
      if(play){
      const prefix=arena==='works'?'works-':'';
      await snap(prefix+'garage');if(arena==='crossdock')await snap('lobby');
      await evaluate("document.getElementById('split').click()");
      await pause(650);
      for(let i=0;i<40;i++){if(await evaluate("window.row?.ready && location.search.includes('split')"))break;await pause(250)}
      for(let n=0;n<90&&!await evaluate('row.stats().tick>0');n++)await pause(100);
      await key('KeyW',true);await key('ArrowUp',true);await pause(1100);await tap('KeyE');await tap('Slash');
      await snap(prefix+'split');
      const speeds=await evaluate("Array.from(document.querySelectorAll('.speed'),e=>+e.textContent)");
      if(speeds.length!==2||!speeds.every(v=>v>0))throw Error('Both players must be driving: '+speeds);
      await key('KeyW',false);await key('ArrowUp',false);await tap('KeyM');await pause(350);
      const hit=await evaluate("(()=>{const r=document.querySelector('#paper svg').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
      await snap(prefix+'plan');
      for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,...hit,button:'left',clickCount:1});
      await pause(350);
      for(let i=0;i<65&&await evaluate("row.stats().tick")<315;i++)await pause(125);
      await tap('Escape');await pause(100);
      const status=await evaluate("({paused:!document.getElementById('dialog').hidden,tick:row.stats().tick,pings:row.stats().pings})");
      if(!status.paused||status.tick<300||status.pings<(arena==='works'?1:2))throw Error('Plan click or pause failed '+JSON.stringify(status));
      await evaluate("document.getElementById('save').click()");await pause(250);
      const saveFile=join(downloadPath,arena+'-replay.json');
      writeFileSync('checks/out/'+arena+'-saved-path.txt',saveFile);
      await tap('Escape');await pause(250);
      if(await evaluate('row.stats().tick')<=status.tick)throw Error('Resume failed');
      if(errors.length)throw Error(errors.join(' '));
      await call("Page.navigate",{url:pathToFileURL(html).href});await pause(700);
      for(let i=0;i<50&&!await evaluate("window.row?.ready && !location.search");i++)await pause(150);
      await call("DOM.enable");const {root}=await call("DOM.getDocument");
      const {nodeId}=await call("DOM.querySelector",{nodeId:root.nodeId,selector:"#take"});
      await call("DOM.setFileInputFiles",{nodeId,files:[saveFile]});
      for(let i=0;i<125&&!await evaluate("row.stats().review");i++)await pause(150);
      const verified=await evaluate("row.stats().review || document.getElementById('load').textContent");
      if(!verified.startsWith("Matches this runtime · origin not authenticated")||errors.length)throw Error("Playback: "+verified+errors.join(' '));
      console.log(JSON.stringify({speeds,status,resumed:true,verified}));
      all[run.name]={speeds,status,verified};continue;
      }
      for(let n=0;n<90&&!await evaluate('row.stats().tick>0');n++)await pause(100);
      await key('KeyW',true);
      for(let n=0;n<65&&!await evaluate("document.querySelector('.driver .status').textContent.includes('Dock stairs')");n++)await pause(60);
      await key('KeyW',false);await tap('KeyF');
      for(let n=0;n<30&&!await evaluate("document.querySelector('.driver .status').textContent.includes('Climbed')");n++)await pause(60);
      const solo=await evaluate("({name:document.querySelector('.driver .squad').textContent,call:document.querySelector('.driver .status').textContent,crews:row.stats().crews})");
      if(!solo.name.includes("walker")||!solo.call.includes("Climbed")||errors.length)throw Error("Solo check: "+JSON.stringify(solo)+errors.join(' '));
      console.log(JSON.stringify(solo));all.solo=solo;continue;
    }
    if(run.view==='endurance'){
      if(process.env.ROW_OLD_SAVE)try{
        const source=readFileSync('checks/out/old-runtime.js','utf8');
        const original=readFileSync(process.env.ROW_OLD_SAVE,'utf8');
        const old=await evaluate(source+'\nOldBuild.trace('+JSON.stringify(original)+')');
        const node=JSON.parse(readFileSync('checks/out/old-node.json','utf8'));
        // Controlled intervention in a disposable v0.2 closure. At arguments
        // observed in Node, supply its math results, recording actual differences.
        const table=readFileSync('checks/out/old-math.json','utf8');
        const paired=await evaluate(`(async()=>{
          const values=${table},math=Object.create(Math),delta={},examples={};
          for(const op of Object.keys(values)){
            math[op]=(...args)=>{
              const native=Math[op](...args),key=args.map(x=>Object.is(x,-0)?'-0':String(x)).join('|');
              if(!Object.hasOwn(values[op],key)||Object.is(native,values[op][key]))return native;
              delta[op]=(delta[op]??0)+1;
              examples[op]??={args,node:values[op][key],chrome:native};
              return values[op][key];
            };
          }
          const instrumented=(Math=>{${source}\nreturn OldBuild.trace})(math);
          const {event,trajectory}=await instrumented(${JSON.stringify(original)});
          return {delta,examples,event,trajectory};
        })()`);
        const fields=['id','x','y','heading','v','steer','sin(h)','cos(h)','tan(steer)'];
        const differences=[];
        for(const [t,frame] of old.trajectory.entries())for(const [i,c] of frame.entries()){
          const n=node.trajectory[t][i];
          for(let j=1;j<c.length;j++)if(c[j]!==n[j])differences.push({tick:t,crew:c[0],field:fields[j],node:n[j],chrome:c[j],equalHeading:c[3]===n[3],equalSteer:c[5]===n[5]});
        }
        const result={sameBrowserBundle:true,workers:old.workers,firstPose:differences.find(x=>['x','y','heading'].includes(x.field)),firstMath:differences.find(x=>x.field.startsWith('tan')?x.equalSteer:x.field.includes('(h)')&&x.equalHeading),
          firstDeltas:differences.slice(0,8),node:node.event,chrome:old.event,original:old.recorded,
          mathIntervention:{changed:paired.delta,examples:paired.examples,
           nodePosesRestored:JSON.stringify(paired.trajectory)===JSON.stringify(node.trajectory),
           nodeWitnessRestored:JSON.stringify(paired.event)===JSON.stringify(node.event)}};
        writeFileSync(join(out,'tick82.json'),JSON.stringify(result,null,2)+'\n');
        console.log('v0.2 first divergence',result.firstPose,result.firstMath);
      }catch(e){failures.push("historical diagnostic "+String(e).slice(0,260));console.error("Historical probe",String(e).slice(0,260))}
      let data;
      for(let n=0;n<18000;n+=300){
       const frame=await evaluate('window.row.endurance('+n+')');
       assert.equal(frame.ticks,n+300);
       const {state,...metrics}=frame;
       writeFileSync('checks/out/'+arena+'-state-'+frame.ticks+'.json',state);
       console.log(new Date().toISOString(),'Chrome tick',frame.ticks);
       data=metrics;
      }
      assert.equal(data.ticks,18000);assert.equal(data.crews,8);assert.equal(data.checkpoints,60);
      const file=join(downloads,arena+'-18000.json');
      for(let n=0;n<100&&!existsSync(file);n++)await pause(100);
      const raw=readFileSync(file);
      assert.equal(JSON.parse(raw).inputs.length,18000);
      writeFileSync(join(out,arena+'-18000.json.gz'),gzipSync(raw));
      writeFileSync('checks/out/endurance-path.txt',file);
      all[run.name]={...data,windowed:false};console.log(JSON.stringify(data));
      continue;
    }
    if(run.stage){
      if(run.view==="works-events")await send("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:downloads});
      const scene=await evaluate('window.row.stage('+JSON.stringify(run.view)+')');
      if(run.view==="works-events"){
       const file=join(downloads,"works-events.json");
       for(let n=0;n<100&&!existsSync(file);n++)await pause(100);
       const raw=readFileSync(file);
       assert.equal(JSON.parse(raw).inputs.length,900);
       assert.equal(scene.pick,"landed");assert.equal(scene.transfer,"delivered");assert.equal(scene.forge,1);
       assert.deepEqual(scene.stages,["cut","boxed","open"]);
       writeFileSync(join(out,"works-events.json.gz"),gzipSync(raw));
       console.log("Live event replay",scene);
      }
      if(run.view==='laser')assert.ok(scene.post&&scene.shots&&scene.foam);
      if(run.view==='dig')assert.ok(scene.cut>0&&scene.tick>102,"Civil cut must follow the game timer");
      if(run.view==='bridge')assert.equal(scene.bridge,90);
      if(run.view==='lift')assert.equal(scene.lift,5200);
      await pause(200);
      const png=await call('Page.captureScreenshot',{format:'png'});
      writeFileSync(join(out,run.view+'.png'),Buffer.from(png.data,'base64'));
      all[run.name]=scene;continue;
    }
    await pause(run.view==="clip"?3500:1400);
    if(run.view==="drive")await screenshot(run.name);
    const samples=[];
    for(let n=0;n<(run.name==='clip'?0:smoke?1:3);n++){
      const result=await evaluate(`(async()=>{
        const frames=[]; let last=0; const end=performance.now()+3500;
        await new Promise(resolve=>{function sample(t){if(last)frames.push(t-last);last=t;if(t<end)requestAnimationFrame(sample);else resolve()}requestAnimationFrame(sample)});
        const sorted=[...frames].sort((a,b)=>a-b), at=p=>sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)];
        const scene=document.getElementById('scene');
        return {frames:frames.length,medianFrameMs:at(.5),p95FrameMs:at(.95),maxFrameMs:sorted.at(-1),dpr:scene.width/scene.clientWidth,game:window.row.stats()};
      })()`);
      await call('HeapProfiler.collectGarbage');
      result.heapAfterGc=(await call('Runtime.getHeapUsage')).usedSize;
      assert.ok(result.frames>5&&result.game.tick>0);assert.equal(result.dpr,1);
      samples.push(result);
    }
    all[run.name]=samples;
    if (!smoke && run.name === 'clip') {
      const framesDir = join('checks/out', 'clip-frames'); mkdirSync(framesDir, { recursive: true });
      const stamps=[],start=performance.now();
      // All cuts are normal keyboard controls in a running spectator match.
      const actions=clipPart===1?[[2500,"KeyX"],[7100,"KeyV"],[12500,"KeyH"]]:
       clipPart===2?[[100,"KeyV"],[2700,"KeyO"],[7800,"KeyJ"],[12400,"KeyV"]]:
       [[3200,"KeyX"],[9100,"KeyV"],[12500,"KeyH"],[18600,"KeyO"],[23900,"KeyJ"],[29500,"KeyV"],[32100,"KeyV"]];
      const stopMs=clipPart?18100:36200,prefix=clipPart?'take-'+clipPart+'-':'';
      const firstTake=join(framesDir,'first-take.json');
      let change=0;
      for (let i=0;i<1500&&performance.now()-start<stopMs;i++) {
        if(actions[change]&&performance.now()-start>actions[change][0]){
         const code=actions[change][1];
         for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code,key:code.at(-1).toLowerCase()});
         change++;
        }
        const frame=await call('Page.captureScreenshot',{format:'jpeg',quality:85});
        writeFileSync(join(framesDir, `${prefix}frame-${String(i).padStart(4,'0')}.jpg`),Buffer.from(frame.data,'base64'));
        stamps.push(performance.now()-start);
      }
      assert.ok(stamps.length>=(clipPart?90:180)&&stamps.at(-1)-stamps[0]>(clipPart?15000:30000));
      const take={shots:stamps.length,durationMs:stamps.at(-1)-stamps[0],keys:actions.slice(0,change),last:await evaluate("row.stats().tick")};
      let list=stamps.map((t,i)=>"file '"+prefix+"frame-"+String(i).padStart(4,'0')+".jpg'\nduration "+((stamps[i+1]??(t+60))-t)/1000+"\n").join('');
      if(clipPart===1){writeFileSync(firstTake,JSON.stringify({build,take,list}));continue}
      if(clipPart===2){
       const first=JSON.parse(readFileSync(firstTake,'utf8'));assert.equal(first.build,build);
       list=first.list+list;all.clip={shots:first.take.shots+take.shots,durationMs:first.take.durationMs+take.durationMs,
         keys:[...first.take.keys,...take.keys],last:take.last,takes:[first.take,take]};
      }else all.clip=take;
      assert.ok(all.clip.shots>=180&&all.clip.durationMs>30000&&all.clip.keys.length===7);
      writeFileSync(join(framesDir,'frames.txt'),list);
    }
    }catch(e){failures.push(run.name+' '+String(e));console.error(run.name,e)}
    finally{
     if(errors.length)failures.push(run.name+' '+errors.join(' '));
     await send('Target.closeTarget',{targetId}).catch(()=>{});
     writeFileSync(join(out,smoke?'smoke.json':'frames.json'),JSON.stringify({product,build,all,failures},null,2)+'\n');
    }
  }
  if(failures.length)throw Error(failures.join('\n'));
} catch (error) {
  // closed in finally
  console.error(error); process.exitCode = 1;
} finally {
  if(proc.exitCode===null) await send('Browser.close').catch(()=>{});
  await exited;
  proc.stderr.destroy();
  rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250});
  assert.equal(existsSync(profile),false);
  console.log("Chrome exited. Isolated profile removed.");
}
