import type {BotPace} from "./bot-pace";
import {toysEnabled,toyRule} from "./toybox/rules";
import {readCinePrefs,setCineDisabled,shouldPlayIntro} from "./cine/prefs";
import {responseTypes,responseName,responseSpec,tuning,type ResponseType} from "./machines/spec";
import {freeChoices,isFreeRig,isResponseRig,isYardRig} from "./machines/free-fleet";
import {cupLabel} from "./prix/cup";
import type {BodyMode} from "./crew-state";
import {SURF_VERSION} from "./physics/surface";
import {garage,machine,walker} from "./garage";
import {laserReachMm} from "./balance";
import {CHAIR_LAYERS} from "./avatar/chair-layers";
import {districts,trips} from "./web/menu-routes";
import type {YardRadio} from "./sound";
import {setupAccess} from "./access/panel";
import {actions,keyboard,keyLabel,type Action} from "./access/settings";
import type {MatchOptions} from "./spine/match";
import type {MachineDef} from "./spine/contract";
import type {QualityPreset} from "./render/quality";
import {isWebBuild,showBootProgress,hideBootProgress,yieldToPaint,prefetchAssetBytes} from "./web/assets";
import {ensureWorksSite} from "./web/works-site-init";
import {bootPrixMode,prefetchPrixRuntime} from "./web/prix-loader";
import {isTouchViewport} from "./web/viewport";
import type {StageHandle} from "./web/menu-stage";

const MENU_STORAGE="row.menu.v1";
export type {BotPace} from "./bot-pace";
type SavedMenu={pick?:string;bots?:BotPace;toys?:boolean}&Partial<import("./voice/player").VoiceSettings>;
function readSavedMenu():SavedMenu{
 try{const raw=localStorage.getItem(MENU_STORAGE);if(raw)return JSON.parse(raw) as SavedMenu}catch{}
 return {};
}
function writeSavedMenu(patch:Partial<SavedMenu>){
 try{localStorage.setItem(MENU_STORAGE,JSON.stringify({...readSavedMenu(),...patch}))}catch{}
}

const chairSummary:MachineDef={type:"chair",name:"Wheelchair",wheelbase:430,track:530,maxSteerDeg:89.5,maxSpeed:walker.maxSpeed,accel:walker.accel,cab:1280,cabX:60,layers:CHAIR_LAYERS};
const responseSpecs=Object.fromEntries(responseTypes.map(t=>[t,responseSpec(t)])) as Record<ResponseType,ReturnType<typeof responseSpec>>;
function insideCut(t:ResponseType,deg:number,left:boolean){
 if(!deg)return 0;
 const rad=Math.PI/180,{wheelbase:w,track}=responseSpecs[t];
 return Math.atan(w/(w/Math.tan(deg*rad)+(left?-1:1)*track/2))/rad;
}
let radio:YardRadio|undefined;
let radioReady:Promise<YardRadio>|undefined;
function getRadio(){
 return radioReady??=import("./sound").then(({YardRadio})=>{
  radio=new YardRadio();radio.setEnabled(access.options.soundEnabled);radio.voice?.captions(access.options.captions);
  radio.voice?.menu(readSavedMenu(),writeSavedMenu);
  return radio;
 }).catch(err=>{radioReady=undefined;throw err});
}
// An invite to Build Day comes as #site=…, which never leaves the browser. It is put away for this tab before anything
// reads or shows the address, so a shared screen never has it. web/site-pass.ts reads it. Written here to keep the menu small.
const pass=/^#site=([\w-]{43})$/.exec(location.hash);
if(pass){try{sessionStorage["row.site.1"]=pass[1]}catch{}history.replaceState(null,"",location.pathname+location.search)}
const $=(id:string)=>document.getElementById(id)!;
const select=(id:string)=>$(id) as HTMLSelectElement;
const frontDrive=document.documentElement.dataset.drive;
if(globalThis.ROW_HOSTED&&frontDrive&&location.pathname==="/"&&!location.search&&!location.hash&&window===top&&!location.hostname.endsWith(".discordsays.com")){
 history.replaceState(null,"",frontDrive);
}
const query=new URLSearchParams(location.search),bench=query.get("bench");
if(globalThis.ROW_HOSTED&&window.name!=="row-solo"&&(query.has("frame_id")||location.hostname.endsWith(".discordsays.com"))){
 for(const key of ["room","watch","map","shift","mode","fleet"])query.delete(key);
}
const touchMenu=isTouchViewport();
// Only solo XL has touch pedals. Keep older fleet bookmarks in the garage.
if(touchMenu){
 if(!query.has("frame_id")&&!location.hostname.endsWith(".discordsays.com"))document.querySelector('[data-mode-tile="free"]')?.remove();
 if(query.get("shift")==="free"&&!query.has("room")&&query.get("map")!=="works-xl"){
  for(const key of ["mode","shift","pick","other"])query.delete(key);
  history.replaceState(null,"",location.pathname+"?"+query+location.hash);
 }
}
const mode=query.get("mode")??(bench?"watch":"");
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

const districtNames:Record<string,string>={"zone-crane-yard":"Crane Yard","zone-crossdock8":"Dock","zone-rail-spur":"Rail","zone-batch":"Batch","zone-channel":"Channel","zone-dig":"Dig","zone-forge":"Forge"};
function venueControls(works:boolean){
 $("stationLabel").textContent=works?"The Works":"Crossdock 8";
 $("venuePill").textContent=works?"The Works":"Crossdock 8";
 for(const id of ["bay","crossing","batch","worksTips","towerPick","ladle","trench","transfer","forgePower"])$(id).hidden=!works;
 for(const id of ["shield","dig","dockTips","dockMast"])$(id).hidden=works;
}
venueControls(isWorks);
for(const id of ["works","crossdock"]){
 $(id).setAttribute("aria-pressed",String(id===arena));
 $(id).onclick=()=>{if(id!==arena)navigate("",id)};
}
$("venueStamp").textContent=isWorks?"5.520 km of roads":"Crossdock 8 · Night shift";
$("moreCupSub").textContent=cupLabel()+" · items off";
$("prixMoreGroup").hidden=!isWorks;
$("clearanceGroup").hidden=!isWorks;

const shifts:Record<string,{choice:MatchOptions;rules:string}>={
 "toys":{choice:{mode:"yard-tag"},rules:"Run the Works signal desk. Call six machines, protect the crossing and choose the mixer’s line when the East Ring closes."},
 "driven":{choice:{mode:"capture-the-beacon"},rules:"Drive Last Crew Rolling · W/S for speed, A/D for the next post, E to board or swap. Tab opens Dispatch. Five closes, one survivor or highest score."},
 "royale":{choice:{mode:"capture-the-beacon"},rules:"Last Crew Rolling · Dispatch 1–4 local crews on the Works. Beat five closing zones, scan the ticket and get back inside."},
 "free":{choice:{},rules:"Northwest pad · Drive a response vehicle or yard machine. Try the pit tools on response vehicles."},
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
if(isWorks&&!touchMenu)shift.add(new Option("Free drive · Works fleet","free"),1);
for(const option of Array.from(shift.options))if(isWorks?option.value==="commissioning":["toys","driven","royale","prix","relay","the-pour","certified-time-trial"].includes(option.value))option.remove();
shift.value=query.get("shift")??(isWorks&&!bench?"prix":"capture-the-beacon");
if(!shift.value)shift.selectedIndex=0;

let menuStage:StageHandle|undefined;
let stageTimer:ReturnType<typeof setTimeout>|undefined;
let accessChangeHandler=()=>{syncSound();refreshMenuShortcuts();menuStage?.setReducedMotion(access.options.reduceMotion)};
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
function syncSound(){radio?.setEnabled(access.options.soundEnabled);radio?.voice?.captions(access.options.captions);$("sound").textContent=access.options.soundEnabled?"Sound on":"Sound off"}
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

const modeTiles=Array.from(document.querySelectorAll<HTMLButtonElement>("#modeGrid .mode-tile"));
let roomsSelected=false,openingRoom=false;
function syncModeTiles(){
 $("solo").querySelector("span")!.textContent=openingRoom?"Opening a room…":roomsSelected?"Host a room":"Play";
 for(const tile of modeTiles){
  const kind=tile.dataset.modeTile;
  const active=roomsSelected?kind==="rooms":isWorks&&kind===shift.value;
  tile.setAttribute("aria-pressed",String(active));
 }
}

function showShift(){
 showRules();
 syncModeTiles();
 route.replaceChildren();
 const trial=shift.value==="certified-time-trial";
 const toys=shift.value==="toys",dispatch=shift.value==="royale",driving=shift.value==="driven";
 $("split").hidden=toys||dispatch||shift.value==="prix"||shift.value==="relay";
 $("solo").hidden=shift.value==="relay";
 $("movementSelect").hidden=toys||driving||dispatch||shift.value==="prix"||shift.value==="free";
 $("moreLaunch").textContent=toys?"Open signal desk":dispatch?"Open dispatch (1–4)":shift.value==="relay"?"Watch bots":"Start selected shift";
 route.hidden=toys||driving||dispatch||shift.value==="free"||shift.value==="prix"||shift.value==="relay"||!isWorks||shift.value==="the-pour";
 if(trial){
  trips.forEach((t,i)=>route.add(new Option(districtNames[t.from]+" → "+districtNames[t.to]+" · "+t.lengthM+" m",String(i))));
  route.value=String(trips.findIndex(t=>t.lengthM===376));
 }else{
  route.add(new Option("All districts",""));
  for(const id of districts)route.add(new Option(districtNames[id],id));
 }
}
function matchChoice():MatchOptions{
 return {boarding:true,...shifts[shift.value].choice,map:arena,
  ...(!isWorks&&toysOn&&!testing?{toys:"toybox-2"}:{}),
  ...(movement.value==="surface"?{physics:SURF_VERSION}:{}),...(route.hidden?{}:shift.value==="certified-time-trial"?{trip:Number(route.value)}:route.value?{district:route.value}:{})};
}
showShift();
if(query.has("route")&&Array.from(route.options).some(o=>o.value===query.get("route")))route.value=query.get("route")!;
refreshMenuShortcuts();syncSound();
function garageMusic(){
 if(radio){radio.score.streamScene("garage");radio.wake();radio.voice?.garage()}
 else void getRadio().then(()=>{if(webMenuActive)garageMusic()}).catch(()=>{});
}
for(const event of ["pointerdown","keydown","click"])window.addEventListener(event,e=>{
 if(roomsSelected||(e.target as Element)?.closest?.("#net-create"))return;
 if(webMenuActive)garageMusic();
},true);
window.addEventListener("pointerdown",()=>radio?.wake(),{once:true});

const picks=[...garage,walker,...(isWorks?[chairSummary]:[])];
const savedMenu=readSavedMenu();
let toysOn=toysEnabled(query.get("toys"),savedMenu.toys);
const toyButtons=Array.from(document.querySelectorAll<HTMLButtonElement>("#toysToggle [data-toys]"));
function showToys(){
 for(const btn of toyButtons)btn.setAttribute("aria-pressed",String((btn.dataset.toys==="on")===toysOn));
}
for(const btn of toyButtons)btn.onclick=()=>{
 toysOn=btn.dataset.toys==="on";showToys();writeSavedMenu({toys:toysOn});
 syncMenuUrl();
};
showToys();
function toysParam(map:string,kind:string){
 return toyRule(map==="crossdock"||kind==="driven"||kind==="royale",toysOn)??"off";
}
let botPace:BotPace=(query.get("bots")==="steady"||query.get("bots")==="fast")
 ?(query.get("bots") as BotPace)
 :(savedMenu.bots==="steady"?"steady":"fast");
const botButtons=Array.from(document.querySelectorAll<HTMLButtonElement>("#botsToggle [data-bots]"));
function setBotPace(next:BotPace,persist=true){
 botPace=next;
 for(const btn of botButtons)btn.setAttribute("aria-pressed",String(btn.dataset.bots===next));
 if(persist)writeSavedMenu({bots:next});
 if(webMenuActive)syncMenuUrl();
}
for(const btn of botButtons){
 btn.onclick=()=>setBotPace(btn.dataset.bots==="steady"?"steady":"fast",true);
}
setBotPace(botPace,false);
function currentChoices():{type:string;name:string}[]{
 if(shift.value==="free")return freeChoices;
 const base=picks.map(c=>({type:c.type,name:c.name}));
 if(shift.value==="driven")base.push({type:"mixer",name:"Transit mixer"});
 return base;
}

function renderCardDots(){
 const choices=currentChoices(),active=select("pick").value;
 const dots=$("cardDots");
 dots.replaceChildren();
 choices.forEach(c=>{
  const btn=document.createElement("button");
  btn.type="button";
  btn.setAttribute("aria-label",c.name);
  btn.setAttribute("aria-current",String(c.type===active));
  const dot=document.createElement("span");
  btn.append(dot);
  btn.onclick=()=>selectMachine(c.type);
  dots.append(btn);
 });
}

function selectMachine(type:string,persist=true){
 const pickEl=select("pick");
 if(!Array.from(pickEl.options).some(o=>o.value===type))return;
 pickEl.value=type;
 if(persist&&shift.value!=="free")writeSavedMenu({pick:type});
 stats();
}

function stepMachine(dir:1|-1){
 const choices=currentChoices();
 if(!choices.length)return;
 const idx=Math.max(0,choices.findIndex(c=>c.type===select("pick").value));
 const next=choices[(idx+dir+choices.length)%choices.length]!;
 selectMachine(next.type);
}

function fillGarage(){
 const free=shift.value==="free";
 const choices=free?freeChoices:picks;
 for(const [i,id] of ["pick","other"].entries()){
  const el=select(id);el.replaceChildren();
  for(const c of choices)el.add(new Option((i?"Teal  ·  ":"Amber  ·  ")+c.name,c.type));
  const preferred=query.get(id)??(!i&&!free?savedMenu.pick??"":"");
  el.value=preferred;
  if(!el.value)el.value=free?(i?"pumper":"ambulance"):(i?"broom":"flatbed");
  el.onchange=()=>{
   if(!i&&!free)writeSavedMenu({pick:el.value});
   stats();
  };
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
  }else if(shift.value!=="driven"&&shift.value!=="free"&&option)option.remove();
 }
 renderCardDots();
}
let wasFree=shift.value==="free";
shift.onchange=()=>{
 roomsSelected=false;showShift();
 const free=shift.value==="free";
 if(wasFree!==free){wasFree=free;fillGarage();}
 drivePicks();stats();
 if(webMenuActive)syncMenuUrl();
};
fillGarage();drivePicks();

function stats(){
 const picked=select("pick").value;
 renderCardDots();
 menuStage?.setMachine(picked);
 if(shift.value==="free"&&isResponseRig(picked)){
  const t=picked,s=responseSpecs[t];if(!s)return;
  $("cardName").textContent=responseName[t];
  $("special").textContent=t==="hazmat"?"Walk-in equipment body · tight turn":t==="ambulance"?"Curb entry · powered cot":"Cab tilt · ladder rack · deck gun";
  $("garage").textContent=(s.wheelbase/1000).toFixed(2)+" m wheelbase　·　"+insideCut(t,s.maxSteerDeg-1,true).toFixed(1)+"° inside lock";
  $("tune").textContent=tuning[t][0][0]+" m/s　·　"+tuning[t][1][0]+" m/s²　·　game rules";return;
 }
 if(picked==="mixer"){
  $("cardName").textContent="Transit mixer";
  const free=shift.value==="free";
  $("special").textContent=free?"Drive the mixer with the chute stowed":"Batch Plant road crew · haul and pour";
  $("garage").textContent=free?"Northwest pad · Road crew":"Batch Plant · Road crew";
  $("tune").textContent=free?"Drive only":"Choose a gantry and hold W to drive.";return;
 }
 const d=picks.find(x=>x.type===picked);
 if(!d)return;
 const width=Math.max(...d.layers.map(l=>l.y[1]-l.y[0]))/1000;
 const foot=["walker","chair"].includes(d.type);
 const height=(foot?Math.max(...d.layers.map(l=>l.z[1])):machine(d.type).stowedHeightMm)/1000;
 const homes:Record<string,string>={flatbed:"Fast on the open apron",tender:"Open roads · avoid the 3.6 m rack",broom:"Wide sweep · keep clear of low racks and bays",reach:"Rail and truck aprons · skip the bays and alleys",telehandler:"Tight turns in the shed and bays",walker:isWorks?"Scout a shortcut or ride the Crane Yard lift":"Climb the dock stairs and call plays",chair:"Drive the step-free routes at walking speed"};
 $("cardName").textContent=d.name;
 $("special").textContent=homes[d.type]??d.name;
 $("garage").textContent=width.toFixed(2)+" m wide  ·  "+height.toFixed(2)+" m "+(d.mast?"stowed (Muse)":"high")+(foot?"":"  ·  "+d.maxSteerDeg.toFixed(1)+"° lock");
 $("tune").textContent=(d.maxSpeed*.0036).toFixed(1)+" km/h  ·  "+(d.accel/1000).toFixed(1)+" m/s²  ·  "+(shift.value==="free"?"drive only":(laserReachMm(d.type)/1000)+" m beam  ·  game rule");
}
stats();select("tier").value=quality;
const rain=$("rain") as HTMLInputElement;
rain.checked=query.get("rain")==="1";
function activeTier():QualityPreset|"auto"{
 const v=select("tier").value;
 return v==="low"||v==="constrained"||v==="standard"||v==="workstation"?v:"auto";
}
function syncMenuUrl(map:string=arena){
 const url=new URL(location.href);
 const next=new URLSearchParams({
  map,bodies:bodyMode.value,
  ...(movement.value==="surface"?{physics:SURF_VERSION}:{}),
  route:route.value,shift:shift.value,tier:activeTier(),
  pick:select("pick").value,other:select("other").value,rain:rain.checked?"1":"0",
  bots:botPace,toys:toysParam(map,shift.value),
 });
 const room=query.get("room");
 if(room)next.set("room",room);
 if(query.get("intro")==="0")next.set("intro","0");
 url.search=next.toString();
 history.replaceState(null,"",url.href);
}
rain.onchange=()=>{if(webMenuActive)syncMenuUrl();else navigate("")};
select("tier").onchange=()=>{if(webMenuActive)syncMenuUrl()};

$("cardPrev").onclick=()=>stepMachine(-1);
$("cardNext").onclick=()=>stepMachine(1);

// 4 mode tiles: Grand Prix, Last Crew Rolling, Free drive, Online rooms.
async function openOnlineRoom(){
 if(openingRoom||!/^https?:$/.test(location.protocol))return;
 openingRoom=true;syncModeTiles();syncMenuUrl();
 const play=$("solo") as HTMLButtonElement;
 play.disabled=true;play.setAttribute("aria-busy","true");
 for(const tile of modeTiles)tile.disabled=true;
 try{
  const m=await import("./net/invite");
  if(await m.createRoom(toysOn).catch(m.connectionError))return;
 }catch(e){fail(e)}
 openingRoom=false;syncModeTiles();
 play.disabled=false;play.removeAttribute("aria-busy");
 for(const tile of modeTiles)tile.disabled=false;
}
if(!/^https?:$/.test(location.protocol)){
 const roomsTile=document.getElementById("net-create");
 if(roomsTile){roomsTile.title="Online rooms require an HTTP/HTTPS server";(roomsTile as HTMLButtonElement).disabled=true}
}
for(const tile of modeTiles){
 tile.onclick=()=>{
  const kind=tile.dataset.modeTile;
  if(kind==="rooms"){
   if(roomsSelected)return;
   roomsSelected=true;syncModeTiles();$("solo").hidden=false;
   void getRadio().then(r=>r.confirmRoom());
   return;
  }
  roomsSelected=false;syncModeTiles();$("solo").hidden=shift.value==="relay";
  if(!isWorks){
   const url=new URL(location.href);
   url.search=new URLSearchParams({map:"works",shift:kind!,tier:select("tier").value,pick:select("pick").value,toys:toysParam("works",kind!)}).toString();
   location.replace(url.href);
   return;
  }
  if(shift.value!==kind){
   shift.value=kind!;
   shift.dispatchEvent(new Event("change"));
  }
 };
}

// More & Gear modal sheets.
let activeSheet:"more"|"gear"|null=null;
function setSheet(which:"more"|"gear"|null){
 if(which==="more"&&isWebBuild())void getRadio();
 if(which==="gear"&&isWebBuild())void getRadio().then(r=>r.settings());
 activeSheet=which;
 $("moreSheet").hidden=which!=="more";
 $("gearSheet").hidden=which!=="gear";
 if(which==="more")$("closeMore").focus();
 else if(which==="gear")$("closeGear").focus();
}
function closeMenuSheet(){
 const sheet=activeSheet;
 if(!sheet)return;
 setSheet(null);
 $(sheet==="more"?"moreBtn":"gearBtn").focus();
}
$("moreBtn").onclick=()=>setSheet("more");
$("closeMore").onclick=closeMenuSheet;
$("gearBtn").onclick=()=>setSheet("gear");
$("closeGear").onclick=closeMenuSheet;
for(const id of ["moreSheet","gearSheet"]){
 $(id).addEventListener("click",e=>{if(e.target===$(id))closeMenuSheet()});
}

// The guide sits above Settings; native subdialogs leave their parent visible and inert.
let menuGuideOpen=false;
function setMenuGuide(show:boolean){
 if(show)void getRadio().then(r=>{if(menuGuideOpen)r.voice?.guide(true)});
 else radio?.voice?.guide(false);
 menuGuideOpen=show;
 $("dialog").hidden=!show;
 if(show){
  setSheet(null);
  $("title").textContent="How to play";
  $("finishes").hidden=true;
  for(const id of ["resume","restart","save","findings"])$(id).hidden=true;
  $("modelChecks").textContent="Model checks run once a shift starts.";
  $("dialogBack").focus();
 }else{
  setSheet("gear");
  $("guide").focus();
 }
}
$("guide").addEventListener("click",e=>{
 if($("lobby").hidden||activeSheet!=="gear")return;
 e.stopImmediatePropagation();setMenuGuide(true);
},true);
$("dialogBack").addEventListener("click",e=>{
 if(!menuGuideOpen)return;
 e.stopImmediatePropagation();setMenuGuide(false);
},true);

$("moreCup").onclick=()=>{setSheet(null);navigate("solo","works",{shift:"prix",cup:"1"})};
$("moreBell").onclick=()=>{setSheet(null);navigate("solo","works",{shift:"prix",bell:"1"})};
$("moreChief").onclick=()=>{setSheet(null);navigate("solo","works",{shift:"prix",chief:"1"})};
$("xlDriveGroup").hidden=!isWorks;
const xlPartner=select("xlPartner");
for(const rig of freeChoices)if(rig.type!=="flatbed")xlPartner.add(new Option(rig.name,rig.type));
xlPartner.value="pumper";
$("moreStation").onclick=()=>{
 const params=new URLSearchParams({map:"works-xl",shift:"free",mode:"solo",pick:"flatbed",other:xlPartner.value,tier:select("tier").value});
 location.search=params.toString();
};
$("moreXL").onclick=()=>{
 setSheet(null);
 if(webMenuActive){
  const url=new URL(location.href);url.search="?map=works-xl";
  history.replaceState(null,"",url.href);
  void startRace({mode:"solo",shift:"works-xl",map:"works-xl",pick:select("pick").value}).catch(fail);
  return;
 }
 location.search="?map=works-xl";
};
$("moreLaunch").onclick=()=>{setSheet(null);navigate(shift.value==="relay"?"watch":"solo")};

let clearanceLoaded=false;
$("moreClearance").onclick=async()=>{
 const box=$("clearanceBox");
 if(!box.hidden){box.hidden=true;return}
 box.hidden=false;
 if(clearanceLoaded)return;
 box.textContent="Measuring yard clearances…";
 try{
  const [,{renderYardClearance}]=await Promise.all([ensureWorksSite(),import("./web/yard-clearance")]);
  renderYardClearance(box,false);
  clearanceLoaded=true;
 }catch(err){
  box.textContent="Clearance table unavailable: "+String(err);
 }
};

function disposeMenuStage(){
 if(stageTimer!==undefined){clearTimeout(stageTimer);stageTimer=undefined}
 menuStage?.dispose();menuStage=undefined;
}
function scheduleMenuStage(delayMs:number){
 if(menuStage||stageTimer!==undefined||$("lobby").hidden)return;
 stageTimer=setTimeout(async()=>{
  stageTimer=undefined;
  if($("lobby").hidden||menuStage)return;
  const {createMenuStage}=await import("./web/menu-stage");
  if($("lobby").hidden||menuStage)return;
  const stage=createMenuStage($("menuStage") as HTMLCanvasElement,dir=>stepMachine(dir));
  stage.setReducedMotion(access.options.reduceMotion);
  stage.setMachine(select("pick").value);
  menuStage=stage;
 },delayMs);
}

// Keyboard + Gamepad navigation while the garage is visible.
let garageInputBound=false;
let padRaf=0;
function startPadLoop(){
 if(padRaf||$("lobby").hidden)return;
 if(globalThis.ROW_HOSTED&&window.rowActivity){try{navigator.getGamepads?.()}catch{return}}
 let prevA=false,prevB=false,prevY=false,prevStart=false,prevLeft=false,prevRight=false,prevUp=false,prevDown=false;
 function pollPad(){
  if($("lobby").hidden){padRaf=0;return}
  padRaf=requestAnimationFrame(pollPad);
  const pads=navigator.getGamepads?.();
  if(!pads)return;
  let pad:Gamepad|null=null;
  for(const p of pads){if(p&&p.connected){pad=p;break}}
  if(!pad)return;
  const btn=(i:number)=>Boolean(pad!.buttons[i]?.pressed);
  const ax=pad.axes[0]??0,ay=pad.axes[1]??0;
  const a=btn(0),b=btn(1),y=btn(3),start=btn(9);
  const left=btn(14)||btn(4)||ax<-.55,right=btn(15)||btn(5)||ax>.55;
  const up=btn(12)||ay<-.55,down=btn(13)||ay>.55;
  const modal=Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1);
  if(modal){
   if(b&&!prevB){
    if(access.open)$("closeAccess").click();
    else (modal.querySelector<HTMLButtonElement>("#lockerCancel,#garageWalkClose,#nightClose"))?.click();
   }
  }else if(b&&!prevB){
   if(!$("dialog").hidden)$("dialogBack").click();
   else if(activeSheet)closeMenuSheet();
  }else if(start&&!prevStart&&!menuGuideOpen){
   if(activeSheet==="gear")closeMenuSheet();else setSheet("gear");
  }else if(y&&!prevY&&!menuGuideOpen){
   if(activeSheet==="more")closeMenuSheet();else setSheet("more");
  }else if(!activeSheet&&!access.open&&$("dialog").hidden){
   if(left&&!prevLeft)stepMachine(-1);
   if(right&&!prevRight)stepMachine(1);
   if((up&&!prevUp)||(down&&!prevDown)){
    const selectable=modeTiles.filter(t=>!t.disabled);
    const idx=Math.max(0,selectable.findIndex(t=>t.getAttribute("aria-pressed")==="true"));
    selectable[(idx+(down?1:-1)+selectable.length)%selectable.length]?.click();
   }
   if(a&&!prevA){
    const play=$("solo") as HTMLButtonElement;
    if(!play.disabled&&!play.hidden)play.click();
   }
  }else if(activeSheet){
   const sheetEl=$(activeSheet+"Sheet");
   if((up&&!prevUp)||(down&&!prevDown)){
    const items=Array.from(sheetEl.querySelectorAll<HTMLElement>("button:not([disabled]):not([hidden]),select:not([disabled]):not([hidden]),input:not([disabled]):not([hidden])")).filter(el=>el.offsetParent!==null);
    if(items.length){
     const cur=items.indexOf(document.activeElement as HTMLElement);
     const nextIdx=cur<0?0:(cur+(down?1:-1)+items.length)%items.length;
     items[nextIdx]?.focus();
    }
   }
   if(a&&!prevA){
    const focused=document.activeElement as HTMLElement|null;
    if(focused&&sheetEl.contains(focused))focused.click();
   }
  }
  prevA=a;prevB=b;prevY=y;prevStart=start;prevLeft=left;prevRight=right;prevUp=up;prevDown=down;
 }
 padRaf=requestAnimationFrame(pollPad);
}
function setupGarageInput(){
 if(!garageInputBound){
  garageInputBound=true;
  window.addEventListener("keydown",e=>{
   if($("lobby").hidden||access.open||document.querySelector("dialog[open]"))return;
   if(e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.code==="Escape"&&(menuGuideOpen||activeSheet)){
    e.preventDefault();
    e.stopImmediatePropagation();
    if(!e.repeat){if(menuGuideOpen)setMenuGuide(false);else closeMenuSheet()}
    return;
   }
   if(activeSheet||!$("dialog").hidden)return;
   const tag=(e.target as HTMLElement|null)?.tagName;
   const inControl=tag==="SELECT"||tag==="INPUT"||tag==="TEXTAREA";
   if(e.code==="ArrowLeft"||(!inControl&&e.code==="KeyA")){e.preventDefault();stepMachine(-1);return}
   if(e.code==="ArrowRight"||(!inControl&&e.code==="KeyD")){e.preventDefault();stepMachine(1);return}
   if(e.code==="ArrowUp"||e.code==="ArrowDown"){
    e.preventDefault();
    const idx=Math.max(0,modeTiles.findIndex(t=>t.getAttribute("aria-pressed")==="true"));
    const nextIdx=(idx+(e.code==="ArrowDown"?1:-1)+modeTiles.length)%modeTiles.length;
    const target=modeTiles[nextIdx]!;
    target.click();
    target.focus();
    return;
   }
   if((e.code==="Enter"||e.code==="Space")&&!inControl){
    const activeEl=document.activeElement as HTMLElement|null;
    if(!activeEl||roomsSelected&&activeEl===$("net-create")||activeEl===document.body||activeEl===$("solo")||activeEl===$("menuStage")){
     const play=$("solo") as HTMLButtonElement;
     if(!play.disabled&&!play.hidden){e.preventDefault();play.click()}
    }
   }
  },true);
  window.addEventListener("pagehide",()=>{if(padRaf)cancelAnimationFrame(padRaf);disposeMenuStage()},{once:true});
 }
 startPadLoop();
}

export interface CineSlot{
 enterGrid?:(warm:()=>Promise<void>)=>Promise<void>;
 abort?:()=>void;
 show(context:{mode:string;shift:string;map:string;pick:string}):void|Promise<void>;
 progress?(label:string,fraction:number):void;
 hide():void|Promise<void>;
}
interface RaceRequest{
 mode:string;
 shift:string;
 map:string;
 pick:string;
 other?:string;
 bell?:boolean;
 cup?:boolean;
 chief?:boolean;
 items?:boolean;
 bots?:BotPace;
}
let webMenuActive=false;
let raceLaunching=false;
let webMenuInitialized=false;
let prefetchTimer:ReturnType<typeof setTimeout>|undefined;
let prefetchStarted=false;

function cancelIdlePrefetch(){
 if(prefetchTimer!==undefined){clearTimeout(prefetchTimer);prefetchTimer=undefined}
}
function scheduleIdlePrefetch(){
 if(prefetchStarted||prefetchTimer!==undefined||!isWebBuild()||!webMenuActive)return;
 const conn=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
 if(conn?.saveData)return;
 // Run low-priority prefetch after first paint and 3D hero card load so cold menu stays < 256 KiB.
 prefetchTimer=setTimeout(()=>{
  prefetchTimer=undefined;
  if(!webMenuActive||raceLaunching||prefetchStarted)return;
  prefetchStarted=true;
  prefetchPrixRuntime();
  void import("./sound").catch(()=>{});
  prefetchAssetBytes("works/site.bin");
  for(const k of ["flatbed","tender","broom","reach","telehandler"])prefetchAssetBytes(`yard/${k}-lod1.glb`);
  prefetchAssetBytes("lightmap/layout.bin");
  for(let k=0;k<5;k++)prefetchAssetBytes(`lightmap/1k/${k}.bin`);
 },750);
}

function activeCineSlot():CineSlot|undefined{
 return (window as any).__rowCineSlot??(window as any).row?.cine;
}
let playedIntro=false;
async function getIntro(map:string,shift:string,preview=false):Promise<CineSlot|undefined>{
 const decision=shouldPlayIntro(query,access.options);
 // XL free drive has its own opening: the map from the air, playing while the map loads. Not on a slow or metered line.
 if(!preview&&map==="works"&&shift==="free"&&query.get("map")==="works-xl"){
  const line=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  if(!decision.play||playedIntro||!isWebBuild()||line?.saveData||/2g|3g/.test(line?.effectiveType??""))return;
  playedIntro=true;
  return (await import("./cine/xl-film")).xlFilm({still:decision.reducedMotion});
 }
 if(query.has("room")||map==="works-xl"||(!preview&&(!decision.play||playedIntro)))return;
 if(!preview)playedIntro=true;
 showBootProgress("Preparing shift change…",.05);
 try{
  const [{intro},radio]=await Promise.all([import("./cine/intro"),getRadio()]);
  return intro({map,shift,tier:activeTier(),radio,names:districtNames,reduced:decision.reducedMotion,preview});
 }finally{hideBootProgress()}
}
function introControls(){
 const toggle=$("cineToggle") as HTMLInputElement;
 toggle.checked=!readCinePrefs().disabled;
 toggle.onchange=()=>setCineDisabled(!toggle.checked);
 $("watchIntro").onclick=async()=>{
  if(raceLaunching)return;
  raceLaunching=true;cancelIdlePrefetch();disposeMenuStage();setSheet(null);$("lobby").hidden=true;
  try{
   const slot=await getIntro(arena,shift.value,true);
   await slot?.show({map:arena,shift:shift.value,mode:"watch",pick:select("pick").value});
   await slot?.hide();
  }catch(e){fail(e)}
  finally{
   toggle.checked=!readCinePrefs().disabled;
   raceLaunching=false;$("lobby").hidden=false;garageMusic();scheduleMenuStage(40);$("solo").focus();
  }
 };
}

function returnToGarage(){
 raceLaunching=false;
 playedIntro=false;($("cineToggle") as HTMLInputElement).checked=!readCinePrefs().disabled;
 hideBootProgress();
 $("hud").hidden=true;
 $("lobby").hidden=false;
 document.body.classList.add("web-menu");
 webMenuActive=true;
 garageMusic();
 $("moreCupSub").textContent=cupLabel()+" · items off";
 syncMenuUrl(arena);
 if(!webMenuInitialized){void bootWebMenu()}
 else{
  for(const id of ["solo","split","watch","loadReplay","crewEdit","crewTour"])($(id) as HTMLButtonElement).disabled=false;
  setupGarageInput();
  scheduleMenuStage(40);
  (window as any).row={ready:true,web:isWebBuild(),room:query.get("room"),cine:activeCineSlot(),startRace,stats:()=>({map:arena,mode:"lobby",quality:activeTier(),bots:botPace,web:isWebBuild()})};
 }
 $("solo").focus();
}

export async function startRace(req:RaceRequest){
 if(raceLaunching)return;
 raceLaunching=true;
 cancelIdlePrefetch();
 setSheet(null);
 disposeMenuStage();
 webMenuActive=false;
 radio?.voice?.stop();
 radio?.score.fadeGarage();
 document.body.classList.remove("web-menu");
 $("lobby").hidden=true;
 const web=isWebBuild();
 // Historic benchmark URLs have no pace rule. Live starts use the menu choice.
 const raceBots=testing&&!query.has("bots")?undefined:req.bots??botPace;
 const raceToys=toyRule(req.shift!=="prix",toysOn&&!testing);
 const tier=activeTier();
 let cine=activeCineSlot();
 const cineEl=document.getElementById("cineSlot");
 const setProgress=(label:string,fraction:number)=>{
  if(cine){cine.progress?.(label,fraction);return}
  if(web&&!cineEl)showBootProgress(label,fraction,true);
 };
 const endIntro=async()=>{
  if(cine)await cine.hide();
  if(cineEl)cineEl.hidden=true;
  hideBootProgress();
 };
 try{
  cine??=await getIntro(req.map,req.shift);
  if(cine)await cine.show({mode:req.mode,shift:req.shift,map:req.map,pick:req.pick});
  else if(cineEl)cineEl.hidden=false;
  else if(web){showBootProgress("Starting…",0.08,true);await yieldToPaint()}

  if(req.map==="works-xl"){
   const {launchXL}=await import("./works-xl/screen");
   await endIntro();
   launchXL(new URLSearchParams(location.search),testing);
   return;
  }
  if(req.map==="works"&&req.shift==="toys"){
   const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
    setProgress(`Loading Works fleet (${done}/${total})…`,0.15+0.45*(done/Math.max(1,total)));
   }));
   const [,,{launchToys},activeRadio]=await Promise.all([ensureWorksSite(),rigsTask,import("./toys/desk"),getRadio()]);
   setProgress("Starting Signal Desk…",0.78);if(web&&!cine)await yieldToPaint();
   await launchToys(tier,testing,activeRadio);
   await endIntro();
   return;
  }
  if(req.map==="works"&&req.shift==="driven"){
   const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
    setProgress(`Loading Works fleet (${done}/${total})…`,0.15+0.45*(done/Math.max(1,total)));
   }));
   const [,,{launchDriven},activeRadio]=await Promise.all([ensureWorksSite(),rigsTask,import("./royale/cockpit"),getRadio()]);
   setProgress("Starting Last Crew Rolling…",0.78);if(web&&!cine)await yieldToPaint();
   await launchDriven(tier,req.mode,req.pick,req.other??select("other").value,testing,activeRadio,undefined,raceBots,raceToys);
   await endIntro();
   return;
  }
  if(req.map==="works"&&req.shift==="royale"){
   const [,{launchRoyale},activeRadio]=await Promise.all([ensureWorksSite(),import("./royale/screen"),getRadio()]);
   await endIntro();
   launchRoyale(req.mode==="watch",testing,activeRadio,raceBots,raceToys);
   return;
  }
  if(req.map==="works"&&req.shift==="free"){
   setProgress("Loading Works fleet…",cine?.15:0.4);if(web&&!cine)await yieldToPaint();
   const choices=[req.pick,req.other??select("other").value];
   if(!choices.every(isFreeRig))throw new Error("Choose two Free drive rigs");
   const xlFree=req.mode==="solo"&&query.get("map")==="works-xl",types=xlFree&&query.get("rides")!=="off"?(await import("./station9/rides")).wholeFleet(choices):choices;
   const yard=types.filter(isYardRig);
   const [,{launchFree}]=await Promise.all([ensureWorksSite(),import("./render/free-screen"),
    yard.length?import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(yard)):undefined]);
   await launchFree(req.mode,types,testing,part=>setProgress("Opening the yard…",part),endIntro);
   return;
  }
  if(req.map==="works"&&req.shift==="prix"){
   await bootPrixMode({
    tier,watch:req.mode==="watch",pick:req.pick,test:testing,radioTask:getRadio(),
    lod1Only:web&&!testing,
    onProgress:(label,fraction)=>{setProgress(label,fraction)},
    options:{
     skipBriefing:!new URLSearchParams(location.search).has("wall"),
     enterGrid:cine?.enterGrid,
     bell:req.bell,cup:req.cup,chief:req.chief,items:req.items,bots:raceBots,toys:raceToys,
     onGarage:web?returnToGarage:undefined,
     onNext:web?(next=>{
      raceLaunching=false;
      const nextUrl=new URL(location.href);
      const p=new URLSearchParams({map:"works",shift:"prix",mode:req.mode,tier:activeTier(),pick:next.pick??req.pick,bots:next.bots??raceBots??botPace});
      p.set("toys",next.toys??"off");
      if(next.bell)p.set("bell","1");
      if(next.cup)p.set("cup","1");
      if(next.chief)p.set("chief","1");
      if(next.items===false)p.set("items","0");
      nextUrl.search=p.toString();
      history.replaceState(null,"",nextUrl.href);
      void startRace({mode:req.mode,shift:"prix",map:"works",pick:next.pick??req.pick,bell:next.bell,cup:next.cup,chief:next.chief,items:next.items,bots:next.bots??raceBots}).catch(fail);
     }):undefined,
    },
   });
   await endIntro();
   return;
  }
  await endIntro();
  await startMatchHost(undefined,req.mode,req.shift,req.pick,req.other??select("other").value);
 }catch(err){
  raceLaunching=false;
  cine?.abort?.();
  await endIntro();
  throw err;
 }
}

function navigate(nextMode:string,map:string=arena,extra?:Record<string,string>){
 disposeMenuStage();
 const targetShift=extra?.shift??shift.value;
 if(nextMode&&targetShift==="relay")nextMode="watch";
 const url=new URL(location.href);
 const next=new URLSearchParams({
  mode:nextMode,map,bodies:bodyMode.value,
  ...(movement.value==="surface"?{physics:SURF_VERSION}:{}),
  route:route.value,shift:targetShift,tier:activeTier(),
  pick:select("pick").value,other:select("other").value,rain:rain.checked?"1":"0",
  bots:botPace,toys:toysParam(map,targetShift),
 });
 if(extra)for(const [k,v] of Object.entries(extra))next.set(k,v);
 // Preserve room code and other host parameters (e.g., NET-1 /?room=<code>).
 const room=query.get("room");
 if(room)next.set("room",room);
 url.search=next.toString();
 // Stay in-page on the hosted web build whenever launching into a race on the same map.
 if(webMenuActive&&nextMode&&map===arena){
  history.replaceState(null,"",url.href);
  void startRace({
   mode:nextMode,shift:targetShift,map,
   pick:select("pick").value,other:select("other").value,
   bell:extra?.bell==="1"?true:undefined,
   cup:extra?.cup==="1"?true:undefined,
   chief:extra?.chief==="1"?true:undefined,
   items:extra?.cup==="1"?false:undefined,
   bots:botPace,
  }).catch(fail);
  return;
 }
 location.replace(url.href);
}
for(const id of ["solo","split","watch"])$(id).onclick=()=>id==="solo"&&roomsSelected?void openOnlineRoom():navigate(id);

function readSavedCrewName():string{
 try{const raw=localStorage.getItem("row.avatar.v1");if(raw){const p=JSON.parse(raw);if(typeof p?.nameTag==="string"&&p.nameTag)return p.nameTag}}catch{}
 return "V. CHEN";
}

function fail(e:any){console.error(e);hideBootProgress();$("load").classList.remove("quiet");$("load").textContent=String(e);$("center").textContent=String(e);$("center").style.fontSize="20px"}

async function startMatchHost(initialReplayFile?:File,launchMode=mode,launchShift=shift.value,launchPick=select("pick").value,launchOther=select("other").value){
 const web=isWebBuild();
 if(web){showBootProgress("Loading yard fleet & runtime…",0.2,true);await yieldToPaint()}
 const rigsTask=import("./web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(undefined,(done,total)=>{
  if(web)showBootProgress(`Loading yard fleet (${done}/${total})…`,0.2+0.35*(done/Math.max(1,total)),true);
 }));
 const [,,{launchMatch},activeRadio]=await Promise.all([ensureWorksSite(),rigsTask,import("./match-screen"),getRadio()]);
 if(web){showBootProgress("Starting shift…",0.65,true);await yieldToPaint()}
 await launchMatch({
  arena,isWorks,mode:launchMode,bench,testing,quality:activeTier(),
  shiftValue:launchShift,bodyModeValue:bodyMode.value as BodyMode,
  pickValue:launchPick,otherValue:launchOther,
  matchChoice,districtNames,radio:activeRadio,access,
  setAccessHandlers(onChange,onOpen){accessChangeHandler=onChange;accessOpenHandler=onOpen},
  query:new URLSearchParams(location.search),navigate,venueControls,showRules,updateStats:stats,initialReplayFile
 });
}

async function bootWebMenu(){
 webMenuActive=true;
 webMenuInitialized=true;
 document.body.classList.add("web-menu");
 $("crewName").textContent=readSavedCrewName();
 $("load").textContent=query.has("room")?`Room ${query.get("room")} ready`:"";
 $("load").classList.toggle("quiet",!query.has("room"));
 for(const id of ["solo","split","watch","loadReplay","crewEdit","crewTour"])($(id) as HTMLButtonElement).disabled=false;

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
   if(activeSheet==="gear")$("nightOpen").click();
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
     if(isWorks)selectMachine("chair");
     else{$("load").classList.remove("quiet");$("load").textContent="Chair saved · choose The Works for step-free routes"}
    }else if(select("pick").value==="chair")selectMachine("walker");
    stats();
   });
   window.addEventListener("pagehide",()=>disposePortrait?.(),{once:true});
  })().catch(err=>{portraitReady=undefined;hideBootProgress();$("load").classList.remove("quiet");$("load").textContent=String(err);throw err});
 };
 $("crewEdit").onclick=async()=>{await ensureCrewPanel();if(activeSheet==="gear")$("crewEdit").click()};
 $("crewTour").onclick=async()=>{await ensureCrewPanel();if(activeSheet==="gear")$("crewTour").click()};

 // Lazy Replay Loader from menu.
 const fileInput=$("take") as HTMLInputElement;
 $("loadReplay").onclick=()=>fileInput.click();
 fileInput.onchange=()=>{
  const f=fileInput.files?.[0];if(!f)return;
  setSheet(null);
  disposeMenuStage();
  document.body.classList.remove("web-menu");
  void startMatchHost(f).catch(fail);
 };

 setupGarageInput();
 // Delay the 3D showcase until after first paint so the initial menu shell stays < 256 KiB.
 scheduleMenuStage(360);
 scheduleIdlePrefetch();

 (window as any).row={
  ready:true,
  web:true,
  room:query.get("room"),
  cine:activeCineSlot(),
  startRace,
  stats:()=>({map:arena,mode:"lobby",quality:activeTier(),bots:botPace,web:true})
 };
}

async function boot(){
 if(globalThis.ROW_HOSTED&&window.name!=="row-solo"&&(query.has("frame_id")||location.hostname.endsWith(".discordsays.com"))){
  const {bootActivity}=await import("./discord/activity");
  bootActivity(query,{modeTiles,getRadio,tier:activeTier,toys:()=>toysOn,reduceMotion:()=>access.options.reduceMotion,
   bots:()=>botPace,available:()=>webMenuActive&&!raceLaunching,
   hide:()=>{webMenuActive=false;cancelIdlePrefetch();disposeMenuStage();setSheet(null);radio?.voice?.stop();radio?.score.fadeGarage();document.body.classList.remove("web-menu")},
   back:returnToGarage});
 }
 // A ?room= link goes straight to the room lobby: no menu and no intro.
 if(query.has("room")&&/^https?:$/.test(location.protocol)){
  const web=isWebBuild();
  if(web){$("lobby").hidden=true;showBootProgress("Joining room…",0.1,true);await yieldToPaint()}
  const {online}=await import("./net/lobby");
  hideBootProgress();
  if(await online(query,quality,getRadio,toysOn,access.options.reduceMotion))return;
 }
 const web=isWebBuild();
 const directMode=Boolean(mode)||query.has("fleet")||query.get("map")==="works-xl";
 introControls();
 if(web&&!directMode){
  await bootWebMenu();
  return;
 }
 if(isWorks&&!web){
  const {setupNight}=await import("./night");
  setupNight($("nightOpen"));
 }
 if(query.has("fleet")){
  if(web){$("lobby").hidden=true;showBootProgress("Loading fleet gallery…",0.15,true);await yieldToPaint()}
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
  if(query.get("shift")==="free"){
   const partner=query.get("other");
   await startRace({mode:"solo",shift:"free",map:"works",pick:"flatbed",other:isFreeRig(partner)&&partner!=="flatbed"?partner:"pumper"});
   return;
  }
  await startRace({mode:"solo",shift:"works-xl",map:"works-xl",pick:select("pick").value});
  return;
 }
 if(mode&&isWorks&&["toys","driven","royale","free","prix"].includes(shift.value)){
  await startRace({
   mode,shift:shift.value,map:arena,
   pick:select("pick").value,other:select("other").value,
   bell:query.get("bell")==="1"?true:undefined,
   cup:query.get("cup")==="1"?true:undefined,
   chief:query.get("chief")==="1"?true:undefined,
   items:query.has("items")?query.get("items")!=="0":undefined,
   bots:botPace,
  });
  return;
 }
 if(!directMode){
  setupGarageInput();
  scheduleMenuStage(80);
 }
 if(mode){
  $("lobby").hidden=true;
  const slot=await getIntro(arena,shift.value);
  await slot?.show({mode,map:arena,shift:shift.value,pick:select("pick").value});
  await slot?.hide();
 }
 await startMatchHost();
}
boot().catch(fail);
