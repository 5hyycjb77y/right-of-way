// Isolated local Chrome, deterministic XL clock. Trip position uses the ordinary save checksum.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone'),job=process.argv.includes('job');
const out='checks/out/pickup/'+(phone?'phone':'desktop')+(job?'-job':'');
mkdirSync(out,{recursive:true});
const server=await startServer();
const trip=server.origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&seed=5308'+(phone?'&touch=1':'')+(job?'&weather=1&creek=1':'');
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
 async function tap(selector,fraction=.5){
  const {x,y}=await ev(`(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();return {x:r.x+r.width*${fraction},y:r.y+r.height/2}})()`);
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(200);
 }
 const key=async(code,key)=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code,key})};
 const step=n=>ev('hero.stepTicks('+n+')');
 const shot=async name=>{
  await step(0);writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:96})).data,'base64'));
 };
 const camera=(yaw,pitch,zoom,pan=[0,0,0])=>ev("hero.setCamera(9,"+JSON.stringify({mode:'manual',wide:false,yaw,pitch,zoom,pan})+");true");
 const reload=async()=>{await ev('window.leaving=true');await call('Page.reload');await ready()};
 const first=await step(30);
 assert.equal(first.units.length,10);assert.equal(first.units[9].t,'pickup');
 const dump=first.units[0].pose;
 await ev("window.dispatchEvent(new Event('pagehide'));true");
 const save=JSON.parse(await ev("localStorage.getItem('"+drive+"')")),body=JSON.parse(save.body);
 // Upgrade a real nine-ride drive, with a repaired bridge. No repositioning.
 body.units.pop();save.body=JSON.stringify(body);save.sum=createHash('sha256').update(save.body).digest('hex');
 const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(save))});localStorage.setItem('row.xl.crossing.1','{"version":1,"repaired":true}')`});
 await reload();await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 assert.match(await ev("document.querySelector('#creek summary').textContent"),/North Road arch/);
 if(phone){
  await tap('#rides');await ev("document.querySelector('[data-ride=\"9\"]').scrollIntoView({block:'nearest'});true");
  await shot('rides');await tap('[data-ride="9"]');
 }else await key('Digit0','0');
 const seated=await step(12);
 console.log('Seat',seated.follow,seated.station.pose);
 assert.equal(seated.follow,9);assert.deepEqual(seated.units[0].pose,dump);
 assert.match(await ev("document.querySelector('#free footer .prompt').textContent"),/Grade .*Cross .*Flex .* mm/);
 assert(seated.station.pose.supported&&seated.station.pose.x< -158);
 await shot('cab');
 if(phone)await tap('#goWalk');else await key('KeyE','e');
 const walker=(await step(24)).station.walk;
 assert(walker);console.log('Walk',walker.x,walker.y,walker.z);await shot('walk');
 if(phone)await tap('#goDrive');else await key('KeyE','e');
 const back=await step(24);assert.equal(back.station.walk,null);assert.equal(back.follow,9);
 const wet=await step(2100-back.fairTick);
 assert.equal(wet.fairTick,2100);assert.deepEqual(wet.units[9].pose,seated.units[9].pose);
 await key('KeyH','h');
 await camera(-.92,.26,8);await shot('wet');
 await camera(2.18,.17,7);await shot('survey');
 await camera(-.45,.4,13,[3,0,-.4]);await shot('road');
 await key('KeyH','h');
 async function driveKeys(sequence){
  if(!phone)return ev('hero.driveKeys('+JSON.stringify(sequence)+')');
  const [[ticks,gas,turn]]=sequence;
  const codes=[gas>0?"KeyW":"KeyS",...turn?[turn>0?"KeyA":"KeyD"]:[]];
  const touchPoints=await ev(`(${JSON.stringify(codes)}).map((code,id)=>{
   const b=document.querySelector('[data-drive="'+code+'"]'),r=b.getBoundingClientRect();
   const x=r.x+r.width/2,y=r.y+r.height/2;
   if(document.elementFromPoint(x,y)!==b)throw Error('Pedal covered '+code);
   return {x,y,id:id+1}
  })`);
  await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints});await pause(80);
  const state=await step(ticks);
  await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await pause(80);
  return state;
 }
 for(const seq of [[[137,1,0]],[[26,1,0]],[[6,1,-1]],[[25,1,0]],[[12,1,0]]]){
  const s=await driveKeys(seq),u=s.units[9];
  if(seq[0][0]===137){
   console.log("On the approach",s.station.pose);
   assert(s.station.pose.z<-.025&&s.station.pose.residual>.001);
   await key('KeyH','h');
   await camera(-1.22,.15,7.8,[.45,0,-.37]);await shot('through');
   await camera(-.67,.24,9.3,[1,0,-.31]);await shot('crossfall');
   await camera(1.96,.18,8.2,[.5,0,-.27]);await shot('low');
   await key('KeyH','h');
  }
  if(seq[0][2])assert(u.steer<0);
  assert(!u.notice&&s.station.pose.supported);
  console.log('Drive',s.fairTick,u.pose.x,u.pose.y,u.pose.h,u.v,u.steer,u.notice);
 }
 await shot('east');
 const parked=await step(360);assert.equal(parked.units[9].v,0);
 assert(parked.units[9].pose.x> -104000,'Cleared the saved arch');
 await ev("window.dispatchEvent(new Event('pagehide'));true");
 await reload();
 const opened=await step(0);assert.equal(opened.follow,9);assert.deepEqual(opened.units[9].pose,parked.units[9].pose);
 assert.deepEqual(opened.units[0].pose,dump);assert.equal(opened.fairTick,parked.fairTick);
 const reverse=await driveKeys([[18,-1,1]]);
 assert(reverse.units[9].v<0&&reverse.units[9].steer>0);
 // A real save can predate the new parking spot. The old truck takes priority.
 Object.assign(body.units[0].c.pose,{x:-161000,y:-5800,h:0});
 save.body=JSON.stringify(body);save.sum=createHash('sha256').update(save.body).digest('hex');
 const occupied=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(save))})`});
 await reload();await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:occupied.identifier});
 const restored=await step(0);
 assert.deepEqual(restored.units[0].pose,body.units[0].c.pose);
 assert.notDeepEqual(restored.units[9].pose,seated.units[9].pose);
 assert.equal(restored.units[9].pose.x,-188000);
 console.log("Occupied mark preserved",restored.units[9].pose);
 assert.deepEqual(errors,[]);console.log('Old drive, pickup, walking, arch, reload and reverse passed, no browser errors.');
})}finally{await server.close()}
