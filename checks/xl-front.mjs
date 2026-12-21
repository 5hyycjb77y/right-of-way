// Run against a web build with ROW_XL_FRONT_DOOR=1.
import {startServer,withChrome} from './web.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const server=await startServer();
try{await withChrome(async({call,evaluate,waitFor,pause,errors})=>{
 const go=async path=>{
  await call("Page.navigate",{url:server.origin+path});
  await waitFor("!!document.querySelector('#pedals') && !!document.querySelector('#goWalk')",45000);
 };
 await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1});
 await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
 await go("/");
 await pause(400);
 assert.equal(await evaluate("location.search.includes('shift=free')"),true);
 mkdirSync('checks/out/visits',{recursive:true});
 writeFileSync('checks/out/visits/phone.jpg',Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:90})).data,"base64"));
 const point=async(code,id)=>evaluate(`(()=>{const b=document.querySelector('[data-drive="${code}"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,id:${id}}})()`);
 const gas=await point("KeyW",1),left=await point("KeyA",2);
 const touch=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
 await touch('touchStart',[gas]);await touch('touchStart',[gas,left]);
 await waitFor("parseFloat(document.querySelector('.readout').textContent)>0 && document.querySelector('.readout').textContent.includes('L ')",10000);
 console.log(await evaluate("document.querySelector('.readout').textContent"));
 await touch('touchEnd',[]);
 await waitFor("!document.querySelector('.readout').textContent.includes('L ')",10000);
 for(const [start,title] of [["winter","Rotary Square"],["freight","Grand Prix"],["yard","Demolition Day"]]){
  await go("/?intro=0&map=works-xl&shift=free&mode=solo&start="+start);
  await waitFor(`document.querySelector('#visitXL')?.innerText.includes('${title}') && !document.querySelector('#visitXL').hidden`,8000);
  console.log(start,title);
 }
 await call('Page.navigate',{url:server.origin+'/?room=TEST42'});
 await waitFor("document.querySelector('#net') && document.querySelector('#lobby').hidden && location.search.includes('room=TEST42') && !document.querySelector('#free')");
 assert.deepEqual(errors,[]);
})}finally{await server.close()}
