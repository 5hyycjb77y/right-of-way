// The crossing on the built page, keys only: aboard at Chester, over, ashore at Malahat, back aboard and home.
// node checks/klitsa-crossing.mjs [page.html] [pictures folder]
import {withChrome} from './web.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const page=resolve(process.argv[2]??'dist/Across-the-Water.html'),out=process.argv[3]??'checks/out/klitsa-crossing';mkdirSync(out,{recursive:true});
const wrong=[];
await withChrome(async({call,evaluate,waitFor,errors})=>{
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:pathToFileURL(page).href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=klitsa&bench=constrained&test=1'});
 await waitFor('!!window.hero');
 const shot=async name=>writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:82})).data,'base64'));
 const now=`(s=>({tick:s.tick,x:+s.station.pose.x.toFixed(3),y:+s.station.pose.y.toFixed(3),v:s.units[0].v,held:s.station.pose.supported,says:(document.querySelector('#free .prompt')?.textContent??'').slice(0,140)}))`;
 // Hold the lane with whole key presses, 8 ticks at a time, then stop.
 const drive=(way,top,until,max=400,x=500)=>evaluate(`(()=>{let s=hero.state(),i=0;for(;i<${max};i++){const p=s.station.pose,v=s.units[0].v;if(${until})break;
  const h=p.h+Math.PI/2,want=Math.max(-.065,Math.min(.065,${way}*(${x}-p.x)*.17)),e=${way}*(want-h);
  s=hero.driveKeys([[8,${way}*v<${top}?${way}:0,Math.abs(h-want)<.006?0:Math.sign(e)]])}
  while(s.units[0].v&&i<${max}+60){i++;const v=s.units[0].v;s=hero.driveKeys([[2,Math.abs(v)<200?0:-Math.sign(v),0]])}
  return ${now}(s)})()`);
 const wait=n=>evaluate(`${now}(hero.stepTicks(${n}))`);
 const step=async(name,doing,ok,picture)=>{
  const s=await doing,good=s.held!==false&&ok(s);console.log(good?'ok  ':'RED ',name,JSON.stringify(s));if(!good)wrong.push(name);
  if(picture)await shot(picture);return s;
 };
 const start=await step('starts on the quay',wait(1),s=>s.y>-549);
 await step('waits for the ramp',wait(1100),s=>s.y===start.y);
 const aboard=await step('drives aboard',drive(1,2400,'p.y<=-571.2'),s=>s.y<=-571&&s.v===0);
 await step('casts off within 500 ticks',wait(500),s=>s.y<aboard.y-.2,'1-casting-off');
 await step('half way',wait(1100),s=>s.y<-600,'2-crossing');
 const there=await step('lies at Malahat',wait(700),s=>s.y<aboard.y-165);
 await step('gate opening',wait(250),s=>Math.abs(s.y-there.y)<.2,'3-gate-opening');
 await step('ramp coming down',wait(400),s=>Math.abs(s.y-there.y)<.2,'4-ramp-coming-down');
 await step('green',wait(500),s=>/Green/.test(s.says)&&Math.abs(s.y-there.y)<.2,'5-green');
 const ramp=await step('stops on the ramp',drive(1,1800,'p.y<=-770.2'),s=>s.y<=-770,'6-on-the-ramp');
 await step('she waits half a minute for a truck on the ramp',wait(1800),s=>Math.abs(s.y-ramp.y)<.1);
 await step('drives ashore',drive(1,1500,'p.y<=-781.6'),s=>s.y<=-781,'7-ashore');
 await step('reverses back aboard',drive(-1,2000,'p.y>=-746.2',900),s=>s.y>=-747,'8-aboard-again');
 await step('sails for home',wait(1100),s=>s.y>-746,'9-going-home');
 await step('home',wait(2600),s=>s.y>-580,'10-home');
 console.log('page errors',errors.length);assert.deepEqual(errors,[]);
});
assert.deepEqual(wrong,[]);console.log('There and back on the page.');
