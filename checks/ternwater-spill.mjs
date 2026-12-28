// Isolated local Chrome, deterministic XL clock. Trip position uses the ordinary save checksum.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone');
const out='checks/out/ternwater-spill/'+(phone?'phone':'desktop');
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
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(200);
 }
 const read=()=>ev("JSON.parse(JSON.parse(localStorage.getItem('"+drive+"')).body)");
 const step=n=>ev('hero.stepTicks('+n+')');
 const title=()=>ev('document.querySelector("#twCall").textContent');
 const save=async()=>{await tap('#twSave');assert.equal(await ev('document.querySelector("#twNote").textContent'),'Trip saved');return (await read()).north.pumps};
 const enter=async()=>{await tap('#creek > summary');await pause(350);await tap('#twOpen');assert(await ev("document.querySelector('#ternwater').open"));await step(0)};
 const reload=async()=>{await ev('window.leaving=true');await call('Page.reload');await ready()};
 const choose=async value=>ev(`(()=>{const s=document.querySelector('#twFault');s.value='${value}';s.dispatchEvent(new Event('change'));return s.value})()`);
 const amount=()=>ev("document.querySelector('.spMain').textContent");
 const pin=()=>ev("document.querySelector('.spStatus').textContent");
 const stats=()=>ev("Array.from(document.querySelectorAll('.spBars b'),e=>e.textContent)");
 await step(30);await enter();await choose('main');await tap('#twAction');
 await step(2250);const full=await save();assert.equal(full.litres,60000);assert.equal(full.spill,0);
 assert.equal(full.surface,undefined);await shot("full");
 await step(300);await tap('#twTrace');await step(0);await shot("first");
 assert.match(await pin(),/20 L/);console.log('Initial',await amount(),await stats());
 await step(1920);await shot("dry");await tap('#twReturn');await step(0);await shot('desk');
 const midway=await save();assert.equal(midway.surface.received,14620000);
 console.log("Dry snapshot",midway.surface.model,JSON.stringify(midway.surface).length);
 await reload();assert.equal((await step(0)).fairTick,4500);await enter();assert.deepEqual(await save(),midway);
 await tap('#twTrace');await step(3360);await shot('second');
 assert.match(await pin(),/100 L/);console.log('Second',await amount(),await stats());
 await step(1860);await shot("high");console.log("After two",await amount(),await stats());
 await tap('#twReturn');await step(0);await shot('apron');
 const second=await save();assert.equal(second.surface.received,96880000);
 assert.deepEqual(second.surface.out,[0,1121269,15241092,4572135]);
 assert.match(await ev("document.querySelector('.spDesc').textContent"),/south/);
 const sum=a=>a.reduce((s,v)=>s+v,0);
 assert.equal(sum(second.surface.depth)+sum(second.surface.out),96880000);
 await tap('#twAction');await choose('west');await tap('#twAction');await step(2400);
 await tap('#twTrace');await step(0);await shot('draining');
 assert.match(await pin(),/No new overflow/);const after=await stats();
 await tap('#twReturn');const restored=await save();assert.equal(restored.surface.received,96880000);
 assert(sum(restored.surface.out)>sum(second.surface.out));assert(sum(restored.surface.depth)<sum(second.surface.depth));
 await reload();await step(0);await enter();assert.deepEqual(await save(),restored);
 await tap('#twTrace');await step(0);assert.deepEqual(await stats(),after);
 await tap('#twTrip');await step(0);assert(!await ev("document.querySelector('#ternwater').open"));
 console.log("Saved, reloaded, spread after restoring power, returned",after);
 assert.deepEqual(errors,[]);console.log('No browser errors');
})}finally{await server.close()}
