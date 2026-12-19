import assert from "node:assert/strict";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {gzipSync,inflateSync} from "node:zlib";
import {startServer,withChrome} from "./web.mjs";

const folder="checks/out/cine";
mkdirSync(folder,{recursive:true});
const perf=process.argv.includes("--cine"),rows=[];
const manifest=JSON.parse(readFileSync("dist/web/manifest.json"));
const site=JSON.parse(inflateSync(readFileSync("dist/web/"+manifest.assets["works/site.bin"])));
const elements=Object.values(site.model.elements),count=k=>elements.filter(e=>e.kind===k).length;
const modelLine=elements.length+" elements · "+count("wall")+" walls · "+count("slab")+" slabs · "+count("civil.grading_surface")+" TIN";
let assets=[];
const server=await startServer();
const instrument=`window.shaderCounts={compileShader:0,linkProgram:0};
for(const name of Object.keys(shaderCounts)){
 const proto=WebGL2RenderingContext.prototype,fn=proto[name];
 proto[name]=function(...args){
  if(window.__cine?.ended&&this.canvas.id==="scene")shaderCounts[name]++;
  return fn.apply(this,args);
 };
}`;
function wire(files){
 return files.reduce((bytes,f)=>{
  const path=new URL(f.name).pathname;
  if(!path.startsWith("/assets/"))return bytes;
  const data=readFileSync("dist/web"+path);
  return bytes+(/\.(js|css|json)$/.test(path)?gzipSync(data).length:data.length);
 },0);
}
async function session(tier,rate,kind,warm=false){
 await withChrome(async({call,evaluate,waitFor,pause,errors})=>{
  const nav=async path=>{
   await call("Page.navigate",{url:"about:blank"});
   await pause(60);
   await call("Page.navigate",{url:server.origin+"/"+path});
  };
  await call("Page.addScriptToEvaluateOnNewDocument",{source:instrument});
  await call("Emulation.setCPUThrottlingRate",{rate});
  const gp="?mode=solo&shift=prix&map=works&tier="+tier;
  const absent="!document.getElementById('cineHud')&&!document.getElementById('cineSheet')";
  const grid="document.getElementById('gp')&&document.getElementById('stage')?.hidden&&"+absent;
  const check=async expr=>await waitFor("Boolean(window.__cine?.error||("+expr+"))",70000);
  const snap=async name=>writeFileSync(folder+"/"+name+".png",Buffer.from((await call("Page.captureScreenshot",{format:"png"})).data,"base64"));
  if(kind==="bypass"){
   await nav("?room=TEST42&cine=1");
   await waitFor("!!document.getElementById('net')");
   assert(await evaluate("!window.__cine&&!performance.getEntriesByType('resource').some(r=>r.name.includes('chunk-intro-'))"));
   await nav(gp+"&intro=0");await waitFor(grid);
   assert(await evaluate("!window.__cine"));
   console.log("Room and disabled intro bypass passed",Math.round(await evaluate("performance.now()")),"ms to grid with intro off");
   return;
  }
  // Pin the motion preference both ways: a host with Reduce Motion on would otherwise shorten every intro.
  await call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:kind==="reduced"?"reduce":"no-preference"}]});
  if(kind==="crossdock"){
   await nav("?mode=solo&map=crossdock&shift=capture-the-beacon&tier=low&cine=1");
   await check("window.__cine?.ended");
   const m=await evaluate("window.__cine");
   assert(!m.error&&m.arena==="crossdock"&&m.steps===0&&m.lit===0&&m.elapsed>=6);
   await waitFor("window.row?.ready&&!document.getElementById('hud').hidden");
   console.log("Crossdock cut passed");return;
  }
  if(kind==="returning"){
   await call("Page.addScriptToEvaluateOnNewDocument",{source:`if(location.protocol==="http:")localStorage.setItem("row-v3-access-v1",JSON.stringify({soundEnabled:false}))`});
   await nav("?tier=low&cine=1&cineSpeed=4");
   await waitFor("window.row?.ready");
   const watch="document.getElementById('watchIntro').click()";
   await evaluate(watch);
   await waitFor("window.__cine?.ended&&!document.getElementById('lobby').hidden");
   assert(await evaluate("window.__cine.clear&&!window.__cine.skipped&&!document.getElementById('gp')"));
   assert(await evaluate("window.__cine.sound==='muted'&&!performance.getEntriesByType('resource').some(r=>/\\.(ogg|m4a)$/.test(r.name))"));
   await evaluate(watch);
   await waitFor("document.querySelector('#cineDisableBtn')?.hidden===false");
   await evaluate("document.getElementById('cineDisableBtn').click()");
   await waitFor("!document.getElementById('lobby').hidden");
   await nav("?tier=low");
   await waitFor("window.row?.ready");
   assert(await evaluate("!document.getElementById('cineToggle').checked"));
   await evaluate("document.getElementById('solo').click()");
   await waitFor(grid);assert(await evaluate("!window.__cine"));
   console.log("Watch intro, garage return and persistent opt-out passed");return;
  }
  const pass=warm?"warm":"cold";
  {
   server.resetBytes();
   await nav("?tier="+tier);
   await waitFor("window.row?.ready&&!document.getElementById('solo').disabled");
   const menu=server.getBytes();assert(menu<=135*1024,"Menu bytes "+menu);
   // Prime only the immutable URLs requested by this tier's cold run in
   // a fresh browser. Keep JS execution, GPU state and storage cold.
   if(warm)await evaluate("Promise.all("+JSON.stringify(assets)+".map(async u=>(await fetch(u)).arrayBuffer())).then(()=>true)");
   await evaluate("window.playAt=performance.now();document.getElementById('solo').click()");
   await check("window.__cine?.elapsed>=1.9");
   const boot=await evaluate("window.__cine");
   assert(!boot.error,boot.error);
   assert.equal(boot.bootLines.length,5);
   assert(boot.bootLines.every(l=>l.ok&&l.ms>0&&l.fnName));
   assert.equal(boot.bootLines.find(l=>l.id==="MODEL")?.value,modelLine);
   assert.deepEqual(boot.bootLines.map(l=>l.id).sort(),["BAY","LIGHTS","MODEL","SHEET","SIGHT"]);
   assert(boot.svgBytes>100000);
   if(kind==="skip"){
    assert(await evaluate("!!document.querySelector('#cineSheet svg')"),"no cine sheet at elapsed "+await evaluate("window.__cine.elapsed"));
    await check("window.__cine.elapsed>=3");
    await call("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32});
    await call("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32});
    assert(await evaluate(absent));
   }else if(kind==="full"&&!perf&&tier==="low"){
    await snap("01-sheet");
    for(const [at,name] of [[5,"02-rise"],[17.5,"05-bay"],[22.9,"06-towers"],[24.7,"07-title"]]){
     await check("window.__cine.elapsed>="+at);await snap(name);
    }
   }
   await check(grid);const start=await evaluate("performance.now()");
   await pause(2200);
   const m=await evaluate("window.__cine");
   assert(!m.error,m.error);assert(m.ended);assert.equal(m.skipped,kind==="skip");
   const counts=await evaluate("window.shaderCounts"),play=await evaluate("window.playAt");
   const files=await evaluate("performance.getEntriesByType('resource').filter(r=>r.startTime>=window.playAt).map(r=>({name:r.name,start:r.startTime,end:r.responseEnd,size:r.transferSize}))");
   assert(!files.some(f=>f.name.includes("worker-model-")));
   if(kind==="full"&&!warm)assets=[...new Set(files.map(f=>new URL(f.name).pathname).filter(p=>p.startsWith("/assets/")))];
   if(kind==="full"){
    assert.equal(m.steps,44);assert(m.clear&&m.angle===88);assert.equal(m.lit,3);
    assert(!m.played.some(id=>/blocked|knockout|sting.lock/.test(id)));
    assert(m.sound==="locked"||m.sound==="muted"||m.played.some(id=>id.includes("cue.boot")));
   }
   const sort=m.frames.slice().sort((a,b)=>a-b),p=q=>Math.round(sort[Math.ceil(sort.length*q)-1]*10)/10;
   let elapsed=0;
   const stalls=m.frames.flatMap(ms=>{elapsed+=ms;return ms>50?[[Math.round(elapsed-ms),Math.round(ms)]]:[]});
   const row={kind,tier,rate,pass,menu,elapsed:m.elapsed,readyAt:Math.round(m.readyAt-m.firstPaint),msToSheet:Math.round(m.firstPaint-play),msToLit:Math.round(m.litFrame-play),
    firstShotGz:wire(files.filter(f=>f.end<=m.firstPaint&&f.size)),flightGz:wire(files.filter(f=>f.end>m.firstPaint&&f.end<=m.ended&&f.size)),
    toGrid:Math.round(start-play),afterEnd:Math.round(start-m.ended),p50:p(.5),p95:p(.95),p99:p(.99),max:p(1),over50:sort.filter(x=>x>50).length,
    ...counts,steps:m.steps,circuits:m.lit,sound:m.sound,stalls};
   console.log(JSON.stringify(row));rows.push(row);
   if(kind==="reduced"){
    assert(m.elapsed>=6&&m.elapsed<=6.5,"Reduced duration "+m.elapsed);
    assert.deepEqual(m.stills,[9.8,26],"Both reduced-motion views must paint");
   }
   if(kind==="full"&&!perf){
    assert.equal(counts.compileShader,0);assert.equal(counts.linkProgram,0);
    assert(row.firstShotGz<=2.2*1048576);
    assert(row.afterEnd<=350,"Grid handoff exceeded 350 ms");
    assert(!files.some(f=>f.name.endsWith(".glb")&&f.start<m.firstPaint+3499));
   }
   assert.deepEqual(errors,[]);
  }
 });
}
try{
 if(perf){
  for(const tier of ["low","constrained"]){
   await session(tier,1,"full");
   await session(tier,1,"full",true);
   await session(tier,4,"full");
  }
  await session("low",1,"skip");await session("low",1,"bypass");
  for(const r of rows.filter(r=>r.kind==="full")){
   const misses=[];
   if(r.over50>(r.rate===1?0:1))misses.push(r.over50+" frames over 50 ms");
   if(r.p95>18)misses.push("p95 "+r.p95+" ms");
   if(r.compileShader||r.linkProgram)misses.push("post-start shader work");
   if(misses.length)console.warn("Budget missed",r.tier,r.pass,r.rate+"x",misses.join(", "));
  }
 }else{
  for(const mode of ["skip","full","reduced","crossdock","bypass","returning"])await session("low",1,mode);
  await session("constrained",1,"full");
  console.log("cine gate ok");
 }
}finally{
 await server.close();
 writeFileSync(folder+(perf?"/performance.json":"/gate.json"),JSON.stringify(rows,null,2));
}
