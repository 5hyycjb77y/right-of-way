// Isolated Chrome, real offline build. All saved positions live in the disposable profile.
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {withChrome}=await import(pathToFileURL(join(process.cwd(),'checks/web.mjs')));
const file=pathToFileURL(join(process.cwd(),'Right-of-Way.html')).href;
const key='row.xl.drive.1',phone=process.argv.includes('phone');
await withChrome(async({product,call,evaluate:ev,waitFor,pause,errors})=>{
 console.log(product,phone?'emulated 390×844':'desktop');
 if(phone){
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 }
 const url=file+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&other=pumper&start=dig-west&bench=constrained&test=1&seed=5308'+(phone?'&touch=1':'');
 let visit=0;
 async function open(body){
  await ev('window.leaving=true').catch(()=>{});
  let init;
  if(body){
   const raw=JSON.stringify(body),v=JSON.stringify({drive:1,body:raw,sum:createHash('sha256').update(raw).digest('hex')});
   init=await call('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(v)+')'});
  }
  await call('Page.navigate',{url:url+'&trial='+(++visit)});
  await waitFor('!!window.hero&&!window.leaving',60000);
  if(init)await call('Page.removeScriptToEvaluateOnNewDocument',init);
  return state();
 }
 const read='(()=>{const s=hero.state();return {tick:s.tick,paused:s.paused,kit:s.transfer,rigs:s.units.map(a=>a.t),poses:s.units.map(a=>a.pose),skid:s.skid?.placed,seat:s.follow}})()';
 const state=()=>ev(read),step=n=>ev('hero.stepTicks('+n+');'+read);
 // A persisted hide saves the trip while keeping the baseline simulation alive.
 const flush=()=>ev('window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));JSON.parse(JSON.parse(localStorage.getItem("'+key+'")).body)');
 async function shot(name){
  if(process.env.DOME_SHOTS)writeFileSync(join(process.env.DOME_SHOTS,(phone?'phone-':'desk-')+name+'.jpg'),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:91})).data,'base64'));
 }
 const now=()=>ev('hero.state().dome.stands');
 const show=async tag=>{
  await step(1);await pause(150);
  const v=await now();console.log(tag,v.phase,v.tick,v.direction,v.east,v.west,v.held,v.error,await ev("standDesk.innerText"));
  await shot(tag);return v;
 };
 async function keypress(key,code){for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code});await step(1)}
 async function press(id='standGo'){
  await step(1);
  const b=await ev('(()=>{let e=document.getElementById('+JSON.stringify(id)+'),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {ok:!e.disabled&&document.elementFromPoint(x,y)===e,text:e.textContent,x,y,at:document.elementFromPoint(x,y)?.id}})()');
  assert(b.ok,JSON.stringify(b));
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x,y:b.y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else if(id==='standEye')await ev('standEye.click();true');
  else await keypress(id==='standGo'?'i':'k',id==='standGo'?'KeyI':'KeyK');
  await pause(80);await step(1);
 }
 const ready=async()=>{
  await waitFor('!!hero.state().dome.stands.proof||!!hero.state().dome.stands.error',45000);
  const a=await now();assert(a.proof?.turns.length===4,JSON.stringify(a));await step(1);
 };
 const drive=async (n,v)=>{await ev('hero.driveKeys([['+n+','+v+',0]]);true');await pause(80);return (await state()).poses[0]};
 await call('Network.enable');await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 const first=await open();await step(10);const trip=await flush();
 assert.equal(trip.stadium,56);assert(!trip.stands);
 Object.assign(trip.units[0].c.pose,{x:-286000,y:-155000,h:180});
 await open(trip);await step(2);
 for(let i=0;i<7;i++)console.log("drive",i,(await drive(60,1)).x);
 await drive(16,1);const park=await drive(100,0);console.log('park',park);
 assert(Math.abs(park.x+472500)<13000);
 await keypress('e','KeyE');await step(15);await show('foot');
 console.log('foot',await ev('hero.state().station.walk?.x'),await ev('hero.state().station.walk?.y'));
 await ready();await press('standEye');await show('baseball');
 await press();assert.equal((await show('prepared')).phase,'open');
 await press();await step(310);const mid=await show('swing');
 assert(mid.tick>0&&mid.tick<720&&mid.west===0);
 const saved=await flush();assert.equal(saved.stands.tick,mid.tick);
 const resumed=await open();await step(3);const hold=await now();
 assert.equal(hold.tick,mid.tick);assert.equal(hold.direction,0);assert.equal(hold.east,mid.east);
 assert.deepEqual(resumed.poses[0],park);
 await ready();await press('standEye');await press('standBack');await step(70);await press();
 const reverse=await show('reverse');assert(reverse.tick<mid.tick&&reverse.direction===0);
 await press();await step(730);const east=await show('east');assert.equal(east.east,35);assert.equal(east.west,0);
 await press();await step(730);const both=await show('both');assert.equal(both.west,-35);
 await press();assert.equal((await show('football')).phase,'football');
 await flush();await open();await step(3);assert.equal((await now()).phase,'football');await ready();
 await press();await press('standBack');await step(730);assert.equal((await now()).tick,720);
 await press('standBack');await step(730);assert.equal((await now()).tick,0);
 await press('standBack');assert.equal((await show('returned')).phase,'baseball');
 await keypress('e','KeyE');await step(25);assert(!await ev('!!hero.state().station.walk'));
 for(let i=0;i<12;i++){const p=await drive(90,-1);if(p.x>-300000)break}
 const exit=await drive(100,0);console.log('exit',exit);assert(exit.x>-310000);
 assert(!(await flush()).stands);assert.deepEqual(errors,[]);
 console.log("PASS truck, foot, rail check, interruption, reverse, both endpoints, return, exit");
});
