// After a web build, run ROW_WINDOWED=1 ROW_NIGHT_CAPTURE=night with
// zsh heavy.sh node checks/discord-frame.mjs. Use pair for Dash + Rivals,
// or swap for the view lifecycle across Rivals, XL and Dash. Only Chrome
// game tabs are captured. No desktop, microphone or Discord account.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";

async function record(page,name,dir){
 const client=await page.context().newCDPSession(page);
 const folder=resolve(dir,name);mkdirSync(folder,{recursive:true});
 const frames=[];
 client.on("Page.screencastFrame",({data,sessionId,metadata})=>{
  void client.send("Page.screencastFrameAck",{sessionId}).catch(()=>{});
  const file=String(frames.length).padStart(5,"0")+".jpg";
  writeFileSync(folder+"/"+file,Buffer.from(data,"base64"));
  frames.push({file,t:metadata.timestamp});
  if(frames.length%20===0)writeFileSync(folder+"/frames.json",JSON.stringify(frames));
 });
 await client.send("Page.startScreencast",{format:"jpeg",quality:88,everyNthFrame:1});
 return async()=>{
  await client.send("Page.stopScreencast");await client.detach();
  assert(frames.length>100);
  writeFileSync(folder+"/frames.json",JSON.stringify(frames));
  console.log(name,frames.length,"game frames",(frames.at(-1).t-frames[0].t).toFixed(1),"seconds");
 };
}
export async function rehearse({launch,rig,failures,pairs,swap,fastClock}){
 const dir=process.env.ROW_SHOTS??"checks/out/night-run";mkdirSync(dir,{recursive:true});
 const players=[],rows=[],size=pairs?2:4;
 const ready=()=>host.waitForFunction(()=>document.querySelector("#net-start")?.disabled===false&&!document.querySelector("#net-card").hidden);
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const join=async i=>{
  const p=await launch(i+"?quays"),phone=i===3;
  const dims=phone?{width:390,height:844}:i===1?{width:1024,height:640}:{width:576,height:384};
  await p.page.setViewportSize(dims);
  await p.page.locator("iframe").evaluate((el,{width,height})=>{el.width=String(width);el.height=String(height)},dims);
  if(i!==2){
   await p.frame.waitForFunction(()=>window.row?.ready);
   await p.frame.locator("#net-create").evaluate(el=>el.click());
  }
  await p.frame.waitForFunction(()=>!!document.querySelector("#net-grid .me.driver"),null,{timeout:8000});
  console.log("Driver joined",i,await p.frame.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]));
  players.push(p);
 };
 await join(1);
 const host=players[0].frame;
 await players[0].page.evaluate(()=>arrive());
 for(let i=2;i<=size;i++)await join(i);
 await host.waitForFunction(n=>document.querySelectorAll("#net-grid .driver").length===n,size);await ready();
 assert.equal(rig.slots.size,1);
 const room=[...rig.slots.values()][0].obj;
 console.log(size,"independent profiles ready");
 const click=async selector=>host.locator(selector).first().evaluate(el=>el.click());
 const list=swap?["demo","xl","dash"]:pairs?["dash","demo"]:["dash","demo","demo","demo","dash"];
 if(swap)fastClock([...rig.slots.values()][0]);
 if(!pairs){
  await click("#night-quick");
  await host.waitForFunction(()=>document.querySelectorAll("#night-edit select").length===3);
  assert.deepEqual(await host.locator("#night-edit select").evaluateAll(rows=>rows.map(el=>el.value)),list.slice(0,3));
  for(let j=3;j<list.length;j++){
   await click("#night-add");
   await host.waitForFunction(n=>document.querySelectorAll("#night-edit select").length===n,j+1);
   if(list[j]!=="dash"){
    await host.locator("#night-edit select").nth(j).selectOption(list[j]);
    await host.waitForFunction(([j,mode])=>document.querySelectorAll("#night-panel li")[j]?.textContent.includes(mode),[j,"Rivals"]);
   }
  }
  await ready();
 }
 const shots=async label=>{
  for(const [i,p] of players.entries())if(i===0||i===2)
   await p.page.screenshot({path:dir+"/"+label+(i===0?"-wide":"-phone")+".png"});
 };
 const streams=pairs?[]:await Promise.all([record(players[0].page,"wide",dir),record(players[2].page,"phone",dir)]);
 const began=Date.now();
 await host.locator("#net-start").scrollIntoViewIfNeeded();await shots("start");await pause(1200);
 for(const [j,mode] of list.entries()){
  if(pairs){
   if(await host.locator("#net-mode").inputValue()!==mode)await host.selectOption("#net-mode",mode);
   await players[1].frame.waitForFunction(mode=>document.querySelector("#net-mode")?.value===mode,mode);
  }
  await ready();await click("#net-start");console.log("Start requested",mode);
  await Promise.all(players.map(p=>p.frame.waitForFunction(()=>document.querySelector("#net-card")?.hidden,null,{timeout:10000})));
  console.log("Live",j+1,mode,Date.now()-began);
  const startMs=Date.now()-began;
  await Promise.all(players.map(async({frame},i)=>{
   await frame.evaluate(({i,mode})=>{
    const send=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?"keydown":"keyup",{code,bubbles:true}));
    const gas=()=>send("KeyW",true);
    setTimeout(gas,110*i);
    let last=0;
    const drive=setInterval(()=>{
     if(!document.querySelector("#net-card")?.hidden){clearInterval(drive);send("KeyW",false);return}
     if(mode!=="demo")return;
     const target=document.querySelector("#activity-quays .orders span")?.textContent||"";
     const k=target.match(/\b([EXR]) /)?.[1];
     if(k&&performance.now()-last>530+i*70){send("Key"+k,true);send("Key"+k,false);last=performance.now()}
    },80);
   },{i,mode});
  }));
  await pause(3500);await shots("round-"+(j+1));
  for(const {frame} of players){
   assert.equal(await frame.locator("#activity-quays").count(),Number(mode==="demo"));
   assert.equal(await frame.locator("#xl.xlRoom").count(),Number(mode==="xl"));
   assert.equal(await frame.locator(".hype.bar.racing").count(),1);
  }
  await Promise.all(players.map(p=>p.frame.waitForFunction(()=>!document.querySelector("#net-card")?.hidden,null,{timeout:mode==="xl"?450000:195000})));
  const tape=room.readTape(),finish=room.finish;
  const row={round:j+1,mode,site:mode==="demo"?tape.plan.building?.id??"shed":undefined,
   profiles:tape.plan.seats.length,reason:finish?.reason,split:!!finish?.split,ticks:tape.hashes.length,
   transfers:tape.transfers.length,startMs,elapsedMs:Date.now()-began};
  console.log(JSON.stringify(row));rows.push(row);writeFileSync(dir+"/rounds.json",JSON.stringify(rows,null,2));
  assert.equal(row.profiles,size);assert.equal(row.split,false);assert.equal(row.reason,"finish");
  if(mode==="demo"){
   await Promise.all(players.map(p=>p.frame.locator(".watch-play").first().waitFor({timeout:15000})));
   if(j===1&&!swap){
    await click(".watch-play");await host.locator(".play-replay .caption").waitFor();
    await pause(2400);await shots("verified");await click(".play-replay .buttons button");
   }
  }
  await pause(pairs?900:3700);
 }
 await host.evaluate(()=>document.querySelector("#net").scrollTo(0,0));
 await shots("standings");
 if(!pairs)await pause(Math.max(5500,95000-(Date.now()-began)));
 for(const stop of streams)await stop();
 assert.deepEqual(failures,[]);
 if(!pairs){
  assert.equal(await host.locator("#net-title").textContent(),"Crew of the night");
  assert.match(await host.locator("#net-card>small").textContent(),/Night complete/);
  assert.equal(await host.locator("#net-start").textContent(),"Run it back");
 }
 console.log("Room rehearsal passed");
}
