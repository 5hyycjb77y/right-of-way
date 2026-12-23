// The street at Malahat on the built page, by the recorded keys: aboard, over, ashore, round and back, with pictures and draw counts.
// node checks/far-shore.mjs [page.html] [pictures folder] [--only=name,…] [--off] [--phone]
// --off is the pier without the street, kept without loss so the page before the street can be compared pixel by pixel.
// --walk pulls into the bay instead, gets out with E, walks to the hall and the bench and back with W and the arrows, gets in with E and drives off.
import {withChrome} from './web.mjs';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const flags=process.argv.slice(2).filter(a=>a.startsWith('--')),[page='dist/Across-the-Water.html',out='checks/out/far-shore']=process.argv.slice(2).filter(a=>!a.startsWith('--'));
const only=flags.find(a=>a.startsWith('--only='))?.slice(7).split(','),off=flags.includes('--off'),phone=flags.includes('--phone'),onFoot=flags.includes('--walk');mkdirSync(out,{recursive:true});
const tape=JSON.parse(readFileSync('checks/trip/shore.json','utf8')).map(k=>[...k]),marks=JSON.parse(readFileSync('checks/trip/shore-marks.json','utf8'));
// name, tick, then a fixed eye and target (east, north, up) or nothing for the driver's own camera.
const views=(off?[['chester',marks.green],['docked',marks.Malahat],['west',marks.Malahat,[497,-782.6,-2.3],[440,-784,-3.2]],['over',marks.Malahat,[540,-740,25],[480,-800,-4]]]:[['01-chester',marks.green],['02-casting-off',marks.sailing+60],['03-half-way',4650],['04-docked',marks.Malahat],['05-ashore',marks.west],['05b-pier',marks.west,[497,-782.6,-2.3],[440,-784,-3.2]],
 ['06-causeway',8210],['06b-shore',8210,[456,-779.6,-2.1],[409,-801,.5]],['07-bend',8620],['08-street',8950],['08b-walker',8950,[404.1,-806,-.25],[409,-872,1.2]],['08c-over',8950,[452,-868,30],[402,-826,-2]],['08d-fronts',8950,[416,-822,.6],[398,-815,1.8]],
 ['09-round',marks.round],['09b-hall',marks.round,[411.2,-856,-.1],[408,-880,2.9]],['09c-back',marks.round,[409.5,-874,.1],[404,-800,2.2]],['09d-cottages',marks.round,[411.5,-846,-.1],[393,-841,.8]],['10-homeward',10500],['10b-boat',10900,[462,-784,-1.9],[500,-771,-1]]]).filter(v=>!only||only.includes(v[0]));
const probe=`(()=>{const L=window.look={on:false,count:false,draws:0,tris:0},hub=window.__THREE_DEVTOOLS__=new EventTarget();
 hub.addEventListener('observe',({detail:o})=>{if(!o.render||!o.info||L.r)return;L.r=o;const draw=o.render.bind(o);
  o.render=(scene,cam)=>{if(L.on&&scene.children.length>20){const {eye:e,target:t}=L.on;cam.position.set(e[0],e[2],-e[1]);cam.lookAt(t[0],t[2],-t[1]);cam.fov=55;cam.updateProjectionMatrix();for(const s of scene.children)if(s.material?.uniforms?.zenith)s.position.copy(cam.position)}draw(scene,cam)}});
 const P=WebGL2RenderingContext.prototype,add=(m,n,i=1)=>{if(L.count){L.draws++;L.tris+=(m===4?n/3:m>4?n-2:0)*i}},wrap=(k,f)=>{const old=P[k];P[k]=function(...a){f(a);return old.apply(this,a)}};
 wrap('drawArrays',a=>add(a[0],a[2]));wrap('drawElements',a=>add(a[0],a[1]));wrap('drawArraysInstanced',a=>add(a[0],a[2],a[3]));wrap('drawElementsInstanced',a=>add(a[0],a[1],a[4]));
 L.seen=()=>{L.draws=L.tris=0;L.count=true;hero.driveKeys([]);L.count=false;return {draws:L.draws,triangles:Math.round(L.tris),programs:L.r.info.programs.length}}})()`;
await withChrome(async({call,evaluate,waitFor,errors})=>{
 await call('Page.addScriptToEvaluateOnNewDocument',{source:probe});
 await call('Emulation.setDeviceMetricsOverride',phone?{width:844,height:390,deviceScaleFactor:2,mobile:true}:{width:1280,height:720,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:pathToFileURL(resolve(page)).href+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=klitsa&bench=constrained&test=1'+(off?'&shore=off':'')});
 await waitFor('!!window.hero');
 let tick=0;const go=async n=>{while(n>0&&tape.length){const steps=[];let left=Math.min(n,900);n-=left;tick+=left;while(left>0&&tape.length){const f=tape[0],k=Math.min(left,f[0]);steps.push([k,f[1],f[2]]);left-=k;f[0]-=k;if(!f[0])tape.shift()}await evaluate(`hero.driveKeys(${JSON.stringify(steps)});0`)}};
 if(onFoot){
  const bay=JSON.parse(readFileSync('checks/trip/shore-bay.json','utf8')),press=(type,code,key)=>call('Input.dispatchKeyEvent',{type,code,key}),tap=async(code,key)=>{await press('keyDown',code,key);await press('keyUp',code,key)};
  const shot=async name=>{const cost=await evaluate('look.seen()');writeFileSync(out+'/'+name+(phone?'-phone':'')+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:86})).data,'base64'));return JSON.stringify(cost)};
  const me=()=>evaluate('hero.stepTicks(0).station.walk'),step=n=>evaluate(`hero.stepTicks(${n});0`),walking=()=>evaluate("document.querySelector('#free').classList.contains('walking')");
  await go(marks.west+60);for(const k of bay.into)await evaluate(`hero.driveKeys(${JSON.stringify([k])});0`);
  const parked=await evaluate('hero.state().station.pose');console.log('parked E',parked.x.toFixed(3),'N',parked.y.toFixed(3),await shot('11-bay'),'|',await evaluate("document.querySelector('#free .prompt')?.textContent??''"));
  await tap('KeyE','e');assert.ok(await walking(),'E gets you out');let at=await me(),metres=0;console.log('out of the cab at E',at.x.toFixed(2),'N',at.y.toFixed(2),'U',at.z.toFixed(2),await shot('11b-out'));
  const named=await evaluate("document.querySelector('#stairName').textContent");assert.match(named,/Malahat/,'the card names the place you are in, not '+named);
  for(const [i,leg] of bay.walk.entries()){
   for(const [x,n] of leg){
    let d=Math.hypot(x-at.x,n-at.y);if(d<.08)continue;
    const want=Math.atan2(n-at.y,x-at.x),diff=Math.atan2(Math.sin(want-at.heading),Math.cos(want-at.heading)),turn=Math.round(Math.abs(diff)/.034);
    if(turn){const [c,k]=diff>0?['ArrowLeft','ArrowLeft']:['ArrowRight','ArrowRight'];await press('keyDown',c,k);await step(turn);await press('keyUp',c,k)}
    await press('keyDown','KeyW','w');await step(Math.round(d/2.25*60));await press('keyUp','KeyW','w');
    const was=at;at=await me();metres+=Math.hypot(at.x-was.x,at.y-was.y);assert.ok(Math.hypot(x-at.x,n-at.y)<.35,'walks to E '+x+' N '+n+', got to '+at.x.toFixed(2)+' '+at.y.toFixed(2));
   }
   console.log(['at the hall','at the bench','back at the cab'][i],'E',at.x.toFixed(2),'N',at.y.toFixed(2),'U',at.z.toFixed(2),'after',metres.toFixed(0),'m',await shot(['11c-hall','11d-bench','11e-back'][i]));
  }
  assert.equal((await me()).near,0,'the cab is in reach');await tap('KeyE','e');assert.ok(!await walking(),'E gets you back in');
  for(const k of bay.out)await evaluate(`hero.driveKeys(${JSON.stringify([k])});0`);
  const p=await evaluate('hero.state().station.pose');console.log('away at E',p.x.toFixed(3),'N',p.y.toFixed(3),await shot('11f-away'));assert.ok(p.supported&&Math.hypot(p.x-408.418,p.y+845.025)<.01,'the same place the Node check drives to');
  console.log('page errors',errors.length);assert.deepEqual(errors,[]);return;
 }
 // Time every frame as she casts off, when the street first shows.
 const frames=async n=>{const steps=[];while(steps.length<n&&tape.length){const f=tape[0];steps.push([1,f[1],f[2]]);if(!--f[0])tape.shift()}tick+=steps.length;return evaluate(`(()=>{const gl=look.r.getContext(),ms=[];for(const k of ${JSON.stringify(steps)}){const t=performance.now();hero.driveKeys([k]);gl.finish();ms.push(performance.now()-t)}const s=[...ms].sort((a,b)=>a-b);return {worst:Math.round(s.at(-1)),at:ms.indexOf(s.at(-1)),usual:Math.round(s[s.length>>1])}})()`)};
 for(const [name,at,eye,target] of views){
  if(name===(off?'docked':'02-casting-off')&&tick<marks.sailing-5){await evaluate('look.on=false');await go(marks.sailing-5-tick);console.log('frames in ms as she casts off',JSON.stringify(await frames(65)))}
  await go(at-tick);const p=await evaluate(`look.on=${eye?JSON.stringify({eye,target}):'false'};(s=>({...s.station.pose,held:s.units[0].notice,says:(document.querySelector('#free .prompt')?.textContent??'').slice(0,120)}))(hero.driveKeys([]))`),cost=await evaluate('look.seen()');
  writeFileSync(out+'/'+name+(phone?'-phone':'')+(off?'.png':'.jpg'),Buffer.from((await call('Page.captureScreenshot',off?{format:'png'}:{format:'jpeg',quality:86})).data,'base64'));
  console.log(name.padEnd(14),String(tick).padStart(6),'E',p.x.toFixed(2),'N',p.y.toFixed(2),'U',p.z.toFixed(2),p.supported?'':'NO GROUND',JSON.stringify(cost),'|',p.says);
  if(name==='01-chester'||name==='08-street'){// The map, there and back again.
   const m=async()=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,code:'KeyM',key:'m'});await evaluate('hero.driveKeys([]);0')};
   await m();writeFileSync(out+'/'+name+'-map'+(phone?'-phone':'')+'.jpg',Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:86})).data,'base64'));await m();
  }
 }
 if(!only&&!off){await evaluate('look.on=false');await go(1e9);const p=await evaluate('hero.state().station.pose');console.log('home at tick',tick,p.x.toFixed(3),p.y.toFixed(3));assert.ok(p.supported&&p.y>-531,'the recorded keys bring the truck home')}
 console.log('page errors',errors.length);assert.deepEqual(errors,[]);
});
