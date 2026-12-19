// Run with heavy.sh alongside checks/net-dev.sh. Loopback only.
import {spawn} from "node:child_process";
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";

const profile=mkdtempSync(join(tmpdir(),"row-net-"));
const chrome=spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",[
 "--headless=new","--remote-debugging-pipe","--no-first-run","--disable-component-update",
 "--enable-automation","--no-default-browser-check","--log-level=3",
 "--disable-background-networking","--disable-renderer-backgrounding","--disable-background-timer-throttling",
 "--disable-backgrounding-occluded-windows","--window-size=800,600","--user-data-dir="+profile,"about:blank"
],{stdio:["ignore","ignore","pipe","pipe","pipe"]});
chrome.stderr.on("data",data=>{if(/fatal|out of memory|gpu process/i.test(String(data)))console.error(String(data).slice(0,400))});
const exit=once(chrome,"exit"),waiting=new Map();
exit.then(([code,signal])=>{
 console.log("Chrome exit",code,signal);
 for(const cb of waiting.values())cb({error:{message:"Chrome closed"}});
 waiting.clear();
});
let seq=0,buf="";
chrome.stdio[4].setEncoding("utf8");
chrome.stdio[4].on("data",data=>{
 buf+=data;
 for(let i;(i=buf.indexOf("\0"))>=0;){
  const m=JSON.parse(buf.slice(0,i));buf=buf.slice(i+1);
  if(m.id){waiting.get(m.id)?.(m);waiting.delete(m.id)}
  if(m.method==="Runtime.exceptionThrown")console.error(m.params.exceptionDetails.exception?.description);
  if(m.method==="Inspector.targetCrashed")console.error("Target crashed",m.sessionId);
  if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")console.error(m.params.args.map(a=>a.description??a.value));
 }
});
function send(method,params={},sessionId){
 if(chrome.exitCode!==null||chrome.signalCode!==null)return Promise.reject(Error("Chrome exited"));
 return new Promise((resolve,reject)=>{
  const id=++seq,timeout=setTimeout(()=>reject(Error(method+" timeout "+params.expression)),45000);
  waiting.set(id,m=>{clearTimeout(timeout);m.error?reject(Error(m.error.message)):resolve(m.result)});
  chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+"\0");
 });
}
const rolling=process.argv.includes("--rolling");
const base="http://127.0.0.1:8791";
const {room:code,host,seat}=await (await fetch(base+"/api/rooms",{method:"POST"})).json();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function page(ticket){
 // Separate windows keep both drivers visible until the deliberate freeze.
 const {targetId}=await send("Target.createTarget",{url:"about:blank",newWindow:true});
 const {sessionId}=await send("Target.attachToTarget",{targetId,flatten:true});
 const call=(method,params)=>send(method,params,sessionId);
 const evaluate=async expression=>{
  const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);
  return r.result.value;
 };
 await call("Runtime.enable");await call("Page.enable");await call("Inspector.enable");
 await call("Page.navigate",{url:base+"/?room="+code+"&test=1#ticket="+ticket});
 async function until(condition){
  for(let i=0;i<240;i++){
   if(await evaluate(condition))return;
   if(i%20===0&&condition==="netStats().ended")console.log(Date.now(),await evaluate("[netStats().seat,netStats().tick,netStats().idles]"));
   await sleep(250);
  }
  throw Error("Timeout "+condition+" "+await evaluate("document.body.innerText.slice(-600)"));
 }
 await until("!!window.netStats && !document.querySelector('#net-join').hidden");
 return {evaluate,until,front:()=>call("Page.bringToFront"),
  shot:async()=>Buffer.from((await call("Page.captureScreenshot",{format:"png"})).data,"base64"),
  drive:(key="w")=>call("Input.dispatchKeyEvent",{type:"keyDown",code:"Key"+key.toUpperCase(),key})};
}
try{
 console.log((await send("Browser.getVersion")).product);
 const a=await page(host),b=await page(seat);
 await a.until("document.querySelector('#net-grid').innerText.split('Bot').length===7");
 console.log("two seats ready");
 const sprint=process.argv.includes("--sprint"),ticks=sprint?1800:720;
 await a.evaluate("const mode=document.getElementById('net-mode');mode.value='"+(rolling?"rolling":sprint?"sprint":"dash")+"';mode.dispatchEvent(new Event('change'))");
 await a.until("!document.getElementById('net-start').disabled");
 await a.evaluate("document.getElementById('net-start').click()");
 for(const p of [a,b]){
  await p.until("netStats().seat>=0");await p.drive();
 }
 if(rolling){
  mkdirSync("checks/out/rolling",{recursive:true});
  for(const p of [a,b])await p.until("!!document.querySelector('#drive canvas') && netStats().tick>0");
  await a.drive("d");
 }
 const away=rolling||process.argv.includes("--away");
 if(away){
  await b.until("netStats().tick>=180");
  await b.front();
  const cover=await send("Target.createTarget",{url:"about:blank"});
  await b.until("document.hidden");
  if(rolling)await sleep(2200);
  else await a.until("netStats().tick>=330");
  await send("Target.closeTarget",{targetId:cover.targetId});await b.front();
  await b.until("!document.hidden");
  await b.until("netStats().tick>=360");await b.drive();
 }
 if(rolling){
  // Sample a live prefix. The real-time workerd gate runs to natural finish.
  await Promise.all([a,b].map(p=>p.until("netStats().tick>=720")));
  for(const p of [a,b]){
   assert(await p.evaluate("document.querySelector('#net-status').hidden && document.querySelector('#drive canvas').getContext('2d').getImageData(40,40,1,1).data[3]>0"));
  }
  writeFileSync("checks/out/rolling/cockpit.png",await a.shot());
 }else await Promise.all([a,b].map(p=>p.until("netStats().ended")));
 const tape=await (await fetch(base+"/room/"+code+"/tape",{headers:{Authorization:"Bearer "+host}})).json();
 writeFileSync(rolling?"checks/out/rolling/chrome.json":"checks/out/net-tape.json",JSON.stringify(tape));
 console.log(tape.reason,tape.split,tape.log,tape.referee,tape.resyncs,tape.hashes.length,tape.hashes.at(-1));
 assert.equal(tape.log.length,2);
 for(const m of tape.log){
  assert.match(m.signature,/^[0-9a-f]{16}$/);
  assert.equal(m.engine,"V8");
 }
 assert.match(tape.referee,/^[0-9a-f]{16}$/);
 assert.deepEqual(tape.resyncs,[]);
 if(away){
  const [out,back]=tape.transfers;
  assert.equal(tape.transfers.length,2);assert.equal(out.reason,"hidden");assert.equal(out.seat,1);
  assert.equal(back.rule,"handback");assert.equal(back.seat,1);
  assert(tape.assisted);assert.equal(tape.awayTicks[1],back.tick-out.tick);
  if(!rolling)for(const p of [a,b]){
   assert.match(await p.evaluate("document.querySelector('#net-title').textContent"),/Assisted/);
   assert.match(await p.evaluate("document.querySelector('#net-info').textContent"),/Unranked.*Crew 2/);
  }
  console.log("Visibility handback",tape.transfers,tape.awayTicks);
 }
 for(const p of [a,b]){
  const {hashes,latency,seat,rtt,idles}=await p.evaluate("netStats()");
  const samples=latency.slice(3).sort((a,b)=>a-b);
  console.log({seat,rtt,idles,samples:samples.length,p50:samples[Math.floor(samples.length*.5)],p95:samples[Math.floor(samples.length*.95)]});
  if(rolling)assert(hashes.length>=720);
  else assert.equal(hashes.length,ticks);
  const from=away&&seat===1?tape.transfers[1].tick-1:0;
  const end=Math.min(hashes.length,tape.hashes.length);
  assert(end>from);assert.deepEqual(hashes.slice(from,end),tape.hashes.slice(from,end));
  assert(tape.frames.some(f=>f.keys[seat][0]===1));
 }
 if(rolling){
  assert.equal(tape.plan.version,"row-rolling/3");assert.equal(tape.reason,undefined);
  assert.equal(tape.frames.flatMap(f=>f.keys[0]).filter(k=>k&8).length,1);
  console.log("Rolling live prefix, two rendered cockpits, one Right order",tape.hashes.length);
 }else{assert.equal(tape.reason,"finish");assert.equal(tape.hashes.length,ticks)}
}finally{
 await send("Browser.close").catch(()=>{});await exit;
 rmSync(profile,{recursive:true,force:true});
}
