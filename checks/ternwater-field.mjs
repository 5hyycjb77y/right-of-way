// Isolated local Chrome, deterministic XL clock. Start at the ordinary XL spawn. No writes to game state.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone');
const out='checks/out/ternwater-field/'+(phone?'phone':'desktop');
mkdirSync(out,{recursive:true});
const server=await startServer();
const trip=server.origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308'+(phone?'&touch=1':'');
const drive='row.xl.drive.1';
try{await withChrome(async({call,evaluate:ev,errors,product,pause})=>{
 console.log(product,out);
 if(phone){
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 }
 const ready=async()=>{
  for(let i=0;i<600&&!errors.length;i++){
   if(await ev('!!window.hero&&!window.leaving').catch(()=>false))return;
   await pause(100);
  }
  throw Error('Free Drive unavailable '+JSON.stringify(errors));
 };
 await call('Page.navigate',{url:trip});await ready();
 const shot=async name=>{
  await ev('hero.stepTicks(0);true');
  writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:96})).data,'base64'));
 };

 async function tap(selector,fraction=.5){
  const {x,y}=await ev(`(()=>{const b=document.querySelector('${selector}');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();if(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==b)throw Error('covered ${selector} '+JSON.stringify(r));return {x:r.x+r.width*${fraction},y:r.y+r.height/2}})()`);
  await pressPoint(x,y);
 }
 async function pressPoint(x,y){
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(200);
 }
 async function tapMenu(selector){
  // The button center can land on the menu's own SVG or label.
  const [x,y]=await ev(`(()=>{const b=document.querySelector('${selector}'),r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   if(!r.width||!r.height||!b.contains(document.elementFromPoint(x,y)))throw Error('covered ${selector} '+JSON.stringify(r));return [x,y]})()`);
  await pressPoint(x,y);
 }
 async function tray(name){
  if(await ev("document.querySelector('#xlMenu').getAttribute('aria-expanded')==='false'"))await tapMenu('#xlMenu');
  await tapMenu('[data-xl-tab="'+name+'"]');
  assert.equal(await ev("document.querySelector('#free').dataset.tray"),name);
  assert.equal(await ev("document.querySelector('[data-xl-tab][aria-pressed=true]')?.dataset.xlTab"),name);
 }
 const read=()=>ev("JSON.parse(JSON.parse(localStorage.getItem('"+drive+"')).body)");
 const step=n=>ev('hero.stepTicks('+n+')');
 const title=()=>ev('document.querySelector("#twCall").textContent');
 const save=async()=>{await tap('#twSave');assert.equal(await ev('document.querySelector("#twNote").textContent'),'Trip saved');return (await read()).north.pumps};
 const enter=async()=>{await tray('town');await tap('#creek > summary');await pause(350);await tap('#twOpen');assert(await ev("document.querySelector('#ternwater').open"));await step(0)};
 const reload=async()=>{await ev('window.leaving=true');await call('Page.reload');await ready()};

 const guide=()=>ev("document.querySelector('#twGuide b').textContent");
 const field='#twGuide button';
 const press=async(keys,n)=>{
  if(!keys.length)return step(n);
  if(phone){
   const pts=await ev(`(${JSON.stringify(keys)}).map((sel,i)=>{
    const b=document.querySelector(sel),r=b.getBoundingClientRect();
    const x=r.x+r.width/2,y=r.y+r.height/2;
    if(document.elementFromPoint(x,y)!==b)throw Error('Covered '+sel);
    return {x,y,id:i+1};
   })`);
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts});await pause(60);
  }else for(const sel of keys){const key=sel.at(-3).toLowerCase();await call('Input.dispatchKeyEvent',{type:'keyDown',key,code:'Key'+key.toUpperCase()})}
  const s=await step(n);
  if(phone){await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(60)}
  else for(const sel of keys){const key=sel.at(-3).toLowerCase();await call('Input.dispatchKeyEvent',{type:'keyUp',key,code:'Key'+key.toUpperCase()})}
  return s;
 };
 async function driveTape(tape){
  let s;
  for(const [n,g,t] of tape){
   const codes=[...g?[g>0?"KeyW":"KeyS"]:[],...t?[t>0?"KeyA":"KeyD"]:[]];
   s=await press(codes.map(code=>'[data-drive="'+code+'"]'),n);
   console.log(s.fairTick,JSON.stringify(s.units[0].pose),s.units[0].v,await guide());
  }
  return s;
 }
 const walk=async(k,n)=>{
  await press(['[data-walk="'+k+'"]'],n);
  const s=await step(12),p=s.station.walk;
  console.log(k,n,s.fairTick,p.x,p.y,p.near,await guide());return s;
 };
 const start=await step(30);assert.equal(start.units[0].pose.x,73000);assert.equal(start.units[0].t,'flatbed');
 await enter();await shot('offer');await tap('#twSend');await step(0);
 assert.equal((await read()).north.pumps.truck,'Amber');
 await shot('dispatch');
 await reload();await step(0);assert.match(await guide(),/North Road/);
 const tape=[[63,-1,0],[56,0,0],[113,1,1],[206,1,0],[110,0,0],[113,1,-1],[76,0,0]];
 await driveTape(tape.slice(0,3));await shot('road');
 const arrival=await driveTape(tape.slice(3));await shot('bay');
 assert.equal(arrival.units[0].v,0);assert.equal(arrival.follow,0);
 assert(Math.abs(arrival.units[0].pose.x+60600)<150&&arrival.units[0].pose.y>30000);
 assert.match(await guide(),/Exit truck/);
 await enter();assert.equal(await title(),'Field call · Screen house 01');await tap('#twBack');
 // Steady intentionally suppresses taps on a newly revealed cab button for 350 ms.
 await tray('drive');await pause(400);await tap('#goWalk');const p=(await step(16)).station.walk;console.log('exit',p);
 await shot('exit');
 assert.equal(p.near,0);
 await walk('w',76);await walk('d',172);await walk('s',239);await shot('approach');
 assert.equal(await ev("document.querySelector('#twGuide button').textContent"),'Check panel');
 await tap(field);await step(120);await shot('trip');
 const r=(await read()).north.pumps;assert.equal(r.call.pressed,-1);
 assert.match(await guide(),/West feeder tripped/);
 await tap(field);await step(48);await shot('running');
 assert.match(await guide(),/Spare running/);
 const result=(await read()).north.pumps;assert(result.call.pressed>=0);
 await enter();assert.match(await title(),/Spare running/);const saved=await save();
 assert.equal(saved.call.bore,250);assert.equal(saved.version,4);
 assert.match(await ev("document.querySelector('#twNet').textContent"),/Net -[0-9.]+ L\/s · 2 pumps/);
 await shot('duty');
 assert(saved.call.litres>0&&saved.call.litres<saved.call.peak);await tap('#twBack');
 const scene=await step(0);assert(scene.station.walk);
 await reload();const restored=await step(0);console.log("restored",restored.station.walk);
 assert.deepEqual(restored.units[0].pose,arrival.units[0].pose);assert.deepEqual(restored.station.walk,scene.station.walk);
 await enter();assert.deepEqual(await save(),saved);await tap('#twBack');
 await shot('resume');
 for(const [keys,n] of [['wa',239],['as',172],['sd',76]]){
  await press([...keys].map(k=>'[data-walk="'+k+'"]'),n);
  const back=(await step(12)).station.walk;
  console.log('back',back.x,back.y,back.near);
 }
 await shot('back');
 await tray('drive');await tap('#goDrive');const aboard=await step(8);assert(!aboard.station.walk);assert.equal(aboard.follow,0);
 await shot('aboard');
 const depart=await driveTape([[89,-1,0],[70,0,0]]);
 assert(depart.units[0].pose.y<arrival.units[0].pose.y-10000);
 await shot('depart');
 await step(650);await enter();const report=await save();
 assert.equal(report.call.litres,0);assert.equal(report.call.spill,0);
 assert(report.call.finished>0&&report.call.pumped===report.call.inlet);
 await shot('report');console.log('Same truck returned, restored on foot, balanced',JSON.stringify(report.call));
 await tap('#twBack');const move=await driveTape([[16,-1,1]]);assert(move.units[0].steer!==0&&move.units[0].v<0);
 console.log("Post-call steering and reverse passed, browser errors",errors.length);
 assert.equal(report.version,6);assert(report.book.storedMl>0);
 await driveTape([[80,0,0]]);await step(2050);await enter();
 const dry=await save();assert.equal(dry.book.storms,1);assert(dry.book.storedMl>0);
 await reload();await step(0);await enter();assert.deepEqual(await save(),dry);
 await step(7860-dry.at);const next=await save();
 assert.equal(next.call.trip,7860);assert.equal(next.call.pressed,-1);
 assert(next.call.opening>0&&next.call.opening===next.call.litres);
 assert.equal(next.truck,'Amber');assert.equal(await ev("document.querySelector('#twAction').textContent"),'Local control only');
 await shot('carry');await reload();await step(0);await enter();assert.deepEqual(await save(),next);
 console.log("Field carry, fresh local command required",dry.book.storedMl,next.call.opening);
 assert.deepEqual(errors,[]);
})}finally{await server.close()}
