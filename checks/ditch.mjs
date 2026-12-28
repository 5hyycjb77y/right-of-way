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
 async function tap(selector,fraction=.5){
  const {x,y}=await ev(`(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();return {x:r.x+r.width*${fraction},y:r.y+r.height/2}})()`);
  if(phone){
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
  await pause(200);
 }
 const survey=async mode=>ev(`(()=>{
  const panel=document.querySelector('#ditchSurvey'),s=panel.querySelector('select');
  s.value='${mode}';s.dispatchEvent(new Event('change'));
  return [...panel.querySelectorAll('strong,small')].slice(0,3).map(e=>e.textContent);
 })()`);
 for(const [name,t] of [['dry',420],['rise',600],['full',2100],['fall',2400],['film',2634],['drained',6600]]){
  await view();
  const state=await ev(`hero.stepTicks(${t-tick})`);tick=t;
  assert.equal(state.fairTick,t);console.log(name,state.fairTick,state.units[0].pose);
  await shot(name);
  if(name==='fall'){
   await tap('#creek > summary');await tap('#ditchSurvey > summary');
   assert.equal(await ev("document.querySelector('#ditchSurvey select').value"),'live');
  }
  if(name==='film'||name==='drained'){
   const data=await ev("Array.from(document.querySelectorAll('#ditchSurvey strong,#ditchSurvey small'),n=>n.textContent).slice(0,3)");
   console.log(name,'live read',data);
   if(name==='film'){
    assert(parseInt(data[1])>0);
    await camera([7,-8,-.6],-.24,.13,10);await shot('low-water');
   }else{
    const amount=job?29104245:40517209,count=job?31:38;
    assert.deepEqual(data.slice(0,2),['0 linked',count+' isolated']);
    const inspect=async()=>ev("Array.from(document.querySelectorAll('#ditchSurvey strong,#ditchSurvey small'),n=>n.textContent).slice(0,3)");
    assert.equal(data[2],(amount/1e6).toFixed(2)+' L held · 0.00 L pumped');
    const checkpoint=async()=>{
     await tap('#keepDitch');
     assert.equal(await ev('document.querySelector("#pondOps output").textContent'),'Trip saved');
     const raw=JSON.parse(await ev("localStorage.getItem('row.xl.drive.1')"));
     assert.equal(raw.sum,createHash('sha256').update(raw.body).digest('hex'));
     return JSON.parse(raw.body);
    };
    const reopen=async before=>{
     await ev("window.leaving=true");await call("Page.reload");await ready();
     assert.equal(await ev('hero.state().fairTick'),before.fair);
     assert.deepEqual(await ev('hero.state().units[0].pose'),before.units[0].c.pose);
     assert.match(await ev("document.querySelector('#creek summary').textContent"),/North Road arch/);
     await tap('#creek > summary');await tap('#ditchSurvey > summary');
     const after=await checkpoint();
     assert.deepEqual(after.north,before.north);
     assert.deepEqual(after.who,before.who);
     assert.equal(after.follow,before.follow);
    };
    const near=()=>camera(job?[-74,-8,-.61]:[8.5,-8,-.61],-.37,.47,8);
    await near();await shot('retained');
    const saved=await checkpoint(),stored=p=>p.north.ledger.pools.held.flat().reduce((a,b)=>a+b,0);
    assert.equal(stored(saved),amount);
    assert.equal(saved.north.ledger.ditches[3]+saved.north.ledger.ditches[4],0);
    await reopen(saved);assert.deepEqual(await inspect(),data);await near();await shot('returned');
    await tap('#pumpDitch');await ev('hero.stepTicks(36)');
    const partial=await checkpoint();
    assert.equal(partial.north.ledger.pools.pump,0);
    assert(stored(partial)<amount&&stored(partial)>amount-4041306);
    assert.equal(stored(partial)+partial.north.ledger.pools.pumped,amount);
    await reopen(partial);await near();await shot('pumping');
    await ev("hero.stepTicks(300)");
    const pumped=await checkpoint();
    assert.equal(pumped.north.ledger.pools.pump,-1);
    assert.equal(pumped.north.ledger.pools.pumped,4041306);
    assert.equal(stored(pumped),amount-4041306);
    assert.deepEqual(pumped.north.ledger.pools.held.slice(1),saved.north.ledger.pools.held.slice(1));
    assert.equal((await inspect())[1],(count-9)+' isolated');
    await near();await shot('pumped');
    console.log('Reloaded whole trip and active pump',amount,stored(partial),stored(pumped),'µL',JSON.stringify(saved.north).length,'bytes');
    await tap('#ditchSurvey > summary');await tap('#creek > summary');
   }
  }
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
   await tap('#creek > summary');await tap('#ditchSurvey > summary');
   assert(await ev("document.querySelector('#ditchSurvey').open"));
   assert.match(await ev("document.querySelector('#creek [role=status]').textContent"),/^At arch /);
   assert(await ev("document.querySelector('#ditchSurvey canvas').getBoundingClientRect().width>190 && [...document.querySelectorAll('#creek button')].every(b=>!b.getClientRects().length)"));
   const snap=await ev("JSON.stringify(hero.state())");
   const live=await survey('live'),film=await survey('3');
   console.log({live,film});
   // The mobile sheet still has four connected patches. Rain can now
   // fill three rim pockets above that sheet, plus one on the short grade.
   assert.deepEqual((await survey('90')).slice(0,2),['4 linked','0 isolated']);
   assert.deepEqual(live.slice(0,2),['4 linked',job?'4 isolated':'3 isolated']);
   assert(parseInt(film[1])>0);
   await survey('3');
   await shot('pockets');
   await survey('basins');
   const trial=(step,ridge)=>ev(`(()=>{
    const s=document.getElementById('basinStage'),r=document.getElementById('ridge');
    r.value='${ridge}';r.dispatchEvent(new Event('input'));
    s.value='${step}';s.dispatchEvent(new Event('change'));
    return Array.from(document.querySelectorAll('#ditchSurvey strong'),e=>e.textContent);
   })()`);
   assert.deepEqual(await trial(0,100),['A 40.43 L','B 0.00 L']);
   await shot('basin-rise');
   await tap('#ridge',.25);
   assert(await ev("Number(document.querySelector('#ridge').value)<99 && document.querySelector('#ditchSurvey small').textContent.includes('crosses')"));
   assert.deepEqual(await trial(1,100),['A 41.67 L','B 0.00 L']);
   assert.deepEqual(await trial(2,100),['A 42.93 L','B 42.93 L']);
   await shot('basin-over');
   assert.deepEqual(await trial(3,100),['A 40.43 L','B 41.67 L']);
   await shot('basin-fall');
   assert.deepEqual(await trial(4,100),['A 0.00 L','B 41.67 L']);
   assert.deepEqual(await trial(5,100),['A 0.00 L','B 40.43 L']);
   assert.equal((await trial(3,101))[1],'B 0.00 L');
   const lowered=await trial(0,98);
   assert.equal(lowered[0].slice(2),lowered[1].slice(2));
   console.log('Six basin states, moved ridge and independent rain passed');
   await trial(0,100);await survey('3');
   await camera([0,0,0],1.9,.66,28);await shot('alternate');
   assert.deepEqual(await survey('3'),film);
   assert.deepEqual((await survey('0')).slice(0,2),['0 linked','0 isolated']);
   await view();
   assert.deepEqual(await survey('live'),live);await shot('live');
   assert.equal(await ev("JSON.stringify(hero.state())"),snap);
   await tap('#ditchSurvey > summary');await tap('#creek > summary');
   assert(await ev("!document.querySelector('#creek').open"));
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
