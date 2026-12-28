// Isolated local Chrome, deterministic XL clock. Trip position uses the ordinary save checksum.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone');
const out='checks/out/ternwater/'+(phone?'phone':'desktop');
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
 const seat=await step(30);
 await enter();await shot('ready');await tap('#twAction');
 await step(504);assert.match(await title(),/Watching/);
 await step(6);assert.match(await title(),/West feeder tripped/);
 await step(870);await shot('trip');const before=await save();
 assert.equal(before.litres,10255.541);assert.equal(before.peak,10255.541);
 assert.equal(before.bore,250);assert.match(await ev("document.querySelector('#twDepth').textContent"),/Rising/);assert.equal(before.pressed,-1);
 await tap('#twAction');await step(180);const after=await save();
 assert.equal(after.litres,9242.061);assert.equal(after.pressed,1410);
 assert.match(await ev("document.querySelector('#twDepth').textContent"),/Falling/);
 assert.match(await ev("document.querySelector('#twHead').textContent"),/Head [0-9.]+ m · Loss [0-9.]+ m/);
 await shot('running');console.log('storm, start and drawdown',before.litres,after.litres);
 await reload();assert.equal((await step(0)).fairTick,1590);await enter();
 assert.match(await title(),/Spare running/);assert.deepEqual(await save(),after);
 await step(1200);const end=await save();assert(end.finished>0&&end.spill===0&&end.litres===0&&end.pumped===end.inlet);
 await shot('recovered');console.log('reopened and balanced',end);
 await tap('#twBack');const back=await step(0);
 assert.equal(back.follow,seat.follow);assert.deepEqual(back.units[0].pose,seat.units[0].pose);
 assert(!await ev("document.querySelector('#ternwater').open"));
 // Reopen a second call, change wiring, prove refusal on the shared feeder.
 await enter();assert.equal(end.book.storedMl,2140000);assert.equal(end.version,5);
 await step(1710);const dry=await save();
 assert(dry.book.lead);assert.equal(dry.book.storedMl,8708761);assert.equal(dry.at,4500);
 await shot('dry');await reload();assert.equal((await step(0)).fairTick,4500);await enter();
 assert.deepEqual(await save(),dry);assert.match(await title(),/Automatic drawdown/);
 await tap('#twAction');
 await ev("const s=document.getElementById('twDesign');s.value='west';s.dispatchEvent(new Event('change'));true");
 await tap('#twAction');await step(3360);
 const second=await save();assert.equal(second.opening,1220);assert.equal(second.litres,1220);
 assert.equal(second.pressed,-1);assert.match(await ev("document.querySelector('#twHistory').textContent"),/Storm 2/);
 await shot('carry');await step(210);
 console.log("Reloaded dry drawdown, second storm",dry.book.storedMl,second.opening);
 assert.match(await title(),/West feeder tripped/);await tap('#twAction');
 assert.match(await ev("document.querySelector('#twAdvice').textContent"),/Start refused/);
 const refused=await save();assert.equal(refused.name,'west');assert.equal(refused.pressed,8070);
 await shot('refused');
 // Repeat on a restricted common main. Same wiring, two powered pumps, rising storage.
 await step(4200);await tap('#twAction');
 await ev("document.querySelector('#twDesign').value='east';document.querySelector('#twBore').value='200';document.querySelector('#twBore').dispatchEvent(new Event('change'));true");
 await tap('#twAction');const next=await save();assert.equal(next.bore,200);
 await step(next.trip-next.accepted+600);const a=await save();await tap('#twAction');await step(180);
 const b=await save();assert(b.litres>a.litres);assert.equal(b.pressed,next.trip+600);
 assert.match(await title(),/Spare running · Still rising/);
 await shot('restricted');await reload();await step(0);await enter();assert.deepEqual(await save(),b);
 console.log('Restricted main after start',a.litres,b.litres);
 // A foreign electrical model must not silently rearm when the rest of the trip loads.
 const raw=JSON.parse(await ev("localStorage.getItem('"+drive+"')")),body=JSON.parse(raw.body);
 body.north.pumps.model='unrelated';raw.body=JSON.stringify(body);raw.sum=createHash('sha256').update(raw.body).digest('hex');
 const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(raw))})`});
 await reload();await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 await step(36);await enter();assert.equal(await title(),'Saved call held');
 assert(await ev("document.querySelector('#twAction').disabled"));assert.deepEqual(await save(),body.north.pumps);
 await tap('#twBack');
 console.log('Same-feeder refusal and mismatched-model hold passed');
 assert.deepEqual(errors,[]);console.log('Same cab, no browser errors');
})}finally{await server.close()}
