import {startServer,withChrome} from "./web.mjs";
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
const server=await startServer();
try{
 await withChrome(async({call,evaluate,waitFor,errors})=>{
  await call("Page.navigate",{url:server.origin+"/?map=works-xl&mode=solo&shift=free&pick=flatbed&start=access&intro=0&test=1&bench=constrained&tier=low"});
  await waitFor("!!window.hero && document.querySelector('#bayLab')?.open",15000).catch(async e=>{console.error(errors,await evaluate("document.body.innerText.slice(-500)"));throw e});
  const read=()=>evaluate("document.querySelector('#bayLab output').textContent");
  const choose=(id,i)=>evaluate(`(()=>{const s=document.getElementById("${id}");s.selectedIndex=${i};s.dispatchEvent(new Event('change',{bubbles:true}));hero.stepTicks(1)})()`);
  const key=async(code,down)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.slice(-1).toLowerCase()});
  const tap=async code=>{await key(code,true);await key(code,false)};
  const snap=async name=>{
   mkdirSync('checks/out/access',{recursive:true});
   writeFileSync("checks/out/access/"+name+".jpg",Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:84})).data,"base64"));
  };
  console.log(await read());await snap("bay");assert.match(await read(),/hands/);
  await choose("bayHousing",1);assert.match(await read(),/35 mm/);
  assert.match(await evaluate("document.querySelector('#bayEstimate').textContent"),/within span/);
  await evaluate("const field=document.getElementById('bayHeight');field.value=1650;field.dispatchEvent(new Event('input'))");
  assert.match(await evaluate("document.querySelector('#bayEstimate').textContent"),/short/);
  await choose("bayProfile",1);assert.match(await read(),/controller/);
  await choose("bayHousing",2);assert.match(await read(),/4 mm/);
  await choose("bayCart",1);await choose("bayDir",1);assert.match(await read(),/cart/);
  await choose("bayCart",2);assert.match(await read(),/4 mm/);
  await choose("bayProfile",4);assert.match(await read(),/No geometry/);
  await choose("bayProfile",0);
  assert.equal(await evaluate("hero.stepTicks(60).tick"),0);
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate("hero.stepTicks(0)");await snap("phone");
  await evaluate("document.querySelector('#bayLab button').click()");await tap("KeyE");
  const p=await evaluate("hero.stepTicks(1).station.walk");assert(p);
  await tap("KeyL");assert(await evaluate("document.querySelector('#bayLab').open"));
  await evaluate("document.querySelector('#bayLab button').click()");
  assert.deepEqual(await evaluate("hero.stepTicks(0).station.walk"),p);
  console.log("Bay C live checks, frozen tick, exit and on-foot return passed");
 });
}finally{await server.close()}
