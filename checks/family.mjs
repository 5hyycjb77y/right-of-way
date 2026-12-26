import {withChrome} from "./web.mjs";
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
await withChrome(async({call,evaluate,waitFor,pause,errors})=>{
 const shot=async name=>{await pause(530);writeFileSync("family/"+name+".jpg",Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:93})).data,"base64"))}
 const set=(width,height)=>call("Emulation.setDeviceMetricsOverride",{width,height,mobile:width<500,deviceScaleFactor:1});
 const click=async id=>evaluate("document.querySelector('"+id+"').click()");
 await set(1280,800);await call("Page.navigate",{url:pathToFileURL("Right-of-Way.html").href+"?intro=0&map=works-xl&mode=solo&shift=free"});
 await waitFor("document.querySelector('#castHarbour')?.open",26000);
 await shot('group');
 const onFoot=()=>evaluate("document.getElementById('free').classList.contains('walking')");
 const escape=async()=>{
  for(const type of ["keyDown","keyUp"])await call("Input.dispatchKeyEvent",{type,key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await waitFor("!document.querySelector('#castHarbour').open");
 };
 await click(".names button:nth-child(3)");await click("#cancelCast");
 assert.equal(await onFoot(),false);
 await click("#pickFamily");await escape();assert.equal(await onFoot(),false);
 await click("#pickFamily");
 for(const [i,n] of ['Arthur','Esme','Aly','Ethel'].entries()){
  if(!i)await click("#castHarbour .sets button:nth-child(2)");
  if(i)await click("#family");
  if(i===2)await set(390,844);
  if(i===3)await set(1280,800);
  await click(".names button:nth-child("+(i+1)+")");
  if(i===2)await shot('phone');
  await click("#playCast");
  await waitFor("document.querySelector('#stairName').textContent.includes('"+n+"')");
  await click("#family");await click("#after");await escape();
  assert.equal(await onFoot(),true);
  assert((await evaluate("document.querySelector('#stairName').textContent")).includes(n));
  await click('#sayHi');await shot(n+'-back');
  console.log(n,await evaluate("document.querySelector('#stairName').textContent"));
  if(i===0){
   await call("Input.dispatchMouseEvent",{type:"mousePressed",x:290,y:300,button:"left",clickCount:1});
   await call("Input.dispatchMouseEvent",{type:"mouseMoved",x:739,y:300,buttons:1,button:"left"});
   await call("Input.dispatchMouseEvent",{type:"mouseReleased",x:739,y:300,button:"left",clickCount:1});
   await click('#sayHi');await shot(n+'-wave');
  }
 }
 await click('#goDrive');await pause(400);assert(await evaluate("!document.getElementById('free').classList.contains('walking')"));
 for(let j=0;j<20;j++){
  await click('#pickFamily');await waitFor("document.querySelector('#castHarbour').open");
  await click('#prior');await click('#cancelCast');assert.equal(await onFoot(),false);
 }
 assert.deepEqual(errors,[]);
})
