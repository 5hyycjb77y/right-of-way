// Local browser QA for the North Road culvert field call.
// Run in an isolated private build: node checks/culvert-page.mjs [phone]
import assert from 'node:assert/strict';
import {withChrome} from './web.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const phone=process.argv.includes('phone');
const out=process.env.CULVERT_SHOTS||'checks/out/culvert-'+(phone?'phone':'desktop');
mkdirSync(out,{recursive:true});
const url=new URL('../Right-of-Way.html',import.meta.url).href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308'+(phone?'&touch=1':'');
const tripKey='row.xl.drive.1';
await withChrome(async({call,evaluate:ev,errors,pause,product})=>{
 console.log('North Road culvert',product,phone?'touch':'desktop');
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
 if(!phone)await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 const reduced=process.argv.includes("reduced");
 await call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
 // Three's observer gives this disposable profile read-only visual evidence.
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`
 window.__THREE_DEVTOOLS__=new EventTarget();
 const scenes=[];
 __THREE_DEVTOOLS__.addEventListener("observe",e=>{if(e.detail.isScene)scenes.push(e.detail)});
 window.readHaul=()=>{
  const find=n=>scenes.map(s=>s.getObjectByName(n)).find(Boolean);
  const r=find("North Road · branch winch"),g=r?.getObjectByName("CR01 · North Road");
  if(!g)return {bound:false,scenes:scenes.length,rig:!!r};
  const node=n=>g.getObjectByName(n);
  const lead=node("CR01 · paying line"),eye=node("Link"),jam=find("Branches");
  const sample=(mesh,a,b)=>{const v=mesh.geometry.getAttribute("position");
   return mesh.position.clone().fromBufferAttribute(v,a).add(mesh.position.clone().fromBufferAttribute(v,b)).multiplyScalar(.5).applyMatrix4(mesh.matrixWorld)};
  const gap=sample(lead,13,20).distanceTo(sample(eye,13,20));
  return {bound:true,visible:r.visible,angle:node("Crank").rotation.z,drum:node("Drum").rotation.z,
   line:lead.visible,loop:eye.parent.visible,gap,jam:jam.rotation.y,fall:r.children.slice(0,2).some(o=>o.visible),
   uv:node("Frame").material.metalnessMap?.channel,reduced:matchMedia("(prefers-reduced-motion: reduce)").matches};
 };`});
 const readHaul=async label=>{
  const a=await ev('readHaul()');console.log(label,JSON.stringify(a));
  assert(a.bound&&a.visible&&!a.fall&&a.uv===1&&a.reduced===reduced);
  assert.equal(a.line,a.loop);assert.equal(a.angle,a.drum);
  if(a.line)assert(a.gap<1e-5,"Loose haul eye");
  return a;
 };

 await call('Page.navigate',{url});await ready();await pause(350);
 const shot=async name=>{
  writeFileSync(join(out,name+'.jpg'),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:93})).data,'base64'));
 };
 const step=n=>ev('hero.stepTicks('+n+')');

 async function pressPoint(x,y){
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(180);
 }
 async function tap(selector){
  const p=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing control ${selector}');e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,shown:!!r.width&&!!r.height,hit:e.contains(document.elementFromPoint(x,y)),disabled:e.disabled}})()`);
  assert(p.shown&&p.hit&&!p.disabled,`Unavailable or covered ${selector}: ${JSON.stringify(p)}`);
  await pressPoint(p.x,p.y);
 }
 async function key(code,key){
  await call('Input.dispatchKeyEvent',{type:'keyDown',code,key});await step(0);
  await call('Input.dispatchKeyEvent',{type:'keyUp',code,key});await pause(120);
 }
 const save=()=>ev(`JSON.parse(localStorage.getItem(${JSON.stringify(tripKey)}))`);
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

 const tray=async()=>{
  if(await ev("document.querySelector('#xlMenu').getAttribute('aria-expanded')==='false'"))await tap('#xlMenu');
  await tap('[data-xl-tab="drive"]');await pause(420);
 };
 const show=(s,label)=>console.log(label,s.fairTick,s.units[0].pose,s.units[0].v,s.station.walk&&[s.station.walk.x,s.station.walk.y,s.station.walk.heading,s.station.walk.near],s.culvert);
 const walk=async(k,n)=>{await press(['[data-walk="'+k+'"]'],n);const s=await step(12);show(s,k);return s};
 const drive=async tape=>{
  let s;
  for(const [n,g,t] of tape){
   const codes=[...g?[g>0?"KeyW":"KeyS"]:[],...t?[t>0?"KeyA":"KeyD"]:[]];
   s=await press(codes.map(code=>'[data-drive="'+code+'"]'),n);
   console.log(s.fairTick,JSON.stringify(s.units[0].pose),s.units[0].v);
  }
  return s;
 };
 const start=await step(30);assert.equal(start.units[0].pose.x,73000);assert.equal(start.units[0].t,'flatbed');
assert(!start.culvert.blocked&&!start.culvert.available);
 const parked=await drive([[63,-1,0],[56,0,0],[113,1,1],[302,1,0],[180,0,0]]);
 const truck=parked.units[0];assert.equal(truck.v,0);assert(parked.culvert.blocked);assert(!parked.culvert.available);
 await step(800);
 assert.equal(await ev('document.querySelector("#clearCulvert").hidden'),true);
 await key('KeyC','c');assert((await step(0)).culvert.blocked,'cab must not clear');
 await shot('approach');await tray();await tap('#goWalk');
 const foot=await step(16);show(foot,'out');assert(foot.station.walk);await shot('out');
 await walk('w',65);const near=await walk('d',211);
 assert(near.culvert.available&&near.culvert.blocked&&!near.culvert.done);
 assert(await ev('!document.querySelector("#clearCulvert").hidden'));
 await shot('winch');const art=await readHaul('start pose');
 assert(art.line&&art.jam===0&&art.angle===-.62);
 if(phone)await tap('#clearCulvert');else await key('KeyC','c');
 const cleared=await step(0);
 assert(cleared.culvert.done&&!cleared.culvert.blocked&&!cleared.culvert.available);
 assert(await ev('document.querySelector("#clearCulvert").hidden'));
 assert.equal(cleared.culvert.upstream,near.culvert.upstream,'no teleporting water');
 assert.equal(cleared.culvert.downstream,near.culvert.downstream);
 const raw=await save(),body=JSON.parse(raw.body);
 assert.equal(body.north.jam,false);assert.equal(body.fair,cleared.fairTick);
 assert.deepEqual(body.units[0].c.pose,truck.pose);
 assert(body.who.foot);
 console.log('Culvert cleared on foot',cleared.fairTick,JSON.stringify(cleared.culvert));
 await step(6);await readHaul('tick 6');
 const release=await step(24);await shot('pull');const pulling=await readHaul('tick 30');
 assert(release.culvert.flow>near.culvert.flow);
 assert(release.culvert.upstream<near.culvert.upstream&&release.culvert.downstream>near.culvert.downstream);
 await step(35);await shot('mid');const mid=await readHaul('tick 65');
 const later=await step(145);await shot('after');const done=await readHaul('tick 210');
 assert(!done.line&&done.jam===Math.PI/2);
 if(reduced){
  assert.deepEqual(pulling,done);assert.deepEqual(mid,done);
 }else{
  assert(pulling.line&&mid.line&&pulling.jam>0&&mid.jam>pulling.jam&&mid.jam<done.jam);
  for(const p of [pulling,mid,done])assert(Math.abs(p.angle-art.angle-p.jam*4.72)<1e-9);
 }
 console.log('After 210 ticks',JSON.stringify(later.culvert));
 // Replay the same complete trip captured by the real service action.
 await ev("localStorage.setItem('row.xl.drive.1',"+JSON.stringify(JSON.stringify(raw))+");window.leaving=true;true");
 await call('Page.reload');await ready();await pause(420);
 const restored=await step(0);
 const reopened=await readHaul('restored');
 assert(!reopened.line&&reopened.angle===done.angle&&reopened.jam===done.jam);
 assert.equal(restored.fairTick,cleared.fairTick);
 assert.deepEqual(restored.culvert,cleared.culvert);
 assert.deepEqual(restored.units[0].pose,truck.pose);
 assert(restored.station.walk&&!restored.culvert.available);
 const replay=await step(210);
 assert.deepEqual(replay.culvert,later.culvert);await shot('reopened');
 const returned=await walk('a',211);assert.equal(returned.station.walk.near,0);
 if(phone){await tray();await tap('#goDrive')}else await key('KeyE','e');
 const inCab=await step(8);
 assert.equal(inCab.station.walk,null);assert.equal(inCab.follow,0);
 const end=await drive([[76,1,0]]);
 assert.equal(end.units[0].t,'flatbed');assert(end.units[0].pose.x<truck.pose.x-4000);
 assert(end.culvert.done&&!end.culvert.available);
 assert.deepEqual(errors,[]);await shot('departure');
 console.log('PASS real approach, on-foot clearance, live flow, replay and same flatbed departure.');

});
