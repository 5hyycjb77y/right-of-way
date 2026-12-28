// Isolated local Chrome, deterministic XL clock. Trip position uses the ordinary save checksum.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {startServer,withChrome} from './web.mjs';
const phone=process.argv.includes('phone'),job=process.argv.includes('job');
const out='checks/out/ditch/'+(phone?'phone':'desktop')+(job?'-job':'');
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
 await ev("hero.stepTicks(30);window.dispatchEvent(new Event('pagehide'));true");
 const save=JSON.parse(await ev(`localStorage.getItem('${drive}')`)),body=JSON.parse(save.body);
 const x=job?56:-139;
 Object.assign(body.units[0].c.pose,{x:x*1000,y:10000,h:0});
 save.body=JSON.stringify(body);save.sum=createHash('sha256').update(save.body).digest('hex');
 const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${drive}',${JSON.stringify(JSON.stringify(save))});localStorage.setItem('row.xl.crossing.1','{"version":1,"repaired":true}')`});
 await ev('window.leaving=true');await call('Page.reload');await ready();
 await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
 const initial=await ev('hero.state()');assert.equal(initial.units[0].pose.x,x*1000);
 assert.match(await ev("document.querySelector('#creek summary').textContent"),/North Road arch/);
 const camera=async(pan,yaw,pitch,zoom)=>ev(`hero.setCamera(0,{mode:'manual',wide:false,pan:${JSON.stringify(pan)},yaw:${yaw},pitch:${pitch},zoom:${zoom}});true`);
 const view=()=>job?camera([7,-10,-.5],-.46,.46,12):camera([1.6,-8,-.5],-.62,.42,12);
 const shot=async name=>{
  await ev('hero.stepTicks(0);true');
  writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:96})).data,'base64'));
 };
 let tick=initial.fairTick;
 for(const [name,t] of [['dry',420],['rise',600],['full',2100],['fall',2400],['drained',6600]]){
  await view();
  const state=await ev(`hero.stepTicks(${t-tick})`);tick=t;
  assert.equal(state.fairTick,t);console.log(name,state.fairTick,state.units[0].pose);
  await shot(name);
  if(name==='full'){
   await camera(job?[6,-10,-.5]:[4,-8,-.5],job?-.16:-.18,.15,7);
   await shot('low');
   await camera(job?[-16,-10,0]:[5,-8,0],-.36,.69,25);await shot('wide');
   if(!job){
    await camera([7,-8,-.6],-.24,.13,10);await shot('along');
    await camera([46,8,-.45],-2.2,.46,15);await shot('east');
    await camera([23,-5,.1],-1.32,.46,32);await shot('span');
   }
   await view();
   const ms=await ev(`(async()=>{
    const times=[];
    for(let i=0;i<61;i++){await new Promise(requestAnimationFrame);hero.stepTicks(1);times.push(performance.now())}
    return (times[60]-times[15])/45;
   })()`);
   tick+=61;
   console.log("Peak storm · ms per frame in test mode",ms.toFixed(1));
   await ev("hero.pause(true)");await pause(300);
   assert(await ev("!document.getElementById('heldFree').hidden && !!document.getElementById('goOn')"));
   await shot('pause');
   await ev("hero.pause(false)");
   assert(await ev("document.getElementById('heldFree').hidden"));
  }
 }
 async function cab(id){
  if(phone){
   const {x,y}=await ev(`(()=>{const b=document.getElementById('${id}').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
   assert(x>0&&x<390&&y>0&&y<844);
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await pause(150);
  }else for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code:'KeyE',key:'e'});
  return ev("hero.stepTicks(24).station.walk");
 }
 assert(await cab('goWalk'));await shot('walk');
 assert.equal(await cab('goDrive'),null);
 const moved=await ev("hero.driveKeys([[180,1,0]])");
 assert(moved.units[0].pose.x>(x+1)*1000);
 if(!job)assert(moved.units[0].pose.x> -104000,"cleared the arch");
 console.log("Out, back aboard, driving",moved.units[0].pose);
 assert.deepEqual(errors,[]);console.log('No Chrome errors.');
})}finally{await server.close()}
