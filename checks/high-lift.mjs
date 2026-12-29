// Run with zsh heavy.sh node checks/high-lift.mjs [phone] after build.sh --web.
// Isolated browser, native controls. Only the trip's starting position is seeded.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv[2]==='phone',out='checks/out/high-lift/'+(phone?'phone':'desktop');
mkdirSync(out,{recursive:true});
const server=await startServer();
const trip=server.origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1'+(phone?'&touch=1':'');
const key='row.xl.high-lift.1',drive='row.xl.drive.1';
try{await withChrome(async({call,evaluate:ev,errors,product,pause})=>{
 console.log(product,out);
 if(phone){
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 }
 const shot=async name=>writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:94})).data,'base64'));
 const state=()=>ev('hero.state()'),read=()=>ev(`localStorage.getItem('${key}')`);
 const lift=()=>ev('hero.state().highLift');
 const delivery=()=>ev(`JSON.parse(JSON.parse(localStorage.getItem('${drive}')).body).ridge??null`);
 const tick=n=>ev(`hero.stepTicks(${n}).highLift`);
 async function ready(start='dig-west'){
  for(let i=0;i<600&&!errors.length;i++){
   if(await ev(`!!window.hero&&new URL(location.href).searchParams.get('start')==='${start}'&&!window.leaving`).catch(()=>false)){
    await pause(430);return;
   }
   await pause(100);
  }
  throw Error('Could not open '+start+' '+JSON.stringify(errors));
 }
 async function reload(){
  await ev('window.leaving=true');await call('Page.reload');await ready();
 }
 async function press(selector){
  const at=await ev(`(()=>{const b=document.querySelector('${selector}');if(!b)return;
   const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   if(b.contains(document.elementFromPoint(x,y))&&r.width&&r.height)return {x,y}})()`);
  assert(at,'Unreachable '+selector);
  const mouse=type=>call('Input.dispatchMouseEvent',{type,...at,button:'left',clickCount:1});
  const touch=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
  if(phone)await touch('touchStart',[at]);else await mouse('mousePressed');
  return ()=>phone?touch('touchEnd',[]):mouse('mouseReleased');
 }
 async function click(selector){await (await press(selector))()}
 async function act(label){
  assert.equal(await ev('document.querySelector("#liftAct").textContent'),label);
  await click('#liftAct');
 }
 async function hold(k,n,walking=false){
  const send=type=>call('Input.dispatchKeyEvent',{type,key:k,code:'Key'+k.toUpperCase()});
  const end=phone?await press('[data-'+(walking?'walk':'lift')+'="'+k+'"]'):()=>send('keyUp');
  if(!phone)await send('keyDown');
  const s=await tick(n);await end();return s;
 }
 async function seed(pose,foot){
  await ev("hero.stepTicks(30);window.dispatchEvent(new Event('pagehide'));true");
  const save=JSON.parse(await ev(`localStorage.getItem('${drive}')`)),body=JSON.parse(save.body);
  Object.assign(body.units[0].c.pose,pose);
  if(foot)body.who={who:0,foot};
  save.body=JSON.stringify(body);save.sum=createHash('sha256').update(save.body).digest('hex');
  const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(save))})`});
  await reload();await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  assert.deepEqual((await state()).units[0].pose,body.units[0].c.pose);
 }
 function same(a,b){
  assert.deepEqual(a.units.map(u=>[u.t,u.pose]),b.units.map(u=>[u.t,u.pose]));
  assert(a.fairTick>b.fairTick);assert.equal(a.tick,b.tick);assert.equal(a.follow,b.follow);
  for(const k of ['x','y','z','character','chair','heading'])assert.equal(a.station.walk?.[k],b.station.walk?.[k],k);
 }
 async function menuTab(t){
  if(!await ev("!!document.querySelector('#free').dataset.tray")){await click('#xlMenu');await pause(300)}
  await click('[data-xl-tab='+t+']');await pause(300);
  assert.equal(await ev("document.querySelector('#free').dataset.tray"),t);
 }
 async function showControl(s){
  await ev("document.querySelector("+JSON.stringify(s)+").scrollIntoView({block:'nearest'});true");await pause(220);await click(s)
 }
 async function visit(){
  await pause(400);await menuTab('more');await showControl('#pauseFree');await pause(400);await shot('menu');
  await click('#visitLift');await ready('high-lift');
 }
 async function board(){
  assert.equal((await lift()).board,false);
  await shot('approach');
  for(let i=0;i<8&&!(await lift()).board;i++)await hold('w',18,true);
  assert((await lift()).board);
  await act('Board Service 07');assert.equal((await lift()).phase,'up');
 }
 try{
  await call('Page.navigate',{url:trip});await ready();
  assert.equal(await read(),null);
  await ev("localStorage.setItem('row.xl.crossing.1',JSON.stringify({version:1,repaired:true}))");
  await seed({x:-128000,y:10000,h:0});
  assert.equal((await lift()).bakery.stock,4);
  assert.equal(await delivery(),null);
  const parked=await state();
  await visit();assert.equal((await state()).fairTick,parked.fairTick);await board();
  const entered=await state();await hold('w',421);
  assert.equal((await state()).fairTick,entered.fairTick+421);
  await click('#liftPause');const stopped=await lift();assert(stopped.paused);
  const pausedAt=await state();
  assert.deepEqual((await tick(90)).vehicle,stopped.vehicle);
  assert.equal((await state()).fairTick,pausedAt.fairTick);
  await act('Back to the trip');await ready();same(await state(),parked);
  assert.equal((await state()).fairTick,pausedAt.fairTick);
  assert.deepEqual((await state()).northern,pausedAt.northern);
  assert.equal(await read(),null);console.log('Interrupted visit preserved the trip.');
  assert.equal(await delivery(),null);
  await visit();await board();
  const start=await state(),id=start.highLift.truck;
  await hold('w',180);assert(Math.abs((await hold('a',9)).vehicle.steer)>.02);
  await hold('w',600);assert((await state()).weather.raining);await shot('storm');
  await hold('w',1000);await shot('climb');
  assert((await state()).northern.rain>start.northern.rain);
  const ms=await ev(`(async()=>{const frames=[];
   for(let i=0;i<61;i++){await new Promise(requestAnimationFrame);hero.stepTicks(1);frames.push(performance.now())}
   return (frames[60]-frames[15])/45})()`);
  console.log('Climb frame time',ms.toFixed(1),'ms');
  const arrival=await hold('w',3300);
  assert(arrival.vehicle.ready);assert.equal(arrival.truck,id);
  assert(Math.abs(arrival.vehicle.u-16.485)<.001);
  await shot('landing');await act('Get out');
  await hold('s',9);await tick(90);assert.equal((await lift()).bed,'open');
  await act('Walk to kit');await tick(250);await shot('kit');
  await act('Pick up kit');assert((await lift()).held);
  await act('Walk to cabinet');await tick(320);await act('Set down kit');
  assert.equal((await lift()).bakery.stock,4);
  await act('Open panel');assert.equal((await lift()).task,'crate');await shot('cabinet');
  await act('Move crate');await tick(90);await act('Open panel');await tick(90);
  await act('Test travel');assert.equal((await lift()).task,'beam');
  await act('Raise beam');await tick(130);await act('Check & dispatch');
  await tick(280);await shot('lift');await tick(319);assert.equal(await read(),null);
  assert.equal((await lift()).bakery.stock,4);assert.equal(await delivery(),null);
  const done=await tick(1);assert.equal(done.travel,39000);
  const at=(await state()).fairTick,receipt={version:1,at};
  assert.deepEqual(done.bakery,{stock:7,at,kept:true});assert(done.received);
  assert.deepEqual(await delivery(),receipt);
  assert.match(await ev("document.querySelector('.liftNote').innerText"),/3 sacks arrived/);
  await pause(200);await shot('ridge');
  await click('#liftPause');await tick(30);assert.deepEqual(await delivery(),receipt);
  await click('#liftPause');
  assert.deepEqual(JSON.parse(await read()),{version:1,repaired:true});
  await act('Walk to cab');await tick(310);await act('Board Service 07');
  assert.equal((await tick(40)).phase,'stow');await tick(49);
  assert.equal((await hold('s',510)).phase,'rotary');
  await act('Check & turn');await tick(135);await shot('turn');
  const downhill=await tick(150);assert.equal(downhill.phase,'down');
  assert.equal(downhill.angle,Math.PI);assert.equal(downhill.truck,id);
  assert.deepEqual(downhill.checks.map(c=>[c.name,c.state]),[
   ['panel','blocked'],['panel','clear'],['car','blocked'],['car','clear'],['rotary','clear']]);
  assert.equal(downhill.checks[2].mm,19760);
  const home=await hold('w',4900);assert.equal(home.truck,id);
  assert(Math.hypot(home.vehicle.e+598,home.vehicle.n-440)<.25);assert.equal(home.vehicle.speed,0);
  same(await state(),start);
  await act('Park & get out');await tick(1);const finished=await state();
  await act('Back to the trip');await ready();
  assert.equal((await state()).fairTick,finished.fairTick);assert.deepEqual((await state()).northern,finished.northern);
  same(await state(),parked);assert((await lift()).repaired);
  assert.deepEqual((await lift()).bakery,done.bakery);
  await menuTab('town');await showControl('#creek > summary');await pause(300);await showControl('#hillGauge > summary');await pause(300);await showControl('#hillGauge button');
  assert.equal(await ev("document.querySelector('#hillGauge output').textContent"),'Trip saved');
  await reload();same(await state(),parked);assert((await lift()).repaired);
  assert.deepEqual(await delivery(),receipt);assert.deepEqual((await lift()).bakery,done.bakery);
  await menuTab("town");await ev("document.querySelector('#stormwatch summary').scrollIntoView({block:'nearest'});true");
  await click('#stormwatch summary');await pause(300);
  assert.match(await ev("document.querySelector('#ridgeReceipt').innerText"),/7 sacks\s+High Lift \+3 at \d+:\d\d into trip · Saved/);
  assert(await ev("(()=>{const b=document.querySelector('#ridgeReceipt');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return r.height>0&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()"));
  await shot('receipt');await ev("document.querySelector('#stormwatch').open=false;true");
  console.log('Ridge Bakery received three sacks at tick',at,'and kept seven after Save trip and reload.');
  assert.equal((await state()).fairTick,finished.fairTick);assert.deepEqual((await state()).northern,finished.northern);
  assert.match(await ev("document.querySelector('#creek summary').textContent"),/North Road arch/);
  console.log('Same truck, repaired lift, rotary return, same trip after reopening.',home.checks);
  const before=(await state()).units[0].pose.x;
  assert((await ev('hero.driveKeys([[120,1,0]])')).units[0].pose.x>before);
  for(const bad of ['{','{"version":2,"repaired":true}']){
   await ev(`localStorage.setItem('${key}',${JSON.stringify(bad)})`);await reload();
   assert(!(await lift()).repaired);assert.equal(await read(),bad);
  }
  await seed({x:-598000,y:440000,h:90});assert(!(await lift()).placed);
  console.log('Legacy rig in the stall preserved.');
  // Approach on the ordinary trip, without the shortcut or a navigation.
  // A newer repair record must survive even a complete service call.
  await seed({x:-585000,y:417400,h:0},[-595.85,436,0,Math.PI/2,Math.PI/2]);
  const future=await read(),stamp=await ev('performance.timeOrigin');
  assert((await state()).station.walk);
  await board();const native=await state();
  await hold('w',5000);await act('Get out');await act('Walk to kit');await tick(260);
  await act('Pick up kit');await act('Walk to cabinet');await tick(300);
  await act('Set down kit');await act('Open panel');await act('Move crate');await tick(90);
  await act('Open panel');await tick(80);await act('Test travel');await act('Raise beam');
  await tick(130);await act('Check & dispatch');assert.equal((await tick(600)).saved,false);
  assert(!(await lift()).received);assert.deepEqual((await lift()).bakery,done.bakery);
  assert.deepEqual(await delivery(),receipt);
  assert.equal(await read(),future);await act('Walk to cab');await tick(250);
  await act('Board Service 07');await tick(90);await hold('s',500);
  await act('Check & turn');await tick(280);await hold('w',4800);await act('Park & get out');
  same(await state(),native);assert.equal(await ev('performance.timeOrigin'),stamp);
  assert.equal((await lift()).truck,native.highLift.truck);
  await hold('s',50,true);
  assert((await state()).station.walk.y<native.station.walk.y-.5);
  console.log('Free Drive walk-up, repair and return on the same page. Newer save intact.');
  assert.deepEqual(errors,[]);console.log('No Chrome errors.');
 }catch(error){
  console.log(errors,await lift().catch(()=>null),await ev('document.body.innerText.slice(-440)').catch(()=>null));
  await shot('failure');throw error;
 }
})}finally{await server.close()}
