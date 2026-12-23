// Dusk, night and rain on the built page: node checks/hour-page.mjs [page.html] [--only=open,keys,sign,indoors,storm] [--fault=open|keys|sign|roof|storm] [--shots=dir]
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';
import {withChrome} from './web.mjs';
const here=dirname(fileURLToPath(import.meta.url)),args=process.argv.slice(2),opt=k=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1];
const page=resolve(args.find(a=>!a.startsWith('--'))??join(here,'../dist/Across-the-Water.html')),only=opt('only')?.split(','),fault=opt('fault'),shots=opt('shots');
const want=k=>!only||only.includes(k),address='?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&bench=constrained&test=1&start=';
if(shots)mkdirSync(shots,{recursive:true});
if(fault)assert.ok(['open','keys','sign','roof','storm'].includes(fault),'no fault called '+fault);
// Every part starts as a new player, or the last part's saved dig and its shower carry over.
// three.js announces its renderer and scenes. Nothing in the page is changed. `look` moves the camera for a picture.
const probe=`(()=>{if(window===top)localStorage.clear();const hub=window.__THREE_DEVTOOLS__=new EventTarget(),L=window.look={};
 hub.addEventListener('observe',({detail:o})=>{if(o.render&&o.info&&!L.r){L.r=o;const draw=o.render.bind(o);o.render=(s,c)=>{if(s.children.length>20)L.scene??=s;
  if(L.on&&s===L.scene){const [e,t]=L.on;c.position.set(e[0],e[2],-e[1]);c.lookAt(t[0],t[2],-t[1]);c.fov=50;c.updateProjectionMatrix();for(const k of s.children)if(k.material?.uniforms?.zenith)k.position.copy(c.position)}
  L.cam=c;draw(s,c)}}});
 L.pixels=()=>{hero.driveKeys([]);const g=L.r.getContext(),w=g.drawingBufferWidth,h=g.drawingBufferHeight,p=new Uint8Array(4*w*h);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,p);return {w,h,p}};
})()`;
await withChrome(async({call,evaluate,waitFor,errors})=>{
 await call('Page.addScriptToEvaluateOnNewDocument',{source:probe});
 await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 const open=async tail=>{await call('Page.navigate',{url:pathToFileURL(page).href+address+tail});await waitFor('!!window.hero');await evaluate('performance.now=()=>12345;hero.driveKeys([]);0')};
 const shot=async name=>{if(shots)writeFileSync(join(shots,name+'.jpg'),Buffer.from(await evaluate("hero.driveKeys([]);document.querySelector('#scene').toDataURL('image/jpeg',.93).split(',')[1]"),'base64'))};

 if(want('open')){
  // A link that opens at night must show what choosing night shows.
  const print=()=>evaluate("(async()=>{const {p}=look.pixels();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',p))].map(b=>b.toString(16).padStart(2,'0')).join('')})()");
  for(const [link,menu] of [['&light=night','night'],['&light=dusk&rain=1','dusk, rain']]){
   await open('dig-west'+link);await evaluate('hero.driveKeys([]);0');const a=await print();
   await open('dig-west');await evaluate(`{const s=document.getElementById('light');s.value=${JSON.stringify(fault==='open'?'day':menu)};s.onchange();hero.driveKeys([])}0`);const b=await print();
   const url=await evaluate('location.search');console.log('opens as chosen:',menu,a.slice(0,12),b.slice(0,12),url.includes(link.slice(1).split('&')[0]));
   assert.equal(a,b,'opening at '+menu+' does not look like choosing it');
  }
 }

 if(want('keys')){
  // Touch the menu, leave it as it was, then steer. D is for the truck and must not turn Day into Dusk.
  await open('dig-west');await evaluate("document.getElementById('light').focus();0");
  if(fault==='keys')await evaluate("document.getElementById('light').id='lamplight';0");
  for(const type of ['rawKeyDown','char','keyUp'])await call('Input.dispatchKeyEvent',{type,code:'KeyD',key:'d',text:type==='char'?'d':undefined,windowsVirtualKeyCode:68});
  const after=await evaluate("(()=>{const l=document.querySelector('#light,#lamplight');return {menu:l.value,held:document.activeElement===l}})()");
  console.log('D with the menu in hand:',JSON.stringify(after));assert.deepEqual(after,{menu:'day',held:false},'the drive key went to the menu');
 }

 if(want('sign')){
  // Drive the recorded trip up the coast road at night. Can the driver read which way 519 Chester is, 60 m before the sign?
  await open('dig-west&light=night');
  const tape=JSON.parse(readFileSync(join(here,'trip/up.json'),'utf8')).map(f=>[...f]);
  const got=[];let at=0;
  const signs=await evaluate(`JSON.stringify((()=>{const a=[];look.scene.traverse(o=>{if(o.material?.isMeshBasicMaterial&&o.material.map&&o.geometry.type==='PlaneGeometry'){const e=o.matrixWorld.elements;if(Math.abs(e[12]-511)<3&&Math.abs(e[14]-456)<3&&e[10]<-.7)a.push(o.uuid)}});return a})())`).then(JSON.parse);
  assert.equal(signs.length,1,'one 519 Chester sign faces the Works');
  // The patch of screen where the sign is.
  const crop=()=>evaluate(`(()=>{
   const {w,h,p}=look.pixels(),o=look.scene.getObjectByProperty('uuid',${JSON.stringify(signs[0])}),c=look.cam,q=o.geometry.attributes.position,V=o.position.constructor;
   const [a,b,d]=[0,1,2].map(i=>{const v=new V(q.getX(i),q.getY(i),0).applyMatrix4(o.matrixWorld).project(c);return [(v.x+1)/2*w,(1-v.y)/2*h]});
   const W=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])),H=Math.round(Math.hypot(d[0]-a[0],d[1]-a[1])),seen=[];
   for(let j=0;j<H;j++)for(let i=0;i<W;i++){const s=(i+.5)/W,t=(j+.5)/H,x=Math.floor(a[0]+(b[0]-a[0])*s+(d[0]-a[0])*t),y=h-1-Math.floor(a[1]+(b[1]-a[1])*s+(d[1]-a[1])*t),k=4*(y*w+x);seen.push(.2126*p[k]+.7152*p[k+1]+.0722*p[k+2])}
   return {y:hero.state().station.pose.y,W,H,seen}})()`);
  const choose=v=>evaluate(`{const s=document.getElementById('light');s.value='${v}';s.onchange()}0`);
  const contrast=seen=>{const s=[...seen].sort((a,b)=>a-b);return Math.round(s[Math.floor(.95*s.length)]-s[Math.floor(.2*s.length)])};
  const alike=(u,v)=>{const m=u.reduce((a,b)=>a+b)/u.length,n=v.reduce((a,b)=>a+b)/v.length;let s=0,x=0,y=0;u.forEach((a,i)=>{const b=v[i];s+=(a-m)*(b-n);x+=(a-m)**2;y+=(b-n)**2});return +(s/Math.sqrt(x*y)).toFixed(3)};
  for(const stop of [100,80,60]){
   for(;;){const p=(await evaluate('hero.state().station.pose'));if(p.x>470&&p.y<-456+stop+5.6)break;
    const near=p.x>440&&p.y<-300,n=near?6:240,part=[];let k=n;while(k>0){const f=tape[0];if(!f)throw Error('the tape ran out');const m=Math.min(k,f[0]);part.push([m,f[1],f[2]]);k-=m;f[0]-=m;if(!f[0])tape.shift()}
    at+=n;await evaluate(`hero.driveKeys(${JSON.stringify(part)});0`)}
   if(fault==='sign')await evaluate(`{const o=look.scene.getObjectByProperty('uuid',${JSON.stringify(signs[0])});o.material=o.material.clone();o.material.color.setScalar(.13)}0`);
   const night=await crop();await shot('sign-'+stop);
   // The same sign from the same seat in daylight is what it should look like.
   await choose('day');const day=await crop();await shot('sign-'+stop+'-day');await choose('night');
   const g={metres:+(night.y+456-4.3).toFixed(1),tick:at,pixels:night.W+'x'+night.H,night:contrast(night.seen),day:contrast(day.seen),alike:alike(night.seen,day.seen)};got.push(g);
   console.log('sign, lamps',g.metres,'m short of it:',JSON.stringify(g));
  }
  const g=got.at(-1);assert.ok(g.metres>=60,'too close to count');
  assert.ok(g.night>=90,`from ${g.metres} m the letters stand out from the board by only ${g.night} of 255`);
  assert.ok(g.alike>=.9,'the lit sign does not look like the daylight one: '+g.alike);
 }

 if(want('indoors')){
  // Count the pixels the falling rain changes, inside and out.
  await open('dig-west&light=day&rain=1');
  const streaks=async(eye,target)=>evaluate(`(()=>{look.on=${JSON.stringify([eye,target])};const rain=look.scene.getObjectByName('Rain');let n=0;
   ${fault==='roof'?"const flat=rain.material.uniforms.roofHalf.value.map(v=>v.clone());rain.material.uniforms.roofHalf={get value(){return flat.map(v=>v.clone().set(0,0))}};":''}
   for(let k=0;k<4;k++){hero.driveKeys([[7,0,0]]);rain.visible=true;const a=look.pixels().p;rain.visible=false;const b=look.pixels().p;rain.visible=true;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])>3)n++}
   look.on=null;return n})()`);
  const out=await streaks([73,20,3],[73,44,3]),hall=await streaks([73,50,2],[73,62,2]),door=await streaks([73,50,2],[73,20,1.5]);
  const shed=await streaks([223.5,96,1.5],[223.5,96.01,6.4]);
  await evaluate('look.on=[[73,56,2],[73,20,1.5]];0');await shot('rain-from-indoors');await evaluate('look.on=null;0');
  await open('klitsa&light=day&rain=1');
  // Under the bridge of the ferry at her berth, looking up at its underside, and beside the same spot on the open deck.
  const deck=x=>evaluate(`JSON.stringify((()=>{const d=look.scene.getObjectByName('ferry.deck');d.updateWorldMatrix(true,false);const at=z=>{const v=new d.position.constructor(${x},0,z).applyMatrix4(d.matrixWorld);return [v.x,-v.z,v.y]};const e=at(.7),t=at(4);t[1]+=.01;return [e,t]})())`).then(JSON.parse);
  const bridge=await streaks(...await deck(23.8)),openDeck=await streaks(...await deck(9));
  console.log('pixels of falling rain, four frames:',JSON.stringify({out,hall,doorway:door,shed,bridge,openDeck}));
  assert.ok(out>1500,'it is not raining outside');assert.equal(hall,0,'it rains inside Station 9');assert.ok(door>50,'no rain through the open doors');assert.equal(shed,0,'it rains under the old shed');assert.equal(bridge,0,'it rains under the bridge of the ferry');assert.ok(openDeck>50,'no rain on the open deck');
 }

 if(want('storm')){
  // The hollow starts every game with its own shower, and that must not touch the sky. A storm you start with G does.
  await open('dig-west');
  const air=()=>evaluate("(()=>{const s=hero.state();return {fog:+look.scene.fog.density.toFixed(5),wet:look.scene.getObjectByName('Hour').visible,menu:document.getElementById('light').value,hollow:s.hollow.seconds>0&&s.hollow.seconds<360,roll:s.station.pose.x}})()");
  await evaluate('hero.driveKeys([[600,0,0]]);0');const first=await air();
  if(fault!=='storm')await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyG',key:'g',bubbles:true}));0");
  await evaluate('hero.driveKeys([[240,0,0]]);0');const half=await air();
  await evaluate('hero.driveKeys([[300,0,0]]);0');const over=await air();await shot('storm-by-G');
  console.log('storm:',JSON.stringify({first,half,over}));
  assert.ok(first.hollow&&!first.wet&&first.fog===.0031,'the opening shower in the hollow greys the sky');
  assert.ok(half.wet&&half.fog>.004&&half.fog<.006,'the storm does not come over by degrees');
  assert.ok(over.wet&&over.fog===.0068&&over.menu==='day','G does not bring the sky with it');
 }
 assert.deepEqual(errors,[]);
});
