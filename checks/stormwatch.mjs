// Run against the local web build with an isolated browser profile.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone'),reduced=process.argv.includes('reduced');
const out='checks/out/stormwatch/'+(reduced?'reduced':phone?'phone':'desktop');
mkdirSync(out,{recursive:true});
const server=await startServer();
const trip=server.origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308'+(phone?'&touch=1':'');
try{await withChrome(async({call,evaluate:ev,errors,product,pause})=>{
 console.log(product,out);
 await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]});
 const size=(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
 if(phone){
  await size(390,844);
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 }
 async function ready(){
  for(let i=0;i<800&&!errors.length;i++){
   if(await ev('!!window.hero&&!window.leaving').catch(()=>false)){await pause(350);return}
   await pause(100);
  }
  throw Error('Drive unavailable '+JSON.stringify(errors));
 }
 await call('Page.navigate',{url:trip});await ready();
 async function shot(name){
  await ev('hero.stepTicks(0);true');await pause(150);
  writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:95})).data,'base64'));
 }
 async function tap(selector){
  const [x,y]=await ev(`(()=>{const b=document.querySelector('${selector}');b.scrollIntoView({block:'nearest'});
    const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(!b.contains(document.elementFromPoint(x,y)))throw Error('covered ${selector} '+JSON.stringify(r));return [x,y]})()`);
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(230);
 }
 async function tray(name){
  if(await ev("document.querySelector('#xlMenu').getAttribute('aria-expanded')==='false'"))await tap('#xlMenu');
  await tap('[data-xl-tab="'+name+'"]');
  assert.equal(await ev("document.querySelector('#free').dataset.tray"),name);
  assert.equal(await ev("document.querySelector('[data-xl-tab][aria-pressed=true]')?.dataset.xlTab"),name);
 }
 const step=n=>ev('hero.stepTicks('+n+')');
 const snapshot=()=>ev(`(()=>{const p=document.querySelector('#stormwatch');return {
  phase:p.querySelector('#swPhase').textContent,open:p.open,time:p.querySelector('em').textContent,
  rows:[...p.querySelectorAll('.swRow')].map(e=>[e.querySelector('b').textContent,e.querySelector('small').textContent,e.dataset.alert]),
  window:p.querySelector('.swTrack').getAttribute('aria-label')}})()`);
 const toggle=()=>tap('#stormwatch summary');
 const reachable=selector=>ev(`(()=>{const b=document.querySelector('${selector}'),r=b.getBoundingClientRect();return !!r.width&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`);
 const save=()=>ev("document.querySelector('#hillGauge button').click();JSON.parse(JSON.parse(localStorage.getItem('row.xl.drive.1')).body)");
 await step(30);
 if(!phone)await ev("hero.setCamera(0,{mode:'manual',wide:false,pan:[0,0,1.5],pitch:.05,yaw:1.3,zoom:12});true");
 await tray('town');await shot('compact');
 const prior=await save();await toggle();const before=await snapshot();console.log(before);
 assert(before.open);assert.equal(before.phase,'Approaching');assert.equal(before.time,'0:09');
 assert.equal(before.rows[3][0],'No call');await shot('approach');
 assert.deepEqual((await save()).north,prior.north);
 await toggle();await tap('#creek > summary');await tap('#twOpen');
 await ev("const fault=document.querySelector('#twFault');fault.value='main';fault.dispatchEvent(new Event('change'));true");
 await tap('#twAction');await tap('#twBack');await tray('town');
 if(await ev("document.querySelector('#creek').open"))await tap('#creek > summary');
 await toggle();
 const mask=()=>ev("[...document.querySelectorAll('#stormwatch .swPath i')].map(x=>Number(x.dataset.wet==='true')).join('')");
 const early=await step(270);
 assert.equal(early.fairTick,300);assert(!early.weather.raining&&early.northern.rain>0&&early.northern.sent===0);
 assert.equal(await mask(),'1110000000000');
 const original=early.cameras[0];
 async function look(x,y,high,wet,label){
  const p=early.units[0].pose,h=p.h*Math.PI/180,dx=x-p.x/1000,dy=y-p.y/1000;
  const cam={mode:'manual',wide:false,pan:[dx*Math.cos(h)+dy*Math.sin(h)-1.55,dy*Math.cos(h)-dx*Math.sin(h),high],pitch:.28,yaw:-Math.PI/2+h,zoom:48};
  await ev('hero.setCamera(0,'+JSON.stringify(cam)+');true');
  const frame=await step(0);
  await shot(label);
  console.log({label,cam,follow:frame.follow,p,drops:frame.drops,reduced:await ev("matchMedia('(prefers-reduced-motion: reduce)').matches")});
  assert.equal(frame.drops,wet&&!reduced,label);assert.equal(frame.rainFilm>0,wet,label+" film");assert.equal(frame.fairTick,300);
 }
 await look(-687,1070,20,true,'hills');
 await look(-167,1070,24,true,'stream');
 await look(-114,110,8,false,'town');
 await ev('hero.setCamera(0,'+JSON.stringify(original)+');true');
 const flight=await save();assert(flight.north.hill.travel.some(x=>x>0));
 await ev('window.leaving=true');await call('Page.reload');await ready();await step(0);await tray('town');await toggle();
 assert.deepEqual((await save()).north,flight.north);assert.equal(await mask(),'1110000000000');
 console.log("Same tick 300 · wet at High Lift, town dry, three hill gauges wet, moving front restored", {reduced});
 await step(239);assert.equal((await snapshot()).time,'0:01');
 await step(1);const start=await snapshot();assert.equal(start.phase,'Raining');assert.equal(start.time,'0:29');assert.equal(await mask(),'1111111100000');
 await step(900);const rain=await snapshot();console.log(rain);
 assert.equal(await mask(),'1111111111111');assert.match(rain.rows[3][1],/Board out/);assert.equal(rain.rows[3][2],'true');
 const mid=await save();assert.equal(mid.fair,1440);assert(mid.north.hill.sent>0);
 assert.equal(rain.rows[3][0],new Intl.NumberFormat('en-CA').format(mid.north.pumps.litres)+' L');
 await shot('storm');
 await ev('hero.pause(true);true');assert.equal((await step(90)).fairTick,1440);await ev('hero.pause(false);true');
 await step(840);assert.equal((await snapshot()).phase,'Clearing');assert.equal(await mask(),'0000000011111');await shot('clearing');
 await step(2220);const rec=await snapshot();console.log(rec);
 assert.equal(rec.phase,'Dry');assert.match(rec.rows[3][1],/14,620 L spilled/);await shot('dry');
 assert.match(rec.rows[3][1],/0 L to creek/);
 const stored=await save();assert.equal(stored.north.pumps.surface.received,14620000);
 await ev('window.leaving=true');await call('Page.reload');await ready();await tray('town');await toggle();
 assert.deepEqual(await snapshot(),rec);assert.deepEqual((await save()).north,stored.north);
 await step(2700);const edge=await snapshot();assert.equal(edge.phase,'Approaching');assert.equal(edge.time,'0:11');
 if(phone){
  await size(844,390);await pause(500);await shot('landscape');
  await toggle();assert(!(await snapshot()).open);
  await tray('drive');
  assert(await reachable('#goWalk'),'Exit cab must remain accessible in landscape');
  await size(390,844);await pause(500);
  assert(await ev("[...document.querySelectorAll('#pedals button')].every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})"));
 }else await toggle();
 assert.equal((await step(660)).weather.raining,true);
 await step(1860);if(phone)await tray('town');await toggle();
 const second=await save();assert.equal(second.north.pumps.surface.received,96880000);
 assert.deepEqual(second.north.pumps.surface.creek,[0,0]);
 await step(2400);const arrived=await save(),ml=arrived.north.pumps.surface.creek;
 assert.deepEqual(arrived.north.ledger.reliefMl,ml);assert(ml[0]+ml[1]>0);
 const expected=new Intl.NumberFormat('en-CA',{maximumFractionDigits:0}).format((ml[0]+ml[1])/1000);
 const response=await snapshot();assert(response.rows[3][1].endsWith(expected+' L to creek'));
 console.log('Received in creek (mL)',ml,response.rows[3]);await shot('arrival');
 assert.deepEqual(errors,[]);console.log('Approach, onset, held water, spill, paused trip, exact reopen and next rain passed.');
})}finally{await server.close()}
