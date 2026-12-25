// Close the page anywhere, open it again, carry on: the built page, real reloads, real browser storage.
// node checks/resume.mjs [page.html] [whole|ashore|foot|kill|tabs|room|phone|big] [--fault=mm]   Run checks/resume.ts first. Each part stands alone.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const fault=process.argv.includes('--fault=mm'),file=resolve(process.argv[2]??'dist/Across-the-Water.html'),only=process.argv[3]?.split(','),out='checks/out/resume';mkdirSync(out,{recursive:true});
// The tapes were driven through open bays, so the doors stay off. checks/bay-doors-drive.ts saves and opens a drive with them on.
const page=pathToFileURL(file).href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&doors=off&bench=constrained&test=1';
const DRIVE='row.xl.drive.1',DIG='row.xl.north.r09.2',OLD='row.xl.north.r09.1',json=f=>JSON.parse(readFileSync(f,'utf8'));
const red=[],say=(ok,what,...more)=>{console.log(ok?'ok  ':'RED ',what,...more);if(!ok)red.push(what)};
/** One Chrome with its own folder, so it can be killed and started again on the same storage. */
async function browser(profile){
 const proc=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--log-level=3','--user-data-dir='+profile,'--remote-debugging-pipe','--window-size=1280,800','about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']});
 const pending=new Map(),errors=[],gone=once(proc,'exit');let seq=0,text='';
 proc.once('exit',()=>{for(const f of pending.values())f({error:{message:'Chrome is gone'}});pending.clear()});
 proc.stdio[3].on('error',()=>{});proc.stdio[4].setEncoding('utf8');
 proc.stdio[4].on('data',d=>{text+=d;for(let i;(i=text.indexOf('\0'))>=0;){const m=JSON.parse(text.slice(0,i));text=text.slice(i+1);
  if(m.id){pending.get(m.id)?.(m);pending.delete(m.id)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails?.exception?.description??JSON.stringify(m.params))}});
 const send=(method,params={},sessionId)=>new Promise((done,fail)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);fail(Error(method+' timed out'))},100000);
  pending.set(id,m=>{clearTimeout(timer);m.error?fail(Error(method+': '+m.error.message)):done(m.result)});proc.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')});
 return {errors,async tab(){
  const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),call=(m,p)=>send(m,p,sessionId);
  await call('Page.enable');await call('Runtime.enable');await call('Emulation.setFocusEmulationEnabled',{enabled:true});
  const run=async expression=>{const r=await call('Runtime.evaluate',{expression,userGesture:true,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'evaluation failed');return r.result.value};
  const t={call,run,
   /** Leave, as a player does by closing the page or going somewhere else. */
   leave:()=>call('Page.navigate',{url:'about:blank'}),
   /** The tab is gone at once and nothing in it hears about it, so there is no answer to wait for. */
   crash(){call('Page.crash').catch(()=>{})},
   async open(url=page){const from=Date.now();await call('Page.navigate',{url:'about:blank'});await call('Page.navigate',{url});
    while(Date.now()-from<90000){if(await run('!!window.hero').catch(()=>false))return Date.now()-from;await new Promise(r=>setTimeout(r,60))}throw Error('The page never opened')},
   /** The same storage with no game running: every file on the disk shares it. */
   async blank(){writeFileSync(out+'/blank.html','<title>blank</title>');await call('Page.navigate',{url:pathToFileURL(resolve(out+'/blank.html')).href});await new Promise(r=>setTimeout(r,300))},
   state:()=>run('hero.state()'),note:()=>run(`(document.querySelector('#yardNote')?.hidden===false&&document.querySelector('#yardNote').textContent)||''`),
   async drive(tape){let s;for(let i=0;i<tape.length;i+=4000)s=await run('hero.driveKeys('+JSON.stringify(tape.slice(i,i+4000))+')');return s},
   key:(type,code)=>call('Input.dispatchKeyEvent',{type,code,key:code.slice(-1).toLowerCase()}),
   async shot(name){writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:80})).data,'base64'))},
   /** Put something in storage before the page's own code runs, once. */
   async plant(source,url=page){const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:"if(location.protocol!=='about:'){"+source+"}"});const ms=await t.open(url);await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});return ms},
  };return t},
  async close(){await send('Browser.close').catch(()=>{});await gone},
  async kill(){proc.kill('SIGKILL');await gone}};
}
/** What owns state, the same groups as in checks/trip.mjs. */
const fields=s=>({tick:s.tick,units:s.units.map(({t,pose,v,steer,q,targets,notice})=>({t,pose,v,steer,q,targets,notice})),pose:s.station.pose,loading:Object.fromEntries(Object.entries(s.loading).filter(([k])=>k!=='ready')),hollow:s.hollow,apron:s.apron,salvage:s.salvage,freight:s.freight,yard:s.yard});
const differ=(a,b)=>Object.keys(fields(b)).filter(k=>{try{assert.deepEqual(fields(a)[k],fields(b)[k]);return false}catch{return true}}).join();
const same=(a,b)=>Object.keys(b).filter(k=>k!=='impact').filter(k=>{try{assert.deepEqual(a[k],b[k]);return false}catch{return true}}).join();
function part(tape,from,to){const cut=[];let at=0;for(const [n,gas,turn] of tape){const a=Math.max(from,at),b=Math.min(to,at+n);if(b>a)cut.push([b-a,gas,turn]);at+=n}return cut}
/** Planted: the saved truck a millimetre east of where it stood, with a good sum. Every place must go red. */
async function nudge(t){
 await t.blank();const save=JSON.parse(await t.run(`localStorage.getItem('${DRIVE}')`)),a=JSON.parse(save.body);a.units[0].c.pose.x+=1;
 save.body=JSON.stringify(a);save.sum=createHash('sha256').update(save.body).digest('hex');await t.run(`localStorage.setItem('${DRIVE}',${JSON.stringify(JSON.stringify(save))})`);
}
/** Drive a whole tape with the page closed and opened again at every place on the way. */
async function chain(t,tape,places,start,want,label){
 let at=start;
 for(const [name,tick] of places){
  const was=await t.drive(part(tape,at-start,tick-start));at=tick;await t.leave();if(fault)await nudge(t);const ms=await t.open(),now=await t.state(),d=differ(now,was);
  say(!d,label+name,'tick',tick,'E',now.station.pose.x.toFixed(2),'N',now.station.pose.y.toFixed(2),'opened in',ms,'ms',d?'differs in '+d:'as it was');
  if(/mid-water, going out|Chester's lot|standing on the pier/.test(name))await t.shot(name.replace(/\W+/g,'-'));
 }
 const end=await t.drive(part(tape,at-start,want.end-start)),d=same(fields(end),want.state);
 say(!d,label+'ends where the drive that never stopped does','tick',end.tick,'E',end.station.pose.x,'N',end.station.pose.y,d?'differs in '+d:'');
}
const parts={
 // checks/resume.ts closes at all fifteen. Ten are enough to show that the page does the same.
 async whole(b){const w=json(out+'/whole.json'),t=await b.tab();await t.open();await chain(t,[...json('checks/trip/whole.json'),[600,0,0]],w.places.filter(([n],i)=>fault?i<2:!/quay road|gate|home, green|on the way back|alongside/.test(n)),0,w,'')},
 async ashore(b){const w=json(out+'/ashore.json'),t=await b.tab();await t.plant('for(const [k,v] of '+JSON.stringify(w.disk)+')localStorage.setItem(k,v)');await chain(t,w.tape,w.places,w.start,w,'ashore: ')},
 async foot(b){
  // Out of the cab at Chester's lot, a few steps, and the page is closed.
  const t=await b.tab();await t.open();await t.drive(json('checks/trip/up.json'));await t.run('hero.stepTicks(60)');
  const walking="document.querySelector('#free').classList.contains('walking')";
  await t.key('keyDown','KeyE');await t.key('keyUp','KeyE');await t.key('keyDown','KeyW');await t.run('hero.stepTicks(90)');await t.key('keyUp','KeyW');
  const was=await t.run('hero.stepTicks(30)');await t.leave();await t.open();const now=await t.state(),a=was.station.walk,c=now.station.walk;
  say(await t.run(walking)&&a&&c&&Math.hypot(a.x-c.x,a.y-c.y)<1e-9&&Math.abs(a.z-c.z)<.05&&!differ(now,was),'on foot at the lot',JSON.stringify(a),JSON.stringify(c));await t.shot('on-foot');
  // The same steps back, and up into the cab.
  await t.key('keyDown','KeyS');await t.run('hero.stepTicks(90)');await t.key('keyUp','KeyS');
  await t.key('keyDown','KeyE');await t.key('keyUp','KeyE');say(!await t.run(walking),'  and back to the cab, and in with E');
 },
 // Two separate things. The game puts a save in storage at least every five seconds. Chrome puts storage on disk when it likes:
 // killed whole, it has come back with the last save and with one from 25 seconds of driving before. So ask the game for the first, and only for a whole save after the second.
 async kill(b,again){
  const up=json('checks/trip/up.json');let t=await b.tab();await t.open();
  await t.drive(part(up,0,1400));t.crash();await new Promise(r=>setTimeout(r,500));
  t=await b.tab();await t.open();let s=await t.state();say(s.tick>=1080&&s.tick<=1400&&!await t.note(),'the tab is killed at tick 1400, nothing flushed: opens at tick',s.tick,'E',s.station.pose.x.toFixed(1),'N',s.station.pose.y.toFixed(1));
  const at=s.tick,twin=await t.drive(part(up,at,3000));const kept=await t.run(`JSON.parse(JSON.parse(localStorage.getItem('${DRIVE}')).body).tick`);
  say(kept>=twin.tick-330&&kept<=twin.tick,'the game had saved tick',kept,'by tick',twin.tick);await new Promise(r=>setTimeout(r,+(process.env.WAIT??8000)));
  b=await again();t=await b.tab();await t.open();s=await t.state();say(s.tick>=at&&s.tick<=kept&&!await t.note(),'all of Chrome is killed at tick',twin.tick,': opens at a whole save, tick',s.tick,'E',s.station.pose.x.toFixed(1),'N',s.station.pose.y.toFixed(1));
  const from=s.tick;await t.drive(part(up,from,4000));b=await again();t=await b.tab();await t.open();s=await t.state();const note=await t.note();
  say(s.tick>=from&&s.tick<=4000&&!/damaged/.test(note),'killed again at once, before Chrome has put its storage on disk: opens at tick',s.tick,'|',note||'(nothing said)');return b;
 },
 async tabs(b){
  const up=json('checks/trip/up.json'),a=await b.tab(),c=await b.tab();await a.open();await a.drive(part(up,0,700));await a.leave();await a.open();await c.open();
  await a.drive(part(up,700,1500));const kept=await a.run(`localStorage.getItem('${DRIVE}')`);
  await c.drive(part(up,700,1400));const note=await c.note();await c.shot('second-tab');await c.leave();
  say(/another tab/.test(note)&&await a.run(`localStorage.getItem('${DRIVE}')`)===kept,'two tabs: the second says so and stops saving |',note);
  await a.drive(part(up,1500,2200));await a.leave();await a.open();const s=await a.state();say(s.tick===2200,'  the first goes on saving, and opens at tick',s.tick);
 },
 async room(b){
  const up=json('checks/trip/up.json'),t=await b.tab();await t.open();await t.drive(part(up,0,1500));await t.leave();await t.open();
  const before=await t.run(`localStorage.getItem('${DRIVE}')`);
  await t.run(`(()=>{let n=1<<20;while(n>=1){try{localStorage.setItem('fill',(localStorage.getItem('fill')??'')+'x'.repeat(n))}catch{n>>=1}}})()`);
  await t.drive(part(up,1500,1900));const note=await t.note(),after=await t.run(`localStorage.getItem('${DRIVE}')`);await t.shot('no-room');
  say(after===before||/no room/.test(note),'storage full |',note||'(a save of the same size still fits)');
  await t.run("localStorage.removeItem('fill')");await t.drive(part(up,1900,2700));await t.leave();await t.open();say((await t.state()).tick===2700,'  and with room again it saves, tick',(await t.state()).tick);
  const x=await b.tab();await x.plant("Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}})");
  await x.run('hero.stepTicks(1)');const said=await x.note(),s=await x.drive(part(up,0,600));await x.shot('blocked');say(/won't let the game save/.test(said)&&s.station.pose.y!==10,'storage blocked: it plays, and says |',said);
 },
 /** A phone's screen and a finger, the game's own clock, no test hooks. Emulated: this is still Chrome on a Mac. */
 async phone(b){
  const real=page.replace('&test=1',''),t0=await b.tab();
  const phone=async t=>{await t.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await t.call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})};
  const ready="document.querySelector('#free .readout')&&!document.querySelector('#free').hidden&&document.querySelector('#free .prompt')?.textContent",until=async(t,e,ms=60000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await t.run('!!('+e+')').catch(()=>false))return true;await new Promise(r=>setTimeout(r,80))}return false};
  const start=async t=>{await t.call('Page.navigate',{url:'about:blank'});await t.call('Page.navigate',{url:real});return until(t,ready,90000)};
  const saved=async t=>{const raw=await t.run(`localStorage.getItem('${DRIVE}')`);return raw&&JSON.parse(JSON.parse(raw).body)};
  await phone(t0);say(await start(t0),'phone: the page opens');
  const at=await t0.run(`(()=>{const r=document.querySelector('[data-drive="KeyS"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await t0.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...at,id:0}]});
  say(await until(t0,`localStorage.getItem('${DRIVE}')`,40000),'phone: it saves while a finger holds the pedal');const first=await saved(t0);
  await until(t0,`(()=>{const a=JSON.parse(JSON.parse(localStorage.getItem('${DRIVE}')).body);return a.tick>${first.tick}+200})()`,40000);const last=await saved(t0);
  t0.crash();await new Promise(r=>setTimeout(r,500));
  const t=await b.tab();await phone(t);await start(t);/* The card comes once the picture is ready, and nothing moves before that. */ if(last.units[0].c.v)await until(t,"!document.querySelector('#heldFree').hidden",5000);
  const held=await t.run("!document.querySelector('#heldFree').hidden&&document.querySelector('#heldFree').textContent"),now=await saved(t);await t.shot('phone-again');
  say(now&&now.tick===last.tick&&!!held===!!last.units[0].c.v,'phone: killed while rolling at',(last.units[0].c.v/1000).toFixed(1),'m/s, opens where it was saved, tick',now?.tick,'|',held||'(not paused)');
  await t.run("document.querySelector('#heldFree').click()");say(await until(t,"document.querySelector('#heldFree').hidden",5000),'phone: one tap carries on');
  // Two seconds of rolling to a stop, and less than five, so only leaving can have saved the end of it.
  await new Promise(r=>setTimeout(r,2000));const speed=await t.run("document.querySelector('#free .readout').textContent");await t.leave();await start(t);const end=await saved(t);say(end.tick>last.tick,'phone: and leaving the page saves, tick',end.tick,'|',speed);
 },
 async big(b){
  if(!existsSync('checks/out/dig-500.json'))return say(false,'run checks/dig-save.ts --only=long first');
  const t=await b.tab(),raw=readFileSync('checks/out/dig-500.json','utf8');await t.blank();
  for(let i=0;i<raw.length;i+=500000)await t.run(`localStorage.setItem('${DIG}',(localStorage.getItem('${DIG}')??'')+${JSON.stringify(raw.slice(i,i+500000))})`);
  const ms=await t.open(),s=await t.state(),guide=await t.run("document.querySelector('#free .guide').textContent");
  // What closing the page does: the dig, the water and the drive, all written.
  const cost=await t.run(`(()=>{const out=[];for(let i=0;i<8;i++){hero.driveKeys([[30,i%2?1:-1,0]]);const a=performance.now();window.dispatchEvent(new Event('pagehide'));out.push(+(performance.now()-a).toFixed(1))}return out})()`);
  say(s.loading.removed>0&&/Restored/.test(guide),'500 cuts in Chrome:',raw.length,'characters, page opens in',ms,'ms, writing everything takes',cost.join(' '),'ms |',guide.slice(0,60));
  const left=await t.run(`(()=>{let n=0;for(const k of Object.keys(localStorage))n+=k.length+localStorage[k].length;try{localStorage.setItem('probe','x'.repeat(2000000));localStorage.removeItem('probe');return [n,true]}catch{return [n,false]}})()`);say(left[1],'  with it, the game holds',left[0],'characters and two million more still fit');
 },
};
for(const [name,go] of Object.entries(parts)){
 if(only&&!only.includes(name))continue;
 const profile=mkdtempSync(join(tmpdir(),'row-resume-'));let b=await browser(profile);const from=Date.now();
 try{b=await go(b,async()=>{await b.kill();return b=await browser(profile)})??b;if(b.errors.length)say(false,name+': page errors',b.errors.join('; ').slice(0,400))}
 catch(e){say(false,name+' finished',String(e.message??e).slice(0,300))}
 finally{await b.close().catch(()=>{});rmSync(profile,{force:true,recursive:true,maxRetries:4,retryDelay:250})}
 console.log('     '+name,((Date.now()-from)/1000).toFixed(),'s');
}
console.log(red.length?red.length+' red':'All as expected');process.exitCode=red.length?1:0;
