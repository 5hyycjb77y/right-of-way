// Local only. Chromium runs the shipped SDK against a cross-site RPC parent.
// Adapt only the transport at the edge of the real admission / SQLite room rig.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {extname,resolve,dirname} from "node:path";
import {once} from "node:events";
const require=createRequire(import.meta.url);
const pw=process.env.ROW_PLAYWRIGHT??"playwright";
const {chromium}=require(pw);
const core=createRequire(require.resolve(pw)).resolve("playwright-core");
const {wsServer}=require(resolve(dirname(core),"lib/utilsBundle.js"));
const esbuild=require("../../../moves-answer/node_modules/esbuild");
const dir="checks/out/discord";
mkdirSync(dir,{recursive:true});
esbuild.buildSync({entryPoints:["checks/discord-fixture.ts"],bundle:true,platform:"node",format:"cjs",
 outfile:dir+"/fixture.cjs",nodePaths:[resolve("../../moves-answer/node_modules")]});
const {fixture,app,instance,origin}=require("../"+dir+"/fixture.cjs");
const {rig,route}=fixture();
const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".ogg":"audio/ogg",
 ".m4a":"audio/mp4",".mp4":"video/mp4",".jpg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml"};
const web=process.env.ROW_DISCORD_WEB??"dist/web";
const manifest=JSON.parse(readFileSync(web+"/manifest.json","utf8"));
const policy="default-src 'self'; script-src 'self' 'unsafe-eval' blob: 'nonce-yard'; worker-src 'self' blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; object-src 'none'";
let tickets=0,resumes=0;
const edge=createServer(async(req,res)=>{
 const path=new URL(req.url,"http://local").pathname;
 if(path.startsWith("/api/")||path.startsWith("/room/")){
  if(req.method==="POST"&&req.headers.origin!==yard){res.writeHead(403).end();return}
  if(path==="/api/discord/ticket")tickets++;
  const headers=new Headers(req.headers);headers.set("Origin",origin);
  const chunks=[];for await(const data of req)chunks.push(data);
  const result=await route(req.url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined});
  res.writeHead(result.status,Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));return;
 }
 const file=path==="/"?"index.html":path.slice(1);
 if(!Object.hasOwn(manifest.files,file)){res.writeHead(404).end();return}
 const data=readFileSync(web+"/"+file);
 res.writeHead(200,{"Content-Type":types[extname(file)]??"application/octet-stream","Content-Security-Policy":policy,
  "Cache-Control":"no-store","Content-Length":data.length}).end(data);
});
const ws=new wsServer({noServer:true,handleProtocols:protocols=>protocols.has("row.v1")?"row.v1":false});
edge.on("upgrade",async(req,socket,head)=>{
 if(req.headers.origin!==yard||!req.url.startsWith("/room/"))return socket.destroy();
 const headers=new Headers(req.headers);headers.set("Origin",origin);
 const result=await route(req.url,{headers});
 if(result.status!==101)return socket.destroy();
 if(req.url.includes("resume=1"))resumes++;
 const slot=rig.room(req.url.split("?")[0].slice(6)),peer=slot.sockets.at(-1);
 ws.handleUpgrade(req,socket,head,client=>{
  peer.receive=m=>{if(client.readyState===1)client.send(JSON.stringify(m))};
  peer.close=(code,reason)=>{peer.closed=reason;client.close(code,reason)};
  for(const m of peer.messages.splice(0))peer.receive(m);
  client.on("message",data=>void slot.obj.webSocketMessage(peer,data.toString()));
  client.on("close",()=>{peer.closed="closed";slot.obj.webSocketClose(peer)});
 });
});
edge.listen(0,"127.0.0.1");await once(edge,"listening");
const yard="http://127.0.0.1:"+edge.address().port;
const parent=createServer((req,res)=>{
 const i=req.url==="/2"?2:req.url==="/3"?3:1;
 res.writeHead(200,{"Content-Type":"text/html"}).end(`<!doctype html><style>*{margin:0;border:0}body{background:#27282b}iframe{display:block}</style>
 <iframe width="469" height="353" allow="autoplay; fullscreen" src="${yard}/?frame_id=frame${i}&client_id=${app}&instance_id=${instance}${i===3?"-phone":""}&platform=${i===3?"mobile":"desktop"}&intro=0&tier=low&toys=off"></iframe>
 <script>
 const game=document.querySelector("iframe"),send=data=>game.contentWindow.postMessage([1,data],"${yard}");
 window.calls=[];window.count=${i===2?2:1};
 const roster=()=>({participants:Array.from({length:count},(_,j)=>({id:String(j+1),username:"Driver",discriminator:"0",flags:0,bot:false}))});
 window.dispatch=(evt,data)=>send({cmd:"DISPATCH",evt,nonce:null,data});
 window.arrive=()=>{count=2;dispatch("ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE",roster())};
 addEventListener("message",({origin,source,data})=>{
  if(origin!=="${yard}"||source!==game.contentWindow||!Array.isArray(data))return;
  const [op,payload]=data;
  if(op===0){calls.push("READY");dispatch("READY",{v:1,config:{api_endpoint:"local",environment:"test"}});return}
  const {cmd,nonce,evt,args}=payload;
  calls.push(cmd);
  const responses={SUBSCRIBE:{evt},GET_ACTIVITY_INSTANCE_CONNECTED_PARTICIPANTS:roster(),
   AUTHORIZE:{code:"${i}"},OPEN_INVITE_DIALOG:{},OPEN_EXTERNAL_LINK:{opened:true},ENCOURAGE_HW_ACCELERATION:{enabled:true}};
  if(cmd==="AUTHORIZE"&&JSON.stringify(args.scope)!=='["identify"]')throw Error("Unexpected scopes");
  send({cmd,nonce,evt:null,data:responses[cmd]});
 });
 </script>`);
});
parent.listen(3333,"127.0.0.1");await once(parent,"listening");
const openBrowser=()=>chromium.launch({channel:"chrome",headless:true,timeout:120000,args:["--disable-background-timer-throttling","--disable-renderer-backgrounding","--autoplay-policy=no-user-gesture-required","--disable-backgrounding-occluded-windows"]});
let browser=await openBrowser();
const failures=[],pages=[];
try{
 const prepareFrame=()=>{
  if(window.top===window)return;
  if(new URLSearchParams(location.search).get("platform")==="mobile"){
   Object.defineProperty(navigator,"maxTouchPoints",{value:1});
  }
  for(const key of ["localStorage","sessionStorage"])Object.defineProperty(window,key,{get(){throw new DOMException("Blocked","SecurityError")}});
  window.violations=[];
  document.addEventListener("securitypolicyviolation",e=>window.violations.push(e.effectiveDirective));
  window.media=[];
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){window.media.push(this);return play.call(this)};
 };
 async function launch(i){
  const page=await browser.newPage({viewport:{width:980,height:650},deviceScaleFactor:1});pages.push(page);
  await page.addInitScript(prepareFrame);
  page.on("pageerror",e=>{failures.push(e.name);console.error("Page error",e.name,e.message.slice(0,130))});
  page.setDefaultTimeout(45000);
  await page.goto("http://localhost:3333/"+i);
  const frame=page.frames().find(f=>f.url().startsWith(yard));
  await page.waitForFunction(()=>calls.includes("GET_ACTIVITY_INSTANCE_CONNECTED_PARTICIPANTS"));
  await frame.evaluate(()=>{document.documentElement.style.setProperty("--discord-safe-area-inset-left","18px")});
  return {page,frame,shot:name=>page.locator("iframe").screenshot({path:dir+"/"+name+".png"})};
 }
 const {frame:f,page,shot}=await launch(1);
 await f.waitForFunction(()=>window.row?.ready);
 await f.waitForTimeout(1200);
 assert.equal(tickets,0);assert.equal(rig.budget().daily,0);
 await shot("01-garage");
 await f.locator("#solo").focus();await page.keyboard.press("ArrowDown");
 assert.equal(await page.evaluate(()=>calls.includes("OPEN_EXTERNAL_LINK")||calls.includes("AUTHORIZE")),false);
 assert(await f.evaluate(()=>{
  const rect=id=>document.getElementById(id).getBoundingClientRect();
  return rect("heroStage").bottom<=rect("thumbDock").top&&rect("cardPrev").left>=18
   &&rect("cardPrev").right<rect("cardNext").left&&rect("cardName").bottom<rect("thumbDock").top
   &&rect("special").bottom<=rect("heroStage").bottom&&rect("solo").bottom<=innerHeight;
 }));
 await f.locator("#gearBtn").click();
 await f.selectOption("#tier","standard");
 await f.locator("#closeGear").click();
 await page.evaluate(()=>dispatch("THERMAL_STATE_UPDATE",{thermal_state:2}));
 await f.waitForFunction(()=>document.querySelector("#tier").value==="low");
 await f.locator("#activity-invite").click();
 await page.waitForFunction(()=>calls.includes("OPEN_INVITE_DIALOG"));
 await f.locator("#moreBtn").click();
 await f.locator("#demo-tile").click();
 await page.waitForFunction(()=>calls.includes("OPEN_EXTERNAL_LINK"));
 await f.locator("#closeMore").click();
 await f.locator("#gearBtn").click();
 await f.locator("#fmPlay").click();
 await f.waitForFunction(()=>media.some(m=>m.currentTime>.2&&!m.paused&&m.src.includes("radio-")));
 await f.locator("#closeGear").click();
 const workers=await f.evaluate(async()=>{
  const assets=JSON.parse(document.querySelector("#row-assets").textContent);
  const scripts=Object.keys(assets).filter(k=>k.startsWith("worker/"));
  for(const k of scripts){
   const script=new URL(assets[k],location.href).href;
   const blob=URL.createObjectURL(new Blob(["importScripts("+JSON.stringify(script)+");postMessage(typeof self.onmessage);"],{type:"text/javascript"}));
   const worker=new Worker(blob);
   try{
    await new Promise((ok,fail)=>{
     const timer=setTimeout(()=>fail(Error("Worker timeout "+k)),12000);
     worker.onmessage=e=>{clearTimeout(timer);e.data==="function"?ok():fail(Error("No handler "+k))};
     worker.onerror=()=>{clearTimeout(timer);fail(Error("Worker load "+k))};
    });
   }finally{worker.terminate();URL.revokeObjectURL(blob)}
  }
  return scripts.length;
 });
 assert.equal(workers,4);
 console.log("Four same-origin worker bundles executed in Blob workers");
 await f.locator("#solo").click();
 await f.waitForFunction(()=>window.rowActivity?.exitSolo);
 await f.waitForTimeout(3500);
 await shot("02-solo");assert.equal(tickets,0);
 await f.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>/\/voice-.*\.(ogg|m4a)$/.test(r.name)&&r.responseStatus===200));
 console.log("Solo and radio OK, no allocation");
 await page.evaluate(()=>{arrive();arrive()});
 await f.locator("#activity-note").click();
 console.log("Accepted crew invitation");
 await f.waitForFunction(()=>document.querySelector("#net-grid bdi")?.textContent==="Crane <Ace>");
 assert.equal(tickets,1);
 console.log("Host in the yard");
 const other=await launch(2);
 await f.waitForFunction(()=>document.querySelectorAll("#net-grid .driver").length===2&&!document.querySelector("#net-start").disabled);
 await other.frame.waitForFunction(()=>document.querySelectorAll("#net-grid .driver").length===2);
 assert.equal(tickets,2);assert.equal(rig.budget().daily,1);
 assert.equal(await f.locator("#net-grid ace").count(),0);
 assert.equal(await f.locator("#net-link").inputValue(),"");
 assert.equal(await f.locator("#net-mode").inputValue(),"dash");
 await shot("03-crew");
 console.log("Two connected drivers");
 await f.locator("#net-start").click();
 await f.waitForFunction(()=>document.querySelector("#net-card").hidden);
 await f.waitForTimeout(2200);await shot("04-dash");
 await f.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"))});
 await f.waitForTimeout(400);
 await f.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))});
 await f.waitForFunction(()=>document.querySelector("#net-start")?.textContent==="Run it back");
 await shot("05-rematch");
 assert.equal(resumes,1);
 const saved=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith("/tape"));
 await f.locator("#net-save").click();
 const tape=await saved;assert.equal(tape.status(),200);
 const archive=await tape.text();
 assert.equal(JSON.parse(archive).reason,"finish");
 assert(!/Crane <Ace>|Pilot 2|i-test-yard|40000000000000000[12]/.test(archive));
 console.log("Seat-only tape verified");
 // Optional compressed second heat for short-lived browser hosts. Only the
 // local scheduler changes. Both browsers still play every authoritative tick.
 if(process.env.ROW_FAST_REMATCH==="1"){
  const clock=[...rig.slots.values()][0].obj.clock;
  const at=clock.at.bind(clock);
  clock.at=(_due,run)=>at(Date.now()+10,run);
  console.log("Rematch using the local fast clock");
 }
 await f.locator("#net-start").click();
 await f.waitForFunction(()=>document.querySelector("#net-card").hidden);
 await other.frame.waitForFunction(()=>document.querySelector("#net-card").hidden);
 console.log("Both drivers racing again");
 await f.waitForFunction(()=>document.querySelector("#net-start")?.textContent==="Run it back"&&!document.querySelector("#net-card").hidden);
 assert.equal(tickets,2);
 const second=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith("/tape"));
 await f.locator("#net-save").click();
 const replay=await (await second).json();
 assert.equal(replay.reason,"finish");assert.equal(replay.hashes.length,720);
 assert.equal(JSON.parse(archive).hashes.length,720);
 function checkWindow(mobile){return Promise.all(pages.map(async p=>{
  assert.equal(await p.evaluate(()=>calls.filter(c=>c==="READY").length),1);
  assert.equal(await p.evaluate(()=>calls.filter(c=>c==="ENCOURAGE_HW_ACCELERATION").length),mobile?0:1);
  const frame=p.frames().find(frame=>frame.url().startsWith(yard));
  assert.deepEqual(await frame.evaluate(()=>violations),[]);
 }))}

 const sample=await f.evaluate(()=>performance.getEntriesByType("resource").slice(0,30).map(r=>({
  asset:new URL(r.name).pathname.startsWith("/assets/")?new URL(r.name).pathname.split("/").pop():"app",
  status:r.responseStatus,kind:r.initiatorType
 })));
 assert.equal(sample.length,30);assert(sample.every(r=>r.status>=200&&r.status<400));
 writeFileSync(dir+"/first-30-local.json",JSON.stringify(sample,null,2)+"\n");
 await checkWindow(false);assert.deepEqual(failures,[]);
 console.log("Two complete 720-tick races. Opening a fresh mobile profile.");
 await browser.close();pages.length=0;browser=await openBrowser();
 const phone=await launch(3);
 await phone.page.locator("iframe").evaluate(frame=>{frame.width="740";frame.height="375"});
 await phone.frame.waitForFunction(()=>window.row?.ready);
 await phone.frame.evaluate(()=>{
  const el=document.documentElement.style;
  el.setProperty("--discord-safe-area-inset-top","22px");el.setProperty("--discord-safe-area-inset-bottom","24px");
  el.setProperty("--discord-safe-area-inset-right","32px");
 });
 await phone.frame.waitForTimeout(900);await phone.shot("06-phone");
 assert.equal(tickets,2);
 await phone.frame.locator("#net-create").click();
 await phone.frame.locator("#net-start").click();
 await phone.frame.waitForFunction(()=>document.querySelector("#touchPad .action")?.offsetWidth);
 await phone.frame.waitForTimeout(1100);await phone.shot("07-touch");
 assert(await phone.frame.evaluate(()=>{
  const box=s=>document.querySelector("#touchPad "+s).getBoundingClientRect();
  return box(".action").right<=innerWidth-32&&box(".action").bottom<=innerHeight-24&&box(".meter").top>=22;
 }));
 assert.equal(tickets,3);assert.equal(rig.budget().daily,2);
 await checkWindow(true);assert.deepEqual(failures,[]);
 console.log("Two drivers, one shared allocation, resume, tape, two races, manual mobile host, one READY per frame, no CSP violations");
}finally{
 for(const p of pages){
  console.log("RPC",await p.evaluate(()=>window.calls).catch(()=>[]));
  const f=p.frames().find(frame=>frame.url().startsWith(yard));
  if(f)console.log("Frame",await f.evaluate(()=>({note:document.querySelector("#activity-note:not([hidden])")?.textContent,
   info:document.querySelector("#net-info")?.textContent,csp:window.violations})).catch(()=>null));
 }
 await browser.close();ws.close();edge.close();parent.close();
}
