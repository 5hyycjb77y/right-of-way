import {writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms} from "./local-rooms.mjs";
const deckOnly=process.argv.includes("--deck");
const mf=localRooms(false,deckOnly?"checks/demo-deck-lab.ts":undefined);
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
  await guest.waitFor("document.querySelector('#roster')?.innerText.includes('Tide')&&!location.hash");
  await host.waitFor("document.querySelector('#roster').innerText.includes('Tide')&&!document.querySelector('#start').disabled");
  const url=new URL(await host.evaluate("window.crew"));url.searchParams.set("watch","1");
  await watch.call("Page.navigate",{url:url.href});
  await watch.waitFor("document.querySelector('#roster')?.innerText.includes('Spectator') && !location.hash");
  await host.waitFor("!document.querySelector('#start').disabled");
  await host.evaluate("document.querySelector('#start').click()");
  await Promise.all([host,guest,watch].map(p=>p.waitFor("!document.querySelector('#hud').hidden")));
  const press=(profile,code)=>profile.evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{code:'"+code+"'}))");
  const drivers=[host,guest];
  const crew=p=>p.evaluate("document.querySelector('#crew').textContent");
  assert.match(await crew(host),/Amber.*Wheel loader/);assert.match(await crew(guest),/Tide.*Wheel loader/);
  mkdirSync("checks/out/demo",{recursive:true});
  const profiles=[host,guest,watch];
  async function replay(label,score){
   await Promise.all(profiles.map(p=>p.waitFor("!!document.querySelector('.watch-play')?.offsetParent",20000)));
   for(const p of profiles){
    assert(await p.evaluate("document.querySelector('#reel').hidden"));
    await p.evaluate("document.querySelector('.watch-play').click()");
   }
   await Promise.all(profiles.map(p=>p.waitFor("document.querySelector('.play-replay span')?.textContent.includes('Replay')")));
   const captions=await Promise.all(profiles.map(p=>p.evaluate("document.querySelector('.play-replay .caption div').textContent")));
   assert(captions.every(c=>c===captions[0]&&c.includes(label)));
   if(!score.startsWith("Dead heat"))assert(score.startsWith(captions[0].split(" ")[0]));
   console.log("Three independently verified plays",captions);
   for(const [i,p] of drivers.entries()){
    const shot=await p.call("Page.captureScreenshot",{format:"png"});
    writeFileSync("checks/out/demo/"+label.split(" ")[0]+"-play-"+i+".png",Buffer.from(shot.data,"base64"));
   }
   await host.evaluate("document.querySelector('.play-replay button.go').click()");
   await Promise.all(profiles.map(p=>p.waitFor("!document.querySelector('dialog') && !document.querySelector('.watch-play') && !document.querySelector('#hud').hidden && document.querySelector('#stage0').textContent.includes('Stacks') && document.querySelector('#score').innerText==='0 pts'",12000)));
   console.log("Rematch cancelled playback on all profiles");
  }
  if(!deckOnly){
   await Promise.all(drivers.map(p=>press(p,"KeyW")));
   await watch.waitFor("document.querySelector('#crew').textContent.includes('Collapse cam')",6000);
   assert.match(await crew(host),/Wheel loader/);
   await watch.evaluate("document.querySelector('#cam').click()");
   assert.match(await crew(watch),/Amber/);
   await watch.evaluate("document.querySelector('#cam').click()");
   assert.match(await crew(watch),/Tide/);
   console.log("Alternating drivers, spectator cut and both spectator follows passed");
   await Promise.all(drivers.map(p=>p.waitFor("document.querySelector('#call').textContent.includes('on the shed')",14000)));
   const prompts=await Promise.all(drivers.map(p=>p.evaluate("document.querySelector('#job').textContent")));
   console.log("Rivals called, first marked catches",prompts);
   await Promise.all(drivers.map(p=>p.waitFor("document.querySelector('#job').textContent.includes('Recover')",20000)));
   for(let i=0;i<5;i++){
    await Promise.all(drivers.map(p=>press(p,"KeyR")));await host.pause(220);
   }
   await Promise.all(drivers.map(p=>p.waitFor("!document.querySelector('#panel').hidden&&!document.querySelector('#card').hidden",12000)));
   const scores=await Promise.all([host,guest,watch].map(p=>p.evaluate("document.querySelector('#title').textContent+' '+document.querySelector('#card').textContent")));
   assert.equal(scores[0],scores[1]);assert.equal(scores[0],scores[2]);assert(!scores[0].includes("DNF"));
   assert.match(scores[0],/AmberTideStacks.*Shed.*Road.*Points.*Faults.*Adjusted/);
   console.log("Matching side-by-side results on both drivers and watcher",scores[0]);
   await host.waitFor("!document.querySelector('#start').hidden && document.querySelector('#start').innerText==='Run it back'");
   for(const [i,p] of [host,guest].entries()){
    const shot=await p.call("Page.captureScreenshot",{format:"png"});
    writeFileSync("checks/out/demo/result-"+i+".png",Buffer.from(shot.data,"base64"));
   }
   await replay("Chain",scores[0]);
   assert.match(await crew(host),/Tide/);assert.match(await crew(guest),/Amber/);
   await press(host,"KeyX");await press(guest,"KeyW");
   await host.waitFor("document.querySelector('#road').textContent==='BLOCKED'",6000);
   assert.notEqual(await guest.evaluate("document.querySelector('#road').textContent"),"BLOCKED");
   await press(host,"KeyR");await host.pause(250);
   assert.equal(await host.evaluate("document.querySelector('#road').textContent"),"BLOCKED");
   console.log("Rematch swapped both banks, only the side pull blocked, early recovery ignored");
  }
  for(const [site,label] of [["Silos","Silo domino"],["Deck","Deck pancake"]]){
   if(deckOnly&&site==="Silos")continue;
   if(site==="Deck")await Promise.all(drivers.map(p=>press(p,"KeyW")));
   await Promise.all(profiles.map(p=>p.waitFor("document.querySelector('#stage0').textContent.includes('"+site+"')",18000)));
   await Promise.all(drivers.map(p=>p.waitFor("document.querySelector('#job').textContent.includes('Recover')",25000)));
   // Stagger recovery so the winning bank can be asserted even on similar seeds.
   async function recover(p,delay){
    await p.pause(delay);
    for(let i=0;i<5;i++){await press(p,"KeyR");await p.pause(180)}
   }
   await Promise.all([recover(host,550),recover(guest,0)]);
   await Promise.all(profiles.map(p=>p.waitFor("!document.querySelector('#panel').hidden&&!document.querySelector('#card').hidden && document.querySelector('#card').innerText.includes('"+site+"')",15000)));
   const cards=await Promise.all(profiles.map(p=>p.evaluate("document.querySelector('#title').textContent+' '+document.querySelector('#card').textContent")));
   assert(cards.every(s=>s===cards[0]&&!s.includes("DNF")));
   if(site==="Deck")assert.match(cards[0],/^(Amber|Tide) wins/);
   console.log("Matching",site,"scorecards",cards);
   for(const [i,p] of drivers.entries()){
    const shot=await p.call("Page.captureScreenshot",{format:"png"});
    writeFileSync("checks/out/demo/"+site+"-result-"+i+".png",Buffer.from(shot.data,"base64"));
   }
   await replay(label,cards[0]);
  }
  await Promise.all(profiles.map(p=>p.waitFor("performance.getEntriesByType('resource').some(r=>r.name.includes('demolition-portal-'))")));
  console.log("Fourth round loaded portal bays");
  }catch(error){
   console.error(error);for(const p of [host,guest])console.error(await p.evaluate("document.body.innerText.slice(-500)").catch(()=>null));
   throw error;
  }finally{await Promise.all([guest,watch].map(p=>p.close().catch(()=>{})))}
 });
}finally{await mf.dispose()}
