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
 const fresh=await open();assert.equal(fresh.rigs.length,10);assert.equal(fresh.rigs[9],'pickup');assert(fresh.skid);
 assert(fresh.kit.wash&&fresh.kit.turn&&fresh.kit.boom);assert.equal(fresh.kit.foam,0);
 await step(30);const orig=await flush();
 const fixture=(x,y,slot=0)=>{
  const b=structuredClone(orig);delete b.transfer;
  Object.assign(b.units[slot].c.pose,{x,y,h:90});b.units[slot].c.v=0;b.units[slot].c.steer=0;return b;
 };
 await call('Network.enable');
 await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 const camera=async (yaw,pitch,zoom)=>ev("hero.setCamera(0,"+JSON.stringify({mode:'manual',yaw,pitch,zoom,pan:[0,0,0],wide:false})+");hero.stepTicks(1);true");
 const measure=async()=>ev('(()=>{const s=hero.state(),u=s.units[0];return {x:u.pose.x,y:u.pose.y,v:u.v,n:u.notice,d:s.dome}})()');
 const drive=async (n,v)=>{await ev('hero.driveKeys([['+n+','+v+',0]]);true');await pause(120);return measure()};
 const capture=async name=>{await pause(300);await step(1);await pause(150);console.log(name,JSON.stringify(await measure()));await shot(name)};
 assert.equal(orig.stadium,56); console.log('ten rigs + trip',orig.fair,orig.tick);
 const old=fixture(-475000,-155000);delete old.stadium;old.fair=887;
 const recovered=await open(old);console.log('legacy',recovered.poses[0],recovered.poses[1]);
 assert.equal(recovered.poses[0].x,73000);
 assert.deepEqual(recovered.poses.slice(1),fresh.poses.slice(1));
 const recoveredBody=await flush();
 assert.equal(recoveredBody.fair,887);
 assert.deepEqual(recoveredBody.units[0].q,old.units[0].q);
 const approach=fixture(-286000,-155000);approach.units[0].c.pose.h=180;
 const entry=await open(approach);assert.equal(entry.poses[0].x,-286000);
 await camera(.20,.32,69);await capture('approach');
 await camera(0,.22,14);
 for(let i=0;i<18;i++){
  const p=await drive(60,1); console.log('in',i,p.x,p.v,p.n);
  if(p.x<-461000||!p.v)break;
  if(i===4)await capture('portal');
 }
 await drive(100,0);
 await capture('field');
 const field=await measure();
 assert(field.x<-455000&&field.x>-525000&&field.v===0);
 assert(field.d.inside&&field.d.drawn<field.d.total&&field.d.drawn>0);
 assert(Math.abs(field.d.support.z+7.315)<1e-5);
 assert.equal(field.d.support.supported,true);
 if(phone)assert(field.d.visible.includes('3-chairs-far'));
 else assert(field.d.visible.includes('3-chairs'));
 const parked=await flush();console.log('save',parked.units[0].c.pose);
 const resumed=await open();console.log('resume',resumed.poses[0]);
 assert.deepEqual(resumed.poses[0],parked.units[0].c.pose);
 await camera(1.05,.31,48);await capture('seats');
 for(let i=0;i<26;i++){
  const p=await drive(90,-1);console.log('out',i,p.x,p.v,p.n);
  if(p.x>-293000||!p.v)break;
 }
 await drive(110,0);await capture('return');
 const outside=await measure();
 assert(outside.x>-300000&&outside.v===0&&!outside.d.inside);
 assert.equal(outside.d.drawn,outside.d.total);
 assert.deepEqual(errors,[]);
 console.log('PASS legacy, loaded flatbed, east service ramp, field, restart, reverse, LOD, zero browser errors');
});
