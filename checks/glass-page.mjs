// XL Glass controls regression, native trip and touch input.
// Run in the isolated private browser profile; #glassSave is tested against
// that profile's actual XL trip record, never the user's normal browser data.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {withChrome} from './web.mjs';

const page=pathToFileURL('Right-of-Way.html').href;
const out=process.env.GLASS_SHOTS||'checks/out/glass-page';
mkdirSync(out,{recursive:true});
const trip='?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308';
const sizes=[
 ['desktop',1280,800,false],
 ['phone',390,844,true],
 ['compact',320,568,true],
 ['landscape',844,390,true],
];

for(const [name,width,height,touch] of sizes){
 if(process.argv[2]&&name!==process.argv[2])continue;
 await withChrome(async({call,evaluate:ev,waitFor,pause,errors,product})=>{
  console.log('XL Glass',name,product);
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:touch?2:1,mobile:touch});
  await call('Emulation.setTouchEmulationEnabled',{enabled:touch,maxTouchPoints:touch?5:1});
  await call('Page.navigate',{url:page+trip+(touch?'&touch=1':'')});
  await waitFor("!!window.hero&&!!document.querySelector('#free #xlMenu')",90000);
  await pause(250);
  const snap=()=>ev(`(()=>{const s=hero.state(),u=s.units[0];return {tick:s.tick,fairTick:s.fairTick,pose:{...u.pose},v:u.v,steer:u.steer,walking:document.querySelector('#free').classList.contains('walking'),clean:document.querySelector('#free').classList.contains('clean'),tray:document.querySelector('#free').dataset.tray||null}})()`);
  const step=n=>ev('hero.stepTicks('+n+')');
  const shot=async suffix=>{
   await step(0);await pause(250);
   writeFileSync(join(out,name+'-'+suffix+'.jpg'),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:93})).data,'base64'));
  };
  async function pressPoint(x,y){
   if(touch){
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
   await pause(240);
  }
  async function at(selector){
   return ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,w:r.width,h:r.height,shown:!!r.width&&!!r.height&&getComputedStyle(e).visibility!=='hidden',hit:e.contains(document.elementFromPoint(x,y)),disabled:!!e.disabled}})()`);
  }
  async function tap(selector){
   await ev(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'nearest'});true`);
   const p=await at(selector);
   assert(p?.shown&&p.hit&&!p.disabled,`Unavailable or covered ${selector}: ${JSON.stringify(p)}`);
   await pressPoint(p.x,p.y);
  }
  async function key(code,key){
   await call('Input.dispatchKeyEvent',{type:'keyDown',code,key});await step(0);
   await call('Input.dispatchKeyEvent',{type:'keyUp',code,key});await pause(250);
  }
  const tray=()=>ev("document.querySelector('#free').dataset.tray||''");
  const openHome=async()=>{
   if(await tray()==='home')return;
   if(await tray())await tap('#xlMenu');
   if(await tray()!=='home')await tap('#xlMenu');
   assert.equal(await tray(),'home','Controls button did not return to Glass home');
  };
  async function audit(selectors,label,checkOverlap=true){
   const rows=[];
   for(const selector of selectors){
    await ev(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'nearest'});true`);
    const p=await at(selector);
    assert(p?.shown,`${label}: ${selector} is not visible (${JSON.stringify(p)})`);
    assert(p.w>=44&&p.h>=44,`${label}: ${selector} target is smaller than 44 px (${p.w}x${p.h})`);
    assert(p.x-p.w/2>=-1&&p.y-p.h/2>=-1&&p.x+p.w/2<=width+1&&p.y+p.h/2<=height+1,`${label}: ${selector} clipped at viewport edge`);
    assert(p.hit,`${label}: ${selector} center is covered`);
    rows.push({selector,x:p.x-p.w/2,y:p.y-p.h/2,w:p.w,h:p.h});
   }
   if(checkOverlap)for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
    const a=rows[i],b=rows[j];
    assert(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)<=.05||Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)<=.05,`${label}: controls overlap: ${a.selector} / ${b.selector}`);
   }
  }
  const tabs=['[data-xl-tab="drive"]','[data-xl-tab="town"]','[data-xl-tab="more"]'];
  await step(1);
  const initial=await snap();assert(!initial.tray&&!initial.walking&&!initial.clean);
  assert.equal(await ev("document.querySelector('#xlMenu').getAttribute('aria-expanded')"),'false');
  await shot('idle');
  await tap('#xlMenu');
  assert.equal(await ev("document.querySelector('#free').dataset.tray"),'home');
  assert.equal(await ev("document.querySelector('#xlMenu').getAttribute('aria-expanded')"),'true');
  assert.deepEqual(await ev("[...document.querySelectorAll('[data-xl-tab]')].map(b=>b.dataset.xlTab)"),['drive','town','more']);
  await audit(tabs,'home tabs');await shot('home');
  await audit(['#glassPause','#glassMap','#glassSave','#glassView'],'home actions',false);
  for(const [selector,tab] of tabs.map((s,i)=>[s,['drive','town','more'][i]])){
   await tap(selector);
   assert.equal(await ev("document.querySelector('#free').dataset.tray"),tab);
   assert.equal(await ev("document.querySelector('[data-xl-tab][aria-pressed=true]')?.dataset.xlTab"),tab);
   await openHome();
  }
  // Return to home, then open the dedicated Display sheet and exercise each
  // user-facing preference as a real control, verifying its toggle state.
  await tap('#glassView');
  assert.equal(await ev("document.querySelector('#free').dataset.tray"),'view');
  const viewControls=['#glassLarge','#glassContrast','#glassStill','#glassQuiet'];
  await audit(viewControls,'Display view',false);await shot('view');
  for(const selector of ['#glassLarge','#glassContrast','#glassStill']){
   const before=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return {pressed:e.getAttribute('aria-pressed'),checked:e.checked,active:e.classList.contains('on')}})()`);
   await tap(selector);
   const after=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return {pressed:e.getAttribute('aria-pressed'),checked:e.checked,active:e.classList.contains('on')}})()`);
   assert.notDeepEqual(after,before,`${selector} did not toggle its state`);
   assert(await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return e.getAttribute('aria-pressed')==='true'||e.getAttribute('aria-pressed')==='false'||typeof e.checked==='boolean'||e.classList.contains('on')})()`),`${selector} does not expose toggle state`);
  }
  await shot('preferences');
  await openHome();await tap('#glassMap');await step(0);
  assert(await ev("!!document.querySelector('#planXL')&&!document.querySelector('#planXL').hidden"),'Glass Map did not open native plan view');
  await shot('map');
  if(!touch){
   await key('KeyM','m');assert(await ev("document.querySelector('#planXL').hidden"),'M should close native plan view');
   await key('KeyM','m');assert(await ev("!document.querySelector('#planXL').hidden"),'M should reopen native plan view');
   await key('KeyM','m');
   await openHome();await key('Escape','Escape');assert(!await tray(),'Escape should close Glass home');
   await key('Slash','/');assert.equal(await tray(),'home','Slash should open Glass home');
   await key('Escape','Escape');assert(!await tray(),'Escape should close Glass home');
  }else{
   await tap('#planXL header button');await step(0);assert(await ev("document.querySelector('#planXL').hidden"),'Glass Map should close native plan view');
  }
  // The Glass save command must invoke the real trip save in this isolated
  // browser profile without moving the vehicle or changing its simulation.
  const openView=async()=>{
   await openHome();
   await tap('#glassView');
  };
  await openHome();
  const beforeSave=await snap();await tap('#glassSave');
  const afterSave=await snap();
  assert.deepEqual(afterSave.pose,beforeSave.pose,'Save command moved the vehicle');
  assert.equal(afterSave.v,beforeSave.v);assert.equal(afterSave.steer,beforeSave.steer);
  assert(await ev("!!document.querySelector('#glassNotice')&&/saved/i.test(document.querySelector('#glassNotice').textContent)"),'Save did not show a success notice');
  const persisted=await ev("(()=>{const raw=localStorage.getItem('row.xl.drive.1');if(!raw)return null;try{return JSON.parse(JSON.parse(raw).body)}catch{return null}})()");
  assert(persisted,'Glass Save did not write the actual XL trip record');
  await shot('saved');
  // Seat delegates to native cab controls. It must permit exit while stopped;
  // board only if the game's own goDrive control is visible and enabled.
  await audit(['#glassSeat','#xlMenu'],'driving');await tap('#glassSeat');await step(1);
  assert(await ev("document.querySelector('#free').classList.contains('walking')"),'Glass Seat did not exit the stopped cab');
  const nativeBoard=await ev("(()=>{const b=document.querySelector('#goDrive');return !!b&&!b.hidden&&!b.disabled})()");
  if(nativeBoard){
   await tap('#glassSeat');await step(1);
   assert(!(await snap()).walking,'Glass Seat failed to board an eligible truck');
   assert.deepEqual((await snap()).pose,beforeSave.pose,'Boarding changed the truck pose');
  }else assert(!(await at('#glassSeat'))?.shown,'Glass Seat was offered without native permission');
  await shot('seat');
  // Enter Quiet, then use only the invisible peripheral recovery hotspot.
  await openView();
  const beforeQuiet=await snap();
  await tap('#glassQuiet');
  assert(await ev("document.querySelector('#free').classList.contains('clean')"),'Quiet did not enter clean mode');
  assert(!await ev("document.querySelector('#free').dataset.tray"),'Quiet left the drawer open');
  await shot('quiet');
  const x=width-32,y=height-32;
  await pressPoint(x,y);
  assert(!await ev("document.querySelector('#free').classList.contains('clean')"),'Peripheral recovery did not leave Quiet');
  assert(!await ev("document.querySelector('#free').dataset.tray"),'Peripheral recovery opened a menu');
  const afterRecovery=await snap();
  assert.deepEqual(afterRecovery.pose,beforeQuiet.pose,'Quiet recovery moved the vehicle');
  assert.equal(afterRecovery.v,beforeQuiet.v);assert.equal(afterRecovery.steer,beforeQuiet.steer);
  await shot('recovered');
  await openHome();await tap('#xlMenu');assert(!await tray());
  if(!touch){
   await call('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyW',key:'w'});
   await key('Slash','/');await key('Escape','Escape');await step(14);
   await call('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyW',key:'w'});
   assert.deepEqual((await snap()).pose,afterRecovery.pose,'Throttle survived menu open');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS XL Glass home, tabs, Display preferences, map, save, seat delegation, quiet recovery',name);
 })
}
