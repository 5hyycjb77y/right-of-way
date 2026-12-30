// Headless Chrome with a disposable, seeded XL save. No map teleports during the drive.
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {withChrome}=await import(pathToFileURL(join(process.cwd(),'checks/web.mjs')));
const file=pathToFileURL(join(process.cwd(),'Right-of-Way.html')).href;
const key='row.xl.drive.1', low=process.argv.includes('low'),old=process.argv.includes('old');
const out=process.env.ROAD_SHOTS||'checks/out/roadside-'+(low?'low':'desktop');mkdirSync(out,{recursive:true});
await withChrome(async({product,call,evaluate:ev,waitFor,pause,errors})=>{
 const url=file+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&other=pumper&start=dig-west&test=1&seed=5308'+(low?'&bench=low&tier=low&touch=1':'&bench=constrained');
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`
 window.__THREE_DEVTOOLS__=new EventTarget();
 const scenes=[];__THREE_DEVTOOLS__.addEventListener("observe",e=>{if(e.detail.isScene)scenes.push(e.detail)});
 window.measure=()=>{
 const s=scenes.find(s=>s.getObjectByName("Neon")),g=s?.getObjectByName('Neon');
 const rail=g?.children.filter(o=>o.name.startsWith("guardrail")).map(o=>[o.position.x,o.levels.length,o.getCurrentLevel()]);
 const h=hero.state(),t=h.machinery.find(m=>m.id==='T04');
 const run=g?.getObjectByName('guardrail-run'),level=run?.levels[run.getCurrentLevel()]?.object;
 const details=level?.children.map(o=>o.name).sort();
 const markers=g?.children.filter(o=>o.name==='delineator').length;
 const cases=s?.getObjectByName("T04-fixed-enamel"),lights=[],boxes=[];
 if(s)for(const o of s.children)if(o.isInstancedMesh&&o.instanceColor){
 const a=o.instanceMatrix.array;
 for(let i=0;i<o.count;i++){const k=i*16;
 if((a[k+12]===-18||a[k+12]===6)&&Math.abs(a[k+13]-2.8)<1e-5){
 const rgb=o.material.color.clone();o.getColorAt(i,rgb);
 (Math.abs(a[k]-.79)<1e-5?lights:boxes).push([a[k+12],a[k+14],rgb.getHexString()]);
 }}}
 const u=h.units[0];return {tick:h.fairTick,x:u.pose.x/1000,n:u.pose.y/1000,h:u.pose.h,v:u.v,t:t.t,phase:t.phase,rail,lights,boxes,cases:cases?.count,details,markers,
 shadows:cases?.castShadow&&cases?.receiveShadow,map:cases?.material.map.image.naturalWidth,
 groups:run?.levels.filter(l=>l.object.visible).length};
 };`});
 let visit=0;
 async function open(body){
 if(visit){await call('Page.navigate',{url:'about:blank'});await waitFor(`location.href==='about:blank'`);await pause(300)}
 let init;
 if(body){
 const raw=JSON.stringify(body),v=JSON.stringify({drive:1,body:raw,sum:createHash('sha256').update(raw).digest('hex')});
 init=await call('Page.addScriptToEvaluateOnNewDocument',{source:'localStorage.setItem('+JSON.stringify(key)+','+JSON.stringify(v)+')'});
 }
 await call('Page.navigate',{url:url+'&trial='+(++visit)});
 try{await waitFor('!!window.hero&&!window.leaving',180000)}catch(e){console.log(errors.slice(-3),await ev("document.body.innerText.slice(0,250)"));throw e}
 if(init)await call('Page.removeScriptToEvaluateOnNewDocument',init);
 await pause(600);await ev('hero.stepTicks(0);true');
 }
 const step=n=>ev('hero.stepTicks('+n+');measure()');
 const flush=()=>ev('window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));JSON.parse(JSON.parse(localStorage.getItem("'+key+'")).body)');
 async function shot(name){
 await pause(55);writeFileSync(join(out,name+'.jpg'),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:94})).data,'base64'));
 }
 const keyW=type=>call('Input.dispatchKeyEvent',{type,key:'w',code:'KeyW'});
 await open();await step(30);const body=await flush();
 console.log(product,body.units[0].t,body.units[0].c.pose);
 async function park(x,y,h){let a=structuredClone(body);Object.assign(a.units[0].c.pose,{x:x*1000,y:y*1000,h});await open(a);console.log('park',JSON.stringify(await step(1)))}
 await park(-390,245,180);
 if(!old)await waitFor('measure().cases===4 && measure().rail?.[0]?.[1]==='+(low?2:3),30000);
 const audit=z=>{
  if(old)return;
  assert.equal(z.cases,4);assert.equal(z.map,512);assert(z.shadows);assert.equal(z.boxes.length,0);
  assert.equal(z.markers,4);assert.equal(z.groups,1);
  assert.equal(z.rail.length,1);
  const far=low||z.rail[0][2]===1;
  assert.deepEqual(z.details,['guardrail','guardrail','guardrail','guardrail','guardrail-east','guardrail-end'].map(n=>n+(far?'-far':'')).sort());
  return far;
 };
 const start=await step(0);assert.equal(start.x,-390);assert.equal(start.n,245);
 let far=audit(start),switched=0;const rows=[];
 await keyW('keyDown');
 let z;
 for(let i=0;i<=17;i++){
 const frame=async(n,label)=>{
   z=await step(n);
   const next=audit(z);
   if(far!==next){switched++;console.log('change',z.tick,z.x,far,next)}
   if(label)await shot(label);
   far=next;
  };
  if(i>0&&i<=3&&!low){
   for(let j=1;j<=15;j++)await frame(1,process.env.ROAD_FILM?'switch-'+((i-1)*15+j):null);
  }else await frame(i?15:150);
  rows.push([z.tick,z.x,z.n,z.h,z.v]);
  console.log('drive',z.tick,z.x,z.n,z.v,JSON.stringify(z.rail));
 if([0,3,7,10,13,15,17,20,24].includes(i))await shot('road-'+i);
 if(z.x< -532)break;
 }
 await keyW('keyUp');
 assert(z.x< -535&&z.v>0);assert.equal(z.n,245);
 if(!old){assert.equal(switched,low?0:1);assert.equal(far,low)}
 console.log('trajectory',JSON.stringify(rows));
 await park(21,10,180);
 if(!old)await waitFor('measure().cases===4',30000);
 for(const n of [0,630,645,820,1000,1200]){
 const a=await step(0),z=await step(n? n-a.t:0);console.log('bridge',JSON.stringify(z));
  if(!old){assert.equal(z.cases,4);assert.equal(z.boxes.length,0)}
  if(n)assert.equal(z.t,n);
  assert.equal(z.lights.length,4);
  assert(z.lights.every(l=>l[2]===({630:'ffe25e',645:'ffaf22',820:'e53f2e',1000:'e53f2e'}[n]||'41ffb2')));
  await shot('bridge-'+n);
 }
 assert.deepEqual(errors,[]);console.log('PASS Free Drive westbound rail and full T04 cycle',low?'low':'normal');
});
