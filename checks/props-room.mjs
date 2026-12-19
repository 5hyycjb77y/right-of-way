import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";

// Optional local workerd run. Observe the clients' own wire reports without
// changing clocks, inputs, room logic or any messages. Never log invite URLs.
const probe=`{
 window.reports=[];window.plans=[];
 const Socket=WebSocket;
 window.WebSocket=class extends Socket {
  constructor(...args){
   super(...args);
   this.addEventListener("message",event=>{
    if(typeof event.data!=="string")return;
    const msg=JSON.parse(event.data);
    if(msg.type==="start")plans.push(msg.plan);
   });
  }
  send(data){
   if(typeof data==="string"){
    const msg=JSON.parse(data);
    if(msg.type==="hash")reports.push({end:msg.end,hashes:msg.hashes});
   }
   return super.send(data);
  }
 };
}`;
const dash=process.argv.includes("--dash"),format=dash?"dash":"sprint",title=dash?"Dash":"Sprint";
const mf=localRooms();
try{
 const {origin}=await mf.ready;
 await withChrome(async host=>{
  const guest=await host.profile(),both=[host,guest];
  try{
   for(const p of both){
    await p.call("Emulation.setDeviceMetricsOverride",{width:800,height:500,deviceScaleFactor:1,mobile:false});
    await p.call("Page.addScriptToEvaluateOnNewDocument",{source:probe});
   }
   await host.call("Page.navigate",{url:origin+"/?intro=0&tier=low&pick=telehandler&toys=on"});
   await host.waitFor("window.row?.ready && !document.getElementById('solo').disabled");
   await host.evaluate("document.getElementById('net-create').click();document.getElementById('solo').click()");
   await host.waitFor("document.getElementById('net-grid')?.innerText.includes('Host')");
   console.log("Host ready");
   const link=new URL(await host.evaluate("document.getElementById('net-link').value"));
   assert.equal(link.origin,origin);link.searchParams.set("tier","low");link.searchParams.set("intro","0");
   await guest.call("Page.navigate",{url:link.href});
   await host.waitFor("document.getElementById('net-people').textContent.includes('2 / 8')");
   console.log("Guest joined");
   await host.evaluate("const mode=document.getElementById('net-mode');mode.value='"+format+"';mode.dispatchEvent(new Event('change'))");
   await host.waitFor("!document.getElementById('net-start').disabled&&document.getElementById('net-title').textContent.includes('"+title+"')");
   await host.evaluate("document.getElementById('net-start').click()");
   console.log(title,"started");
   await Promise.all(both.map(async p=>{
    await p.waitFor("window.plans.length>0 && document.getElementById('net-status').textContent.includes('Crew')");
    await p.call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
    await p.waitFor("document.getElementById('net-title').textContent.includes('Flag down')",75000);
    await p.call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
   }));
   const [a,b]=await Promise.all(both.map(p=>p.evaluate("({plans,reports})")));
   assert.deepEqual(a.plans,b.plans);assert.equal(a.plans.length,1);
   const [{seed,limit,version,rules,seats}]=a.plans;
   assert.equal(version,"row-gp/5");assert.equal(rules.toys,"toybox-1");
   assert.equal(limit,dash?720:1800);assert.equal(seats.length,2);
   for(const {reports} of [a,b]){
    assert.equal(reports.length,limit/60);
    reports.forEach(({end,hashes},i)=>{
     assert.equal(end,(i+1)*60);assert.equal(hashes.length,60);
     for(const h of hashes)assert.match(h,/^[0-9a-f]{64}$/);
    });
   }
   const stream=peer=>peer.reports.flatMap(r=>r.hashes);
   const x=stream(a),y=stream(b);
   x.forEach((h,i)=>assert.equal(h,y[i],"Split at tick "+(i+1)));
   console.log(JSON.stringify({product:host.product,profiles:2,version,seed,seats,matchingTicks:x.length,
    reportsPerPeer:a.reports.length,finish:"Flag down",sha256:createHash("sha256").update(x.join("\n")).digest("hex")}));
  }finally{await guest.close().catch(()=>{})}
 });
}finally{await mf.dispose()}
