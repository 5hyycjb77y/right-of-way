// A stuck truck, on the built page. Reloading opens the drive where it stopped, so the Pause card has a button that brings the truck home.
// node checks/tow.mjs [page.html] [pictures folder] [--fault=wipe]   It must bring the truck back and lose nothing else: not the dig, the load, what was knocked over, the rain or the clock.
// Planted: wipe loses the dig after the tow, before the page is opened again.
import {withChrome} from './web.mjs';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const args=process.argv.slice(2),fault=args.includes('--fault=wipe'),[page='dist/Across-the-Water.html',out='checks/out/tow']=args.filter(a=>!a.startsWith('--'));mkdirSync(out,{recursive:true});
const url=pathToFileURL(resolve(page)).href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1',json=f=>JSON.parse(readFileSync(f,'utf8'));
const kept=s=>({tick:s.tick,loading:Object.fromEntries(Object.entries(s.loading).filter(([k])=>!['ready','excavating','active'].includes(k))),hollow:s.hollow,apron:s.apron,salvage:s.salvage,freight:s.freight});
const lost=(a,b)=>Object.keys(b).filter(k=>{try{assert.deepEqual(a[k],b[k]);return false}catch{return true}}).join();
const red=[],say=(ok,what,...more)=>{console.log(ok?'ok  ':'RED ',what,...more);if(!ok)red.push(what)};
await withChrome(async({call,evaluate,waitFor,pause,errors})=>{
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
 const shot=async name=>writeFileSync(out+'/'+name+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:80})).data,'base64'));
 const key=async(code,k=code.slice(-1).toLowerCase())=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code,key:k})};
 const open=async hash=>{await call('Page.navigate',{url:'about:blank'});await call('Page.navigate',{url:url+hash});await waitFor('!!window.hero')},still=()=>evaluate('hero.stepTicks(0)');
 const button=()=>evaluate(`(()=>{const b=document.querySelector('#towFree');if(!b||b.closest('[hidden]'))return null;const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,says:b.textContent}})()`);
 const press=async b=>{for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:b.x,y:b.y,button:'left',clickCount:1})};
 const play=async(tape,end)=>{let t=0,batch=[],s;for(const [n,gas,turn,keys] of tape){if(t>=end)break;if(keys){if(batch.length)await evaluate('hero.driveKeys('+JSON.stringify(batch)+')');batch=[];for(const k of keys)await key('Key'+k)}batch.push([Math.min(n,end-t),gas,turn]);t+=n;if(batch.length>1500){await evaluate('hero.driveKeys('+JSON.stringify(batch)+')');batch=[]}}return batch.length?evaluate('hero.driveKeys('+JSON.stringify(batch)+')'):still()};
 const home=s=>s.station.pose.x===73&&s.station.pose.y===10&&s.units[0].v===0;
 async function tow(label){
  const was=await still();await key('Escape','Escape');const b=await button();await shot(label+'-paused');
  say(b&&b.h>=44&&/Station 9/.test(b.says),label+': the Pause card offers it, 44 px or taller',JSON.stringify(b));if(!b)return;
  // It can't be undone and it sits near the button that carries on, so one press only asks.
  // On the ferry, by a held Enter, which repeats and would answer the question itself.
  if(label==='ferry'){await evaluate("document.querySelector('#towFree').focus();0");for(const autoRepeat of [false,true,true])await call('Input.dispatchKeyEvent',{type:'keyDown',code:'Enter',key:'Enter',text:'\r',windowsVirtualKeyCode:13,autoRepeat});await call('Input.dispatchKeyEvent',{type:'keyUp',code:'Enter',key:'Enter',windowsVirtualKeyCode:13})}
  else await press(b);const asked=await button();say(asked&&/again/i.test(asked.says)&&JSON.stringify((await still()).station.pose)===JSON.stringify(was.station.pose),label+': one press moves nothing, and asks',asked?.says);if(!asked)return;
  await press(asked);const now=await still(),gone=lost(kept(now),kept(was));await shot(label+'-home');
  say(home(now),label+': the truck is on its mark',JSON.stringify(was.station.pose),'to',JSON.stringify(now.station.pose));
  say(!gone,label+': nothing else changed',gone||'dug '+now.loading.removed+', bed '+now.loading.bed+', stacks down '+now.freight?.hits);
  return now;
 }
 await call('Page.addScriptToEvaluateOnNewDocument',{source:"if(location.hash==='#fresh')localStorage.clear()"});
 await open('#fresh');
 // A load aboard, stacks down in the yard, and the truck up at Chester.
 const marks=json('checks/trip/work-marks.json');await play(json('checks/trip/work.json'),marks.Chester);
 const now=await tow('Chester');
 if(now){
  const on=await evaluate('hero.driveKeys([[240,1,0]])');say(on.station.pose.y>10.5||Math.abs(on.station.pose.x-73)>.5,'it drives away under its own power',JSON.stringify(on.station.pose));
  const last=await still();if(fault){await call('Page.navigate',{url:'about:blank'});await open('');await evaluate("localStorage.removeItem('row.xl.north.r09.2');localStorage.removeItem('row.xl.north.r09.1')");await call('Page.navigate',{url:'about:blank'})}
  await open('');const again=await still(),gone=lost(kept(again),kept(last));say(!gone&&Math.hypot(again.station.pose.x-last.station.pose.x,again.station.pose.y-last.station.pose.y)<1e-6,'closed and opened again: the same',gone);
 }
 // Half way over the water, with the truck aboard.
 await open('#fresh');await play(json('checks/trip/whole.json'),16500);const sea=await still();say(sea.station.pose.y< -575&&sea.station.pose.y> -760,'aboard, under way',JSON.stringify(sea.station.pose));
 const back=await tow('ferry');if(back){const s=await evaluate('hero.stepTicks(900)');say(home(s),'she stays behind, and so does nothing else',JSON.stringify(s.station.pose))}
 // Not from the excavator, where the truck is not the one that is stuck.
 await open('#fresh');await play(json('checks/trip/work.json'),marks['cut 1']);await key('Escape','Escape');const card=await evaluate("!document.querySelector('#heldFree').hidden");
 say(card&&!await button(),'not offered from the excavator');
 say(!errors.length,'no page errors',errors.join().slice(0,300));
});
console.log(red.length?red.length+' red':'Tow passed');process.exitCode=red.length?1:0;
