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
const {rig,route,wake}=fixture();
const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".ogg":"audio/ogg",
 ".m4a":"audio/mp4",".mp4":"video/mp4",".jpg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml"};
const web=process.env.ROW_DISCORD_WEB??"dist/web";
const manifest=JSON.parse(readFileSync(web+"/manifest.json","utf8"));
const policy="default-src 'self'; script-src 'self' 'unsafe-eval' blob: 'nonce-yard'; worker-src 'self' blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; object-src 'none'";
let tickets=0,resumes=0,announces=0;
const edge=createServer(async(req,res)=>{
 const path=new URL(req.url,"http://local").pathname;
 if(path.startsWith("/api/")||path.startsWith("/room/")){
  if(req.method==="POST"&&req.headers.origin!==yard){res.writeHead(403).end();return}
  if(path==="/api/discord/ticket")tickets++;
  if(path==="/api/discord/announce")announces++;
  const headers=new Headers(req.headers);headers.set("Origin",origin);
  headers.set("CF-Connecting-IP","192.0.2.13");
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
 const i=Number(req.url.match(/^\/([1-4])(?:\?|$)/)?.[1]??1);
 const suffix=req.url.endsWith("?quays")?"-quays":i===3?"-phone":"";
 res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(`<!doctype html><style>*{margin:0;border:0}body{background:#27282b}iframe{display:block}</style>
 <iframe width="469" height="353" allow="autoplay; fullscreen" src="${yard}/?frame_id=frame${i}&client_id=${app}&instance_id=${instance}${suffix}&platform=${i===3?(process.env.ROW_NIGHT_CAPTURE?"mobile":"mobile&diag"):"desktop"}&intro=0&tier=low&toys=off"></iframe>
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
  if(cmd==="SHARE_LINK"){
   if(Object.keys(args).join()!=="message"||!args.message.startsWith("Demolition Day · ")||
    /Crane|Pilot|192[.]0|[0-9]{8}|https|ticket|instance/i.test(args.message))throw Error("Unexpected share data");
  }
  const responses={SUBSCRIBE:{evt},GET_ACTIVITY_INSTANCE_CONNECTED_PARTICIPANTS:roster(),
   SHARE_LINK:{success:false,didCopyLink:false,didSendMessage:false},
   AUTHORIZE:{code:"${i}"},OPEN_INVITE_DIALOG:{},OPEN_EXTERNAL_LINK:{opened:true},ENCOURAGE_HW_ACCELERATION:{enabled:true}};
  if(cmd==="AUTHORIZE"&&JSON.stringify(args.scope)!=='["identify"]')throw Error("Unexpected scopes");
  send({cmd,nonce,evt:null,data:responses[cmd]});
 });
 </script>`);
});
parent.listen(3333,"127.0.0.1");await once(parent,"listening");
const openBrowser=async()=>{
 const options={channel:"chrome",headless:true,timeout:120000,args:["--disable-background-timer-throttling","--disable-renderer-backgrounding","--autoplay-policy=no-user-gesture-required","--disable-backgrounding-occluded-windows"]};
 // A windowed option for Macs where headless Chrome exits after 30 seconds.
 // Each player still gets a separate disposable context.
 if(process.env.ROW_WINDOWED==="1"){
  options.headless=false;options.args.push("--force-device-scale-factor=1");
 }
 return chromium.launch(options);
};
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
  Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.copied=text}}});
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
 async function soloCheck(){
  const {frame:f,page,shot}=await launch(1);
  await f.waitForFunction(()=>window.row?.ready);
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
  await f.waitForTimeout(800);
  await shot("01-garage");
  await f.waitForFunction(()=>document.querySelector("#cardName")?.innerText.trim().length>0);
  assert.equal(tickets,0);assert.equal(rig.budget().daily,0);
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
  await f.locator("#gearBtn").click();
  await f.locator("#fmPlay").click();
  await f.waitForFunction(()=>media.some(m=>m.currentTime>.2&&!m.paused&&m.src.includes("radio-")));
  await f.locator("#closeGear").click();
  await page.locator("iframe").evaluate(el=>{el.width="910";el.height="600"});
  for(const [tile,go,live] of [["#demo-tile","#solo","#hud #clock"],["#moreXL","#go","#xlTools #back"]]){
   await f.locator("#moreBtn").click();
   await f.locator(tile).click();
   const inner=f.frameLocator("#activity-solo iframe");
   await inner.locator(go).click();
   await inner.locator(live).waitFor({state:"visible"});
   await f.waitForTimeout(350);
   await shot(tile==="#moreXL"?"08-xl":"08-quays-solo");
   const child=f.childFrames()[0];
   assert.deepEqual(await child.evaluate(()=>violations),[]);
   assert.equal(await child.evaluate(()=>!!window.rowActivity),false);
   await f.locator("#activity-solo>button").click();
   await f.locator("#solo").waitFor({state:"visible"});
  }
  assert.equal(tickets,0);
  await checkWindow(false);assert.deepEqual(failures,[]);
  console.log("Solo quays and XL in frame, one handshake, zero tickets or CSP violations");
  await browser.close();pages.length=0;
 }
 function fastClock(room){
  // Allow the scene its normal warm-up. Keep inputs, pings and hash reports
  // under the unmodified room message quota throughout the shortened heat.
  const clock=room.obj.clock,at=clock.at.bind(clock);
  let first=true;
  clock.at=(due,run)=>{
   at(first?due:Date.now()+32,run);
   first=false;
  };
 }
 async function rivals(){
  const before=tickets,allocations=rig.budget().daily;
  const a=await launch("1?quays"),f=a.frame;
  await a.page.locator("iframe").evaluate(el=>{el.width="910";el.height="600"});
  await f.locator("#net-create").click();
  await f.locator("#net-grid bdi").first().waitFor();
  await a.page.evaluate(()=>arrive());
  const b=await launch("2?quays");
  await f.waitForFunction(()=>document.querySelectorAll("#net-grid .driver").length===2&&!document.querySelector("#net-start").disabled);
  const room=[...rig.slots.values()].at(-1);
  wake(room);
  // Only speed up the in-process test scheduler, never the simulation.
  if(process.env.ROW_FAST_REMATCH==="1")fastClock(room);
  await f.selectOption("#net-mode","demo");
  await b.frame.waitForFunction(()=>document.querySelector("#net-mode").value==="demo");
  await f.waitForFunction(()=>window.rowActivity.proxies===1&&document.querySelector("#net-card small").textContent.includes("2 in the yard"));
  await a.page.waitForFunction(()=>calls.filter(c=>c==="AUTHORIZE").length===1);
  // Receiving the requests precedes proof verification and the lobby update.
  const labels=()=>Object.values(room.obj.activity.roster(room.obj.peers.values()).names);
  for(let i=0;i<100&&labels().length<2;i++)await f.waitForTimeout(25);
  assert.equal(announces,2);
  assert.deepEqual(labels(),["Crane <Ace>","Pilot 2"]);
  console.log("Both clients re-announced after cold wake, one shared proxy");
  // Long press the lobby heading with storage still denied. The clipboard
  // double receives exactly the displayed text, including safe-area order.
  const mark=f.locator("#net-card>small");
  await a.page.evaluate(()=>dispatch("THERMAL_STATE_UPDATE",{thermal_state:1}));
  await mark.dispatchEvent("pointerdown");
  await f.locator("#yard-diag").waitFor({timeout:5000});
  await mark.dispatchEvent("pointerup");
  await f.waitForFunction(()=>/Worker OK +yes/.test(document.querySelector("#yard-diag pre").textContent));
  const report=await f.locator("#yard-diag pre").innerText();
  assert.match(report,/Thermal +fair/);
  for(const detail of [/Handshake OK +yes/,/Ticket +200/,/Socket +101 +· +Protocol yes/,/CSP +0/,/Blob yes/,/Frame px +910 × 600/,/Safe T R B L +0 0 0 18/,/Proxy count +1/])assert.match(report,detail);
  assert.doesNotMatch(report,/Crane|Pilot|Ace|https?|token|ticket=|authorization|Bearer|192\.0|instance|row\.v1|[a-f0-9]{10}/i);
  await f.locator("#diag-copy").click();
  assert.equal(await f.evaluate(()=>window.copied),report);
  await a.shot("13-yard-check");
  await f.locator("#yard-diag header button").click();
  console.log("Diagnostic copy verified against displayed categories");
  await f.locator("#net-start").click();
  const live="#activity-quays:not([hidden]) .orders b";
  await Promise.all([f,b.frame].map(async(frame,i)=>{
   await frame.locator(live).waitFor();
   assert.match(await frame.locator(live).innerText(),i?/Tide/:/Amber/);
   await frame.evaluate(()=>window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyW"})));
  }));
  console.log("Both rival quays live");
  await f.waitForFunction(()=>document.querySelector("#activity-quays time")?.textContent!=="R1 · 0.0 s");
  await a.shot("09-rival-quays");await b.shot("10-rival-tile");
  await f.waitForFunction(()=>!document.querySelector("#net-card").hidden,null,{timeout:200000});
  console.log("Rival result",room.obj.finish?.reason,!!room.obj.finish?.split,room.obj.readTape().hashes.length);
  await f.locator(".watch-play").first().waitFor({timeout:6000});
  await Promise.all([f,b.frame].map(frame=>frame.locator(".watch-play").waitFor({timeout:10000})));
  assert.equal(room.obj.readTape().transfers.length,0);
  assert.equal(await f.locator("#net-start").innerText(),"Run it back");
  assert.match(await f.locator("#net-result").innerText(),/Amber.*Tide/);
  assert.equal(await a.page.evaluate(()=>calls.includes("SHARE_LINK")),false);
  await f.locator("#yard-share").click();
  await a.page.waitForFunction(()=>calls.includes("SHARE_LINK"));
  await f.locator("#net-start").scrollIntoViewIfNeeded();await a.shot("11-rival-result");
  const captions=await Promise.all([f,b.frame].map(async frame=>{
   await frame.locator(".watch-play").click();
   await frame.waitForFunction(()=>document.querySelector(".play-replay .caption span")?.textContent.includes("Play of the match")
    &&document.querySelector(".play-replay .caption i").getBoundingClientRect().width>10);
   return frame.locator(".play-replay .caption div").innerText();
  }));
  assert(captions[0]);assert.equal(captions[0],captions[1]);
  await a.shot("12-verified-play");
  await b.frame.locator(".play-replay .buttons button").first().click();
  await f.locator(".play-replay .go").click();
  await f.locator(live).waitFor();await b.frame.locator(live).waitFor();
  assert.match(await f.locator(live).innerText(),/Tide/);
  assert.match(await b.frame.locator(live).innerText(),/Amber/);
  assert.equal(tickets,before+2);assert.equal(rig.budget().daily,allocations+1);
  assert.equal(room.obj.life.round,2);
  await checkWindow(false);assert.deepEqual(failures,[]);
  console.log("Verified Demo Day replay on both clients. Run it back swaps quays in the same room.");
 }
 const rehearsal=process.env.ROW_NIGHT_CAPTURE;
 if(rehearsal){
  assert(["pair","night","swap"].includes(rehearsal));
  const {rehearse}=await import("./ultra-night-capture.mjs");
  await rehearse({launch,rig,failures,pairs:rehearsal!=="night",swap:rehearsal==="swap",fastClock});
 }
 if(!rehearsal&&!process.env.ROW_QUAYS_CHECK)await soloCheck();
 if(!rehearsal&&!process.env.ROW_SOLO_CHECK&&!process.env.ROW_QUAYS_CHECK){
 browser=await openBrowser();
 const {frame:f,page,shot}=await launch(1);
 await f.waitForFunction(()=>window.row?.ready);
 await f.locator("#solo").click();
 await f.waitForFunction(()=>window.rowActivity?.exitSolo);
 await f.waitForFunction(()=>performance.getEntriesByType("resource").some(r=>/\/voice-.*\.(ogg|m4a)$/.test(r.name)&&r.responseStatus===200));
 await f.locator("#gp").waitFor({state:"visible"});
 await shot("02-solo");assert.equal(tickets,0);
 console.log("Solo drive OK, no allocation");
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
  fastClock([...rig.slots.values()][0]);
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
 console.log("Second Dash seat events",replay.transfers.map(t=>[t.rule,t.tick,t.reason]));
 assert.equal(replay.transfers.length,0);
 assert.equal(JSON.parse(archive).hashes.length,720);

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
 await phone.frame.locator("#yard-diag header button").click();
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
 }
 if(!rehearsal&&!process.env.ROW_SOLO_CHECK){
  if(pages.length){await browser.close();pages.length=0;browser=await openBrowser()}
  await rivals();
 }
 function checkWindow(mobile){return Promise.all(pages.map(async p=>{
  assert.equal(await p.evaluate(()=>calls.filter(c=>c==="READY").length),1);
  assert.equal(await p.evaluate(()=>calls.includes("OPEN_EXTERNAL_LINK")),false);
  assert.equal(await p.evaluate(()=>calls.includes("SET_ACTIVITY")),false);
  assert.equal(await p.evaluate(()=>calls.filter(c=>c==="ENCOURAGE_HW_ACCELERATION").length),mobile?0:1);
  const frame=p.frames().find(frame=>frame.url().startsWith(yard));
  assert.deepEqual(await frame.evaluate(()=>violations),[]);
 }))}
}finally{
 for(const p of pages){
  console.log("RPC",await p.evaluate(()=>window.calls).catch(()=>[]));
  const f=p.frames().find(frame=>frame.url().startsWith(yard));
  if(f)console.log("Frame",await f.evaluate(()=>({note:document.querySelector("#activity-note:not([hidden])")?.textContent,
   info:document.querySelector("#net-info")?.textContent,csp:window.violations})).catch(()=>null));
 }
 await browser.close();ws.close();edge.close();parent.close();
}
