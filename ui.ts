import {responseTypes,responseName,responseSpec,tuning,type ResponseType} from "./machines/spec";
import {cupLabel} from "./prix/cup";
import type {BodyMode} from "./crew-state";
import {SURF_VERSION} from "./physics/surface";
import {garage,machine,walker} from "./garage";
import {laserReachMm} from "./balance";
import {CHAIR_LAYERS} from "./avatar/chair-layers";
import site from "./works/works-map.v3.json";
import {districtTrips} from "./works/routes";
import type {YardRadio} from "./sound";
import {setupAccess} from "./access/panel";
import {actions,keyboard,keyLabel,type Action} from "./access/settings";
import type {MatchOptions} from "./spine/match";
import type {MachineDef} from "./spine/contract";
import type {QualityPreset} from "./render/quality";
import {isWebBuild,showBootProgress,hideBootProgress,yieldToPaint} from "./web/assets";

const chairSummary:MachineDef={type:"chair",name:"Wheelchair",wheelbase:430,track:530,maxSteerDeg:89.5,maxSpeed:walker.maxSpeed,accel:walker.accel,cab:1280,cabX:60,layers:CHAIR_LAYERS};
const responseSpecs=Object.fromEntries(responseTypes.map(t=>[t,responseSpec(t)])) as Record<ResponseType,ReturnType<typeof responseSpec>>;
function insideCut(t:ResponseType,deg:number,left:boolean){
 if(!deg)return 0;
 const rad=Math.PI/180,{wheelbase:w,track}=responseSpecs[t];
 return Math.atan(w/(w/Math.tan(deg*rad)+(left?-1:1)*track/2))/rad;
}
let radio:YardRadio|undefined;
async function getRadio(){
 if(!radio){const {YardRadio}=await import("./sound");radio=new YardRadio();radio.setEnabled(access.options.soundEnabled)}
 return radio;
}
const $=(id:string)=>document.getElementById(id)!;
const select=(id:string)=>$(id) as HTMLSelectElement;
const query=new URLSearchParams(location.search),bench=query.get("bench"),mode=query.get("mode")??(bench?"watch":"");
const rawTier=bench??query.get("tier");
const quality:QualityPreset|"auto"=rawTier==="low"||rawTier==="constrained"||rawTier==="standard"||rawTier==="workstation"?rawTier:"auto";
const testing=!!bench&&query.has("test");
const arena:"works"|"crossdock"=query.get("map")==="crossdock"?"crossdock":"works",isWorks=arena==="works";
const route=select("route"),movement=select("movement");
movement.value=query.get("physics")===SURF_VERSION?"surface":"classic";
const bodyMode=select("bodyMode");
bodyMode.value=query.get("bodies")==="casual"?"casual":"ranked";
function describeBodies(){
 $("bodyRule").textContent=bodyMode.value==="ranked"?"Ranked: one standard walker and one standard chair user (game rule)":"Casual · your body sets eye height and walking width. The chair keeps its own footprint.";
}
bodyMode.onchange=describeBodies;describeBodies();
$("nightOpen").hidden=!isWorks;

const trips=districtTrips(true).trips;
const districtNames:Record<string,string>={"zone-crane-yard":"Crane Yard","zone-crossdock8":"Dock","zone-rail-spur":"Rail","zone-batch":"Batch","zone-channel":"Channel","zone-dig":"Dig","zone-forge":"Forge"};
function venueControls(works:boolean){
 $("stationLabel").textContent=works?"The Works":"Crossdock 8";
 for(const id of ["bay","crossing","batch","worksTips","towerPick","ladle","trench","transfer","forgePower"])$(id).hidden=!works;
 for(const id of ["shield","dig","dockTips","dockMast"])$(id).hidden=works;
}
venueControls(isWorks);
for(const id of ["works","crossdock"]){
 $(id).setAttribute("aria-pressed",String(id===arena));
 $(id).onclick=()=>{if(id!==arena)navigate("",id)};
}
$("venueStamp").textContent=isWorks?"5.520 km of roads":"Crossdock 8 · Night shift";

const shifts:Record<string,{choice:MatchOptions;rules:string}>={
 "toys":{choice:{mode:"yard-tag"},rules:"Run the Works signal desk. Call six machines, protect the crossing and choose the mixer’s line when the East Ring closes."},
 "driven":{choice:{mode:"capture-the-beacon"},rules:"Drive Last Crew Rolling · W/S for speed, A/D for the next post, E to board or swap. Tab opens Dispatch. Five closes, one survivor or highest score."},
 "royale":{choice:{mode:"capture-the-beacon"},rules:"Last Crew Rolling · Dispatch 1–4 local crews on the Works. Beat five closing zones, scan the ticket and get back inside."},
 "free":{choice:{},rules:"Northwest pad · Drive a response crew, try the pit tools or watch the two crews work the first-aid post."},
 "prix":{choice:{mode:"capture-the-beacon"},rules:"Works Grand Prix and First Bell · 11 gates, 8 crews. "+cupLabel()},
 "relay":{choice:{mode:"capture-the-beacon",scriptId:"lift-run"},rules:"Watch a crew board, take two riders and deliver the Beacon on foot. Select Watch bots."},
 "capture-the-beacon":{choice:{mode:"capture-the-beacon"},rules:"Stop in the gold ring for 0.7 seconds, then bring the Beacon back to your pad. First to three wins, or lead at the buzzer."},
 "yard-tag":{choice:{mode:"yard-tag",variant:"classic"},rules:"The Surveyor scores by tagging a runner. After two seconds the runner takes over. Reach ten tags or lead at the whistle."},
 "infection":{choice:{mode:"yard-tag",variant:"infection"},rules:"Two Surveyors start the chase. Each tagged runner joins them. Convert everyone or survive for four minutes."},
 "the-pour":{choice:{mode:"the-pour"},rules:"Press P to load. When the mixer is ready, press P to haul, then again to pour 8 m³ at Forge. Teams swap after three minutes."},
 "certified-time-trial":{choice:{mode:"certified-time-trial"},rules:"Pass ten gates in order. Stop at gate 5 for the scan. A confirmed contact adds three seconds. Times rank by rig."},
 "commissioning":{choice:{mode:"commissioning"},rules:"Practice as one crew. Work a manual chain and interrupt a closing door’s photo-eye to earn stamps. The full checklist is still in development."}
};
const shift=select("event");
if(isWorks)shift.add(new Option("Free drive · Response crews","free"),1);
for(const option of Array.from(shift.options))if(isWorks?option.value==="commissioning":["toys","driven","royale","prix","relay","the-pour","certified-time-trial"].includes(option.value))option.remove();
shift.value=query.get("shift")??(isWorks&&!bench?"prix":"capture-the-beacon");
if(!shift.value)shift.selectedIndex=0;

let accessChangeHandler=()=>{syncSound();refreshMenuShortcuts()};
let accessOpenHandler=()=>{radio?.quiet()};
const access=setupAccess(()=>accessChangeHandler(),()=>accessOpenHandler());
const key=(a:Action)=>keyLabel(access.options.bindings[a]);
function shortcut(code:string){
 const a=actions.find(k=>keyboard[k][1]===code);
 return a?key(a):keyLabel(code);
}
function showRules(){
 $("rules").textContent=shifts[shift.value].rules.replace(/\bP\b/g,()=>shortcut("KeyP"));
}
function syncSound(){radio?.setEnabled(access.options.soundEnabled);$("sound").textContent=access.options.soundEnabled?"Sound on":"Sound off"}
function refreshMenuShortcuts(){
 showRules();
 const controls=$("bindingHint"),works=isWorks;
 const line=(title:string,names:Action[])=>title+" · "+names.map(a=>key(a)).join("  /  ");
 controls.textContent=[
  line("Board or leave · Amber / Teal",["board","board2"]),
  works?line("Amber · drive, steer, laser, use, mast",["forward","back","left","right","laser","use","mast"]):line("Amber · drive, steer, laser, foam, use, mast",["forward","back","left","right","laser","foam","use","mast"]),
  works?line("Teal · drive, steer, laser, use, mast",["forward2","back2","left2","right2","laser2","use2","mast2"]):line("Teal · drive, steer, laser, foam, use, mast",["forward2","back2","left2","right2","laser2","foam2","use2","mast2"]),
  works?line("Plan, sound, pause, watcher, director",["plan","sound","pause","spectator","director"]):line("Plan, mains, tower, sound, pause, watcher, director",["plan","mains","tower","sound","pause","spectator","director"]),
  works?line("Bridge, lift, gate",["bridge","lift","gate"]):line("Dig, bridge, lift, gate, trench box",["dig","bridge","lift","gate","shield"]),
  works?"Works · "+[["Train","KeyX"],["Bay","KeyO"],["Mixer","KeyP"],["Transfer","KeyT"],["Pick","KeyB"],["Trench","KeyG"],["Ladle","KeyY"],["Power","KeyU"]].map(([label,code])=>label+" "+shortcut(code)).join("  /  "):""
 ].join("\n").trimEnd();
}

function showShift(){
 showRules();
 route.replaceChildren();
 const trial=shift.value==="certified-time-trial";
 const toys=shift.value==="toys",dispatch=shift.value==="royale",driving=shift.value==="driven";
 $("split").hidden=toys||dispatch||shift.value==="prix"||shift.value==="relay";
 $("solo").hidden=shift.value==="relay";
 $("movementSelect").hidden=toys||driving||dispatch||shift.value==="prix"||shift.value==="free";
 $("solo").textContent=toys?"Signal desk ↗":dispatch?"Dispatch · 1–4 ↗":shift.value==="prix"?"Race plan ↗":"Drive solo ↗";
 route.hidden=toys||driving||dispatch||shift.value==="free"||shift.value==="prix"||shift.value==="relay"||!isWorks||shift.value==="the-pour";
 if(trial){
  trips.forEach((t,i)=>route.add(new Option(districtNames[t.from]+" → "+districtNames[t.to]+" · "+t.lengthM+" m",String(i))));
  route.value=String(trips.findIndex(t=>t.lengthM===376));
 }else{
  route.add(new Option("All districts",""));
  for(const d of site.districts)route.add(new Option(districtNames[d.zoneId],d.zoneId));
 }
}
function matchChoice():MatchOptions{
 return {boarding:true,...shifts[shift.value].choice,map:arena,...(movement.value==="surface"?{physics:SURF_VERSION}:{}),...(route.hidden?{}:shift.value==="certified-time-trial"?{trip:Number(route.value)}:route.value?{district:route.value}:{})};
}
showShift();
if(query.has("route")&&Array.from(route.options).some(o=>o.value===query.get("route")))route.value=query.get("route")!;
refreshMenuShortcuts();syncSound();
window.addEventListener("pointerdown",()=>radio?.wake(),{once:true});

const picks=[...garage,walker,...(isWorks?[chairSummary]:[])];
function fillGarage(){
 const free=shift.value==="free";
 const choices=free?responseTypes.map(type=>({type,name:responseName[type]})):picks;
 for(const [i,id] of ["pick","other"].entries()){
  const el=select(id);el.replaceChildren();
  for(const c of choices)el.add(new Option((i?"Teal  ·  ":"Amber  ·  ")+c.name,c.type));
  el.value=query.get(id)??"";
  if(!el.value)el.value=free?(i?"pumper":"ambulance"):(i?"broom":"flatbed");
  el.onchange=stats;
 }
 $("loadReplay").hidden=free;
 $("crewEdit").hidden=free;$("crewTour").hidden=free;
 stats();
}
function drivePicks(){
 for(const [j,id] of ["pick","other"].entries()){
  const selectRig=select(id),option=selectRig.querySelector('option[value="mixer"]');
  if(shift.value==="driven"&&!option){
   selectRig.add(new Option((j?"Teal":"Amber")+"  ·  Transit mixer","mixer"));
   if(query.get(id)==="mixer")selectRig.value="mixer";
  }else if(shift.value!=="driven"&&option)option.remove();
 }
}
shift.onchange=()=>{
 showShift();
 const wasFree=responseTypes.includes(select("pick").value as ResponseType);
 if(wasFree!==(shift.value==="free"))fillGarage();
 drivePicks();stats();
};
fillGarage();drivePicks();

function stats(){
 if(shift.value==="free"){
  const t=select("pick").value as ResponseType,s=responseSpecs[t];if(!s)return;
  $("special").textContent=t==="hazmat"?s.note:t==="ambulance"?"Rear doors · curb entry · powered cot":"Cab tilt · roll-ups · ladder rack · deck gun";
  $("garage").textContent=(s.wheelbase/1000).toFixed(2)+" m wheelbase　·　"+insideCut(t,s.maxSteerDeg-1,true).toFixed(1)+"° inside lock";
  $("tune").textContent=tuning[t][0][0]+" m/s　·　"+tuning[t][1][0]+" m/s²　·　game rules";return;
 }
 if(select("pick").value==="mixer"){
  $("special").textContent="Transit mixer · Driven";
  $("garage").textContent="Batch Plant · Road crew";
  $("tune").textContent="Choose a gantry and hold W to drive.";return;
 }
 const d=picks.find(x=>x.type===select("pick").value)!;
 const width=Math.max(...d.layers.map(l=>l.y[1]-l.y[0]))/1000;
 const foot=["walker","chair"].includes(d.type);
 const height=(foot?Math.max(...d.layers.map(l=>l.z[1])):machine(d.type).stowedHeightMm)/1000;
 const homes:Record<string,string>={flatbed:"Fast on the open apron",tender:"Open roads · avoid the 3.6 m rack",broom:"Wide sweep · keep clear of low racks and bays",reach:"Rail and truck aprons · skip the bays and alleys",telehandler:"Tight turns in the shed and bays",walker:isWorks?"Scout a shortcut or ride the Crane Yard lift":"Climb the dock stairs and call plays",chair:"Drive the step-free routes at walking speed"};
 $("special").textContent=homes[d.type];
 $("garage").textContent=width.toFixed(2)+" m wide  ·  "+height.toFixed(2)+" m "+(d.mast?"stowed (Muse)":"high")+(foot?"":"  ·  "+d.maxSteerDeg.toFixed(1)+"° lock");
 $("tune").textContent=(d.maxSpeed*.0036).toFixed(1)+" km/h  ·  "+(d.accel/1000).toFixed(1)+" m/s²  ·  "+(laserReachMm(d.type)/1000)+" m beam  ·  game rule";
}
stats();select("tier").value=quality;
const rain=$("rain") as HTMLInputElement;
rain.checked=query.get("rain")==="1";
rain.onchange=()=>navigate("");

function navigate(nextMode:string,map:string=arena){
 if(nextMode&&shift.value==="relay")nextMode="watch";
 const url=new URL(location.href);
 const next=new URLSearchParams({
  mode:nextMode,map,bodies:bodyMode.value,
  ...(movement.value==="surface"?{physics:SURF_VERSION}:{}),
  route:route.value,shift:shift.value,tier:select("tier").value,
  pick:select("pick").value,other:select("other").value,rain:rain.checked?"1":"0"
 });
 // Preserve room code and other host parameters (e.g., NET-1 /?room=<code>).
 const room=query.get("room");
 if(room)next.set("room",room);
 url.search=next.toString();
 location.replace(url.href);
}
for(const id of ["solo","split","watch"])$(id).onclick=()=>navigate(id);

function readSavedCrewName():string{
 try{const raw=localStorage.getItem("row.avatar.v1");if(raw){const p=JSON.parse(raw);if(typeof p?.nameTag==="string"&&p.nameTag)return p.nameTag}}catch{}
 return "V. CHEN";
}

function fail(e:any){console.error(e);hideBootProgress();$("load").textContent=String(e);$("center").textContent=String(e);$("center").style.fontSize="20px"}

async function startMatchHost(initialReplayFile?:File){
 const web=isWebBuild();
 if(web){showBootProgress("Loading yard fleet & runtime…",0.2,true);await yieldToPaint()}
 const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
  if(web)showBootProgress(`Loading yard fleet (${done}/${total})…`,0.2+0.35*(done/Math.max(1,total)),true);
 }));
 const [,{launchMatch},activeRadio]=await Promise.all([rigsTask,import("./match-screen"),getRadio()]);
 if(web){showBootProgress("Starting shift…",0.65,true);await yieldToPaint()}
 await launchMatch({
  arena,isWorks,mode,bench,testing,quality,
  shiftValue:shift.value,bodyModeValue:bodyMode.value as BodyMode,
  pickValue:select("pick").value,otherValue:select("other").value,
  matchChoice,districtNames,radio:activeRadio,access,
  setAccessHandlers(onChange,onOpen){accessChangeHandler=onChange;accessOpenHandler=onOpen},
  query,navigate,venueControls,showRules,updateStats:stats,initialReplayFile
 });
}

async function bootWebMenu(){
 document.body.classList.add("web-menu");
 $("crewName").textContent=readSavedCrewName();
 $("load").textContent=query.has("room")?`Room ${query.get("room")} ready · assets load on demand`:"Ready   /   Assets load on demand";
 for(const id of ["solo","split","watch","loadReplay","crewEdit","crewTour"])($(id) as HTMLButtonElement).disabled=false;

 // Menu-only guide dialog handler (no 3D engine needed to read controls & rules).
 const openMenuGuide=(show:boolean)=>{
  $("dialog").hidden=!show;
  if(show){
   $("title").textContent="How to play";
   $("finishes").hidden=true;$("resume").hidden=false;$("resume").textContent="Back";
   for(const id of ["restart","save","findings"])$(id).hidden=true;
   $("modelChecks").textContent="Model checks run once a shift starts.";
   $("pauseAccess").focus();
  }else $("guide").focus();
 };
 $("guide").onclick=()=>openMenuGuide(true);
 $("resume").onclick=()=>openMenuGuide(false);

 // Lazy Night Readiness modal.
 if(isWorks){
  let nightReady=false;
  $("nightOpen").onclick=async()=>{
   if(nightReady)return;
   nightReady=true;
   showBootProgress("Loading night readiness…",0.4,false);
   const {setupNight}=await import("./night");
   hideBootProgress();
   setupNight($("nightOpen"));
   $("nightOpen").click();
  };
 }

 // Lazy Locker Room & Garage Walk (only downloads 3D avatar kit when clicked).
 let portraitReady:Promise<void>|undefined;
 let disposePortrait:(()=>void)|undefined;
 const ensureCrewPanel=()=>{
  return portraitReady??=(async()=>{
   showBootProgress("Loading crew locker…",0.25,false);await yieldToPaint();
   const [{loadMatchKit},{crewPanel}]=await Promise.all([import("./crew-assets"),import("./crew-panel")]);
   showBootProgress("Decoding crew models…",0.65,false);await yieldToPaint();
   const kit=await loadMatchKit();
   hideBootProgress();
   disposePortrait=crewPanel(kit,spec=>{
    if(spec.mobility.mode==="manual-wheelchair"){
     if(isWorks)select("pick").value="chair";
     else $("load").textContent="Chair saved · choose The Works for step-free routes";
    }else if(select("pick").value==="chair")select("pick").value="walker";
    stats();
   });
   window.addEventListener("pagehide",()=>disposePortrait?.(),{once:true});
  })().catch(err=>{portraitReady=undefined;hideBootProgress();$("load").textContent=String(err);throw err});
 };
 $("crewEdit").onclick=async()=>{await ensureCrewPanel();$("crewEdit").click()};
 $("crewTour").onclick=async()=>{await ensureCrewPanel();$("crewTour").click()};

 // Lazy Replay Loader from menu.
 const fileInput=$("take") as HTMLInputElement;
 $("loadReplay").onclick=()=>fileInput.click();
 fileInput.onchange=()=>{
  const f=fileInput.files?.[0];if(!f)return;
  document.body.classList.remove("web-menu");
  void startMatchHost(f).catch(fail);
 };

 (window as any).row={
  ready:true,
  web:true,
  room:query.get("room"),
  stats:()=>({map:arena,mode:"lobby",quality,web:true})
 };
}

// Rooms (NET-1/2, ROYALE-NET). The create button is tiny and lives here, so the web
// menu never loads the lobby chunk (cockpit, three.js) until a room link is opened.
function roomButton(){
 if(!/^https?:$/.test(location.protocol)||document.getElementById("net-create"))return;
 const create=document.createElement("button");
 create.textContent="Online rooms ↗";create.className="link";create.id="net-create";
 create.onclick=()=>{location.href="/?room="+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("")};
 $("guide").before(create);
}

async function boot(){
 // A ?room= link goes straight to the room lobby: no menu and no intro.
 if(query.has("room")&&/^https?:$/.test(location.protocol)){
  const web=isWebBuild();
  if(web){$("lobby").hidden=true;showBootProgress("Joining room…",0.1,true);await yieldToPaint()}
  const {ensureYardRigs}=await import("./web/yard-assets");
  await ensureYardRigs(undefined,(done,total)=>{
   if(web)showBootProgress(`Loading yard fleet (${done}/${total})…`,0.1+0.6*(done/Math.max(1,total)),true);
  });
  const {online}=await import("./net/lobby");
  hideBootProgress();
  if(await online(query,quality))return;
 }
 roomButton();
 const web=isWebBuild();
 const directMode=Boolean(mode)||query.has("fleet")||query.get("map")==="works-xl";
 if(web&&!directMode){
  await bootWebMenu();
  return;
 }
 if(isWorks&&!web){
  const {setupNight}=await import("./night");
  setupNight($("nightOpen"));
 }
 if(web&&directMode){
  $("lobby").hidden=true;
  showBootProgress("Loading module…",0.1,true);
  await yieldToPaint();
 }
 if(query.has("fleet")){
  const {ensureYardRigs}=await import("./web/yard-assets");
  await ensureYardRigs(undefined,(done,total)=>{
   if(web)showBootProgress(`Loading fleet gallery (${done}/${total})…`,0.15+0.55*(done/Math.max(1,total)),true);
  });
  const {openYard}=await import("./render/yard-gallery");
  hideBootProgress();
  await openYard(testing);
  return;
 }
 if(query.get("map")==="works-xl"){
  const {launchXL}=await import("./works-xl/screen");
  hideBootProgress();
  launchXL(query,testing);
  return;
 }
 if(isWorks&&mode&&shift.value==="toys"){
  const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
   if(web)showBootProgress(`Loading Works fleet (${done}/${total})…`,0.15+0.45*(done/Math.max(1,total)),true);
  }));
  const [,{launchToys},activeRadio]=await Promise.all([rigsTask,import("./toys/desk"),getRadio()]);
  if(web){showBootProgress("Starting Signal Desk…",0.75,true);await yieldToPaint()}
  await launchToys(quality,testing,activeRadio);
  hideBootProgress();
  return;
 }
 if(isWorks&&mode&&shift.value==="driven"){
  const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
   if(web)showBootProgress(`Loading Works fleet (${done}/${total})…`,0.15+0.45*(done/Math.max(1,total)),true);
  }));
  const [,{launchDriven},activeRadio]=await Promise.all([rigsTask,import("./royale/cockpit"),getRadio()]);
  if(web){showBootProgress("Starting Last Crew Rolling…",0.75,true);await yieldToPaint()}
  await launchDriven(quality,mode,select("pick").value,select("other").value,testing,activeRadio);
  hideBootProgress();
  return;
 }
 if(isWorks&&mode&&shift.value==="royale"){
  const [{launchRoyale},activeRadio]=await Promise.all([import("./royale/screen"),getRadio()]);
  hideBootProgress();
  launchRoyale(mode==="watch",testing,activeRadio);
  return;
 }
 if(isWorks&&mode&&shift.value==="free"){
  if(web){showBootProgress("Loading Response Crews…",0.4,true);await yieldToPaint()}
  const {launchFree}=await import("./render/free-screen");
  await launchFree(mode,[select("pick").value,select("other").value] as ResponseType[],testing);
  hideBootProgress();
  return;
 }
 if(isWorks&&mode&&shift.value==="prix"){
  const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
   if(web)showBootProgress(`Loading Grand Prix fleet (${done}/${total})…`,0.15+0.45*(done/Math.max(1,total)),true);
  }));
  const [,{launchPrix},activeRadio]=await Promise.all([rigsTask,import("./prix/screen"),getRadio()]);
  if(web){showBootProgress("Starting Works Grand Prix…",0.75,true);await yieldToPaint()}
  await launchPrix(quality,mode==="watch",select("pick").value,testing,activeRadio);
  hideBootProgress();
  return;
 }
 await startMatchHost();
}
boot().catch(fail);
