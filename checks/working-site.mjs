// Run with zsh heavy.sh node checks/working-site.mjs [phone] after build.sh --web.
// Isolated browser, native controls. Only the trip's starting position is seeded.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv[2]==='phone',out='checks/out/working-site/'+(phone?'phone':'desktop');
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
 async function west(){
  assert.equal((await lift()).work.site,'west-loop-first-shift-370-east');
  for(let i=0;i<10&&!(await lift()).board;i++)await hold('w',18,true);
  assert((await lift()).board);await shot('cab');
  await click('#shiftStart');assert.equal((await lift()).phase,'west');
  const here=await state();
  await hold('s',400);
  await click('#liftPause');await tick(80);assert.equal((await state()).fairTick,here.fairTick+400);
  await click('#liftPause');
  const parked=await hold('s',900);
  assert.equal(parked.vehicle.n,370);assert.equal(parked.vehicle.speed,0);
  assert.equal(parked.truck,here.highLift.truck);await shot('parked');return here;
 }
 try{
  await call('Page.navigate',{url:trip});await ready();
  await seed({x:-585000,y:417400,h:0},[-595.85,436,0,Math.PI/2,Math.PI/2]);
  await west();await act('Take First Shift');await act('Exit cab');
  const walk=await lift();assert.equal(walk.work.phase,'lift');
  assert((await hold('d',15)).work.foot.e>walk.work.foot.e);
  await act('Walk to parcel');await tick(195);await shot('parcel');await act('Pick up parcel');
  await act('Walk to receiving');await tick(130);await shot('receiving');await act('Hand over parcel');
  await act('Walk to cassette');await tick(160);await shot('aisle');await act('Check & slide');
  assert.equal((await tick(60)).work.travel,1);
  await act('Return halfway');assert.equal((await tick(60)).work.travel,.5);
  await act('Test screen');await tick(12);
  const held=(await lift()).work;
  assert.deepEqual([held.phase,held.travel,held.panel,held.hitMm,held.receipts.length],['held',.5,0,1175,3]);
  await shot('screen-locked');await click('#shiftReview');
  assert.match(await ev("document.querySelector('#shiftLedger').innerText"),/1175 mm/);
  await click('#shiftLedger button');await pause(130);
  await act('Finish return');assert.equal((await tick(60)).work.travel,0);
  await act('Place screen');assert.equal((await lift()).work.receipts[2].stale,true);
  const halfway=(await tick(30)).work;
  assert(Math.abs(halfway.panel-.5)<1e-6);assert.equal(halfway.travel,0);await shot('screen-moving');
  await reload();
  assert.equal((await lift()).work.panel,halfway.panel);
  await west();await act('Exit cab');await tick(70);
  assert.equal((await lift()).work.panel,1);
  await act('Walk to cassette');await tick(420);await shot('screen-closed');
  await act('Recheck aisle');await tick(90);
  const blocked=(await lift()).work;assert.equal(blocked.travel,0);assert.equal(blocked.receipts[3].status,'Blocked');
  assert.equal(blocked.hitMm,850);assert.equal(blocked.panel,1);
  await shot('blocked');await click('#shiftReview');const at=(await state()).fairTick;
  await tick(45);assert.equal((await state()).fairTick,at);
  assert.match(await ev("document.querySelector('#shiftLedger').innerText"),/850 mm[\s\S]*North Yard/);
  await shot('ledger');await click('#shiftLedger button');await pause(130);
  await reload();assert.deepEqual((await lift()).work.receipts,blocked.receipts);
  let native=await west(),stamp=await ev('performance.timeOrigin');
  await act('Exit cab');await act('Walk to cassette');await tick(420);
  await act('Park screen');const retreat=(await tick(25)).work;
  assert(retreat.panel>0&&retreat.panel<1);assert.equal(retreat.travel,0);
  assert.equal((await tick(45)).work.panel,0);await shot('screen-parked');
  await act('Slide again');assert.equal((await tick(65)).work.travel,1);
  await act('Check load capacity');await tick(1);
  const over=(await lift()).work;
  assert.equal(over.phase,'over');assert.equal(over.load.far,'short');assert.equal(over.load.limitN,3466);
  assert.equal(over.transfer,0);assert.equal(over.receipts.at(-1).status,'Blocked');await shot('load-held');
  for(const [selector,slot,limitN] of [['#shiftNear',1,4160],['#shiftNear',0,4500],
   ['#shiftNear',-1,4160],['#shiftNear',-2,3466],['#shiftFar',-1,4160],['#shiftNear',-2,3466]]){
   await click(selector);const t=(await tick(2)).work;
   assert.equal(t.load.slot,slot);assert.equal(t.load.limitN,limitN);assert.equal(t.transfer,0);
   assert.equal(t.receipts.length,6);assert.equal(t.phase,Math.abs(slot)===2?'over':'balanced');
   if(slot===1)await shot('load-partial');
  }
  await act('Centre load');const plan=(await tick(2)).work;
  assert.equal(plan.phase,'balanced');assert.equal(plan.load.slot,0);
  assert.equal(plan.load.limitN,4500);assert.equal(plan.load.verdict,'met');
  await shot('load-centred');await click('#shiftReview');
  assert.match(await ev("document.querySelector('#shiftLedger').innerText"),/3,924 N[\s\S]*4,500 N[\s\S]*725.94/);
  await shot('load-proof');await click('#shiftLedger button');await pause(130);
  await act('Transfer load');const dual=(await tick(81)).work;
  assert.equal(dual.phase,'transfer');assert(dual.transfer>.4&&dual.transfer<.5);await shot('load-overlap');
  await click('#liftPause');assert.equal((await tick(60)).work.transfer,dual.transfer);await click('#liftPause');
  if(phone){
   await reload();
   const restored=(await lift()).work;
   assert.equal(restored.transfer,dual.transfer);assert.deepEqual(restored.load,dual.load);
   native=await west();stamp=await ev('performance.timeOrigin');
   await act('Exit cab');
  }
  await tick(115);const done=await lift();
  assert.equal(done.work.transfer,1);assert.equal(done.work.load.limitN,4500);
  assert.equal(done.work.phase,'done');assert(done.work.kept);
  assert.deepEqual(done.work.receipts.map(r=>r.status),['Recorded','Recorded','Clear','Blocked','Clear','Blocked','Transferred']);
  assert.equal(done.work.receipts.filter(r=>r.stale).length,2);await shot('done');
  if(phone)assert((await hold('w',38)).work.foot.n>done.work.foot.n+.65);
  await act('Walk to cab');await tick(440);await act('Board Service 07');await tick(100);
  assert.equal((await lift()).work.mode,'home');
  await hold('w',1150);await act('Park & get out');
  const home=await state();same(home,native);assert.equal(home.highLift.phase,'idle');
  assert.equal(home.highLift.truck,native.highLift.truck);assert.equal(home.highLift.vehicle.n,440);
  assert.equal(await ev('performance.timeOrigin'),stamp);assert.equal(await read(),null);
  assert.equal(await delivery(),null);assert.equal(home.highLift.bakery.stock,4);
  await hold('s',45,true);assert((await state()).station.walk.y<native.station.walk.y-.5);
  await reload();assert.deepEqual((await lift()).work.receipts,done.work.receipts);
  await call('Page.navigate',{url:trip.replace('start=dig-west','start=high-lift')});await ready('high-lift');
  for(let i=0;i<10&&!(await lift()).board;i++)await hold('w',18,true);
  assert.equal(await ev("document.querySelector('#shiftStart').textContent"),'Repeat First Shift');
  await click('#shiftStart');assert.equal((await lift()).work.phase,'idle');
  await click('#liftPause');await act('Back to the trip');await ready();
  assert.deepEqual((await lift()).work.receipts,done.work.receipts);
  // Another tab took a newer shift. This visit must not advance or clobber it.
  await west();
  const shiftKey='row.xl.working-site.1';
  const newer=await ev(`(()=>{const s=JSON.parse(localStorage.getItem('${shiftKey}'));s.epoch+='-other';const raw=JSON.stringify(s);localStorage.setItem('${shiftKey}',raw);return raw})()`);
  await act('Take First Shift');
  const stale=(await lift()).work;
  assert(stale.stale);assert.equal(stale.phase,'idle');
  assert.equal(await ev(`localStorage.getItem('${shiftKey}')`),newer);
  console.log('Ordered interlock passed, 1175 and 850 mm. Reopened mid-screen. Five load settings and handover passed. West Loop return OK. Seven receipts, two stale. Same rig, original walker, no flour or lift credit.');
  assert.deepEqual(errors,[]);
 }catch(error){
  console.log(errors,JSON.stringify((await lift().catch(()=>null))?.work),await ev('document.body.innerText.slice(-540)').catch(()=>null));
  await shot('failure');throw error;
 }
})}finally{await server.close()}
