// The first evening at 519 Chester, on the built page: drive up, get out, walk to a chair, sit, stand, drive off again.
// node checks/lot.mjs <page.html> <out folder> [--look]   --look only takes pictures on the way up
import {withChrome} from './web.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const args=process.argv.slice(2),[page,out]=args.filter(a=>!a.startsWith('--')).map(a=>resolve(a)),flag=k=>args.includes('--'+k);
mkdirSync(out,{recursive:true});
const query='?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1';
const json=f=>JSON.parse(readFileSync(f,'utf8')),names=['Arthur','Esme','Aly','Ethel'];
// three.js announces its renderer and scenes. Nothing in the page is changed; a free camera only borrows one picture.
const probe=`(()=>{const L=window.look={on:null};const hub=window.__THREE_DEVTOOLS__=new EventTarget();
 hub.addEventListener('observe',({detail:o})=>{if(!o.render||!o.info||L.r)return;L.r=o;const draw=o.render.bind(o);
  o.render=(scene,cam)=>{if(!L.scene&&scene.children.length>20)L.scene=scene;
   if(L.on&&scene===L.scene){const {eye,target,fov}=L.on;cam.position.set(eye[0],eye[2],-eye[1]);cam.lookAt(target[0],target[2],-target[1]);cam.fov=fov??50;cam.near=.08;cam.updateProjectionMatrix();for(const s of scene.children)if(s.material?.uniforms?.zenith)s.position.copy(cam.position)}
   L.cam=cam;draw(scene,cam)}});
 const names=['Arthur','Esme','Aly','Ethel'];
 /** Every family figure the scene would draw, and where. */
 L.people=()=>{const got=[];L.scene.traverse(o=>{if(names.includes(o.name)&&!o.isBone||names.includes(o.name)){let v=true,p=o,lot=false;while(p){v&&=p.visible;lot||=p.name==='Chester lot';p=p.parent}const at=o.getWorldPosition(o.position.clone());got.push({name:o.name,seen:v,lot,x:+at.x.toFixed(3),y:+(-at.z).toFixed(3),z:+at.y.toFixed(3)})}});return got};
 const send=(type,code,key)=>window.dispatchEvent(new KeyboardEvent(type,{code,key,bubbles:true}));
 const tap=(code,key)=>{send('keydown',code,key);send('keyup',code,key)};L.tap=tap;
 const me=()=>hero.state().station.walk;L.me=me;
 /** Walk to a place with the keys a person has: arrows to look, W to go. */
 L.walk=(x,y,stop=.12,most=3000,run=false)=>{
  let w=false,left=null;const hold=(k,down,code)=>send(down?'keydown':'keyup',code,k);let n=0,track=[];
  const set=(want)=>{if(want===left)return;if(left)hold(left,false,left==='ArrowLeft'?'ArrowLeft':'ArrowRight');if(want)hold(want,true,want);left=want};
  if(run)hold('Shift',true,'ShiftLeft');
  for(;n<most;n++){const p=me();if(!p)break;const d=Math.hypot(x-p.x,y-p.y);if(d<stop)break;const e=Math.atan2(Math.sin(Math.atan2(y-p.y,x-p.x)-p.heading),Math.cos(Math.atan2(y-p.y,x-p.x)-p.heading));
   set(Math.abs(e)<.03?null:e>0?'ArrowLeft':'ArrowRight');const go=Math.abs(e)<.5;if(go!==w){hold('w',go,'KeyW');w=go}
   hero.stepTicks(1);if(n%20===0)track.push([+p.x.toFixed(2),+p.y.toFixed(2)])}
  set(null);if(w)hold('w',false,'KeyW');if(run)hold('Shift',false,'ShiftLeft');hero.stepTicks(1);const p=me();return {ticks:n,left:Math.hypot(x-p.x,y-p.y),p,track}};
})()`;
await withChrome(async({call,evaluate,waitFor,errors,product})=>{
 console.log(product);const bad=[];
 const say=(ok,name,want,got)=>{console.log((ok?'pass  ':'FAIL  ')+name+' | want '+want+' | got '+got);if(!ok)bad.push(name)};
 await call('Page.addScriptToEvaluateOnNewDocument',{source:probe});
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await call('Page.navigate',{url:pathToFileURL(page).href+query});await waitFor('!!window.hero');
 const shot=async name=>writeFileSync(join(out,name+'.jpg'),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:84})).data,'base64'));
 const view=async(name,eye,target,fov=50)=>{await evaluate('look.on='+JSON.stringify({eye,target,fov})+';hero.stepTicks(0);0');await shot(name);await evaluate('look.on=null;hero.stepTicks(0);0')};
 const tape=json('checks/trip/up.json').map(f=>[...f]);
 const take=n=>{const got=[];while(n>0&&tape.length){const f=tape[0],k=Math.min(n,f[0]);got.push([k,f[1],f[2]]);n-=k;f[0]-=k;if(!f[0])tape.shift()}return got};
 let tick=0;const go=async to=>{let s;while(tick<to){const k=Math.min(to-tick,600);s=await evaluate('hero.driveKeys('+JSON.stringify(take(k))+')');tick+=k}return s};
 // Way up. The last few seconds are played a frame at a time so the pictures catch people mid-breath, as a player would.
 for(const t of [8600,8880,9000,9080,9160,9251,9330]){await go(t);await shot('up-'+t)}
 const end=await go(9410),want=json('checks/out/trip/node-up.json');
 say(JSON.stringify(end.units.map(u=>[u.pose,u.v,u.steer]))===JSON.stringify(want.units.map(u=>[u.pose,u.v,u.steer])),'the drive up','the truck exactly where Node leaves it',JSON.stringify(end.units[0].pose));
 await shot('up-9410');
 let who=await evaluate('look.people()');console.log(JSON.stringify(who));
 await view('lot-whole',[121,-603,22.5],[145,-616,17.6],50);
 await view('lot-table',[141.5,-609.6,19.1],[145.6,-615.2,17.9],50);
 await view('lot-over',[156,-606,24],[143,-617,17.4],50);
 if(flag('look'))return assert.deepEqual(errors,[]);
 await evaluate("look.tap('KeyE','e');0");const out0=(await evaluate('hero.stepTicks(1)')).station.walk;
 say(!!out0,'get out at the lot','on foot beside the cab',out0?out0.x.toFixed(2)+', '+out0.y.toFixed(2):'still in the cab');
 for(const n of [60,120]){await evaluate('hero.stepTicks('+n+');0');await shot('out-'+n)}
 await view('lot-look',[131.5,-600.5,19.6],[144.6,-614.6,18.2],42);
 const top=await evaluate('look.walk(175.5,-566,.4)');say(top.left<.4,'to the top of the walk on foot','within 0.4 m',JSON.stringify({ticks:top.ticks,left:+top.left.toFixed(2)}));
 await shot('top-of-the-walk');
 const back=await evaluate('look.walk(149.1,-613.5,.2)');say(back.left<.2,'from the top of the walk to the chairs','within 0.2 m',JSON.stringify({ticks:back.ticks,left:+back.left.toFixed(2),chair:back.p.chair}));
 const text=await evaluate("[document.querySelector('#goDrive').hidden,document.querySelector('#goDrive').textContent]");say(!text[0]&&/Sit/.test(text[1]),'the button by a chair','E Sit',JSON.stringify(text));
 await evaluate("look.tap('KeyE','e');0");await evaluate('hero.stepTicks(40);0');await shot('sit-40');
 const sat=(await evaluate('hero.stepTicks(120)')).station.walk;say(sat.seated===1,'sit down','seated 1',JSON.stringify({chair:sat.chair,seated:sat.seated,x:sat.x,y:sat.y}));
 await shot('chair-behind');await evaluate("look.tap('KeyV','v');hero.stepTicks(1);0");await shot('chair-eyes');
 await evaluate("look.tap('KeyV','v');hero.stepTicks(1);0");
 await view('chair-front',[151.6,-611.4,18.9],[148.4,-614.4,17.9],46);await view('chair-ferry',[148.3,-613.4,18.57],[500,-575,3],16);
 await evaluate("look.tap('KeyE','e');0");const up=(await evaluate('hero.stepTicks(60)')).station.walk;say(up.seated===0,'stand up again','seated 0',JSON.stringify({seated:up.seated,x:up.x,y:up.y}));
 for(const [x,y] of [[149.4,-611.6],[147,-608]])await evaluate('look.walk('+x+','+y+',.3)'); // round the chair, as anybody would
 const cab=await evaluate('look.walk('+out0.x+','+out0.y+',.3)');say(cab.left<.3&&cab.p.near===0,'back to the cab','the cab in reach',JSON.stringify({ticks:cab.ticks,near:cab.p.near}));
 await evaluate("look.tap('KeyE','e');0");const on=await evaluate('hero.stepTicks(1)');say(!on.station.walk,'drive again','in the cab',on.station.walk?'on foot':'in the cab');
 // Each of the four as the player. Whoever you are has left their place, and the other three are in theirs.
 for(const n of [1,2,3,0]){
  await evaluate("document.querySelector(document.getElementById('free').classList.contains('walking')?'#family':'#pickFamily').click();document.querySelectorAll('.names button')["+n+"].click();document.querySelector('#playCast').click();hero.stepTicks(3);0");
  const all=(await evaluate('look.people()')).filter(p=>p.seen),at=all.filter(p=>p.lot).map(p=>p.name).sort().join(', '),want=names.filter((_,i)=>i!==n).sort().join(', ');
  say(at===want&&all.length===4&&new Set(all.map(p=>p.name)).size===4,names[n]+' picked',want+' at the lot, and nobody twice',at+'; on foot '+all.filter(p=>!p.lot).map(p=>p.name));
  await view('as-'+names[n].toLowerCase(),[131.5,-600.5,21],[145.5,-615.8,17.7],46);
 }
 assert.deepEqual(errors,[]);if(bad.length){console.log(bad.length+' red');process.exitCode=1}else console.log('lot page check passed');
});
