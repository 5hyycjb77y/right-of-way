// The switch on the built page. Same keys in every setting, from the top of the quay to the gate. Written before measuring:
//  the truck and everything else end in exactly the same state whichever words are showing;
//  at the gate, on green, foot down and stopped, and again 5 s after letting go, near says why and today's words go back to "Green";
//  trial=1..4 holds one of each in each pair, and nothing on the page says which.
// zsh heavy.sh node checks/words-page.mjs <page.html> [out-dir] [early|quick]   early lets the gas go one tick sooner in one setting. It must go red. quick leaves out the four trials.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {withChrome} from "./web.mjs";
const page=resolve(process.argv[2]??"dist/Across-the-Water.html"),out=process.argv[3]??"checks/out/words-page",early=process.argv[4]==="early",quick=process.argv[4]==="quick";
mkdirSync(out,{recursive:true});
const base="?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&resume=off",got={};
await withChrome(async({call,evaluate,waitFor,errors})=>{
 await call("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 const line=()=>evaluate("document.querySelector('#free .prompt').textContent");
 const shot=async name=>writeFileSync(out+"/"+name+".jpg",Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:78})).data,"base64"));
 const drive=keys=>evaluate("hero.driveKeys("+JSON.stringify(keys)+").tick");
 for(const [name,extra] of [["job",""],["near","&say=near"],["side","&say=near&side=on"],["t1","&trial=1"],["t2","&trial=2"],["t3","&trial=3"],["t4","&trial=4"]].slice(0,quick?3:7)){
  await call("Page.navigate",{url:"about:blank"});await evaluate("1");
  await call("Page.navigate",{url:pathToFileURL(page).href+base+"&from=quay"+extra});await waitFor("!!window.hero",90000);
  await evaluate("localStorage.clear()");await call("Page.navigate",{url:"about:blank"});await call("Page.navigate",{url:pathToFileURL(page).href+base+"&from=quay"+extra});await waitFor("!!window.hero",90000);
  const r=got[name]={};
  await drive([[620,1,0]]);r.red=await line();
  await drive([[1500,0,0]]);r.green=await line();
  await drive(early&&name==="near"?[[239,1,0],[1,0,0]]:[[240,1,0]]);r.held=await line();await shot(name+"-held");
  await drive([[300,0,0]]);r.lifted=await line();
  r.state=JSON.stringify(await evaluate("(()=>{const {cameras,...s}=hero.state();return s})()"));
  r.told=await evaluate("/trial|say=|\\bnear\\b/i.test(document.body.innerText)");
  const u=JSON.parse(r.state).units[0];console.log(name.padEnd(5),"E",(u.pose.x/1000).toFixed(2),"N",(u.pose.y/1000).toFixed(2),"| red:",r.red,"| green:",r.green,"| held:",r.held,"| let go:",r.lifted);
 }
 // The very start, at Station 9.
 await call("Page.navigate",{url:"about:blank"});await call("Page.navigate",{url:pathToFileURL(page).href+base});await waitFor("!!window.hero",90000);
 await drive([[1,0,0]]);const first=await line();await shot("start");await drive([[100,-1,0],[60,0,0]]);const then=await line();console.log("start |",first,"| after 100 ticks back |",then);
 assert.match(first,/^Back up first/);assert.match(then,/^Far enough/);
 assert.deepEqual(errors,[]);
});
for(const [name,r] of Object.entries(got)){assert.equal(r.state,got.job.state,name+" ended in a different state from today's words");assert.ok(!r.told,name+": the page says which words it picked")}
assert.match(got.near.held,/Check your line$/);assert.equal(got.near.lifted,got.near.held);assert.match(got.job.lifted,/Green/);
assert.match(got.side.held,/Check your line · Too far left$/);
const kind=r=>/Check your line/.test(r.lifted)?"near":"job";
if(!quick){assert.notEqual(kind(got.t1),kind(got.t2));assert.notEqual(kind(got.t3),kind(got.t4))}
console.log(quick?"Same state in all three.":"Same state in all seven. One of each in both pairs. The page gives nothing away.");
