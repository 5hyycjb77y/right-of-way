// Local measurement only. Delay both directions of the guest WebSocket, in
// order, so timing includes Chrome's actual UI, frame processing and CPU load.
import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms();
const probe=`
 const Native=WebSocket;
 const rows=window.sample={inputs:[],frames:[],profile:[]};
 // Paired leg delays in ms. A few good frames between slow bursts keep
 // the distinction between packet deadlines and silent-driver takeover.
 const jitter=[75,75,75,75,85,100,130,175,200,155,110,80,75,75,75,75,90,110,150,180,125,80,75,75];
 let half=0;
 function fifo(){
  const queue=[];
  function pump(){
   while(queue.length){
    const {due,run}=queue[0],left=due-performance.now();
    if(left>0){setTimeout(pump,Math.ceil(left));return}
    queue.shift();run();
   }
  }
  return (delay,run)=>{
   queue.push({due:performance.now()+delay,run});
   if(queue.length===1){if(delay)setTimeout(pump,Math.ceil(delay));else pump()}
  };
 }
 class ProbeSocket extends Native{
  incoming=fifo();outgoing=fifo();
  set onmessage(receive){
   this.addEventListener("message",event=>{
    const m=JSON.parse(event.data);
    const delay=m.type==="frame"&&window.jitter?jitter[m.frame.seq%jitter.length]:0;
    this.incoming(delay,()=>{
     if(m.type==="frame"){half=delay;rows.frames.push(m.frame.seq)}
     receive.call(this,event);
    });
   });
  }
  send(raw){
   const m=JSON.parse(raw),now=performance.now();
   if(m.type==="input"){
    rows.inputs.push([m.seq,m.keys[0],now]);rows.profile.push(2*half);
   }
   this.outgoing(half,()=>{if(this.readyState===1)super.send(raw)});
  }
 }
 window.WebSocket=ProbeSocket;
`;
function measure(t,stats,rows){
 const seat=t.plan.seats[1],sent=new Map(rows.inputs.map(([seq,key])=>[seq,key]));
 let idle=0,run=0,max=0,steering=0,missed=0,long=0;
 for(const frame of t.frames){
  const lost=!!(frame.idle&(1<<seat));
  if(lost){idle++;run++;max=Math.max(max,run);if(run===5)long++}else run=0;
  const intent=sent.get(frame.seq)??0;
  if(intent&12){steering++;if(lost)missed++}
 }
 assert.equal(t.reason,"finish");assert(!t.split);assert.equal(t.hashes.length,720);
 assert.equal(stats.hashes.length,t.hashes.length);assert.deepEqual(stats.hashes,t.hashes);
 assert.equal(idle,stats.idles);assert.equal(t.transfers.length,0);
 assert(steering>0);
 return {frames:t.frames.length,idleFrames:idle,idleTicks:idle*3,idlePercent:+(100*idle/t.frames.length).toFixed(1),
  steeringFrames:steering,steeringIdle:missed,longestIdleMs:max*50,burstsAtLeast250ms:long,
  late:t.counters[seat].late,matchedHashes:t.hashes.length,transfers:t.transfers.length};
}
try{
 const {origin}=await mf.ready;
 await withChrome(async host=>{
  const guest=await host.profile();
  const failures=[];
  await guest.call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await guest.call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
  await guest.call("Emulation.setCPUThrottlingRate",{rate:4});
  await guest.call("Page.addScriptToEvaluateOnNewDocument",{source:probe});
  const r=await (await fetch(origin+"/api/rooms",{method:"POST"})).json();
  const root=origin+"/?tier=low&intro=0&room="+r.room;
  const go=(b,url)=>b.call("Page.navigate",{url});
  await go(host,root+"#ticket="+r.host+"&invite="+r.crew);
  await host.waitFor("document.getElementById('net-grid')?.innerText.includes('Host')");
  await go(guest,root+"&test=1#ticket="+r.crew+"&crew=1");await guest.call("Page.bringToFront");
  const ready="document.querySelectorAll('#net-grid .driver').length===2&&!document.getElementById('net-start').disabled";
  await host.waitFor(ready);
  await host.evaluate("const mode=document.getElementById('net-mode');mode.value='dash';mode.dispatchEvent(new Event('change'))");
  await host.waitFor("document.getElementById('net-title').textContent.includes('Dash')&&"+ready);
  console.log(host.product,"390x844 touch, 4x CPU, 50 ms frames. Ordered socket delay, application layer.");
  // Keep first-render cost in the record, then compare three warm rounds.
  for(let round=1;round<=4;round++){
   await guest.evaluate("window.jitter="+(round>2)+";for(const a of Object.values(window.sample))a.length=0");
   await host.evaluate("document.getElementById('net-start').click()");
   await guest.waitFor("document.querySelector('#touchPad') && document.getElementById('net-card').hidden && !document.hidden");
   const touch=(type,x)=>guest.call("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y:420}]:[]});
   for(let n=0;n<14;n++){
    await touch("touchStart",230);await touch("touchMove",n%2?160:300);await touch("touchEnd");
    await guest.pause(550);
   }
   await guest.waitFor("window.netStats().ended",20000);
   await host.waitFor("document.getElementById('net-card').hidden===false&&document.getElementById('net-title').textContent.includes('Flag down')",20000);
   const t=await (await fetch(origin+"/room/"+r.room+"/tape?race="+round,{headers:{Authorization:"Bearer "+r.host}})).json();
   const stats=await guest.evaluate("window.netStats()"),rows=await guest.evaluate("window.sample");
   console.log(await guest.evaluate("document.getElementById('net-title').textContent"),"round",round,"received",rows.frames.length,"last input",rows.inputs.at(-1)?.[0],"transfers",JSON.stringify(t.transfers),"idle",stats.idles,"rtt profile",Math.min(...rows.profile.slice(3)),Math.max(...rows.profile));
   if(round===1){
    assert.equal(t.reason,"finish");assert(!t.split);assert.equal(t.hashes.length,720);
    console.log("Cold render warmup, idle frames",t.counters[t.plan.seats[1]].idles);
    continue;
   }
   if(round>2){assert(rows.profile.includes(150));assert(rows.profile.includes(400))}
   try{
    console.log(JSON.stringify({round,rttMs:round===2?"local":"150-400",...measure(t,stats,rows)}));
   }catch(e){
    console.error("Incomplete sample",round,e.message.slice(0,140));
    failures.push(round);
   }
  }
  assert.deepEqual(failures,[],"Each measurement must finish with an uninterrupted driver and all 720 matching hashes");
 },{visible:true});
}finally{await mf.dispose()}
