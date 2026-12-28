// Isolated local Chrome, deterministic XL clock. Trip position uses the ordinary save checksum.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone');
const hill=process.argv.includes('hill');
const out='checks/out/'+(hill?'chester':'coast')+'/'+(phone?'phone':'desktop');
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
 async function tap(selector){
  // Let the controls settle after the HUD or cab view changes.
  await pause(650);
  const {x,y}=await ev(`(()=>{
   const b=document.querySelector('${selector}'),r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   if(document.elementFromPoint(x,y)!==b||b.disabled)throw Error('Cannot tap ${selector}');
   window.coastEvents=[];
   for(const event of ['pointerdown','pointerup','click'])window.addEventListener(event,e=>window.coastEvents.push([event,e.target.id]),{once:true,capture:true});
   window.coastTap=false;b.addEventListener('click',()=>window.coastTap=true,{once:true});return {x,y}
  })()`);
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  for(let i=0;i<40;i++){
   if(await ev("window.coastTap"))return;
   await pause(50);
  }
  throw Error("Missing click on "+selector+" "+JSON.stringify(await ev("window.coastEvents")));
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
 // Seed a parked Free Drive at the top of the approach. From here on,
 // use only a recorded sequence of driver inputs, then live controls.
 Object.assign(body.units[9].c.pose,hill?{x:500000,y:-420000,h:-90}:{x:345000,y:-222000,h:-90});body.follow=9;
 save.body=JSON.stringify(body);save.sum=createHash('sha256').update(save.body).digest('hex');
 const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(save))})`});
 await reload();await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 const start=await step(0);assert.equal(start.follow,9);assert.deepEqual(start.units[9].pose,body.units[9].c.pose);
 const tape=JSON.parse(readFileSync('checks/trip/'+(hill?'chester':'coast')+'-pickup.json','utf8'));
 const run=sequence=>ev('hero.driveKeys('+JSON.stringify(sequence)+')');
 let i=0;
 async function until(end){
  const chunk=[];
  while(i<end){
   const a=tape[0],count=Math.min(end-i,a[0]);
   chunk.push([count,a[1],a[2]]);a[0]-=count;i+=count;if(!a[0])tape.shift();
  }
  const s=await run(chunk);
  console.log('Drive',i,s.station.pose);
  assert.equal(s.follow,9);assert.equal(s.units[9].t,'pickup');assert(!s.units[9].notice&&s.station.pose.supported);
  return s;
 }
 await key('KeyH','h');
 let parked;
 if(hill){
  const turn=await until(410);assert(turn.station.pose.x>468&&turn.station.pose.x<474);
  await camera(-1.45,.42,15);await shot('approach');
  const climb=await until(580);
  assert(climb.station.pose.pitch>.04&&climb.station.pose.y< -478);
  await camera(-.7,.28,10);await shot('bend');
  await camera(2.4,.28,11);await shot('rise');
  await camera(-2.32,.21,8);await shot('low');
  const look=await until(790);assert(look.station.pose.z>1.7);
  await camera(-2.23,.27,10);await shot('lookback');
  await camera(2.95,.26,11);await shot('slope');
  parked=await until(2854);assert.equal(tape.length,0);
  const q=parked.station.pose;
  assert(Math.abs(q.x-124.008)<.002&&Math.abs(q.y+576.041)<.002&&Math.abs(q.z-17.4)<.001);
  await camera(.35,.28,11);await shot('arrival');
 }else{
  const bend=await until(390);assert(bend.station.pose.x>380&&bend.station.pose.x<400);
  await camera(-.7,.27,11);await shot('bend');
  await camera(1.8,.49,20);await shot('curve');
  const inlet=await until(930);assert(inlet.station.pose.y< -380);
  await camera(-1.1,.31,10);await shot('inlet');
  parked=await until(1287);assert.equal(tape.length,0);
  const q=parked.station.pose;
  assert(Math.abs(q.x-493.628)<.002&&Math.abs(q.y+484.298)<.002&&q.pitch<-.06&&q.roll>.01);
  assert.equal(parked.units[9].v,0);
  for(const [name,yaw,pitch,zoom] of [['shore',-1.13,.19,8.6],['down',.45,.24,8],['tyres',-2.2,.16,7],['quay',1.15,.25,9]]){
   await camera(yaw,pitch,zoom,[0,0,-.28]);await shot(name);
  }
 }
 const q=parked.station.pose;
 assert.equal(parked.units[9].v,0);
 await key('KeyH','h');await shot('grade');
 if(phone)await tap('#goWalk');else await key('KeyE','e');
 const walker=(await step(24)).station.walk;assert(walker);console.log('Walk',walker.x,walker.y,walker.z);await shot('walk');
 if(phone)await tap('#goDrive');else await key('KeyE','e');
 const back=await step(24);assert.equal(back.station.walk,null);assert.equal(back.follow,9);
 await ev("window.dispatchEvent(new Event('pagehide'));true");await reload();
 const opened=await step(0);
 assert.equal(opened.follow,9);assert.deepEqual(opened.units[9].pose,parked.units[9].pose);
 assert.deepEqual(opened.units[0].pose,dump);assert.equal(opened.fairTick,back.fairTick);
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
 const pull=await driveKeys([[22,1,1]]);
 assert(pull.units[9].v>0&&pull.units[9].steer>0&&pull.station.pose.y<q.y&&pull.station.pose.supported);
 await shot('return');assert.deepEqual(errors,[]);console.log('Coast, walk, reload, pull away and steer passed, no browser errors.');
})}finally{await server.close()}
