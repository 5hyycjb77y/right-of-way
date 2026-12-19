import assert from "node:assert/strict";
import {withChrome} from "./web.mjs";
import {localRooms,esbuild} from "./local-rooms.mjs";
const mf=localRooms(true);
try{
 const {origin}=await mf.ready;
 const {mkdirSync,writeFileSync}=await import("node:fs");
 const dir="checks/out/first-night";mkdirSync(dir,{recursive:true});
 const snap=async(p,name)=>writeFileSync(dir+"/"+name+".png",Buffer.from((await p.call("Page.captureScreenshot",{format:"png"})).data,"base64"));
 const lobby="document.querySelector('#net-grid')?.innerText.includes('Host')";
 const go=(p,url)=>p.call("Page.navigate",{url});
 await withChrome(async host=>{
  const r=await (await fetch(origin+"/api/rooms",{method:"POST"})).json();
  const root=origin+"/?room="+r.room;
  await go(host,root+"#ticket="+r.host+"&invite="+r.crew);await host.waitFor(lobby);
  const link=()=>host.evaluate("document.getElementById('net-link').value");
  const old=await link();await host.evaluate("document.getElementById('net-fresh').click()");
  await host.waitFor("!document.getElementById('net-fresh').disabled");
  const fresh=await link();assert.notEqual(fresh,old);
  async function check(name,url,title,setup){
   const guest=await host.profile();
   if(setup)await guest.call("Page.addScriptToEvaluateOnNewDocument",{source:setup});
   await go(guest,url);await guest.waitFor("document.querySelector('#rooms-resting')?.open",5000);
   assert.equal(await guest.evaluate("document.querySelector('#rooms-resting h2').textContent"),title);
   await snap(guest,name);await guest.close();console.log(name,title);
  }
  const linkTitle="This link has expired or changed";
  await check("rotated",old,linkTitle);
  await check("stale",fresh,"This page is out of date",`const send=window.fetch;
   window.fetch=(url,init)=>send(typeof url==="string"?url.replace("/redeem?v=row-room/2","/redeem?v=row-room/1"):url,init)`);
  const {sign}=await import("data:text/javascript;base64,"+Buffer.from(esbuild.buildSync({entryPoints:["server/tickets.ts"],bundle:true,format:"esm",write:false}).outputFiles[0].text).toString("base64"));
  const expired=await sign("local-development-only",{room:r.room,role:"crew",jti:crypto.randomUUID().replaceAll("-",""),exp:Date.now()-1});
  await check("expired",root+"#ticket="+expired+"&crew=1",linkTitle);
  await fetch(origin+"/lab-expire/"+r.room);
  await check("ended",fresh,"This room has ended");
  for(let i=0;i<12;i++)if((await fetch(origin+"/api/rooms",{method:"POST"})).status===429)break;
  await check("busy",fresh,"Online rooms are resting");
 });
}finally{await mf.dispose()}
