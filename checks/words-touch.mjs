// Fingers on a phone-sized page. Real touch events, and the game stepped exactly between them. Written before measuring:
//  places   each button is at one spot for as long as you are in the cab, and at one spot for as long as you are on foot. One with nothing to do is grey, not gone.
//  size     every button is 44 px or more both ways, 8 px or more from the next, with nothing on top of it.
//  fingers  Gas and Left work together. Sliding off and lifting lets go. A tap that ends somewhere else presses nothing.
//  map      it opens in a corner, clear of the truck, its names are 13 px or more and do not touch, and pressing one gives words and leaves it open.
//  window   the window goes away mid-press and the page never hears the fingers lift: the truck coasts to a stop, and Gas works again.
// zsh heavy.sh node checks/words-touch.mjs <page.html> [out-dir] [gone|slide]
// Planted faults: gone takes the grey buttons away again. The page from before this check fails places, size and window.
import {mkdirSync,writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {withChrome} from "./web.mjs";
const page=resolve(process.argv[2]??"dist/Across-the-Water.html"),out=process.argv[3]??"checks/out/words-touch",fault=process.argv[4];
mkdirSync(out,{recursive:true});
const screens=[["phone",390,844,true],["sideways",844,390,true],["desk",1440,900,false]].filter(s=>!["phone","sideways","desk"].includes(fault)||s[0]===fault);
const query="?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&start=dig-west&bench=constrained&test=1&resume=off",rows=[],shots={};
const gap=(a,b)=>Math.max(a.x-b.x-b.w,b.x-a.x-a.w,a.y-b.y-b.h,b.y-a.y-a.h);
const see=(name,ok,why="")=>{rows.push([!!ok,name,why])};
const LIST=`[...document.querySelectorAll('#free>nav button,#free>nav select,#free .elsewhere button,#free .cam-bar button,#free .walk-buttons button,#free #pedals button,#free #apron button')].map(b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,top=document.elementFromPoint(x,y);
 return {id:b.id||(b.dataset.walk?'walk-'+b.dataset.walk:b.dataset.drive)||b.textContent.trim().split(/[ 　]/)[0],x:+r.x.toFixed(2),y:+r.y.toFixed(2),w:+r.width.toFixed(2),h:+r.height.toFixed(2),grey:b.disabled||b.inert||getComputedStyle(b).pointerEvents==='none',clear:top===b||b.contains(top)}}).filter(b=>b.w>0)`;
await withChrome(async({call,evaluate,waitFor,pause,errors})=>{
 const at=id=>evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(id)});if(!b)return null;const r=b.getBoundingClientRect();return r.width?{x:r.x+r.width/2,y:r.y+r.height/2}:null})()`);
 const state=()=>evaluate("(()=>{const s=hero.state(),u=s.units[0];return {tick:s.tick,v:u.v,steer:u.steer,x:u.pose.x,y:u.pose.y,paused:s.paused,foot:document.querySelector('#free').classList.contains('walking'),line:document.querySelector('#free .prompt')?.textContent}})()");
 const step=n=>evaluate(`hero.stepTicks(${n}).tick`);
 let down=0;
 const touch=async points=>{const type=!points.length?"touchEnd":points.length>down?"touchStart":"touchMove";down=points.length;await call("Input.dispatchTouchEvent",{type,touchPoints:points.map(({x,y},id)=>({x,y,id}))});await pause(40)};
 const tap=async(id,settle=420)=>{const p=typeof id==="string"?await at(id):id;if(!p)return false;await touch([p]);await pause(50);await touch([]);await pause(settle);await step(1);return true};
 const shot=async name=>writeFileSync(out+"/"+name+".jpg",Buffer.from((await call("Page.captureScreenshot",{format:"jpeg",quality:76})).data,"base64"));
 const look=async(screen,mode,name)=>{(shots[screen]??={})[mode+"/"+name]=await evaluate(LIST);await shot(screen+"-"+name)};
 const open=async(w,h,mobile,start="dig-west")=>{
  await call("Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:mobile?2:1,mobile});
  await call("Emulation.setTouchEmulationEnabled",{enabled:mobile,maxTouchPoints:5});
  await call("Page.navigate",{url:"about:blank"});await call("Page.navigate",{url:pathToFileURL(page).href+query.replace("dig-west",start)});
  await waitFor("!!window.hero",90000);
  if(fault==="gone")await evaluate("{const s=document.createElement('style');s.textContent='#free.steady button[inert]{display:none!important}';document.body.append(s);1}");
  // Counts what gets pressed, and can make the page deaf to fingers lifting.
  await evaluate(`{window.pressed=[];document.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b)pressed.push(b.id||b.textContent.trim())});
   for(const k of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(k,e=>{if(window.deaf)e.stopImmediatePropagation()},true);1}`);
  await step(1);
 };
 const pressed=()=>evaluate("pressed.splice(0).join()");
 for(const [screen,w,h,mobile] of screens){
  await open(w,h,mobile);
  await look(screen,"cab","1-start");
  if(mobile){const s=await at('[data-drive="KeyS"]');await touch([s]);await step(90)}else await evaluate("hero.driveKeys([[90,-1,0]]).tick");
  see(screen+": Brake / R backs the truck off the apron",(await state()).v<-500,(await state()).v.toFixed(0)+" mm/s");
  if(mobile){await look(screen,"cab","2-reversing");await touch([])}else{await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyS",key:"s"});await step(30);await look(screen,"cab","2-reversing");await call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyS",key:"s"})}
  await step(200);await look(screen,"cab","3-stopped");
  // Out of the cab, walk away with the finger held down, and back.
  if(mobile)await tap("#goWalk");else{await evaluate("document.querySelector('#goWalk').click()");await step(1)}
  see(screen+": Exit cab gets you out",(await state()).foot);
  await look(screen,"foot","4-by-the-cab");
  if(mobile){
   await pressed();const s=await at('[data-walk="s"]');await touch([s]);
   for(let i=0;i<8;i++)await step(40);
   const under=await evaluate(`(()=>{const b=document.elementFromPoint(${s.x},${s.y})?.closest('button');return b&&(b.dataset.walk||b.id)})()`);
   see(screen+": the walk button is still under the finger after walking off",under==="s","under it now: "+under);
   await look(screen,"foot","5-walked-off");await touch([]);await pause(80);
   see(screen+": lifting that finger presses nothing else",!/sayHi|eye|goDrive|family/.test(await pressed()));
   const near=await state();await step(30);
   const w2=await at('[data-walk="w"]');await touch([w2]);for(let i=0;i<9;i++)await step(40);await touch([]);
   await tap("#goDrive");see(screen+": Board gets you back in",!(await state()).foot);
   if((await state()).foot){await evaluate("document.querySelector('#goDrive').click()");await step(1)}
  }else{
   for(const [k,n] of [["s",320],["w",360]]){await call("Input.dispatchKeyEvent",{type:"keyDown",code:"Key"+k.toUpperCase(),key:k});await step(n);await call("Input.dispatchKeyEvent",{type:"keyUp",code:"Key"+k.toUpperCase(),key:k});if(k==="s")await look(screen,"foot","5-walked-off")}
   await evaluate("document.querySelector('#goDrive').click()");await step(1);
  }
  await look(screen,"cab","6-back-in");
  if(mobile){
   // Two thumbs, then one slides off.
   const gas=await at('[data-drive="KeyW"]'),left=await at('[data-drive="KeyA"]');
   await touch([gas]);await touch([gas,left]);await step(70);let s=await state();
   see(screen+": Gas and Left together",s.v>1500&&s.steer>5,s.v.toFixed(0)+" mm/s, "+s.steer.toFixed(1)+" degrees left");
   await touch([{x:gas.x-20,y:gas.y-170},left]);await step(30);const slid=await state();
   await touch([]);await step(420);s=await state();
   see(screen+": a thumb that slid off Gas still lets go when it lifts",slid.v>1500&&s.v===0,"holding "+slid.v.toFixed(0)+", 7 s after lifting "+s.v.toFixed(0)+" mm/s");
   // Taps that end somewhere else.
   await pressed();const map=await at("#mapXL")??await evaluate("(()=>{const r=[...document.querySelectorAll('#free>nav button')].find(b=>/map/i.test(b.textContent)).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()"),stop=await at("#pauseFree");
   await touch([map]);await touch([{x:map.x,y:map.y+90}]);await touch([{x:map.x,y:map.y+160}]);await touch([]);
   await touch([{x:w/2,y:h/2}]);await touch([{x:(w/2+stop.x)/2,y:(h/2+stop.y)/2}]);await touch([stop]);await touch([]);await pause(80);
   see(screen+": sliding off Map, or onto Pause, presses neither",!await pressed()&&!(await state()).paused);
   // Pause and Resume share a spot, and a hurried second tap goes nowhere.
   const home=await evaluate("location.href");await touch([stop]);await touch([]);await touch([stop]);await touch([]);await pause(450);
   await pause(300);const there=await evaluate("location.search"),stayed=home.endsWith(there);
   see(screen+": a double tap on Pause leaves the drive alone",stayed,stayed?"":"the page left for "+there.slice(0,90));
   if(stayed){
    if(!(await state()).paused)await tap("#pauseFree");
    await look(screen,"cab","7-paused");await tap("#pauseFree");see(screen+": the same spot resumes",!(await state()).paused);
   }else await open(w,h,mobile);
   // The window goes away with both thumbs down, and nobody says they lifted.
   await touch([gas]);await touch([gas,left]);await step(60);const before=(await state()).v;
   await evaluate("window.deaf=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('blur'));1");
   await touch([]);
   await evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));window.deaf=false;1");
   await step(420);s=await state();
   see(screen+": window lost mid-press, nothing sticks",before>1500&&s.v===0,"was "+before.toFixed(0)+", 7 s later "+s.v.toFixed(0)+" mm/s");
   await touch([gas]);await step(70);s=await state();await touch([]);await step(420);
   see(screen+": Gas works again afterwards",s.v>1500,s.v.toFixed(0)+" mm/s");
  }
  if(!mobile){
   // The same with a key held down. Nobody says it came up.
   await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyW",key:"w"});await step(60);const before=(await state()).v;
   await evaluate("window.dispatchEvent(new Event('blur'));1");await step(420);const after=(await state()).v;await call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyW",key:"w"});
   see(screen+": window lost with W held, nothing sticks",before>1500&&after===0,"was "+before.toFixed(0)+", 7 s later "+after.toFixed(0)+" mm/s");
  }
  // The map, opened standing still and again on the move.
  if(await evaluate("!!document.querySelector('#planXL')")){
   if(mobile)await tap("#mapXL");else{await evaluate("document.querySelector('#mapXL').click()");await step(1)}
   const read=()=>evaluate(`(()=>{const box=document.querySelector('#planXL'),r=box.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,words:box.querySelector('p').textContent,names:[...box.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {id:b.textContent,x:r.x,y:r.y,w:r.width,h:r.height,px:parseFloat(getComputedStyle(b).fontSize),clear:document.elementFromPoint(x,y)===b}})}})()`);
   let m=await read();await shot(screen+"-8-map");
   // The truck is drawn round the middle of the screen, and the road ahead goes up from it.
   const side=m.x+m.w<=w*.36||m.x>=w*.62,above=m.y+m.h<=h*.45;
   see(screen+": the map stays off the middle of the road",side||above,[m.x,m.y,m.w,m.h].map(Math.round).join()+" of "+w+"x"+h);
   see(screen+": its names are 13 px or more, 44 px to press, and clear of each other",m.names.length===4&&m.names.every(b=>b.px>=13&&b.w>=44&&b.h>=43.9&&b.clear)&&m.names.every((a,i)=>m.names.every((b,j)=>j<=i||gap(a,b)>=7.98)),m.names.map(b=>b.id+" "+b.px+"px "+b.w.toFixed(0)+"x"+b.h.toFixed(0)).join(", ")+", closest "+Math.min(...m.names.flatMap((a,i)=>m.names.slice(i+1).map(b=>gap(a,b)))).toFixed(1)+" px");
   const inside=m.names.every(b=>b.x>=m.x-1&&b.x+b.w<=m.x+m.w+1);see(screen+": no name is cut off by the edge of the map",inside);
   const at2=m.names.find(b=>b.id==="519 Chester");
   if(mobile)await tap({x:at2.x+at2.w/2,y:at2.y+at2.h/2});else{for(const type of ["mousePressed","mouseReleased"])await call("Input.dispatchMouseEvent",{type,x:at2.x+at2.w/2,y:at2.y+at2.h/2,button:"left",clickCount:1});await step(1)}
   m=await read();see(screen+": pressing 519 Chester says the way and leaves the map open",m.w>0&&/^519 Chester · .*(left|right|round|road)/i.test(m.words),m.words);
   const was=JSON.stringify([m.x,m.y,m.w,m.h]);await evaluate("hero.driveKeys([[45,1,0]]).tick");m=await read();await shot(screen+"-9-map-moving");
   see(screen+": it sits still while the truck moves",JSON.stringify([m.x,m.y,m.w,m.h])===was,m.words);
   if(mobile)await tap("#mapXL");else{await evaluate("document.querySelector('#mapXL').click()");await step(1)}
   see(screen+": its button closes it",!(await read()).w);
  }
 }
 // The dig has more buttons than anywhere else: in the excavator, then beside it in the truck.
 for(const [screen,w,h,mobile] of screens){
  await open(w,h,mobile,"dig");await step(30);await look(screen,"dig","a-in-the-excavator");
  await call("Input.dispatchKeyEvent",{type:"keyDown",code:"KeyV",key:"v"});await call("Input.dispatchKeyEvent",{type:"keyUp",code:"KeyV",key:"v"});await step(60);
  see(screen+": V puts you in the truck",await evaluate("!document.querySelector('#free').classList.contains('digging')"));
  await look(screen,"dig","b-truck-at-the-dig");
 }
 see("no page errors",!errors.length,errors.join("; ").slice(0,200));
});
for(const [screen,all] of Object.entries(shots)){
 const moved=[],gone=[],small=[],close=[],covered=[];
 for(const mode of ["cab","foot","dig"]){
  const seen=Object.entries(all).filter(([k])=>k.startsWith(mode)),spot={};
  for(const [k,list] of seen){
   for(const b of list){
    const o=spot[b.id]??={...b,k};
    if(Math.hypot(o.x-b.x,o.y-b.y)>1||Math.hypot(o.w-b.w,o.h-b.h)>1)moved.push(b.id+" "+[o.x,o.y,o.w,o.h]+" to "+[b.x,b.y,b.w,b.h]+" at "+k);
    if(b.w<43.99||b.h<43.99)small.push(b.id+" "+b.w.toFixed(0)+"x"+b.h.toFixed(0));
    if(!b.grey&&!b.clear)covered.push(b.id+" at "+k);
    for(const c of list)if(c.id>b.id&&gap(b,c)<7.98)close.push(b.id+" and "+c.id+" "+gap(b,c).toFixed(1)+" px at "+k);
   }
  }
  // Whatever you could see at the first look must still be there, grey or not, at every later one near the station.
  // The excavator has its own set, so there only the places are compared.
  if(mode!=="dig")for(const [k,list] of seen)for(const b of seen[0][1])if(!list.some(c=>c.id===b.id))gone.push(b.id+" at "+k);
 }
 // What is on the road and at the dig is in the same place at both.
 const road=all["cab/1-start"],dig=all["dig/b-truck-at-the-dig"],apart=road.flatMap(b=>dig.filter(c=>c.id===b.id&&Math.hypot(b.x-c.x,b.y-c.y,b.w-c.w,b.h-c.h)>1).map(c=>b.id+" "+[b.x,b.y]+" to "+[c.x,c.y]));
 see(screen+": the buttons you had on the road are where you left them at the dig",!apart.length&&dig.length>8,apart.join(" | "));
 const uniq=l=>[...new Set(l)],say=l=>uniq(l).length?uniq(l).length+": "+uniq(l).slice(0,6).join(" | "):"";
 see(screen+": every button keeps its place",!moved.length,say(moved));see(screen+": none goes missing",!gone.length,say(gone));
 see(screen+": none under 44 px",!small.length,say(small));see(screen+": none closer than 8 px",!close.length,say(close));see(screen+": none covered",!covered.length,say(covered));
}
rows.sort((a,b)=>a[0]-b[0]);for(const [ok,name,why] of rows)console.log(ok?"ok  ":"FAIL",name,why?"("+why+")":"");
writeFileSync(out+"/places.json",JSON.stringify(shots));
const bad=rows.filter(r=>!r[0]).length;console.log(rows.length-bad+" passed, "+bad+" failed. Phone sizes are emulated, not a real phone.");process.exitCode=bad?1:0;
