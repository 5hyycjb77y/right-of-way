// RT1b real-browser check, split into short source-save and fresh-reader Chrome
// sessions so each isolated headless process stays below the host's 30s limit.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";

const output=resolve("checks/out/rt1b-browser");mkdirSync(output,{recursive:true});
const evidence=resolve("evidence");mkdirSync(evidence,{recursive:true});
const downloads=mkdtempSync(join(tmpdir(),"row-rt1b-downloads-"));
const fixture=pathToFileURL(resolve(output,"fixture.html")).href;
const chrome=process.env.CHROME??"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const errors=[],externalRequests=[],workerTargets=[],downloadEvents=[];
let product="";
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const progress=message=>console.error("RT1b browser:",message);

async function runSession(name,work,{downloadPath}={}){
 progress("starting "+name);
 const started=Date.now(),profile=mkdtempSync(join(tmpdir(),"row-rt1b-browser-"));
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
   if(message.method==="Target.targetCreated"&&message.params.targetInfo.type==="worker")workerTargets.push(message.params.targetInfo.url);
   if(message.method==="Browser.downloadWillBegin"||message.method==="Browser.downloadProgress")downloadEvents.push({method:message.method,...message.params});
  }
 });
 child.once("exit",code=>{for(const [,resolve] of pending)resolve({error:{message:"Chrome exited "+code}});pending.clear()});
 child.once("error",error=>{for(const [,resolve] of pending)resolve({error:{message:error.message}});pending.clear()});
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timed out in "+name))},method==="Runtime.evaluate"?16000:10000);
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
  product=(await send("Browser.getVersion")).product;
  await send("Target.setDiscoverTargets",{discover:true});
  if(downloadPath)await send("Browser.setDownloadBehavior",{behavior:"allow",downloadPath,eventsEnabled:true});
  const target=await send("Target.createTarget",{url:"about:blank"});
  const attached=await send("Target.attachToTarget",{targetId:target.targetId,flatten:true});
  const call=(method,params={})=>send(method,params,attached.sessionId);
  await call("Runtime.enable");await call("Page.enable");await call("Network.enable");
  const until=async(expression,description,timeout=18000)=>{
   const end=Date.now()+Math.min(timeout,remaining()-1000);
   while(Date.now()<end){if(await ev(expression,call))return;await pause(100)}
   throw Error(description+" timed out in "+name+": "+await ev("document.getElementById('load')?.textContent",call));
  };
  await work({send,call,ev,until,targetId:target.targetId});
  if(remaining()<=0)throw Error("Chrome session exceeded its 27 second budget: "+name);
 }catch(error){
  console.error("RT1b browser session failed:",name,error,chromeStderr);
  throw error;
 }finally{
  if(child.exitCode===null&&child.signalCode===null)child.kill();
  const stopped=await Promise.race([exited.then(()=>true),pause(2500).then(()=>false)]);
  if(!stopped&&child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");
  await Promise.race([exited,pause(1000)]);
  try{rmSync(profile,{force:true,recursive:true})}catch{}
 }
}

async function waitForDownload(timeout=10000){
 const end=Date.now()+timeout;
 while(Date.now()<end){const files=readdirSync(downloads).filter(name=>name.endsWith(".json")&&!name.endsWith(".crdownload"));if(files.length)return join(downloads,files[0]);await pause(100)}
 throw Error("The UI save button did not produce a replay download");
}

try{
 let saved,filename,gameStatus,saveUiStatus;
 await runSession("real Worker match and UI save",async({send,call,ev,until})=>{
  await call("Page.navigate",{url:fixture+"?mode=split&map=crossdock&pick=flatbed&other=walker&tier=constrained"});
  await until("Boolean(window.row?.ready)","QA split match ready");
  await until("row.stats().tick>=360","QA match reaches the worker trap window",18000);
  await ev("document.getElementById('pause').click()",call);
  await until("!document.getElementById('dialog').hidden","QA pause dialog");
  await ev("new Promise(requestAnimationFrame)",call);
  gameStatus=await ev("({ready:window.row?.ready,load:document.getElementById('load')?.textContent,paused:!document.getElementById('dialog').hidden,tick:row.stats().tick,saveHidden:document.getElementById('save').hidden,saveDisabled:document.getElementById('save').disabled})",call);
  assert.equal(gameStatus.ready,true,"the browser UI reports the game ready");
  assert.equal(gameStatus.load,"8 crews ready   /   60 Hz referee","the visible ready status is present");
  assert.equal(gameStatus.saveHidden,false,"the UI exposes Save replay after a live tick");
  assert.equal(gameStatus.saveDisabled,false,"the UI Save replay button is enabled");
  await ev("document.getElementById('save').click()",call);
  saveUiStatus=await ev("({title:document.getElementById('title')?.textContent,button:document.getElementById('save')?.textContent,hidden:document.getElementById('save')?.hidden})",call);
  try{filename=await waitForDownload()}catch(error){throw Error(String(error)+"; game status="+JSON.stringify(gameStatus)+"; save status="+JSON.stringify(saveUiStatus)+"; browser download events="+JSON.stringify(downloadEvents))}
  saved=JSON.parse(readFileSync(filename,"utf8"));
  assert.equal(saved.format,"right-of-way/4");
  assert.equal(saved.workerSchema,"trap-recheck/1");
  assert.ok(saved.worker.length>=1,"the production match accepted worker evidence");
  assert.ok(saved.worker.length<=256,"worker receipt cap is obeyed");
  assert.ok(saved.worker.some(receipt=>receipt.result.status==="trapped"),"the authored four-wall trap should produce a real trapped receipt");
  assert.ok(saved.events.some(event=>event.tagOut?.victim==="amber-1"&&event.tagOut.by==="teal-4"));
  assert.ok(saved.events.some(event=>event.call?.basis==="certified"&&event.call?.text.startsWith("Proven boxed in")));
 },{downloadPath:downloads});

 let reviewed;
 await runSession("fresh reader UI and worker recheck",async({call,ev,until})=>{
  await call("Page.navigate",{url:fixture+"?map=crossdock"});
  await until("Boolean(window.row?.ready)","fresh replay reader ready");
  const document=await call("DOM.getDocument",{depth:-1,pierce:true});
  const input=await call("DOM.querySelector",{nodeId:document.root.nodeId,selector:"#take"});
  assert.ok(input.nodeId,"fresh reader exposes its replay file input");
  await call("DOM.setFileInputFiles",{nodeId:input.nodeId,files:[filename]});
  await ev("document.getElementById('take').dispatchEvent(new Event('change',{bubbles:true}))",call);
  await until("Boolean(row.stats().review)","fresh reader completes worker recheck",18000);
  reviewed=await ev("row.stats()",call);
  assert.equal(reviewed.review,"Matches this runtime · origin not authenticated · worker results independently rechecked");
  assert.equal(reviewed.tick,saved.final.tick);
  assert.equal(await ev("document.getElementById('findings').hidden",call),true);
 });

 assert.deepEqual(errors,[]);
 assert.deepEqual(externalRequests,[]);
 assert.ok(workerTargets.length>=1,"the browser created a real Worker target");
 const summary={product,source:"actual match, browser Worker, UI save button and a fresh Chrome page load",format:saved.format,workerSchema:saved.workerSchema,
  gameStatus,saveUiStatus,ticks:saved.final.tick,hashes:saved.hashes.length,events:saved.events.length,
  receipts:saved.worker.map(({tick,crew,geometryDigest,result})=>({tick,crew,geometryDigest,result})),review:reviewed.review,
  workerTargets,downloadEvents,errors,externalRequests,chromeSessions:2};
 const report=JSON.stringify(summary,null,2)+"\n";
 writeFileSync(join(output,"rt1b-browser.json"),report);
 writeFileSync(join(evidence,"rt1b-browser.json"),report);
 console.log(JSON.stringify(summary,null,2));
}catch(error){console.error(error,errors,externalRequests,workerTargets);process.exitCode=1}
finally{try{rmSync(downloads,{force:true,recursive:true})}catch{}}
