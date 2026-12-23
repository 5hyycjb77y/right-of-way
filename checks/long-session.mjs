// What a long session leaves behind, on the built page in headless Chrome with a phone's screen and touch. Not a real phone.
//   node checks/long-session.mjs --only=memory|session [page.html] [--out=file.json] [--fault=leak|stay]
// memory: the recorded trip in one sitting, then on to twenty minutes of game time (72,000 ticks). Game time, not real time.
// session: four crossings, truck swaps, digging, reloads, the hosted build (dist/web) offline and back, low graphics.
// Digging here is thirty presses of C in the excavator. It looks at what they leave in memory, not at whether soil was cut.
import {readFileSync,statSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {startServer,withChrome} from './web.mjs';
const args=process.argv.slice(2),opt=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1],only=opt('only');
const leak=args.includes('--fault=leak')?'(window.kept??=[]).push(new Float64Array(1e5),Array(2e5).fill(1.5));':'';
const page=resolve(args.find(a=>!a.startsWith('--'))??'dist/Across-the-Water.html'),rows=[],wrong=[];
const url=(start,more='')=>pathToFileURL(page).href+`?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=${start}&bench=constrained&test=1`+more;
// Listens to three.js's own announcement, and adds up what the page hands the graphics chip.
const probe=`(()=>{const L=window.look={tex:new Map(),buf:new Map(),lost:0};
 const hub=window.__THREE_DEVTOOLS__=new EventTarget();hub.addEventListener('observe',e=>{const o=e.detail;if(o.render&&o.info)L.r=o});
 const P=WebGL2RenderingContext.prototype,wrap=(k,f)=>{const old=P[k];P[k]=function(...a){f(a,this);return old.apply(this,a)}};
 let cur=null;const bpp=f=>({0x881A:8,0x8814:16,0x8229:1,0x822B:2,0x822D:2}[f]??4),bound={};
 wrap('bindTexture',a=>{cur=a[1]});wrap('deleteTexture',a=>L.tex.delete(a[0]));
 const store=(n,f,w,h,d)=>{let s=0;for(let i=0;i<n;i++)s+=Math.max(1,w>>i)*Math.max(1,h>>i)*d;if(cur)L.tex.set(cur,s*bpp(f))};
 wrap('texStorage2D',a=>store(a[1],a[2],a[3],a[4],a[0]===0x8513?6:1));wrap('texStorage3D',a=>store(a[1],a[2],a[3],a[4],a[5]));
 wrap('texImage2D',a=>{if(cur&&a.length>=9)L.tex.set(cur,a[3]*a[4]*bpp(a[2]))});
 wrap('bindBuffer',a=>{bound[a[0]]=a[1]});wrap('deleteBuffer',a=>L.buf.delete(a[0]));
 wrap('bufferData',a=>{const b=bound[a[0]];if(b)L.buf.set(b,typeof a[1]==='number'?a[1]:a[1]?.byteLength??0)});
 addEventListener('webglcontextlost',()=>L.lost++,true);
 const sum=m=>+([...m.values()].reduce((a,b)=>a+b,0)/1048576).toFixed(1);
 L.now=()=>({texture_MB:sum(L.tex),buffer_MB:sum(L.buf),textures:L.r?.info.memory.textures,geometries:L.r?.info.memory.geometries,programs:L.r?.info.programs?.length,lost:L.lost,
  saved_KB:Math.round(Object.keys(localStorage).reduce((s,k)=>s+k.length+localStorage[k].length,0)/1024)})})()`;
await withChrome(async({product,call,evaluate,waitFor,errors,pause})=>{
 await call('Page.addScriptToEvaluateOnNewDocument',{source:probe});
 await call('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:3,mobile:true});await call('Emulation.setTouchEmulationEnabled',{enabled:true});
 await call('HeapProfiler.enable');await call('Performance.enable');
 const measure=async name=>{
  await call('HeapProfiler.collectGarbage');
  const m=Object.fromEntries((await call('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const s=await evaluate('(()=>{const s=hero.state();return {tick:s.tick,E:+s.station.pose.x.toFixed(1),N:+s.station.pose.y.toFixed(1)}})()');
  const row={name,...s,heap_MB:+(m.JSHeapUsedSize/1048576).toFixed(1),nodes:m.Nodes,listeners:m.JSEventListeners,...await evaluate('look.now()')};
  rows.push(row);console.log(JSON.stringify(row));return row;
 };
 const open=async(start,more)=>{await call('Page.navigate',{url:'about:blank'});const t=Date.now();await call('Page.navigate',{url:url(start,more)});await waitFor('!!window.hero',90000);await evaluate('hero.driveKeys([]);0');return Date.now()-t};
 const play=async frames=>{for(let i=0;i<frames.length;i+=400)await evaluate(`hero.driveKeys(${JSON.stringify(frames.slice(i,i+400))});0`)};
 const tap=async code=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code,key:code.slice(-1).toLowerCase()})};
 const good=(ok,what)=>{console.log(ok?'ok  ':'RED ',what);if(!ok)wrong.push(what)};
 if(only!=='session'){
  const tape=JSON.parse(readFileSync('checks/trip/whole.json','utf8')).map(f=>[...f]),marks=JSON.parse(readFileSync('checks/trip/whole-marks.json','utf8'));
  let tick=0;const upTo=async t=>{const part=[];while(tick<t&&tape.length){const f=tape[0],k=Math.min(t-tick,f[0]);part.push([k,...f.slice(1)]);tick+=k;if(!(f[0]-=k))tape.shift()}await play(part)};
  console.log('ready in',await open('dig-west'),'ms');const first=await measure('start');
  await upTo(marks.Chester);await measure('lot');
  await upTo(marks.sailing);await measure('on the ferry');
  await upTo(marks.parked);const back=await measure('home again');
  good(Math.abs(back.E-(await evaluate('hero.state().station.pose.x')))<.1&&back.tick===marks.parked,'the recorded trip ran to its last tick');
  const t=Date.now();for(;tick<72000;tick+=Math.min(3000,72000-tick))await evaluate(`${leak}hero.driveKeys([[${Math.min(3000,72000-tick)},0,0]]);0`);
  const last=await measure('twenty minutes');console.log('parked stretch took',Date.now()-t,'ms');
  good(last.heap_MB-back.heap_MB<8,`heap grows under 8 MB while parked for eleven minutes: ${(last.heap_MB-back.heap_MB).toFixed(1)}`);
  good(last.textures===back.textures&&last.geometries===back.geometries,'nothing new on the graphics chip while parked');
  good(first.lost+last.lost===0,'the graphics chip never dropped the page');
 }
 if(only!=='memory'){
  await open('klitsa');await measure('quay');
  const drive=(way,top,until,max)=>evaluate(`(()=>{let s=hero.state(),i=0;for(;i<${max};i++){const p=s.station.pose,v=s.units[0].v;if(${until})break;
   const h=p.h+Math.PI/2,want=Math.max(-.065,Math.min(.065,${way}*(500-p.x)*.17)),e=${way}*(want-h);s=hero.driveKeys([[8,${way}*v<${top}?${way}:0,Math.abs(h-want)<.006?0:Math.sign(e)]])}
   while(s.units[0].v&&i<${max}+60){i++;const v=s.units[0].v;s=hero.driveKeys([[2,Math.abs(v)<200?0:-Math.sign(v),0]])}return s.station.pose.y})()`);
  // Two round trips, driven as checks/klitsa-crossing.mjs drives one. At Malahat she waits until the truck has moved, so it goes ashore and backs aboard.
  const seen=[],wait=async n=>evaluate(`hero.stepTicks(${n}).station.pose.y`),stay=args.includes('--fault=stay');
  for(let trip=0;trip<2;trip++){
   await wait(1100);await drive(1,2400,'p.y<=-571.2',400);
   if(await wait(2300)< -735)seen.push(await measure('crossing '+(seen.length+1)));
   await wait(1150);if(!stay){await drive(1,1500,'p.y<=-781.6',400);await drive(-1,2000,'p.y>=-746.2',900)}
   if(await wait(3700)> -580)seen.push(await measure('crossing '+(seen.length+1)));
   await wait(700);await drive(-1,2000,'p.y>=-536',900);
  }
  good(seen.length===4,`four crossings, ${seen.length} made`);
  if(stay)return;
  if(seen.length===4)good(seen[3].heap_MB-seen[1].heap_MB<6&&seen[3].geometries===seen[1].geometries&&seen[3].nodes-seen[1].nodes<50,`crossings 3 and 4 leave nothing: heap ${(seen[3].heap_MB-seen[1].heap_MB).toFixed(1)} MB, nodes ${seen[3].nodes-seen[1].nodes}`);
  // Swaps and digging, beside the excavator.
  await open('dig');const before=await measure('at the dig');
  const who=()=>evaluate("(()=>{const s=hero.state();return JSON.stringify([s.active,s.view,s.unit,document.querySelector('#free .prompt')?.textContent?.slice(0,60)])})()");
  const cabs=new Set();for(let i=0;i<20;i++){await tap('KeyV');await evaluate('hero.stepTicks(40);0');cabs.add(await who())}
  const swapped=await measure('20 swaps');console.log('cabs seen',[...cabs].slice(0,4).join(' | '));good(cabs.size>1,'V changes something each time');
  good(swapped.heap_MB-before.heap_MB<8&&swapped.geometries-before.geometries<200,`swaps leave ${(swapped.heap_MB-before.heap_MB).toFixed(1)} MB and ${swapped.geometries-before.geometries} shapes`);
  for(let i=0;i<30;i++){await tap('KeyC');await evaluate('hero.stepTicks(400);0')}
  const dug=await measure('30 presses of dig');good(dug.saved_KB<4096,`the save is ${dug.saved_KB} KB`);
  // Five reloads of the same page. Each one starts the page again, so this looks for what is kept between them.
  const loads=[];for(let i=0;i<4;i++)loads.push(await open('dig-west'));
  const again=await measure('4 reloads');console.log('reload ms',loads.join(' '));good(again.lost===0&&errors.length===0,'reloads: no errors and no lost graphics');
  // The offline page never uses the network, so this part is the hosted build.
  const site=await startServer();
  try{
   await call('Page.navigate',{url:site.origin+'/?'+url('dig-west').split('?')[1]});await waitFor('!!window.hero',90000);await evaluate('hero.driveKeys([]);0');
   await call('Network.enable');const net=(offline,rate)=>call('Network.emulateNetworkConditions',{offline,latency:0,downloadThroughput:rate,uploadThroughput:rate});
   await net(true,0);good(await evaluate("fetch('/',{cache:'no-store'}).then(()=>false,()=>true)"),'hosted: the network really is off');
   const n=()=>evaluate('[hero.state().station.pose.x,hero.state().station.pose.y]'),a=await n();await evaluate('hero.driveKeys([[240,1,0]]);0');const b=await n(),moved=Math.hypot(b[0]-a[0],b[1]-a[1]);
   good(moved>1,'hosted: still drives with the network off, moved '+moved.toFixed(1)+' m');
   await net(false,-1);await evaluate('hero.driveKeys([[60,0,0]]);0');good(await evaluate("fetch('/',{cache:'no-store'}).then(r=>r.ok,()=>false)")&&errors.length===0,'hosted: and after it comes back, no errors');
  }finally{await site.close()}
  await open('dig-west','&tier=low');const low=await measure('low graphics');good(low.texture_MB<=again.texture_MB,`low graphics uses ${low.texture_MB} MB of pictures, normal ${again.texture_MB}`);
 }
 if(opt('out'))writeFileSync(opt('out'),JSON.stringify({page,bytes:statSync(page).size,product,rows,wrong},null,1));
});
assert.deepEqual(wrong,[]);console.log('Long session passed');
