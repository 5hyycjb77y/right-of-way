// The trip as a player gets it: no test hooks, real keys and fingers, the game's own clock, real saves.
// node checks/across-start.mjs [page.html] [keys|cabs|touch|saves]   Each part stands alone and takes about half a minute.
import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {withChrome} from "./web.mjs";
const file=resolve(process.argv[2]??"dist/Across-the-Water.html"),only=process.argv[3];
if(!existsSync(file))throw Error("No page at "+file);
const out="checks/out/across-start";mkdirSync(out,{recursive:true});
const page=start=>pathToFileURL(file)+"?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&bench=constrained&start="+start;
const DIG="row.xl.north.r09.2",STORM="row.xl.s9.watershed.1";
const rows=[];
const text=sel=>`(document.querySelector(${JSON.stringify(sel)})?.textContent??"")`;
const speed=`parseInt(${text(".readout")}.replace("REV ",""))`;

const parts={
 async keys(p){
  await p.open("chester");
  await p.see("W drives off","kilometres an hour",async()=>{await p.down("KeyW");return p.until(speed+">8",15000)});
  await p.see("A steers left while W is held","",async()=>{await p.down("KeyA");return p.until(`/L \\d/.test(${text(".readout")})&&parseFloat(${text(".readout")}.split("L ")[1])>3`)});
  await p.up("KeyA");await p.up("KeyW");
  await p.see("S stops the truck","",async()=>{await p.down("KeyS");const ok=await p.until(speed+"===0||/REV/.test("+text(".readout")+")",12000);await p.up("KeyS");return ok});
  await p.until(speed+"===0",12000);
  await p.see("E steps out of the cab","",async()=>{await p.tap("KeyE");return p.until("document.querySelector('#free').classList.contains('walking')")});
  await p.see("E gets back in","",async()=>{await p.tap("KeyE");return p.until("!document.querySelector('#free').classList.contains('walking')")});
  await p.see("Escape pauses and carries on","",async()=>{await p.tap("Escape");const a=await p.until("document.querySelector('#free').classList.contains('paused')");await p.tap("Escape");return a&&await p.until("!document.querySelector('#free').classList.contains('paused')")});
  await p.see("Leaving the window pauses, with nothing left held","",async()=>{await p.down("KeyW");await p.until(speed+">3",12000);await p.run("window.dispatchEvent(new Event('blur'))");const a=await p.until("document.querySelector('#free').classList.contains('paused')");await p.up("KeyW");await p.tap("Escape");const b=await p.until(speed+"===0",15000);return a&&b});
 },
 async cabs(p){
  // This start puts you in the excavator, with the truck beside it.
  const cab=text("#free footer strong"),is=name=>p.until(`${cab}.includes("${name}")`),swap=name=>async()=>{await p.tap("KeyV");return is(name)};
  const track=()=>p.run(`Number((${text("#free .guide")}.match(/Tracks ([\\d.]+)/)??[])[1]??-1)`);
  await p.open("dig");
  await p.see("Starts in the excavator","",()=>is("Excavator"));
  const from=await track();
  await p.see("The excavator drives","from "+from+" m",async()=>{await p.down("KeyW");const end=Date.now()+15000;let at=from;while(at<from+.5&&Date.now()<end)at=await track();await p.up("KeyW");return from>=0&&at>=from+.5});
  await p.see("V moves to the truck","",swap("Dump truck"));
  await p.see("V moves back to the excavator","",swap("Excavator"));
  await p.see("K moves to the loader","",async()=>{await p.tap("KeyK");return p.until(`${text("#free .guide")}.includes("Mint ring")`)});
  await p.see("K comes back","",async()=>{await p.tap("KeyK");return p.until(`!${text("#free .guide")}.includes("Mint ring")`)});
  await p.see("V moves to the truck again","",async()=>{for(let i=0;i<2&&!await p.run(cab+".includes('Dump truck')");i++){await p.tap("KeyV");await p.until(cab+".includes('Dump truck')",2500)}return p.run(cab+".includes('Dump truck')")});
 },
 async touch(p){
  for(const [name,w,h] of [["upright",390,844],["sideways",844,390]]){
   await p.phone(w,h);await p.open("chester");
   const at=code=>p.run(`(()=>{const b=document.querySelector('[data-drive="${code}"]'),r=b?.getBoundingClientRect();return r&&{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,clear:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b}})()`);
   const gas=await at("KeyW"),left=await at("KeyA"),stop=await at("KeyS");
   await p.see(name+": all pedals are on screen, 44 px or more, nothing on top","",()=>[gas,left,stop].every(b=>b&&b.clear&&b.h>=44&&b.w>=44&&b.x>0&&b.x<w&&b.y>0&&b.y<h));
   if(!gas)continue;
   const nav=()=>p.run("JSON.stringify([...document.querySelectorAll('#free>nav button')].filter(b=>b.offsetParent).map(b=>[b.id||b.textContent,Math.round(b.getBoundingClientRect().x),Math.round(b.getBoundingClientRect().y)]))");
   const before=await nav();
   await p.touch([gas]);
   await p.see(name+": Gas drives off","",()=>p.until(speed+">8",15000));
   await p.touch([gas,left]);
   await p.see(name+": a second finger steers","",()=>p.until(`/L \\d/.test(${text(".readout")})`));
   const during=await nav();
   await p.see(name+": the top buttons stay put while you drive",during===before?"":"moved from "+before+" to "+during,()=>during===before);
   await p.touch([]);await p.touch([stop]);
   await p.see(name+": Brake stops the truck","",()=>p.until(speed+"===0||/REV/.test("+text(".readout")+")",12000));
   await p.touch([]);await p.until(speed+"===0",12000);
   if(name==="upright"){
    await p.see(name+": Exit cab works by touch","",async()=>{await p.press("#goWalk");return p.until("document.querySelector('#free').classList.contains('walking')")});
    const walk=()=>p.run(`(()=>{const r=document.querySelector('[data-walk="w"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    const a=await walk();await p.touch([a]);await p.pause(1300);const b=await walk();await p.touch([]);
    await p.see(name+": the walk button stays under your thumb",`moved ${Math.round(Math.hypot(b.x-a.x,b.y-a.y))} px`,()=>Math.hypot(b.x-a.x,b.y-a.y)<1);
   }
   await p.shot("touch-"+name);
  }
 },
 async saves(p){
  const note=text("#free .guide"),stored=k=>p.run(`localStorage.getItem(${JSON.stringify(k)})`),put=(k,v)=>p.run(`localStorage.setItem(${JSON.stringify(k)},${JSON.stringify(v)})`);
  await p.open("dig");await p.run("localStorage.clear()");await p.open("dig");
  let good;
  await p.see("Digging one bucket saves by itself","",async()=>{
   await p.tap("KeyV");await p.until(text("#free footer strong")+".includes('Excavator')");
   await p.down("KeyW");await p.pause(900);await p.up("KeyW");await p.tap("KeyC");
   const ok=await p.until(note+".includes('Saved')",15000);await p.pause(700);good=await stored(DIG);return ok&&!!good});
  if(!good)return;
  await p.see("Reloading brings it back","",async()=>{await p.open("dig");return await p.until(`/Restored|Saved/.test(${note})`)&&JSON.parse(await stored(DIG)).ground===JSON.parse(good).ground});
  for(const [name,raw] of [["scrambled","{not a save"],["cut in half",good.slice(0,good.length>>1)]]){
   await put(DIG,raw);await put(STORM,raw);
   await p.see(`A ${name} save: the game opens, says so, and leaves the file alone`,"",async()=>{
    await p.open("dig");const said=await p.until(`/unreadable|not saving|Session only/.test(${note})`);
    await p.tap("KeyV");await p.down("KeyW");await p.pause(1500);await p.up("KeyW");
    return said&&await stored(DIG)===raw});
  }
  await put(DIG,good);await p.run(`localStorage.removeItem(${JSON.stringify(STORM)})`);
  await p.see("The good save still opens afterwards","",async()=>{await p.open("dig");return p.until(`/Restored|Saved/.test(${note})`)});
 },
};

for(const [part,run] of Object.entries(parts)){
 if(only&&only!==part)continue;
 await withChrome(async({call,evaluate,pause,errors})=>{
  const p={
   pause,run:evaluate,
   async until(expr,ms=8000){const end=Date.now()+ms;while(Date.now()<end){if(await evaluate("!!("+expr+")").catch(()=>false))return true;await pause(60)}return false},
   async open(start){
    const t=Date.now();await call("Page.navigate",{url:"about:blank"});await call("Page.navigate",{url:page(start)});
    const ok=await p.until(`location.search.endsWith("start=${start}")&&document.querySelector('#free .readout')&&!document.querySelector('#free').hidden&&${text("#free .prompt")}`,90000);
    if(!ok)throw Error("The page never opened at "+start);
    rows.push([part,true,`opens at ${start}`,((Date.now()-t)/1000).toFixed(1)+" s"]);
   },
   down:code=>call("Input.dispatchKeyEvent",{type:"keyDown",code,key:code==="Escape"?code:code.slice(-1).toLowerCase()}),
   up:code=>call("Input.dispatchKeyEvent",{type:"keyUp",code,key:code==="Escape"?code:code.slice(-1).toLowerCase()}),
   async tap(code){await p.down(code);await pause(50);await p.up(code)},
   async phone(width,height){await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:2,mobile:true});await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5})},
   fingers:0,
   async touch(points){const type=!points.length?"touchEnd":points.length>p.fingers?"touchStart":"touchMove";p.fingers=points.length;await call("Input.dispatchTouchEvent",{type,touchPoints:points.map(({x,y},id)=>({x,y,id}))})},
   async press(sel){const r=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await p.touch([r]);await pause(60);await p.touch([])},
   async shot(name){writeFileSync(`${out}/${name}.jpg`,Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:75})).data,"base64"))},
   async see(name,detail,test){let ok=false,why=detail;try{ok=!!await test()}catch(e){why=String(e.message??e)}
    if(!ok){why+=" | screen says: "+(await evaluate(text("#free .readout")+"+' / '+"+text("#free .prompt")+"+' / '+"+text("#free .guide")).catch(()=>"?")).slice(0,200);await p.shot(part+"-FAIL-"+rows.length).catch(()=>{})}
    rows.push([part,ok,name,why])},
  };
  await call("Emulation.setFocusEmulationEnabled",{enabled:true});
  try{await run(p)}catch(e){rows.push([part,false,"the part finished",String(e.message??e)])}
  const bad=errors.splice(0);if(bad.length)rows.push([part,false,"no page errors",bad.join("; ").slice(0,300)]);
 });
}
rows.sort((a,b)=>a[1]-b[1]);
for(const [part,ok,name,why] of rows)console.log(ok?"ok  ":"FAIL",part.padEnd(5),name,why?"("+why+")":"");
writeFileSync(`${out}/${only??"all"}.json`,JSON.stringify(rows,null,1));
const failed=rows.filter(r=>!r[1]).length;console.log(`${rows.length-failed} passed, ${failed} failed`);process.exitCode=failed?1:0;
