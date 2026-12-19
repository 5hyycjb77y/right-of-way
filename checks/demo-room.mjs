import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms();
try{
 const {origin}=await mf.ready;
 await withChrome(async host=>{
  const guest=await host.profile();
  await host.call("Page.navigate",{url:origin+"/demo-day.html"});
  await host.waitFor("document.querySelector('#host')&&!document.querySelector('#host').hidden");
  await host.evaluate("document.querySelector('#host').click()");
  await host.waitFor("location.search.includes('room=')&&document.querySelector('#start')&&!document.querySelector('#start').hidden");
  await host.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.crew=s}});document.querySelector('#copy').click()");
  await guest.call("Page.navigate",{url:await host.evaluate("window.crew")});
  await guest.waitFor("document.querySelector('#roster')?.innerText.includes('02')&&!location.hash");
  await host.waitFor("document.querySelector('#roster').innerText.includes('02')");
  await host.evaluate("document.querySelector('#start').click()");
  await Promise.all([host,guest].map(p=>p.waitFor("!document.querySelector('#hud').hidden")));
  await host.call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w",windowsVirtualKeyCode:87});
  await guest.waitFor("document.querySelector('#road').innerText==='BLOCKED'",14000);
  await guest.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'}))");
  await host.waitFor("document.querySelector('#road').innerText==='OPEN'",6000);
  await Promise.all([host,guest].map(p=>p.waitFor("document.querySelector('#title').textContent==='Yard clear'",45000)));
  const scores=await Promise.all([host,guest].map(p=>p.evaluate("document.querySelector('#roster').innerText")));
  assert.equal(scores[0],scores[1]);console.log("Two signed profiles, shared blocked road, guest recovery, matching result",scores[0]);
  await guest.close();
 });
}finally{await mf.dispose()}
