import {writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const mf=localRooms();
try{
 const {origin}=await mf.ready;
 await withChrome(async host=>{
  const guest=await host.profile(),watch=await host.profile();
  try{
  await host.call("Page.navigate",{url:origin+"/"});
  await host.waitFor("!!document.querySelector('#demo-tile') && !!window.row?.ready");
  console.log("Tile ready");await host.evaluate("document.querySelector('#demo-tile').click()");
  await host.waitFor("!!document.querySelector('#host')?.onclick&&!document.querySelector('#host').hidden");
  console.log("Menu to yard");await host.evaluate("document.querySelector('#host').click()");
  await host.waitFor("location.search.includes('room=')&&document.querySelector('#start')&&!document.querySelector('#start').hidden");
  await host.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.crew=s}});document.querySelector('#copy').click()");
  await guest.call("Page.navigate",{url:await host.evaluate("window.crew")});
  await guest.waitFor("document.querySelector('#roster')?.innerText.includes('02')&&!location.hash");
  await host.waitFor("document.querySelector('#roster').innerText.includes('02')&&!document.querySelector('#start').disabled");
  const url=new URL(await host.evaluate("window.crew"));url.searchParams.set("watch","1");
  await watch.call("Page.navigate",{url:url.href});
  await watch.waitFor("document.querySelector('#roster')?.innerText.includes('Spectator') && !location.hash");
  await host.waitFor("!document.querySelector('#start').disabled");
  await host.evaluate("document.querySelector('#start').click()");
  await Promise.all([host,guest,watch].map(p=>p.waitFor("!document.querySelector('#hud').hidden")));
  const press=(profile,code)=>profile.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'"+code+"'}))");
  console.log('Crew joined');await press(host,"KeyX");
  await watch.waitFor("document.querySelector('#crew').textContent==='Collapse cam'",6000);
  assert.match(await host.evaluate("document.querySelector('#crew').textContent"),/Wheel loader/);
  await guest.waitFor("document.querySelector('#road').innerText==='BLOCKED'",14000);
  await watch.waitFor("document.querySelector('#crew').textContent.includes('Director')",6000);
  console.log("Spectator cut and return, driver remained on wheel loader");
  console.log('Road blocked');await press(guest,"KeyR");
  await host.waitFor("document.querySelector('#job').innerText.includes('2/3')");
  assert.equal(await guest.evaluate("document.querySelector('#road').innerText"),"BLOCKED");
  await guest.waitFor("document.querySelector('#job').innerText.includes('3/3')",45000);
  console.log('Shed down');for(let i=5;i>0;i--){
   await guest.waitFor("document.querySelector('#job').innerText.includes('×"+i+"')",6000);
   await press(guest,"KeyR");
  }
  await host.waitFor("document.querySelector('#road').textContent==='OPEN'",6000);
  await Promise.all([host,guest].map(p=>p.waitFor("document.querySelector('#title').textContent==='Yard clear'")));
  const scores=await Promise.all([host,guest].map(p=>p.evaluate("document.querySelector('#roster').innerText")));
  assert.equal(scores[0],scores[1]);assert.equal(scores[0].split("✓").length,4);
  assert.match(scores[0],/Total +\d+ pts/);
  console.log("Two signed profiles, shared blocked road, guest recovery, matching result",scores[0]);
  await host.waitFor("!document.querySelector('#start').hidden && document.querySelector('#start').innerText==='Run it back'");
  mkdirSync("checks/out/demo",{recursive:true});
  for(const [i,p] of [host,guest].entries()){
   const shot=await p.call("Page.captureScreenshot",{format:"png"});
   writeFileSync("checks/out/demo/result-"+i+".png",Buffer.from(shot.data,"base64"));
  }
  await host.evaluate("document.querySelector('#start').click()");
  await Promise.all([host,guest].map(p=>p.waitFor("!document.querySelector('#hud').hidden && document.querySelector('#job').innerText.includes('1/3') && document.querySelector('#score').innerText==='0 pts'")));
  await press(host,"KeyW");
  await guest.waitFor("document.querySelector('#call').innerText.includes('Domino')");
  console.log("Run it back • both profiles reset, fresh domino confirmed");
  }catch(error){
   console.error(error);for(const p of [host,guest])console.error(await p.evaluate("document.body.innerText.slice(-500)").catch(()=>null));
   throw error;
  }finally{await Promise.all([guest,watch].map(p=>p.close().catch(()=>{})))}
 });
}finally{await mf.dispose()}
