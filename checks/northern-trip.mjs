// Isolated local Chrome, deterministic XL clock. Trip position uses the ordinary save checksum.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone');
const out='checks/out/northern-trip/'+(phone?'phone':'desktop');
mkdirSync(out,{recursive:true});
const server=await startServer();
const trip=server.origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308'+(phone?'&touch=1':'');
const drive='row.xl.drive.1';
const reference=[];
try{for(const reload of [false,true])await withChrome(async({call,evaluate:ev,errors,product,pause})=>{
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
  const {x,y}=await ev(`(()=>{const b=document.querySelector('${selector}');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))throw Error('covered ${selector} '+JSON.stringify(r));return {x:r.x+r.width*${fraction},y:r.y+r.height/2}})()`);
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(200);
 }
 const read=()=>ev("JSON.parse(JSON.parse(localStorage.getItem('"+drive+"')).body)");
 const step=n=>ev('hero.stepTicks('+n+')');
 const enter=async()=>{
  await tap('#creek > summary');await tap('#hillGauge > summary');
  assert(await ev('document.querySelector("#hillGauge").open'));
 };
 const checkpoint=async()=>{
  await tap('#hillGauge button');
  assert.equal(await ev('document.querySelector("#hillGauge output").textContent'),'Trip saved');
  const {north,fair,units}=await read(),h=north.hill;
  const sum=a=>a.reduce((x,y)=>x+y,0);
  assert.equal(h.rain,h.loss+h.sent+sum(h.hold)+sum(h.travel));
  assert.equal(h.sent,north.ledger.northernUl);
  console.log({reload,fair,rate:h.rate,held:sum(h.hold),travelling:sum(h.travel),arrived:h.sent});
  return {north,fair,truck:units[0].c.pose};
 };
 let tick=0;
 for(const [i,t] of [1500,4500,7200,9000].entries()){
  const state=await step(t-tick);assert.equal(state.fairTick,t);tick=t;
  if(!i)await enter();
  const snap=await checkpoint();
  assert.equal(snap.fair,t);
  if(!reload){reference.push(snap);continue}
  assert.deepEqual(snap,reference[i]);
  if(i<3){
   assert(snap.north.hill.travel.some(x=>x>0));
   await ev('window.leaving=true');await call('Page.reload');await ready();
   assert.equal((await step(0)).fairTick,t);
   await enter();assert.deepEqual(await checkpoint(),snap);
   await shot(['rain','clearing','next-cycle'][i]);
  }
 }
 assert.deepEqual(errors,[]);
 console.log(reload?'Three browser reloads matched uninterrupted run through next storm':'Continuous reference saved');
})}finally{await server.close()}
