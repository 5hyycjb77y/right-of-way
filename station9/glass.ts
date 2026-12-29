import {places} from "./way";

export type GlassHost={
 release():void;
 read():{x:number;y:number;vehicle:string;wet:boolean};
 free():boolean;
 save?():string;
 status():string|undefined;
};
type Page="home"|"drive"|"town"|"more"|"view";
const paths={
 drive:'M3 11q9-4 18 0M12 21v-6l-8-4m8 4 8-4M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 town:'M3 20V9l6-5 6 5v11M9 20v-6h3v6M15 11l6-4v13M2 20h20',
 more:'M4 7h16M4 17h16M8 4v6m8 4v6',view:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 menu:'M4 8h16M4 15h11',close:'M6 6l12 12M6 18 18 6',back:'M15 5l-7 7 7 7',
 map:'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15',
 pause:'M8 5v14M16 5v14',save:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',
 rain:'M5 14a4 4 0 1 1 1-8 6 6 0 0 1 11 1 4 4 0 0 1 1 8M9 13l-2 5m6-5-3 8m7-8-2 5',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 foot:'M12 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 1 0 0 3M6 13l1-4 5-2 3 5 4 1M13 9l-2 6-4 6m4-6 5 2 1 5',
 large:'M3 19l6-14 6 14M5 14h8M17 12h5m-2.5 0v7',contrast:'M12 3v18M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M15 7v10m3-7v4',
 still:'M3 8h9M3 12h6m-6 4h9m3-10v12m5-12v12'
};
type Glyph=keyof typeof paths;
const icon=(id:Glyph)=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
const occupied=".paused,.servicing,.plantSurvey,.northWork,.ternOpen,.bay-open";
const failures:Record<string,string>={full:"Storage is full. Your last save is kept.",blocked:"This browser is blocking trip saves.",taken:"Another tab owns this trip.",newer:"Your existing trip is protected."};

export function glass(root:HTMLElement,canvas:HTMLElement,host:GlassHost){
 const get=(id:string)=>root.querySelector<HTMLElement>("#"+id);
 const bar=document.createElement("div"),tray=get("xlPanels")!,map=get("planXL")!;
 bar.id="xlBar";bar.setAttribute("role","group");bar.setAttribute("aria-label","Trip controls");
 const row=(id:string,g:Glyph,label:string,tail="")=>'<button type="button" id="glass'+id+'">'+icon(g)+'<span>'+label+'</span>'+tail+'</button>';
 const tab=(id:"drive"|"town"|"more",title:string)=>'<button type="button" data-xl-tab="'+id+'">'+icon(id)+'<span>'+title+'</span></button>';
 const back='<button id="glassBack" type="button" aria-label="Back to trip menu">'+icon("back")+'</button>';
 bar.innerHTML=back+'<div id="glassSheet">'+
  '<div id="glassTitle"><b id="glassPlace"></b><div id="glassPills"><span id="glassWeather"></span><span id="glassRide"></span></div></div>'+
  row("Pause","pause","Pause")+row("Map","map","Map","<kbd>M</kbd>")+
  tab("drive","Drive")+tab("town","Town")+tab("more","More")+
  (host.save?row("Save","save","Save trip"):"")+row("View","view","Display &amp; input")+
  '<div id="glassPrefs"><h2>Display &amp; input</h2>'+row("Large","large","Larger text")+row("Contrast","contrast","High contrast")+
  row("Still","still","Reduce motion")+row("Quiet","view","Quiet view","<kbd>H</kbd>")+
  '<p>Tap the lower right corner or press Escape to leave quiet view.</p></div></div>'+
  '<button type="button" id="xlMenu" aria-controls="glassSheet xlPanels" aria-keyshortcuts="/"></button>';
 root.append(bar);
 root.insertAdjacentHTML("beforeend",'<button id="glassSeat" type="button" hidden aria-keyshortcuts="E"><span></span><kbd>E</kbd></button>'+
  '<div id="glassNotice" role="status" hidden></div><div id="glassError" hidden><span role="alert"></span><button aria-label="Dismiss notice">×</button></div>');
 const menu=get("xlMenu")!,sheet=get("glassSheet")!,backBtn=get("glassBack")!,seat=get("glassSeat")!,notice=get("glassNotice")!,error=get("glassError")!;
 const tabs=Array.from(bar.querySelectorAll<HTMLButtonElement>("[data-xl-tab]"));
 const launch=(id:string)=>get(id)?.click();
 const focus=(el:HTMLElement)=>el.focus({preventScroll:true});
 const walk=()=>root.classList.contains("walking");
 const place=get("glassPlace")!,weather=get("glassWeather")!,ride=get("glassRide")!;
 let summary="";
 function metrics(){
  const {x,y,vehicle,wet}=host.read();
  const name=places.find(p=>Math.hypot(p.x-x,p.y-y)<=p.reach)?.name??(Math.abs(y-10)<21?"North Road":"Works XL");
  const light=(get("light") as HTMLSelectElement|null)?.selectedOptions[0]?.textContent||"Day";
  const sky=wet?"Rain":light.split(",")[0],id=name+":"+vehicle+":"+sky;
  if(id===summary)return;
  summary=id;place.textContent=name;weather.innerHTML=icon(wet?"rain":"sun");
  weather.append(sky);ride.innerHTML=icon(walk()?"foot":"drive");ride.append(vehicle);
 }
 const page=()=>root.dataset.tray as Page|undefined;
 let openedMap=false,returnTo:Page|undefined;
 function show(next?:Page,grab=false){
  if(next)host.release();
  if(next!=="town"&&page()==="town"){
   for(const el of tray.querySelectorAll<HTMLDetailsElement>("#creek,#stormwatch,#xlSound"))el.open=false;
   if(get("rides")?.getAttribute("aria-expanded")==="true")launch("rides");
  }
  if(next)root.dataset.tray=next;else delete root.dataset.tray;
  if(next==="home")metrics();
  menu.innerHTML=icon(next?"close":"menu");menu.setAttribute("aria-expanded",String(!!next));
  menu.title=next?"Close controls":"Controls  /";menu.setAttribute("aria-label",next?"Close controls":"Open controls");
  tabs.forEach(b=>b.setAttribute("aria-pressed",String(next===b.dataset.xlTab)));
  if(next){tray.scrollTop=sheet.scrollTop=0;notice.hidden=true}
  if(grab)focus(!next?canvas:next==="view"?get("glassLarge")!:next==="home"?get("glassPause")!:tabs.find(b=>b.dataset.xlTab===next)!);
 }
 function close(grab=true){if(page())show(undefined,grab)}
 function toggle(){if(page())close();else show("home",true)}
 function atlas(){
  returnTo=page();openedMap=true;host.release();close(false);launch("mapXL");
 }
 function quiet(){
  host.release();close(false);root.classList.toggle("clean");focus(canvas);
 }
 let alarm="",fade=0;
 function warn(line:string){
  error.firstElementChild!.textContent=line;error.hidden=false;notice.hidden=true;
 }
 function save(){
  const text=host.save?.();
  if(text!=="Trip saved"){warn(failures[host.status()??""]||text||"Trip not saved");return}
  close();notice.textContent=text;notice.hidden=false;clearTimeout(fade);
  fade=window.setTimeout(()=>notice.hidden=true,1500);
 }
 error.querySelector("button")!.onclick=()=>{error.hidden=true;focus(page()?menu:canvas)};
 menu.onclick=toggle;
 backBtn.onclick=()=>show("home",true);
 tabs.forEach(b=>b.onclick=()=>show(b.dataset.xlTab as Page,true));
 get("glassMap")!.onclick=atlas;
 get("glassView")!.onclick=()=>show("view",true);
 get("glassPause")!.onclick=()=>{close(false);launch("pauseFree")};
 get("glassQuiet")!.onclick=quiet;
 if(host.save)get("glassSave")!.onclick=save;
 for(const name of ["Large","Contrast","Still"]){
  const b=get("glass"+name)!;b.setAttribute("aria-pressed","false");
  b.onclick=()=>b.setAttribute("aria-pressed",String(root.classList.toggle("glass"+name)));
 }
 const watch=(el:HTMLElement|null,fn:()=>void)=>{if(el)new MutationObserver(fn).observe(el,{attributes:true,attributeFilter:["hidden"]})};
 const radio=get("radioBox");
 watch(radio,()=>{if(!radio!.hidden){show("town");radio!.scrollIntoView({block:"nearest"})}});
 watch(map,()=>{
  if(!map.hidden){close(false);host.release();focus(map.querySelector("header button")!)}
  else{
   if(openedMap&&returnTo&&!root.matches(occupied))show(returnTo,true);
   else if(!root.matches(occupied))focus(canvas);
   openedMap=false;returnTo=undefined;
  }
 });
 const wheel=get("wheelCall");
 if(wheel)new MutationObserver(()=>{
  if(!wheel.hidden&&wheel.dataset.plate==="clear"&&!page()&&map.hidden&&!root.classList.contains("clean"))show("town");
 }).observe(wheel,{attributes:true,attributeFilter:["data-plate"]});
 root.addEventListener("click",e=>{
  if(!(e.target instanceof Element))return;
  if(e.target.closest("#mapXL,#walkMap,#goWalk,#goDrive,#accessLaunch,#accessFoot,#pickFamily,#family,#openBench,#viewPlant,#pauseFree"))close(false);
 });
 // The gesture that removes a layer must never activate what is revealed beneath it.
 let dismiss:number|undefined;
 window.addEventListener("pointerdown",e=>{
  dismiss=undefined;
  if(e.target!==canvas||root.matches(occupied))return;
  if(root.classList.contains("clean")){
   const r=canvas.getBoundingClientRect();
   if(e.clientX<r.right-100||e.clientY<r.bottom-100)return;
   quiet();
  }else if(page())close();
  else if(!map.hidden){openedMap=false;map.querySelector<HTMLButtonElement>("header button")!.click()}
  else return;
  dismiss=e.pointerId;e.stopImmediatePropagation();e.preventDefault();
 },true);
 window.addEventListener("click",e=>{
  if(dismiss===undefined||e.detail===0)return;
  dismiss=undefined;e.stopImmediatePropagation();e.preventDefault();
 },true);
 function focusCycle(e:KeyboardEvent){
  const scope=!map.hidden?"#planXL":page()==="drive"?walk()?"#walkUI":":scope > footer":page()==="more"?":scope > nav":page()==="town"?"#xlPanels":"#xlBar";
  const all=Array.from(root.querySelectorAll<HTMLElement>(":is(#xlBar,"+scope+",#glassError) :is(button,select,input,summary,a[href])"))
   .filter(el=>!el.matches(":disabled,[inert]")&&el.getClientRects().length);
  if(!all.length)return;
  const i=all.indexOf(document.activeElement as HTMLElement);
  all[i<0?e.shiftKey?all.length-1:0:(i+(e.shiftKey?-1:1)+all.length)%all.length].focus();
 }
 function key(e:KeyboardEvent){
  if(e.altKey||e.ctrlKey||e.metaKey||root.matches(occupied)||document.querySelector("dialog[open]"))return false;
  const editable=e.target instanceof Element&&!!e.target.closest("select,textarea,input,[contenteditable=true]");
  const consume=()=>{e.preventDefault();e.stopImmediatePropagation();return true};
  if(e.code==="Escape"){
   if(!error.hidden)error.querySelector("button")!.click();
   else if(!map.hidden)map.querySelector<HTMLButtonElement>("header button")!.click();
   else if(page())page()==="home"?close():show("home",true);
   else if(root.classList.contains("clean"))quiet();
   else return false;
   return consume();
  }
  if(!editable&&["KeyM","Slash","KeyH"].includes(e.code)){
   if(!e.repeat){
    if(root.classList.contains("clean"))quiet();
    else if(!map.hidden){
     openedMap=false;map.querySelector<HTMLButtonElement>("header button")!.click();
     if(e.code==="Slash")show("home",true);
    }else if(e.code==="Slash")toggle();
    else if(e.code==="KeyH")quiet();
    else if(page())atlas();
    else return false; // the host draws the full live map
   }
   return consume();
  }
  if(!page()&&map.hidden){
   if(e.target instanceof Element&&e.target.closest("#xlMenu,#glassSeat,#clearCulvert,#glassError")&&["Space","Enter"].includes(e.code))
    return e.repeat?consume():true;
   return false;
  }
  if(e.code==="Tab"){focusCycle(e);return consume()}
  if(e.repeat&&(e.code==="Enter"||e.code==="Space"))return consume();
  // Leave native ranges, popovers and button activation intact.
  if(!editable&&/^Key|^Digit/.test(e.code))return consume();
  return true;
 }
 const winch=get("clearCulvert");
 let offered:HTMLButtonElement|undefined,held:HTMLButtonElement|undefined,tag="",heldTag="";
 function target(){
  if(page()||!map.hidden||root.matches(occupied+",.clean")||!host.free()||winch&&!winch.hidden)return;
  const el=get(walk()?"goDrive":"goWalk") as HTMLButtonElement|null;
  if(el&&!el.hidden&&!el.disabled)return el;
 }
 function draw(){
  const status=host.status()??"";
  if(status!==alarm){alarm=status;if(failures[status])warn(failures[status])}
  if(page()==="home")metrics();
  const next=target(),id=next?.textContent??"";
  if(next===offered&&tag===id)return;
  offered=next;tag=id;seat.hidden=!next;
  if(next)seat.querySelector("span")!.textContent=walk()?id.replace(/^E\s+/,""):"Step out";
 }
 seat.onpointerdown=()=>{held=offered;heldTag=tag};
 seat.onpointercancel=()=>{held=undefined};
 seat.onclick=e=>{
  const chosen=target();
  if(chosen&&chosen===offered&&chosen.textContent===tag&&(!e.detail||held===chosen&&heldTag===tag)){
   host.release();chosen.click();focus(canvas);
  }
  held=undefined;draw();
 };
 function update(){
  tabs[0].querySelector("span")!.textContent=walk()?"Walk":"Drive";
  if(root.matches(occupied+",.clean"))close(false);
  if(root.classList.contains("clean"))notice.hidden=true;
  draw();
 }
 new MutationObserver(update).observe(root,{attributes:true,attributeFilter:["class"]});
 show();update();
 return {key,draw};
}
