// After build.sh --web, exercise actual touch gestures on the released game.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {startServer,withChrome} from "./web.mjs";
const out=process.env.ROW_RESULT_DIR??"checks/out/xl-views";
mkdirSync(out,{recursive:true});
const server=await startServer();
try{
await withChrome(async({call,evaluate,waitFor,pause,errors,product})=>{
 const size=(width,height)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
 await size(390,844);
 await call("Emulation.setTouchEmulationEnabled",{enabled:true});
 await call("Page.addScriptToEvaluateOnNewDocument",{source:`
 window.texts={};const nativeText=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.fillText=function(...args){
  if(this.canvas.parentElement?.id==="xl")window.texts[args[1]+","+args[2]]=args[0];
  return nativeText.apply(this,args);
 };`});
 const snap=async name=>writeFileSync(out+'/'+name+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 const tap=async(selector,hold=70)=>{
  let point=await evaluate(`(()=>{const b=document.querySelector('${selector}');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await pause(100);
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await pause(hold);
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(220);
 };
 await call("Page.navigate",{url:server.origin+'/?map=works-xl'});
 await waitFor('!!document.querySelector("#xl.touch #xlMap")');
 await tap('#xl article nav button:last-child');
 await waitFor('document.querySelector("#choice h3")?.innerText.toLowerCase().includes("seven yards")');
 await tap('#xlMap');
 await waitFor('document.querySelector("#xlGuide")?.open');
 const all=await evaluate('Array.from(document.querySelectorAll("#xlGuide [data-site]"),b=>b.dataset.site)');
 assert.equal(all.length,25);
 const ids=await evaluate(`(()=>{const s=document.querySelector('#xlDistrict');return Array.from(s.options).slice(1).flatMap(o=>{s.value=o.value;s.dispatchEvent(new Event('change'));return Array.from(document.querySelectorAll('#xlGuide [data-site]'),b=>b.dataset.site)})})()`);
 assert.deepEqual(ids.sort(),all.sort());
 await evaluate(`const s=document.querySelector('#xlDistrict');s.value='zone-rail-spur';s.dispatchEvent(new Event('change'))`);
 await tap('[data-site=T05]');
 assert(await evaluate(`document.querySelector('#xlGuide .brief').innerText.includes("T05")`));
 await evaluate('document.querySelector("#xlGuide").scrollTop=0');
 assert(await evaluate(`(()=>{
  const el=document.querySelector("#xlDistrict"),s=getComputedStyle(el),ctx=document.createElement("canvas").getContext("2d");
  ctx.font=s.font;
  return Array.from(el.options).every(o=>ctx.measureText(o.text).width+parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)+22<=el.clientWidth)
 })()`),"district title exceeds visible width");
 await snap('19-district');
 await tap('#xlClose');await tap('#go');await waitFor('!document.querySelector("#xlPad").hidden');
 assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("#xlPad button"),b=>b.innerText)'),['Left','Right','Tag','Brake','Gas']);
 await size(844,390);await pause(3100);
 await tap('#xlPad button:last-child',2100);
 const speed=await evaluate('texts["44,705"]');
 assert(parseFloat(speed)>0,'no acceleration '+speed);
 await snap('20-touch');
 await tap('#xlMapRun');
 await waitFor('document.querySelector("#xlGuide")?.open');
 const time=await evaluate('texts["285,705"]'); await pause(450);
 assert.equal(await evaluate('texts["285,705"]'),time);
 await tap('#xlClose');await tap('#xlPause');await waitFor('document.querySelector("#xlPause").innerText==="Resume"');
 await tap('#back');await waitFor('!document.querySelector("#xl article").hidden');
 assert.deepEqual(errors,[]);
 console.log(product,"390x844 -> 844x390 touch emulation. Seven district lists cover 24 sites plus W. T05 selected. Pressing Gas reached",speed,"Map held race clock at",time,"Pause and Plan passed.");
});
}finally{await server.close()}
