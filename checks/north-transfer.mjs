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
 const keypress=async(code,k)=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:k,code});await pause(40)};
 async function act(label){
  const b=await ev(`(()=>{const e=document.querySelector('button[data-toys="xl-road-toys/1"]'),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {text:e.textContent,ok:!e.hidden&&!e.disabled&&e.contains(document.elementFromPoint(x,y)),x,y}})()`);
  assert(b.ok&&b.text.includes(label),JSON.stringify(b));
  if(!phone)return keypress('KeyP','p');
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x,y:b.y}]});
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(70);
 }
 async function shot(name){
  if(process.env.NORTH_SHOTS)writeFileSync(join(process.env.NORTH_SHOTS,(phone?'phone-':'desk-')+name+'.jpg'),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:91})).data,'base64'));
 }
 const fresh=await open();assert.equal(fresh.rigs.length,10);assert.equal(fresh.rigs[9],'pickup');assert(fresh.skid);
 assert(fresh.kit.wash&&fresh.kit.turn&&fresh.kit.boom);assert.equal(fresh.kit.foam,0);
 await step(30);const orig=await flush();
 const fixture=(x,y,slot=0)=>{
  const b=structuredClone(orig);delete b.transfer;
  Object.assign(b.units[slot].c.pose,{x,y,h:90});b.units[slot].c.v=0;b.units[slot].c.steer=0;return b;
 };
 if(!phone){
  const b=fixture(4200,187000,9);
  Object.assign(b.units[0].c.pose,{x:0,y:165000,h:90});
  const s=await open(b);
  assert.deepEqual(s.poses,b.units.map(u=>u.c.pose));assert(s.skid&&s.kit.boom&&s.kit.turn&&!s.kit.wash);
  console.log('Legacy save kept all ten poses. Only the wash arch waited.');
  await keypress('Digit0','0');assert.equal((await state()).seat,9);
  await ev('hero.driveKeys([[220,1,0]]);0');const away=await state();
  console.log('Pickup after departure',away.poses[9],away.kit);assert(away.kit.wash);
 }
 const on=await open(fixture(0,242930));assert.equal(on.poses[0].y,242930);await step(1);
 await keypress('Escape','Escape');assert((await state()).paused);
 await keypress('KeyP','p');await keypress('Escape','Escape');assert(!(await state()).paused);
 assert.equal((await step(1)).kit.state,undefined);
 await act('SPIN');const mid=await step(23);assert.equal(mid.kit.state?.turn?.age,23);
 await shot('turn');const saved=await flush();
 assert.equal(saved.transfer.turn.age,23);
 const end=await step(37);assert.equal(end.poses[0].h,180);assert.equal(end.kit.state.degrees,90);
 const reopened=await open(saved);console.log('restored turn',reopened.kit,reopened.poses[0]);
 assert.deepEqual(reopened.kit,mid.kit);assert.deepEqual(reopened.poses,mid.poses);
 const after=await step(37);assert.deepEqual(after.poses,end.poses);assert.deepEqual(after.kit,end.kit);
 await ev('hero.driveKeys([[30,1,0]]);0');assert((await state()).poses[0].x<end.poses[0].x);
 const arch=await open(fixture(0,171000));assert(arch.kit.wash);
 await step(1);await act('WASH');await step(2);
 const msg=await ev(`document.querySelector('button[data-toys="xl-road-toys/1"]').textContent`);
 assert.match(msg,/Clean lane/);await shot('wash');
 // One old-format approach save. No teleport, toy flag, practice foam or
 // reloading between the arch, deck, westbound turn and the gate.
 const entry=await open(fixture(0,160000));
 const drive=seq=>ev('(()=>{const s=hero.driveKeys('+JSON.stringify(seq)+');return {tick:s.tick,u:s.units[0],seat:s.follow,k:s.transfer}})()');
 const straight=n=>drive([[n,1,0]]);
 assert.equal(entry.poses[0].y,160000);assert.equal(entry.kit.foam,0);
 await straight(112);await act('WASH');
 const wet=await straight(26);assert(wet.k.spraying&&wet.k.coverage>0);
 await shot('arch');
 assert.equal((await straight(19)).k.coverage,1);
 assert.equal((await straight(98)).k.coverage,0);await act('SPIN');
 const turning=await straight(28);assert.equal(turning.k.state.turn.rig,'flatbed');
 await shot('rotate');
 const west=await straight(70);assert.equal(west.u.pose.h,180);
 assert.equal(west.k.state.degrees,90);
 // Release the throttle near E -143. Full-speed steering runs wide.
 const brake=await straight(377);assert(Math.abs(brake.u.pose.x+143240)<5);
 const south=await drive([[49,0,0],[27,0,1],[67,1,1],[30,1,0]]);
 assert(Math.abs(south.u.pose.h-270)<.1);await shot('exit');
 const clear=await straight(30);
 assert(Math.abs(clear.u.pose.x+170000)<100&&clear.u.pose.y<212000);
 await act('DROP');const latched=await straight(31);
 assert.equal(latched.k.state.gate,209);assert.equal(latched.k.foam,0);
 assert.equal(latched.tick-entry.tick,964);assert.equal(latched.seat,0);
 assert.equal(latched.u.t,'flatbed');assert(latched.u.v>0);await shot('drop');
 const openGate=await drive([[209,0,0]]);
 assert.equal(openGate.k.state.gate,0);
 assert((await straight(15)).u.pose.y<openGate.u.pose.y);
 assert.deepEqual((await state()).poses.slice(1),entry.poses.slice(1));
 console.log('PASS one-trip WASH → SPIN → DROP, all other rigs unchanged',latched.u.pose);
 const future=fixture(0,160000);future.transfer={version:2};
 await open(future);await step(5);assert.deepEqual(await flush(),future);
 assert.deepEqual(errors,[]);console.log('PASS pause, activation, exact mid-turn save, identical finish, drive away and wash',msg);
});
