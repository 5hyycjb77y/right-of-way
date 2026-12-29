// zsh heavy.sh node checks/bridge-kept.mjs [phone]   after zsh heavy.sh zsh build.sh --web
// Isolated Chrome, actual page changes, built-in test clock, no access to the player's saves.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv[2]==='phone',out='checks/out/bridge-kept/'+(phone?'phone':'desktop');
mkdirSync(out,{recursive:true});
const server=await startServer();
const trip=server.origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1'+(phone?'&touch=1':'');
const key='row.xl.crossing.1',drive='row.xl.drive.1';
try{await withChrome(async({call,evaluate:ev,errors,product,pause})=>{
 console.log(product,out);
 if(phone){
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 }
 const shot=async name=>writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:94})).data,'base64'));
 const state=()=>ev('hero.state()'),read=()=>ev(`localStorage.getItem('${key}')`);
 const ready=async start=>{
  for(let i=0;i<600;i++){
   if(await ev(`!!window.hero&&new URL(location.href).searchParams.get('start')==='${start}'&&!window.leaving`).catch(()=>false))return;
   await pause(100);
  }
  throw Error('Could not open '+start);
 };
 async function reload(start='dig-west'){
  await ev('window.leaving=true');await call('Page.reload');await ready(start);
 }
 const click=async label=>{
  const at=await ev(`(()=>{const b=[...document.querySelectorAll('#free button')].find(b=>(${JSON.stringify(label)}==='xlMenu'?b.id==='xlMenu':b.textContent===${JSON.stringify(label)})&&b.getClientRects().length);
   if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  assert(at,'missing button '+label);
  const [x,y]=at;
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
 };
 async function go(){
  await click('xlMenu');await pause(300);await click('Town');await pause(300);
  assert.equal(await ev("document.querySelector('#free').dataset.tray"),'town');
  await click('North Road · Replace the bridge');await ready('crossing')
 }
 async function back(){
  const prior=await state();await pause(400);await click('Back to the trip');await ready('dig-west');
  const landed=await state();assert.equal(landed.fairTick,prior.fairTick);assert.deepEqual(landed.northern,prior.northern);
  assert.deepEqual(landed.weather,prior.weather);
 }
 async function pressE(){
  for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code:'KeyE',key:'e'});
  await ev('hero.stepTicks(24);true');
 }
 async function pipe(arch){
  const [text,controls,pump]=await ev(`[document.querySelector('#creek summary').textContent,
   [...document.querySelectorAll('#creek button')].filter(b=>!b.closest('#pondOps,#hillGauge')).map(b=>b.textContent),
   [...document.querySelectorAll('#pondOps button')].map(b=>b.id)]`);
  assert.equal(/North Road arch/.test(text),arch,text);
  assert.deepEqual(pump,['pumpDitch','keepDitch','deployDitch']);
  assert.equal(await ev("document.querySelector('#deployDitch').hidden"),true);
  assert.equal(await ev("document.querySelector('#hillGauge button').textContent"),'Save trip');
  assert.deepEqual(controls,['Tide · low','Lift boards',...arch?[]:['Jam pipe with branches','Dig up pipe']]);
 }
 // Seed the two parking positions using a real trip save and the same checksum as resume.mjs.
 async function park(x){
  await ev("hero.stepTicks(30);window.dispatchEvent(new Event('pagehide'));true");
  const save=JSON.parse(await ev(`localStorage.getItem('${drive}')`)),body=JSON.parse(save.body);
  assert(!body.ferry);Object.assign(body.units[0].c.pose,{x:x*1000,y:10000,h:0});
  save.body=JSON.stringify(body);save.sum=createHash('sha256').update(save.body).digest('hex');
  const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(save))})`});
  await reload();await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  assert.equal((await state()).units[0].pose.x,x*1000);
 }
 function same(a,b){
  assert.deepEqual(a.units.map(u=>[u.t,u.pose]),b.units.map(u=>[u.t,u.pose]));
  assert(a.fairTick>b.fairTick);assert.equal(a.tick,b.tick);assert.equal(a.follow,b.follow);
  for(const k of ['x','y','z','character','chair','heading'])assert.equal(a.station.walk?.[k],b.station.walk?.[k],k);
 }
 async function work(n,blocked=false){
  const prior=blocked?undefined:await read();
  await click('Start shift');
  for(let i=0;i<n;i++){
   if(i===14){
    const wait=((n===29?3350:3800)-(await state()).fairTick%7200+7200)%7200;
    await ev('hero.stepTicks('+wait+');true');
    if(n===29)await click('Pump · boost');
   }
   const result=await ev(`(()=>{const el=id=>document.querySelector('#northRoad #'+id);
    el('align').click();hero.stepTicks(144);
    if(el('use').disabled||el('error').textContent!=='On target')return el('order').textContent+' '+el('error').textContent;
    el('use').click();hero.stepTicks(186);return 'ok'})()`);
   assert.equal(result,'ok','task '+(i+1)+' '+result);
   if(i===3){
    const s=await state();
    assert.equal(await ev("document.querySelector('#northRoad #forecast').textContent"),s.weather.raining?'Storm · clears in':'Next rain in');
    if(s.weather.raining)await shot('storm');
   }
   if(i===16&&n===29){
    assert(parseInt(await ev("document.querySelector('#northRoad #spillway').textContent"))>0);
    await shot('bypass');
   }
   if(!blocked&&i<28)assert.equal(await read(),prior);
  }
 }
 await call('Page.navigate',{url:trip});await ready('dig-west');
 await pipe(false);assert.equal(await read(),null);
 await park(-128);await pressE();
 const parked=await state();assert(parked.station.walk);console.log('Parked on foot',parked.station);
 await go();assert.equal((await state()).fairTick,parked.fairTick);
 await work(15);await click('Pause');const stopped=await state();
 assert.equal((await ev('hero.stepTicks(120)')).fairTick,stopped.fairTick);
 await back();await pipe(false);same(await state(),parked);
 await go();await work(15);await reload('crossing');
 assert.equal(await ev("document.querySelector('#northRoad #use').textContent"),'Start shift');
 assert.equal(await read(),null);await work(15);
 await ev('hero.stepTicks(12000);true');
 assert.equal(await ev("document.querySelector('#northRoad #phase').textContent"),'Dam overtopped');
 const breached=await state();await ev('hero.stepTicks(7200);true');
 assert((await state()).northern.sent>breached.northern.sent);
 assert.equal((await state()).fairTick,breached.fairTick+7200);
 assert.equal(await read(),null);console.log('Interrupted job and flooded dam left no record');
 await back();await pipe(false);same(await state(),parked);
 await go();await work(29);
 assert.deepEqual(JSON.parse(await read()),{version:1,repaired:true});
 if(phone)await click('Explore the road');
 await back();await pipe(true);same(await state(),parked);
 await reload();await pipe(true);same(await state(),parked);console.log('Trip, operator and arch restored twice');
 assert.equal(await ev("document.getElementById('visitXL').hidden"),true);
 await pressE();assert.equal((await state()).station.walk,null);
 await ev("hero.setCamera(0,{mode:'manual',wide:false,pan:[12.45,0,-.4],pitch:.13,yaw:1.45,zoom:19})");
 await shot('arch');
 const across=await ev('hero.driveKeys([[360,1,0]])');
 assert(across.units[0].pose.x> -104000,JSON.stringify(across.units[0].pose));
 console.log('Drove over arch',across.units[0].pose);
 await call('Page.navigate',{url:'about:blank'});await pause(150);
 await call('Page.navigate',{url:trip});await ready('dig-west');
 await ev("hero.driveKeys([[600,0,0]]);true");
 await park(-114);await pipe(true);
 await ev("hero.setCamera(0,{mode:'manual',wide:false,pan:[-1.55,0,-.4],pitch:.13,yaw:1.45,zoom:19})");
 const ms=await ev(`(async()=>{const frames=[];
  for(let i=0;i<91;i++){await new Promise(requestAnimationFrame);hero.stepTicks(1);frames.push(performance.now())}
  return (frames[90]-frames[30])/60})()`);
 console.log('Trip at the arch, 60 frames after warm-up',ms.toFixed(1),'ms/frame');
 await pause(350);await shot('truck-on-arch');
 await ev('hero.pause(true)');await pause(400);await click('Restart North Road');await ready('crossing');
 assert.equal(await ev("document.querySelector('#northRoad #use').textContent"),'Start shift');
 await work(1);await click('Pause');await back();await pipe(true);
 assert.equal((await state()).units[0].pose.x,-114000);
 const off=await ev('hero.driveKeys([[300,1,0]])');assert(off.units[0].pose.x> -104000);
 console.log('Saved on the span and drove off',off.units[0].pose);
 for(const bad of ['{','{"version":1,"repaired":"yes"}','{"version":2,"repaired":true}']){
  await ev(`localStorage.setItem('${key}',${JSON.stringify(bad)})`);await reload();await pipe(false);assert.equal(await read(),bad);
 }
 await ev('hero.pause(true)');await pause(400);await click('North Road bridge');await ready('crossing');
 await work(29);assert.equal(await read(),'{"version":2,"repaired":true}');
 assert.match(await ev("document.querySelector('#northRoad #order').textContent"),/won’t be kept/);
 await back();await pipe(false);
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`
  const get=Storage.prototype.getItem;
  Storage.prototype.getItem=function(k){
   if(k==='${key}')throw new DOMException('Storage unavailable','SecurityError');
   return get.call(this,k);
  }`});
 await reload();await pipe(false);
 await ev('hero.pause(true)');await pause(400);await click('North Road bridge');await ready('crossing');
 await work(29,true);
 assert.match(await ev("document.querySelector('#northRoad #order').textContent"),/won’t be kept/);
 assert.deepEqual(errors,[]);console.log('Damaged and newer saves protected. No Chrome errors.');
})}finally{await server.close()}
