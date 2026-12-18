// Real headless-browser accessibility smoke. Each isolated Chrome process is
// deliberately short; one temporary profile carries settings between sessions.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,mkdtempSync,mkdirSync,rmSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";

const profile=mkdtempSync(join(tmpdir(),"row-access-browser-"));
const dest=resolve(process.env.ACCESS_EVIDENCE??"evidence");mkdirSync(dest,{recursive:true});
const fileUrl=pathToFileURL(resolve(process.argv[2]??"Right-of-Way.html")).href;
const chrome=process.env.CHROME??"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const checks=[],errors=[],externalRequests=[];
let product="";
let surfUrl="";
const check=(name,ok)=>{assert.ok(ok,name);checks.push(name)};
const progress=message=>console.error("ACCESS browser:",message);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function runSession(name,work){
 progress("starting "+name);
 const started=Date.now();
 const child=spawn(chrome,[
  "--headless=new","--enable-automation",
  "--disable-background-networking","--no-first-run","--no-default-browser-check","--disable-default-apps","--disable-component-update","--disable-extensions",
  "--disable-renderer-backgrounding","--disable-background-timer-throttling","--disable-backgrounding-occluded-windows",
  "--window-size=1280,800","--remote-debugging-pipe","--user-data-dir="+profile,"about:blank",
 ],{stdio:["ignore","ignore","pipe","pipe","pipe"]});
 const pending=new Map();let seq=0,buffer="",chromeStderr="";
 const exited=new Promise(resolve=>child.once("exit",resolve));
 for(const io of [child.stdio[3],child.stdio[4]])io.on("error",()=>{});
 child.stderr.setEncoding("utf8");child.stderr.on("data",chunk=>{chromeStderr=(chromeStderr+chunk).slice(-2000)});
 child.stdio[4].setEncoding("utf8");child.stdio[4].on("data",chunk=>{
  buffer+=chunk;
  for(let split;(split=buffer.indexOf("\0"))>=0;){
   const message=JSON.parse(buffer.slice(0,split));buffer=buffer.slice(split+1);
   if(message.id){pending.get(message.id)?.(message);pending.delete(message.id)}
   if(message.method==="Runtime.exceptionThrown")errors.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);
   if(message.method==="Network.requestWillBeSent"&&/^https?:/.test(message.params.request.url))externalRequests.push(message.params.request.url);
  }
 });
 child.once("exit",code=>{for(const [,resolve] of pending)resolve({error:{message:"Chrome exited "+code}});pending.clear()});
 child.once("error",error=>{for(const [,resolve] of pending)resolve({error:{message:error.message}});pending.clear()});
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timed out in "+name))},method==="Runtime.evaluate"?18000:10000);
  pending.set(id,message=>{clearTimeout(timer);message.error?reject(Error(JSON.stringify(message.error))):resolve(message.result)});
  child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+"\0");
 });
 const ev=async(expression,call)=>{
  const result=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value;
 };
 const remaining=()=>Math.max(0,27000-(Date.now()-started));
 try{
  const version=await send("Browser.getVersion");product=version.product;
  await send("Target.setDiscoverTargets",{discover:true});
  const {targetId}=await send("Target.createTarget",{url:"about:blank"});
  const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
  const call=(method,params={})=>send(method,params,sessionId);
  await call("Runtime.enable");await call("Page.enable");await call("Network.enable");
  await call("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  const until=async(expression,description,timeout=18000)=>{
   const end=Date.now()+Math.min(timeout,remaining()-1000);
   while(Date.now()<end){if(await ev(expression,call))return;await pause(100)}
   throw Error(description+" timed out in "+name+": "+JSON.stringify(await ev("({url:location.href,load:document.getElementById('load')?.textContent,mode:document.querySelector('#movement')?.value,stats:window.row?.stats(),paused:!document.getElementById('dialog')?.hidden})",call)));
  };
  const click=id=>ev(`document.getElementById(${JSON.stringify(id)}).click()`,call);
  const tap=async(code,key=code)=>{await call("Input.dispatchKeyEvent",{type:"keyDown",key,code});await call("Input.dispatchKeyEvent",{type:"keyUp",key,code})};
  const screenshot=async(file,deficiency)=>{
   if(deficiency)await call("Emulation.setEmulatedVisionDeficiency",{type:deficiency});
   const image=await call("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
   writeFileSync(join(dest,file),Buffer.from(image.data,"base64"));
  };
  await work({send,call,ev,until,click,tap,screenshot});
  if(remaining()<=0)throw Error("Chrome session exceeded its 27 second budget: "+name);
 }catch(error){
  console.error("ACCESS browser session failed:",name,error,chromeStderr);
  throw error;
 }finally{
  if(child.exitCode===null&&child.signalCode===null)child.kill();
  const stopped=await Promise.race([exited.then(()=>true),pause(2500).then(()=>false)]);
  if(!stopped&&child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");
  await Promise.race([exited,pause(1000)]);
 }
}

try{
 await runSession("access lobby",async({call,ev,until,click,tap})=>{
  await call("Page.navigate",{url:fileUrl+"?map=works"});
  await until("Boolean(window.row?.ready)","Works lobby ready");
  check("Works map is selected",await ev("document.getElementById('works').getAttribute('aria-pressed')==='true'",call));
  check("Classic movement remains the lobby default",await ev("document.getElementById('movement').value==='classic'",call));
  await click("openAccess");
  check("Lobby Accessibility opens with focus on Done",await ev("accessPanel.open && document.activeElement.id==='closeAccess'",call));
  check("35 unique keyboard actions are exposed",await ev("document.querySelectorAll('#bindings button').length===35",call));
  await ev("document.querySelector('#accessPanel details').open=true;window.forward=document.querySelector('#bindings button');forward.focus();forward.click()",call);
  await tap("KeyS","s");
  check("A duplicate key is refused without overwriting the binding",await ev("bindingFeedback.textContent.includes('already uses S') && forward.textContent==='Listening…'",call));
  await tap("KeyZ","z");
  check("Remapping updates the active guide",await ev("forward.textContent==='Z' && bindingHint.textContent.includes('Z  /  S')",call));
  await ev("document.querySelector('#accessPanel details').open=false",call);
  for(const id of ["toggleDrive","toggleCrank","reduceMotion","invertY","alternatePalette","soundEnabled"])await click(id);
  await ev("fov.value=12;fov.dispatchEvent(new Event('input'));lookX.value=150;lookX.dispatchEvent(new Event('input'));textScale.value=170;textScale.dispatchEvent(new Event('input'))",call);
  check("Camera, input, palette and signal preferences show their values",await ev("fovValue.textContent==='+12°' && lookXValue.textContent==='150%' && textScaleValue.textContent==='170%' && invertY.checked && toggleCrank.checked && document.body.classList.contains('access-reduced') && document.body.classList.contains('access-palette')",call));
  const settings=await ev("(()=>{for(const key of Object.keys(localStorage)){try{const value=JSON.parse(localStorage.getItem(key));if(value?.bindings?.forward==='KeyZ')return {key,value}}catch{}}return null})()",call);
  check("Settings persist on this device",!!settings);
  await click("closeAccess");
  await until("!accessPanel.open && document.activeElement.id==='openAccess'","Done restores focus to the lobby opener");
  check("Done restores focus to the lobby opener",true);
 });

 await runSession("Works SURF preview and driving",async({call,ev,until,click,tap,screenshot})=>{
  await call("Page.navigate",{url:fileUrl+"?map=works"});
  await until("Boolean(window.row?.ready)","Works lobby ready");
  await ev("document.getElementById('movement').value='surface';document.getElementById('movement').dispatchEvent(new Event('change',{bubbles:true}))",call);
  await click("solo");
  await until("Boolean(window.row?.ready && location.search.includes('physics=surface%2F1') && row.stats().physics==='surface/1' && row.stats().tick>2)","Works SURF/1 match ready");
  check("The lobby choice keeps the versioned SURF URL and preferences",await ev("row.stats().map==='works' && row.stats().physics==='surface/1' && location.search.includes('physics=surface%2F1') && document.body.classList.contains('access-reduced') && document.body.classList.contains('access-palette')",call));
  check("SURF/1 preview indicator is visible",await ev("[...document.querySelectorAll('.surface')].some(el=>!el.hidden && el.textContent.includes('SURF/1 · Preview'))",call));
  surfUrl=await ev("location.search",call);
  await screenshot("access-surface-preview.png");
  await tap("KeyW","w");await pause(250);
  check("Original W no longer moves after remapping",await ev("Number(document.querySelector('.driver .speed').textContent)===0",call));
  await tap("KeyZ","z");await until("Number(document.querySelector('.driver .speed').textContent)>0","remapped Works movement");
  check("A one-tap toggle drives after keyup",await ev("Number(document.querySelector('.driver .speed').textContent)>0",call));
  await tap("Escape","Escape");await until("!document.getElementById('dialog').hidden","pause dialog");
  const stoppedAt=await ev("row.stats().tick",call);await pause(250);
  check("Pause freezes ticks",await ev("row.stats().tick",call)===stoppedAt);
  await click("pauseAccess");check("Pause menu opens Accessibility",await ev("accessPanel.open",call));
  await click("closeAccess");await click("resume");
  await until("Number(document.querySelector('.driver .speed').textContent)===0","drive latch release");
  check("Resuming does not reapply latched driving",true);
 });

 await runSession("Crossdock controls",async({call,ev,until,tap})=>{
  await call("Page.navigate",{url:fileUrl+"?mode=solo&map=crossdock&tier=constrained"});
  await until("Boolean(window.row?.ready && row.stats().tick>2)","Crossdock match ready");
  check("Crossdock loads the stored key settings",await ev("row.stats().map==='crossdock' && document.body.classList.contains('access-reduced') && document.body.classList.contains('access-palette')",call));
  await tap("KeyW","w");await pause(250);
  check("Crossdock preserves the remapped default-key behavior",await ev("Number(document.querySelector('.driver .speed').textContent)===0",call));
  await tap("KeyZ","z");await until("Number(document.querySelector('.driver .speed').textContent)>0","Crossdock remapped movement");
  check("Crossdock accepts the remapped movement key",await ev("Number(document.querySelector('.driver .speed').textContent)>0",call));
 });

 await runSession("reversal caption",async({call,ev,until,screenshot})=>{
  await call("Page.navigate",{url:fileUrl+"?bench=constrained&test=1&map=crossdock"});
  await until("Boolean(window.row?.ready)","reversal fixture ready");
  await ev("row.stage('reversal')",call);
  await until("!document.getElementById('caption').hidden && document.getElementById('caption').textContent.includes('Safety reverse')","reversal caption ready");
  const caption=await ev("document.getElementById('caption').textContent",call);
  check("A real reversal creates a named yard caption",caption.includes("Bay alarm")&&caption.includes("Safety reverse"));
  await screenshot("access-reversal-caption.png");
 });

 let verdict;
 await runSession("verdict palette screenshots",async({call,ev,until,screenshot})=>{
  await call("Page.navigate",{url:fileUrl+"?bench=constrained&test=1&map=crossdock"});
  await until("Boolean(window.row?.ready)","bridge fixture ready");
  await ev("row.stage('bridge')",call);
  verdict=await ev("(()=>{const el=document.getElementById('toolVerdict'),shape=getComputedStyle(el,'::before');return {visible:!el.hidden,word:el.textContent,kind:el.dataset.verdict,shapeWidth:shape.width,shapeHeight:shape.height,shapeRadius:shape.borderRadius,basis:document.getElementById('statusExtra').textContent}})()",call);
  check("A checker result uses CLEAR, a circle and its existing proof basis",verdict.visible&&verdict.word==="CLEAR"&&verdict.kind==="clear"&&verdict.shapeWidth!=="0px"&&verdict.shapeRadius==="50%"&&/certified/.test(verdict.basis));
  await screenshot("access-verdict-normal.png");
  await screenshot("access-verdict-greyscale.png","achromatopsia");
  await screenshot("access-verdict-deuteranopia.png","deuteranopia");
  await call("Emulation.setEmulatedVisionDeficiency",{type:"none"});
  check("Palette variants retain the word and circle",await ev("document.getElementById('toolVerdict').textContent==='CLEAR' && getComputedStyle(document.getElementById('toolVerdict'),'::before').borderRadius==='50%'",call));
 });

 check("No uncaught browser exceptions or external requests",!errors.length&&!externalRequests.length);
 const summary={product,checks,verdict,
  sha256:createHash("sha256").update(readFileSync(new URL(fileUrl))).digest("hex"),
  surf:{physics:"surface/1",url:surfUrl},
  screenshots:["access-surface-preview.png","access-reversal-caption.png","access-verdict-normal.png","access-verdict-greyscale.png","access-verdict-deuteranopia.png"],
  errors,externalRequests,chromeSessions:5};
 writeFileSync(join(dest,"access-browser.json"),JSON.stringify(summary,null,2)+"\n");
 console.log(JSON.stringify(summary,null,2));
}catch(error){console.error(error,errors,externalRequests);process.exitCode=1}
finally{try{rmSync(profile,{force:true,recursive:true})}catch{}}
