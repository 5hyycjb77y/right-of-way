// Explicit long local rehearsal. Use fresh Chrome profiles for the full night.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms(),dir="checks/out/crew-night";
mkdirSync(dir,{recursive:true});
const snap=async(p,name)=>writeFileSync(dir+"/"+name+".png",Buffer.from((await p.call("Page.captureScreenshot",{format:"png"})).data,"base64"));
const go=(p,url)=>p.call("Page.navigate",{url});
const click=(p,id)=>p.evaluate("document.getElementById("+JSON.stringify(id)+").click()");
const lobby="document.querySelector('#net-grid')?.innerText.includes('Host')";
const count=n=>"document.querySelectorAll('#net-grid .driver').length==="+n;
const ready="!document.getElementById('net-start').disabled";
const racing="document.querySelector('#net-card')?.hidden";
const result="!document.querySelector('#net-card').hidden&&document.getElementById('net-title').textContent.includes('Flag down')";
const link=p=>p.evaluate("document.getElementById('net-link').value");
const handoff="document.getElementById('net-handoff')?.hidden===false";
async function observe(p){
 // Keep all eight profiles foreground-equivalent even when their windows
 // overlap. The two explicit departures still close actual sockets.
 await p.call("Emulation.setFocusEmulationEnabled",{enabled:true});
 // Bound render surfaces when eight separate windows share one test GPU.
 await p.call("Emulation.setDeviceMetricsOverride",{width:880,height:640,deviceScaleFactor:1,mobile:false});
 await p.call("Page.addScriptToEvaluateOnNewDocument",{source:`
 const WS=window.WebSocket;window.connections=[];
 window.WebSocket=class extends WS{
  constructor(...args){super(...args);this.addEventListener("open",()=>window.connections.push(Date.now()))}
 };`});
}
const motion=(b,value)=>b.call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
try{
 const {origin}=await mf.ready;
 await withChrome(async host=>{
  await host.call("Page.addScriptToEvaluateOnNewDocument",{source:`
   const real=window.fetch;
   window.opens=0;
   window.fetch=async (u,o)=>{
    if(u==="/api/rooms"){window.opens++;await new Promise(resolve=>window.allowOpen=resolve)}
    return real(u,o);
   };`});
  await observe(host);
  await go(host,origin+"/?tier=low&intro=0");
  await host.waitFor("window.row?.ready && !document.getElementById('solo').disabled");
  await click(host,"net-create");
  assert(await host.evaluate("!window.opens && document.getElementById('net-create').ariaPressed==='true' && document.getElementById('solo').innerText.toLowerCase().includes('host a room')"));
  await snap(host,"selected");
  await click(host,"solo");await host.waitFor("window.opens===1");
  await click(host,"solo");
  assert(await host.evaluate("window.opens===1 && document.getElementById('solo').disabled"));
  await snap(host,"opening");await host.evaluate("window.allowOpen()");await host.waitFor(lobby);
  assert(await host.evaluate("!document.getElementById('net-flight')"));
  const url=await link(host),root=await host.evaluate("location.href");
  const friends=[];
  for(let n=0;n<6;n++){
   const p=await host.profile();friends.push(p);
   await observe(p);await motion(p,n===1?"reduce":"no-preference");
   if(n===2){
    await p.call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await p.call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
   }
   await go(p,url);await p.waitFor(lobby,12000);
   if(n===0){
    await p.waitFor("document.getElementById('net-flight')?.currentTime>1",8000);
    await snap(p,"flyover");
   }
   if(n===1)assert(await p.evaluate("!document.getElementById('net-flight')"));
  }
  await host.waitFor(count(7)+"&&"+ready);
  await snap(host,"crew");console.log(host.product,"Host + six on one link. Intro off, reduced motion, active flyover and single creation passed.");
  const first=friends[0],second=friends[1];
  const at=Date.now();await go(host,"about:blank");await first.waitFor(handoff,24000);
  assert.equal((await link(first))===url,true);
  console.log("Lobby handoff ms",Date.now()-at);
  await snap(first,"handoff");
  await go(host,root);await host.waitFor(lobby);
  assert(await host.evaluate("document.getElementById('net-host').hidden && !!document.querySelector('#net-grid .me.driver')"));
  await first.waitFor(count(7)+"&&"+ready);
  await first.evaluate("const mode=document.getElementById('net-mode');mode.value='dash';mode.dispatchEvent(new Event('change'))");
  await first.waitFor("document.getElementById('net-title').textContent.includes('Dash')&&"+ready);
  let leader=first,players=[host,...friends];
  const late=await host.profile();await observe(late);
  for(let i=1;i<=4;i++){
   await leader.waitFor(ready);
   if(i>1)assert.equal(await leader.evaluate("document.getElementById('net-start').textContent"),"Run it back");
   await click(leader,"net-start");
   await Promise.all(players.map(p=>p.waitFor(racing+"&&!document.getElementById('net-flight')",10000)));
   if(i===1){
    await go(late,url);await late.waitFor("document.getElementById('net-status')?.textContent.includes('Watching')",10000);
    await snap(late,"late");players.push(late);
   }
   if(i===2){
    await first.pause(1800);await first.close();players=players.filter(p=>p!==first);
    leader=second;
   }
   await Promise.all(players.map(p=>p.waitFor(result,26000)));
   console.log("Finish",i,players.length,"profiles");
   if(i===1){
    await late.waitFor("!!document.querySelector('#net-grid .me.driver')");
    await leader.waitFor(count(8));await snap(leader,"rematch");
    await snap(friends[2],"phone");
   }
   if(i===2){
    await second.waitFor("document.querySelector('#net-grid')?.innerText.includes('Host')",23000);
    const connections=await Promise.all(players.map(p=>p.evaluate("({since:window.connections.at(-1),opens:window.connections.length,host:!document.getElementById('net-host').hidden})")));
    const oldest=Math.min(...connections.map(p=>p.since));
    console.log("Connected ms from earliest",connections.map(p=>[p.since-oldest,p.opens,p.host]));
    assert.equal(connections.filter(p=>p.host).length,1);
    const index=connections.findIndex(p=>p.host);
    assert.equal(connections[index].since,oldest);
    leader=players[index];await leader.waitFor(handoff,5000);
    assert.equal((await link(leader))===url,true);
    await snap(leader,"after-drop");console.log("Mid-race host loss survived and longest connected driver took over");
   }
  }
  const t=await leader.evaluate(`(async()=>{
   const id=new URL(location.href).searchParams.get("room");
   const token=new URLSearchParams(sessionStorage.getItem("room-tickets/"+id)).get("ticket");
   const rows=[];
   for(let i=1;i<=4;i++){
    const r=await fetch("/room/"+id+"/tape?race="+i,{headers:{Authorization:"Bearer "+token}});
    const tape=await r.json();
    rows.push({race:i,ticks:tape.hashes.length,seed:tape.plan.seed,drivers:tape.plan.seats.length,reason:tape.reason,split:!!tape.split,takeovers:tape.transfers.filter(t=>t.rule==="takeover").length,reasons:tape.transfers.filter(t=>t.rule==="takeover").map(t=>t.reason)});
   }
   return rows;
  })()`);
  console.log(JSON.stringify(t));
  assert(t.every(r=>r.reason==="finish"&&!r.split&&r.ticks===720&&r.seed===t[0].seed));
  assert.deepEqual(t.map(r=>r.drivers),[7,8,7,7]);assert.deepEqual(t.map(r=>r.takeovers),[0,1,0,0]);
 },{visible:true});
}finally{await mf.dispose()}
