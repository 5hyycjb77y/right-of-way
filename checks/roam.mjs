import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {join} from "node:path";
import {startServer,withChrome} from "./web.mjs";
// --offline exercises the pinned single file with the browser network disabled.
const offline=process.argv.includes("--offline"),server=offline?null:await startServer();
const page=server?server.origin+"/":pathToFileURL("Right-of-Way.html").href;
const out=offline?"checks/out/roam-file":"checks/out/roam";
mkdirSync(out,{recursive:true});
try{await withChrome(async({call,evaluate:ev,pause,waitFor,errors})=>{
 if(offline){
  await call("Network.enable");
  await call("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 }
 const visible=s=>ev("(()=>{const el=document.querySelector("+JSON.stringify(s)+");return !!el?.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'})()");
 async function quiet(){
  assert(await visible("#xlMenu"));
  for(const s of ["#free>nav","#free>footer","#xlPanels","#tidetable","#planXL","dialog[open]","#goDrive"])
   assert.equal(await visible(s),false,"Unexpected overlay "+s);
  assert.equal(await visible("#pedals button"),phone&&!await ev("document.querySelector('#free').classList.contains('walking')"));
 }
 async function chart(){
  assert(await visible("#planXL"));assert(!(await visible("#xlPanels")));
  const missed=await ev(`[...document.querySelectorAll('#planXL button')].filter(b=>{const r=b.getBoundingClientRect();return !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}).map(b=>b.textContent)`);
  assert.deepEqual(missed,[],"Inaccessible chart labels "+missed);
 }
 const shot=async(name)=>{
  await pause(340);
  const {data}=await call("Page.captureScreenshot",{format:"jpeg",quality:92});
  writeFileSync(join(out,name+".jpg"),Buffer.from(data,"base64"));
  console.log(name,await ev(`[...document.querySelectorAll('#free button,#free select,#free summary,#free>div')].filter(e=>e.getBoundingClientRect().width&&getComputedStyle(e).visibility!='hidden').map(e=>e.id||e.className||e.textContent.slice(0,11)).slice(0,27).join(' ')`));
 };
 const key=async code=>{for(const type of ['keyDown','keyUp'])await call("Input.dispatchKeyEvent",{type,code,key:code==="Slash"?"/":code==="Escape"?"Escape":code.slice(-1).toLowerCase()})};
 const step=n=>ev('hero.stepTicks('+n+');true');
 let phone=false;
 async function click(s){
 const sel=JSON.stringify(s);
 await ev("document.querySelector("+sel+").scrollIntoView({block:'nearest'});true");await pause(180);
 const p=await ev("(()=>{const el=document.querySelector("+sel+"),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:el.contains(document.elementFromPoint(x,y)),top:document.elementFromPoint(x,y)?.outerHTML.slice(0,110)}})()");
 assert(p.hit,s+JSON.stringify(p));const {x,y}=p;
 if(phone){await call("Input.dispatchTouchEvent",{type:'touchStart',touchPoints:[{x,y}]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
 else for(const type of ['mousePressed','mouseReleased'])await call("Input.dispatchMouseEvent",{type,x,y,button:'left',clickCount:1});
 await pause(190)
 }
 const launch=async(start='')=>{
 await call("Page.navigate",{url:page+'?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&other=pumper&seed=5308&bench=constrained&test=1'+(start?'&start='+start:'')+(phone?'&touch=1':'')});
 await waitFor("!!window.hero&&!!document.querySelector('#xlMenu')",90000);await step(1);await pause(400);
 if(offline)assert(await ev("location.protocol==='file:'&&!navigator.onLine"));
 };
 const tab=t=>click('[data-xl-tab='+t+']');
 try{
 await launch();await shot('00-cab');await quiet();await click('#xlMenu');await tab('drive');await shot('01-drive');
 await tab('town');await shot('02-town');await tab('more');await shot('03-more');
 await click('#mapXL');await step(0);await shot('04-map');await chart();await key('KeyM');await step(0);
 await key("KeyE");await step(1);await shot('05-foot');await quiet();await click('#xlMenu');await tab("drive");await shot('06-walk');
 await launch('dig-west');await shot('07-trip');await quiet();await key('KeyM');await step(0);await shot('08-chart');
 await click("#planXL [aria-pressed]:nth-of-type(2)");await step(0);await shot('09-course');await chart();
 assert.equal(await ev("document.querySelector('#planXL [aria-pressed=true]').textContent"),'Astrodome');
 assert.match(await ev("document.querySelector('#planXL p').textContent"),/Astrodome/);await key("KeyM");await step(1);await shot('10-guidance');await quiet();
 assert.match(await ev("document.querySelector('#roadCue').textContent"),/Astrodome/);
 assert(await ev("Number(getComputedStyle(document.querySelector('#roadCue')).opacity)>0"));
 await pause(4080);assert.equal(await ev("getComputedStyle(document.querySelector('#roadCue')).opacity"),"0");
 await key("Slash");await pause(240);assert(await visible("#xlBar [data-xl-tab]"));
 await key("Escape");await quiet();
 phone=true;
 await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
 await launch('dig-west');await shot('11-phone');await quiet();await click('#xlMenu');await tab('town');await shot('12-phone-town');await tab('more');await click('#mapXL');await step(0);await shot('13-phone-map');await chart();
 await click('#planXL header button');await key('KeyE');await step(1);await shot('14-phone-foot');await quiet();assert(await visible('[data-walk]'));
 await call("Emulation.setDeviceMetricsOverride",{width:844,height:390,deviceScaleFactor:1,mobile:true});await step(1);await shot('15-landscape');await key("KeyM");await step(1);await shot("16-map");await chart();
 assert.deepEqual(errors,[]);console.log("PASS map, route, peripheral cue expiry, drawer, keyboard and emulated touch controls")
 }catch(e){await shot("fail");console.log(errors);throw e}
})}finally{await server?.close()}
