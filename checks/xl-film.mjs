// The XL Map's opening film: it fills the wait and never adds to one that has been seen before.
import {startServer,withChrome} from "./web.mjs";
import assert from "node:assert/strict";
const server=await startServer(),drive="/?map=works-xl&mode=solo&shift=free&pick=flatbed&start=west&tier=low";
try{
 await withChrome(async({call,evaluate,waitFor,errors})=>{
  const up="!!document.getElementById('xlFilm')",inside="!document.getElementById('xlFilm')&&!!document.getElementById('free')",ready="document.querySelector('#xlFilm output')?.textContent==='The map is ready'";
  const open=async(path,motion="no-preference")=>{await call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:motion}]});await call("Page.navigate",{url:"about:blank"});await call("Page.navigate",{url:server.origin+path})};
  // First visit: it holds on a finished map until someone comes in, and no key or tap reaches the truck behind it.
  await open(drive);await waitFor(ready,60000);
  assert.equal(await evaluate("document.querySelector('#xlFilm button').textContent"),"Start");
  await waitFor("document.querySelector('#xlFilm').classList.contains('film')&&document.querySelector('#xlFilm video').currentTime>.2",15000);
  await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w"});await call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyW",key:"w"});
  await waitFor(inside,5000);
  // Second visit: straight in.
  await open(drive);await waitFor(up,20000);await waitFor(inside,60000);
  assert(await evaluate("JSON.parse(localStorage.getItem('row.cine.v1')).flight"));
  // Motion off: stills, never a playing film.
  await evaluate("localStorage.removeItem('row.cine.v1')");
  await open(drive,"reduce");await waitFor(ready,60000);await waitFor("document.querySelector('#xlFilm').classList.contains('film')",15000);
  assert(await evaluate("document.querySelector('#xlFilm video').paused"));
  await evaluate("document.querySelector('#xlFilm button').click()");await waitFor(inside,5000);
  // Turned off, or asked for without it.
  await open(drive+"&intro=0");await waitFor("!!document.getElementById('free')",60000);assert(!await evaluate(up));
  await evaluate("localStorage.setItem('row.cine.v1','{\"disabled\":true}')");
  await open(drive);await waitFor("!!document.getElementById('free')",60000);assert(!await evaluate(up));
  assert.deepEqual(errors,[]);
  console.log("XL film: first visit waits for you, second goes straight in, stills with motion off, none when turned off");
 });
}finally{await server.close()}
