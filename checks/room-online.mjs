import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms();
try{
 const {origin}=await mf.ready;
 await withChrome(async({call,evaluate,waitFor,product,pause})=>{
  const click=id=>evaluate("document.getElementById("+JSON.stringify(id)+").click()");
  await call("Page.navigate",{url:origin+"/?intro=0&tier=low&pick=telehandler&toys=off"});
  await waitFor("window.row?.ready && !document.getElementById('solo').disabled");
  await click("net-create");
  assert(await evaluate("document.getElementById('net-create').ariaPressed==='true' && document.getElementById('solo').textContent.includes('Host a room')"));
  await click("solo");
  await pause(3000);
  console.log("Lobby",await evaluate("({title:document.getElementById('net-title')?.textContent,info:document.getElementById('net-info')?.textContent,room:new URL(location.href).searchParams.has('room'),resting:!!document.getElementById('rooms-resting')})"));
  await waitFor("document.getElementById('net-grid')?.innerText.includes('Host')",12000);
  assert(await evaluate("!location.hash && !location.search.includes('ticket')"));
  const link=await evaluate("document.getElementById('net-link').value");
  assert(new URL(link).hash.startsWith("#ticket="));
  await evaluate("window.previousLink=document.getElementById('net-link').value");
  await click("net-fresh");
  await waitFor("document.getElementById('net-link').value!==window.previousLink");
  await click("net-pass");
  await waitFor("document.getElementById('net-token').value.length>100");
  await evaluate(`(()=>{
   const pass=document.getElementById("net-token").value;
   window.guest=new WebSocket(location.origin.replace("http","ws")+"/room/"+new URLSearchParams(location.search).get("room")+"?v=row-room/1&sig=0000000000000000",["row.v1","row.auth."+pass]);
  })()`);
  await waitFor("document.getElementById('net-grid').innerText.includes('Agent')");
  await evaluate("document.querySelector('#net-grid button').click()");
  await waitFor("!document.getElementById('net-grid').innerText.includes('Agent')");
  await evaluate("const mode=document.getElementById('net-mode');mode.value='dash';mode.dispatchEvent(new Event('change'))");
  await waitFor("document.getElementById('net-title').textContent.includes('Dash')&&!document.getElementById('net-start').disabled");
  await click("net-start");
  await waitFor("document.getElementById('net-status').textContent.includes('Crew')");
  await waitFor("document.getElementById('net-title').textContent.includes('Flag down')");
  console.log(product,"host, renewed invite, agent seat and removal, signed Dash finish passed");
 });
}finally{await mf.dispose()}
