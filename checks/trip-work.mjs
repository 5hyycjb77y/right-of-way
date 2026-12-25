// The unbroken working session on the built page, with real key presses for the dig, then the page closed and opened again.
// Run checks/trip-work.ts first. node checks/trip-work.mjs <page.html> [shots folder] [fault]
import {withChrome} from './web.mjs';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const page=process.argv[2]??'dist/Across-the-Water.html',shots=process.argv[3];
const fault=process.argv[4]==='fault'; // The planted fault: one early key is let go a tick late. It goes red at the first mark.
if(shots)mkdirSync(shots,{recursive:true});
const json=f=>JSON.parse(readFileSync(f,'utf8'));
// The tapes were driven through open bays, so the doors stay off.
const query='?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&doors=off&bench=constrained&test=1';
const url=pathToFileURL(resolve(page)).href+query;
const fields=s=>JSON.parse(JSON.stringify({tick:s.tick,units:s.units.map(u=>({t:u.t,pose:u.pose,v:u.v,steer:u.steer,q:u.q,targets:u.targets,notice:u.notice})),pose:s.station.pose,impact:s.impact??null,
 loading:Object.fromEntries(Object.entries(s.loading).filter(([k])=>k!=='ready')),hollow:s.hollow,apron:s.apron,salvage:s.salvage,freight:s.freight,yard:s.yard}));
const differs=(a,b)=>Object.keys(b).filter(k=>{try{assert.deepEqual(a[k],b[k]);return false}catch{return true}});
await withChrome(async({call,evaluate,waitFor,errors})=>{
 const shot=async name=>{if(shots)writeFileSync(shots+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:78})).data,'base64'))};
 const key=async k=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code:'Key'+k,key:k.toLowerCase()})};
 const open=async hash=>{await call('Page.navigate',{url:'about:blank'});await call('Page.navigate',{url:url+hash});await waitFor('!!window.hero')};
 const keys="Object.fromEntries(['row.xl.north.r09.1','row.xl.north.r09.2','row.survey.tooth.1','row.xl.s9.watershed.1','row.xl.drive.1'].map(k=>[k,localStorage.getItem(k)?.length??0]))";
 await call('Page.addScriptToEvaluateOnNewDocument',{source:"if(location.hash==='#fresh')localStorage.clear()"});
 await open('#fresh');
 const tape=json('checks/trip/work.json'),marks=json('checks/trip/work-marks.json'),want=json('checks/out/trip/node-work-marks.json');
 // Cut the tape at the marks so a picture and a comparison can be taken there.
 const stops=Object.entries(marks).filter(([k])=>['loaded','stack down','cones down','Chester','quay road','back at the dig'].includes(k));
 let t=0,batch=[],s;
 if(fault){const i=tape.findIndex((e,i)=>i&&e[0]>5&&tape[i+1][0]>5&&!tape[i+1][3]);tape[i][0]++;tape[i+1][0]--}
 const flush=async()=>{if(batch.length){s=await evaluate('hero.driveKeys('+JSON.stringify(batch)+')');batch=[]}};
 for(const [n,gas,turn,press] of tape){
  if(press){await flush();for(const k of press)await key(k)}
  batch.push([n,gas,turn]);t+=n;
  for(const [name,tick] of stops)if(tick===t){
   await flush();await shot('work-'+name.replaceAll(' ','-'));
   const d=differs(fields(s),want[name]),text=await evaluate("document.querySelector('#free .prompt').textContent");
   console.log(name,'tick',s.tick,d.length?'DIFFERS from Node in '+d:'same as Node','| HUD:',text);assert.deepEqual(d,[]);
  }
 }
 await flush();
 const before=fields(s);
 // Close the page beside the dig, with the load aboard, and open it again.
 await open('');
 let after=fields(await evaluate('hero.stepTicks(0)'));await shot('work-reload');
 const text=await evaluate("document.querySelector('#free .prompt').textContent+' / '+document.querySelector('#free .guide').textContent");
 console.log('reload: lost',differs(after,before).join(),'| truck',JSON.stringify(after.units[0].pose),'| bed',after.loading.bed,'removed',after.loading.removed,'| stacks down',after.freight.hits,'| saves',JSON.stringify(await evaluate(keys)),'| HUD:',text);
 assert.deepEqual([after.loading.removed,after.loading.piles,after.loading.bed,after.hollow,after.apron],[before.loading.removed,before.loading.piles,before.loading.bed,before.hollow,before.apron],'The save lost the dig or the water');
 writeFileSync('checks/out/trip/chrome-reload.json',JSON.stringify({before,after}));
 // A save written before Chester existed, then the drive to Chester.
 const old=['checks/fixtures/before-chester.json','checks/out/trip/before-chester.json'].filter(existsSync).map(json)[0];
 if(old){
  await call('Page.addScriptToEvaluateOnNewDocument',{source:"if(location.hash==='#old'){localStorage.clear();const o="+JSON.stringify(old)+";for(const k in o)localStorage.setItem(k,o[k])}"});
  await open('#old');
  const guide=await evaluate("document.querySelector('#free .guide').textContent");
  s=await evaluate('hero.stepTicks(0)');const first=fields(s);
  const up=json('checks/trip/up.json');for(let i=0;i<up.length;i+=900)s=await evaluate('hero.driveKeys('+JSON.stringify(up.slice(i,i+900))+')');
  const node=json('checks/out/trip/node-old.json'),d=differs(fields(s),node);
  console.log('old save:',guide.slice(0,60),'| bed',first.loading.bed,'removed',first.loading.removed,'| after the drive to Chester',d.length?'DIFFERS from Node in '+d:'same as Node','| at',JSON.stringify(s.units[0].pose),'| saves',JSON.stringify(await evaluate(keys)));
  await shot('old-save-at-Chester');assert.deepEqual(d,[]);
 }
 assert.deepEqual(errors,[]);console.log('Browser work session passed');
});
