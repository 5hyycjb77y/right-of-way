// The five folding doors on the built page: drive in and out of bay 3, take a door over by key and by touch, walk through one, and come back to a saved drive.
// node checks/bay-doors.mjs [page] [folder for pictures]
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {withChrome} from "./web.mjs";
const [page="ROW-Quick.html",out="checks/out/bay-doors"]=process.argv.slice(2),dir=resolve(out);mkdirSync(dir,{recursive:true});
await withChrome(async({call,evaluate,waitFor,errors})=>{
 const snap=async name=>{const {data}=await call("Page.captureScreenshot",{format:"jpeg",quality:86});writeFileSync(join(dir,name+".jpg"),Buffer.from(data,"base64"))};
 const load=async(more="")=>{await call("Page.navigate",{url:pathToFileURL(resolve(page)).href+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed&bench=constrained&test=1"+more});await waitFor("!!window.hero",90000);await step(1)};
 const key=(code,down=true)=>call("Input.dispatchKeyEvent",{type:down?"keyDown":"keyUp",code,key:code.slice(-1).toLowerCase()}),tap=async code=>{await key(code);await key(code,false)};
 const step=async(n,k)=>{if(k)await key(k);const s=await evaluate("hero.stepTicks("+n+")");if(k)await key(k,false);return s};
 const card=()=>evaluate("(()=>{const b=document.getElementById('bayDoor'),r=b.getBoundingClientRect(),k=b.querySelector('button').getBoundingClientRect();return {shown:!!r.width,says:b.querySelector('.says').textContent,button:b.querySelector('button').textContent,box:[r.left,r.top,r.right,r.bottom],high:k.height}})()");
 const until=async(ok,k,name,n=60,by=20)=>{let s;for(let i=0;i<n;i++){s=await step(by,k);if(ok(s))return s}await snap("stuck");throw Error("never "+name+" "+JSON.stringify([s.units[0],s.doors,s.station.walk]))};
 await load();await snap("1-street");
 let s=await until(s=>s.doors[2].q>.2,"KeyW","opened");let c=await card();assert(c.shown);assert.match(c.says,/^Bay 3 door · opening 83% for the yard flatbed$/);await snap("2-opening");
 s=await until(s=>s.units[0].pose.y>45000,"KeyW","went in");await snap("3-through");
 s=await until(s=>s.units[0].pose.y>52500,"KeyW","parked");s=await until(s=>s.doors.every(d=>!d.q),"","shut",80);c=await card();assert.match(c.says,/shut/);await snap("4-parked-shut");
 await tap("KeyO");await tap("KeyO");c=await card();assert.match(c.says,/held shut/);assert.match(c.button,/^O/);
 s=await step(200,"KeyS");assert(s.units[0].pose.y>49500&&s.doors[2].q===0);await snap("5-held-shut");console.log("held shut, reversing at it:",s.units[0].notice,"|",c.says,"|",c.button);
 await tap("KeyO");s=await until(s=>s.units[0].pose.y<34000,"KeyS","came out");await until(s=>s.doors.every(d=>!d.q),"","shut behind it",80);await snap("6-out-shut");
 // Let go of the pedal while the door is still opening: it finishes opening, then shuts by itself.
 await load("#let-go");s=await until(s=>s.doors[2].q>.1&&s.doors[2].q<.5,"KeyW","began to open",200,5);const asked=s.doors[2].target;let most=0;
 for(let i=0;i<120;i++){s=await step(5);most=Math.max(most,s.doors[2].q)}
 assert(most>=asked-.002&&asked>.5,"let go at the door and it only opened "+most.toFixed(3)+" of "+asked.toFixed(3));await snap("6b-let-go");
 await until(s=>s.doors.every(d=>!d.q),"","shut after waiting",120);console.log("let go of W while it opened: it still opened to",most.toFixed(3));
 await load("#on-foot");await until(s=>s.units[0].pose.y>14000,"KeyW","came near",30,10);
 // On foot. The door opens for whoever walks up to it.
 await step(200);await until(s=>s.units[0].v===0,"","stopped");await tap("KeyE");s=await step(1);assert(s.station.walk);
 const goTo=async(axis,to,name)=>{for(let i=0;i<60;i++){const p=(await step(0)).station.walk,d=to-p[axis];if(Math.abs(d)<.1)return;await step(Math.max(1,Math.min(60,Math.round(Math.abs(d)*26))),"Key"+(axis==="x"?d>0?"D":"A":d>0?"W":"S"))}await snap("stuck");throw Error("on foot, never "+name+" "+JSON.stringify((await step(0)).station.walk))};
 await goTo("y",42,"near the wall");await goTo("x",68.1,"in front of bay 2");await snap("7-on-foot");c=await card();assert(c.shown);console.log("on foot:",c.says);
 await goTo("y",50,"through the door");s=await step(1);await snap("8-inside");await goTo("y",54,"inside");await until(s=>s.doors.every(d=>!d.q),"","shut",80);await snap("9-hall");
 await goTo("y",43,"out again");console.log("walked in and out of bay 2");
 // Closed in the doorway and opened again, the way a family would.
 const base="&start=dig-west";await load(base+"#fresh");await until(s=>s.units[0].pose.y>44500&&s.doors[2].q>.5,"KeyW","reached the doorway");await tap("KeyO");const was=await step(0);
 await call("Page.navigate",{url:"about:blank"});await call("Page.navigate",{url:pathToFileURL(resolve(page)).href+"?intro=0&map=works-xl&mode=solo&shift=free&pick=flatbed&bench=constrained&test=1"+base});await waitFor("!!window.hero",90000);
 const now=await step(0);assert.deepEqual(now.units[0].pose,was.units[0].pose);assert.deepEqual(now.doors.map(d=>[d.q,d.hold,d.target]),was.doors.map(d=>[d.q,d.hold,d.target]));console.log("closed and opened in the doorway: truck and doors where they were, door 3 at",now.doors[2].q.toFixed(3),now.doors[2].hold);
 // A phone.
 await call("Emulation.setDeviceMetricsOverride",{width:844,height:390,deviceScaleFactor:2,mobile:true});await call("Emulation.setTouchEmulationEnabled",{enabled:true});
 await load("&touch=1");await until(s=>s.units[0].pose.y>14000,"KeyW","came near",30,10);await step(60);c=await card();assert(c.shown&&c.high>=44,JSON.stringify(c));assert(c.box[0]>=0&&c.box[2]<=844&&c.box[3]<=390,JSON.stringify(c));assert(!/^O/.test(c.button));
 const over=await evaluate("(()=>{const r=document.querySelector('#bayDoor button').getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return e?.closest('#bayDoor')?'':e?.id||e?.className||'nothing'})()");await snap("10-phone");assert.equal(over,"","something covers the button: "+over);
 const [l,t,r,b]=c.box,at={x:(l+r)/2,y:b-20};await call("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[at]});await call("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
 s=await step(5);assert.equal(s.doors[2].hold,"open");await snap("11-phone-held");console.log("touch:",(await card()).says,"|",(await card()).button);
 // What else sits on the screen there.
 console.log("card overlaps:",await evaluate("(()=>{const b=document.getElementById('bayDoor').getBoundingClientRect();return [...document.querySelectorAll('#free *')].filter(e=>!e.closest('#bayDoor')&&!e.querySelector('#bayDoor')&&e.childElementCount===0&&e.textContent.trim()).filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width&&s.visibility!=='hidden'&&r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top}).map(e=>(e.id||e.className||e.tagName)+':'+e.textContent.trim().slice(0,30))})()"));
 // The lab measures an open bay and starts in a doorway.
 await call("Emulation.setTouchEmulationEnabled",{enabled:false});await call("Emulation.setDeviceMetricsOverride",{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await load("&start=access");s=await step(1);assert(s.doors[2].q>.8);await snap("12-access");
 assert.deepEqual(errors,[]);console.log("Bay doors page pass");
});
