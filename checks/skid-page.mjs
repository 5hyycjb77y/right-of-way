// Local browser pass for the parked Skid 01 Free Drive rig.
// Run with `node checks/skid-page.mjs [phone]` after the offline XL build.
// Screen output stays in checks/out unless SKID_SHOTS is set.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {withChrome} from './web.mjs';

const phone=process.argv.includes('phone');
const out=process.env.SKID_SHOTS||`checks/out/skid-${phone?'phone':'desktop'}`;
mkdirSync(out,{recursive:true});
const url=new URL('../Right-of-Way.html',import.meta.url).href+
  '?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308'+
  (phone?'&touch=1':'');
const driveKey='row.xl.drive.1';

await withChrome(async({call,evaluate:ev,errors,pause,product})=>{
 console.log('XL Skid 01',product,phone?'portrait touch':'desktop');
 if(phone){
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 }else await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 const ready=async()=>{
  for(let i=0;i<600&&!errors.length;i++){
   if(await ev('!!window.hero&&!window.leaving').catch(()=>false))return;
   await pause(100);
  }
  throw Error('Free Drive unavailable '+JSON.stringify(errors));
 };
 await call('Page.navigate',{url});await ready();await pause(350);
 const shot=async name=>writeFileSync(join(out,name+'.jpg'),Buffer.from(
  (await call('Page.captureScreenshot',{format:'jpeg',quality:94})).data,'base64'));
 const state=()=>ev('hero.state()');
 const skid=async()=>{const s=await state();assert(s.skid,'Skid state is not exposed');return s.skid};
 const save=()=>ev(`(()=>{const raw=localStorage.getItem(${JSON.stringify(driveKey)});if(!raw)return null;const outer=JSON.parse(raw);return {raw,body:outer.body?JSON.parse(outer.body):outer}})()`);
 const step=n=>ev(`hero.stepTicks(${n})`);

 async function point(sel){
  const p=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw Error('Missing '+${JSON.stringify(sel)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,shown:r.width>0&&r.height>0,hit:e.contains(document.elementFromPoint(x,y)),disabled:e.disabled}})()`);
  assert(p.shown&&p.hit&&!p.disabled,`Unavailable or covered ${sel}: ${JSON.stringify(p)}`);return p;
 }
 async function tap(sel){
  const p=await point(sel);
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1});
  await pause(180);
 }
 async function down(sel){
  if(phone){const p=await point(sel);await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});}
  else{const key=sel==='KeySpace'?' ':sel.slice(-1).toLowerCase();await call('Input.dispatchKeyEvent',{type:'keyDown',code:sel==='KeySpace'?'Space':'Key'+key.toUpperCase(),key});}
 }
 async function up(sel){
  if(phone)await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else{const key=sel==='KeySpace'?' ':sel.slice(-1).toLowerCase();await call('Input.dispatchKeyEvent',{type:'keyUp',code:sel==='KeySpace'?'Space':'Key'+key.toUpperCase(),key});}
 }
 let frame=0;
 async function simulate(n){
  if(process.env.SKID_MOVIE!=='1')return step(n);
  let s;
  for(let i=0;i<n;i+=5){
   s=await step(Math.min(n-i,5));
   await shot('frame-'+String(frame++).padStart(4,'0'));
  }
  return s;
 }
 async function hold(keys,n){
  assert(keys.length,'hold needs an input');
  if(phone){
   const pts=[];
   for(let i=0;i<keys.length;i++){const p=await point('[data-skid="'+keys[i]+'"]');pts.push({x:p.x,y:p.y,id:i+1});}
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts});
  }else for(const k of keys)await down(k==='lift'?'KeyI':k==='curl'?'KeySpace':k==='tip'?'KeyF':'Key'+k.toUpperCase());
  const s=await simulate(n);
  if(phone)await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else for(const k of keys)await up(k==='lift'?'KeyI':k==='curl'?'KeySpace':k==='tip'?'KeyF':'Key'+k.toUpperCase());
  await pause(80);return s.skid;
 }
 const key=async k=>{await down(k);await step(0);await up(k);await pause(120);};
 const menu=async()=>{
  if(await ev(`document.querySelector('#xlMenu')?.getAttribute('aria-expanded')==='false'`))await tap('#xlMenu');
  await tap('[data-xl-tab="town"]');
 };
 const verifyRoster=async expected=>{
  const s=await state();
  assert.equal(s.units.length,expected.units,'Free Drive unit count changed');
  assert.deepEqual(s.units.map(u=>u.t),expected.types,'Free Drive identities or order changed');
 };

 const before=await step(30),roster={units:before.units.length,types:before.units.map(u=>u.t)};
 assert.equal(roster.units,10);assert.deepEqual(roster.types,['flatbed','pumper','ambulance','hazmat','tender','broom','reach','telehandler','mixer','pickup']);
 const initial=await skid();assert.equal(initial.placed,true,'Skid needs its physical start point in the yard');
 assert.equal(initial.active,false,'Skid must start parked');
 await shot('01-yard-approach');
 await menu();await tap('#rides');await tap('#rideSkid');await step(8);
 let parked=await skid();assert(parked.active,'Boarding did not put the player in the parked Skid');
 assert.equal(parked.load,0,'The initial recovery must be empty');
 await shot('02-boarded');
 await tap('#skidPause');assert((await skid()).paused);
 const here=await skid();await step(15);assert.deepEqual(await skid(),here);
 await tap('#skidPause');assert(!(await skid()).paused);

 // Drive into the seeded pile without curling. It must bind as a real contact.
 await hold(['w'],220);
 let stuck=await skid();
 assert(stuck.stuck,'Straight approach did not catch the loaded bucket');
 assert(stuck.load>0,'The pile did not load the bucket');
 assert(stuck.gap<=0,'The captured obstruction must have a measurable contact gap');
 assert.equal(stuck.v,0);assert.equal(stuck.load,1);
 await shot('03-bucket-stuck');

 // Reverse by itself. It cannot erase the current bucket contact.
 await hold(['s'],50);
 const reverse=await skid();assert.deepEqual([reverse.x,reverse.y,reverse.h],[stuck.x,stuck.y,stuck.h]);assert(reverse.stuck,'Reverse alone must leave the bucket stuck');
 assert(reverse.load>0,'The loaded bucket must remain loaded before curling');
 await shot('04-reverse-alone');

 // The saved trip records the same parked machine and actuator state.
 let trip=await save();assert(trip,'The Free Drive trip was not saved');
 assert(trip.body.skid,'The saved trip omitted Skid state');
 await ev('window.leaving=true');await call('Page.reload');await ready();await pause(480);
 const reopened=await step(0),restored=await skid();
 assert(restored.active&&restored.stuck,'Reload did not restore the stuck Skid state');
 assert.equal(restored.load,reverse.load,'Reload changed carried bucket load');
 assert.equal(restored.x,reverse.x,'Reload moved the machine');
 assert.equal(restored.curl,reverse.curl,'Reload changed bucket curl');
 assert.equal(reopened.skid.x,reverse.x,'Restored snapshot differs from the visible Skid state');
 await verifyRoster(roster);await shot('05-restored-stuck');

 // Curl and reverse together, with touch input simultaneous on phone.
 const free=await hold(['s','curl'],65);
 assert(!free.stuck,'Curl plus reverse did not release the bucket');
 assert(free.gap>0,'The bucket has not cleared the contact surface');
 assert(free.x<restored.x-.02,'The Skid did not reverse away from the pile');
 await shot('06-curled-clear');
 const curlAndBack=await hold(['s'],22),stop=await simulate(38);
 await hold(['lift'],38);await hold(['tip'],135);
 assert.equal((await skid()).load,0,'Unloading must be visible after the bucket tips');
 await shot('07-clear-and-empty');

 // Leave and re-enter the same object. Parking must neither duplicate nor discard it.
 if(phone)await tap('#skidExit');else await key('KeyE');
 const exit=await step(2);assert(!exit.skid.active,'E did not return the player to foot');
 await shot('08-on-foot');
 if(phone)await tap('#skidBoard');else await key('KeyE');
 const back=await step(5);assert(back.skid.active,'The same parked rig could not be boarded again');
 assert.equal(back.units.length,roster.units,'Reboarding duplicated the Skid in the normal fleet');
 assert.deepEqual(back.units.map(u=>u.t),roster.types,'Reboarding changed the normal fleet');
 await shot('09-reboarded');
 await hold(['w','a'],16);
 const moving=await skid();assert(moving.v>0);
 await ev('window.dispatchEvent(new Event("blur"))');
 const brake=await skid();assert(brake.paused&&brake.v===0);
 await ev('window.leaving=true');await call('Page.reload');await ready();await pause(350);
 const restart=(await step(30)).skid;
 assert(restart.active&&!restart.paused);assert.deepEqual([restart.v,restart.x,restart.y,restart.h],[0,moving.x,moving.y,moving.h]);
 await hold(['a'],5);await step(10);
 const turned=await skid();assert(Math.abs(turned.h-back.skid.h)>.05&&turned.checks>0);
 if(phone)await tap('#skidExit');else await key('KeyE');
 assert(!(await step(2)).skid.active);await verifyRoster(roster);
 if(errors.length)throw Error('Browser errors '+JSON.stringify(errors));
 console.log('PASS parked Skid approach, bucket contact, reverse-only refusal, mid-stuck trip reload, curl/reverse escape and same-rig reboard');
 console.log(JSON.stringify({phone,parked:initial,trapped:stuck,reverse,restored,recovered:free,curlAndBack,stop:stop.skid,return:back.skid,roster,moving,restart,turned}));
 if(process.env.SKID_MOVIE==='1')console.log(frame,'contact and recovery frames at 12 fps');
});
