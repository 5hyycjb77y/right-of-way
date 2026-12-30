import {practice,site,botFrame,type Site,type Frame,type Command,locked,stowPrompt,displayNotice,testGate,low,needle,gunBay,practiceTools} from "../machines/free";
import {isTouchViewport} from "../web/viewport";
import {isFreeRig,isResponseRig,freeNames,type FreeRig} from "../machines/free-fleet";
import {profile} from "../shared-driving/pace";
import {labels,cut} from "../machines/rig";
import {toolName} from "../machines/yard-tools";
import {quick} from "../machines/boost";
import {
  FreeCameraInput,
  createFreeCameraState,
  focusFreeCamera,
  resetFreeCamera,
  type CameraViewportBounds,
  type FreeCameraState,
} from "./free-camera";
import {responseView} from "./response";
import type {Berth} from "../station9/klitsa/berth";

const get=(id:string)=>document.getElementById(id)!;
/** tell hears how far the loading is. open is waited for once everything is drawn, just before the clock starts. */
export async function launchFree(mode:string,types:FreeRig[],test:boolean,tell?:(part:number)=>void,open?:()=>Promise<void>){
  const split=mode==="split",watch=mode==="watch",canvas=get("scene") as HTMLCanvasElement;
  const url=new URL(location.href),press=test&&url.searchParams.has("press");
  let frost:ReturnType<typeof import("../station9/cold-snap").coldSnap>|undefined;
  const xl=mode==="solo"&&url.searchParams.get("map")==="works-xl"?await import("../station9/site"):undefined;
  // Nothing sends the south road, the hill or the ferry to another player, so a room link must never look shared.
  if(xl&&url.searchParams.has("room")){get("load").textContent="Free Drive on Works XL is for one player. Open it without the room link.";return}
  get("load").textContent=xl?"Opening North Road…":"Opening the Northwest pad…";
  const startJob=url.searchParams.get("start");
  const finished=xl&&(startJob==="dig-west"||startJob==="dome"||!startJob);
  if(xl&&!finished)(await import("../station9/rain-dome/state")).bind();
  const stadium=finished?await (await import("../station9/rain-dome/view")).commission():undefined;
  const layout=xl?await import("../station9/plant"):undefined;
  const plant=layout?.plantEnabled()?layout:undefined;
  const lift=xl&&types[0]==="flatbed"&&(startJob==="crane"||startJob==="crane-pad")?new (await import("../station9/crane")).Lift():undefined;
  const earth=xl&&types[0]==="flatbed"&&startJob==="dig"?await import("../station9/bowl"):undefined;
  const job=earth?new earth.Bowl():undefined;
  const shift=job?.crawler?(await import("../station9/shift")).openShift(job):undefined;
  if(shift){
    window.addEventListener("pagehide",shift.flush);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)shift.flush()});
  }
  const world:Site=xl?xl.site(types[0]==="flatbed"&&url.searchParams.get("berth")!=="off",!!lift,job,url.searchParams.get("landing")!=="off",url.searchParams.get("shore")!=="off",url.searchParams.get("doors")!=="off"):site(),
    machinery=xl?.startYard(world.obstacles),view=await responseView(canvas,world,types,split,press,xl);
  stadium?.mount(view.scene);
  if(plant)world.obstacles.push(...plant.plantContacts());
  tell?.(.45);
  // Station 9's folding doors. doors=off leaves the bays open, as they were.
  const doors=world.doors,drawDoors=doors?(await import("../station9/bay-door-view")).mountBayDoors(view.scene):undefined;
  const bayTrial=xl&&!press?(await import("../station9/bay-run")).bayRun(world):undefined;
  const loader=job?.tooth?.loader;
  if(loader){loader.sync();world.obstacles.push(loader.obstacle as any)}
  const loaderDraw=loader?(await import("../station9/dome-loader-view")).makeLoader(view.scene,job!):undefined;
  if(job?.crawler)job.crawler.obstacle=world.obstacles.find(b=>b.id==="Track base") as any;
  job?.crawler?.sync();
  const soil=job?new Image():undefined;
  if(soil){soil.src=(await import("../web/station9-src")).clay();await soil.decode()}
  const drawJob=job?(await import("../station9/bowl-view")).breakGround(view.scene,view.deck,job,soil!):undefined;
  let cab=false,ink=false;
  function inspection(code:string){
    if(!drawJob?.inspect||!job?.excavating||paused||follow||walk?.active)return;
    if(code==="KeyB"){cab=!cab;if(!cab)ink=false}
    else {ink=!ink;if(ink)cab=true}
  }
  if(job?.tooth)drawJob?.mountFill(job,world);
  if(drawJob)window.addEventListener("pagehide",e=>{if(!e.persisted)drawJob.dispose()});
  const drawLift=lift?(await import("../station9/crane-view")).craneView(view.scene,view.deck,lift):undefined;
  const range=xl?await import("../station9/impact"):undefined;
  const row=range?new range.ImpactRow(world):undefined;
  const freightDraw=row?(await import("../station9/freight")).freightView(view.scene,row):undefined;
  const salvage=xl?new (await import("../station9/salvage-drive")).SalvageDrive(world):undefined;
  const drawShed=salvage?(await import("../station9/salvage-yard")).yardView(view.scene,salvage):undefined;
  // Rain stays off the ground under the old shed, a bay at a time while it stands.
  if(salvage){const {roof}=await import("../station9/hour");for(const {id} of salvage.bays)roof(213.5+5*id,93,218.5+5*id,99,6.3).up=()=>salvage.bays[id].start<0&&!salvage.bays[id].removed}
  const yard=row&&salvage?(await import("../station9/yard-round")).yardRound(view.scene,row,salvage):undefined;
  const contacts=xl?(await import("../station9/contacts")).contactResponse(world):undefined;
  const atRamp=!!xl&&types[0]==="flatbed"&&["ramp","short"].includes(url.searchParams.get("start")??"");
  const first=!!xl&&startJob==="first-shift"&&types[0]==="flatbed";
  const crossing=!!xl&&startJob==="crossing"&&types[0]==="flatbed"&&!split&&!watch&&
    !url.searchParams.has("weather")&&!url.searchParams.has("creek");
  let guide:ReturnType<typeof import("../station9/first-shift").firstShift>|undefined;
  const atYard=!!xl&&url.searchParams.get("start")==="yard";
  const run=atYard||!!xl&&url.searchParams.get("start")==="salvage";
  const atWinter=!!xl&&url.searchParams.get("start")==="winter";
  let fairTick=0;
  const atFreight=!!xl&&url.searchParams.get("start")==="freight";
  const {siteAddress}=await import("../web/site-pass"),atSite=!!xl&&!!siteAddress&&startJob==="build-day";
  const gate=xl&&siteAddress?await import("../station9/build-day-gate"):undefined;
  gate?.mountGate(view.scene);
  const defaultZoom=split?13:9.1;
  const cameras=types.map(()=>createFreeCameraState({zoom:defaultZoom,wide:!split&&!watch}));
  // The whole fleet comes with quicker rides. rides=off is the drive as it was, two rigs and all.
  const boost=xl&&types.length>2?quick:undefined;
  let game=xl?xl.spawn(practice(types,world,profile,boost)):practice(types,world),follow=0,paused=false,cutaway=watch;
  const jump=types[0]==="flatbed"&&salvage?(await import("../station9/roof-drive")).roofDrive(game,world,salvage):undefined;
  const atAccess=!!xl&&types[0]==="flatbed"&&url.searchParams.get("start")==="access";
  if(xl&&url.searchParams.get("start")==="chester")game.units[0].c.pose.h=0;
  const domeStart=xl&&url.searchParams.get("start")==="dome";
  if(xl&&url.searchParams.get("start")==="west")game.units[0].c.pose.h=180;
  if(first)Object.assign(game.units[0].c.pose,{x:135000,y:10000,h:180});
  if(crossing){
    Object.assign(game.units[0].c.pose,{x:-103000,y:10000,h:0});
    const pump=game.units.find(u=>u.t==="pumper");
    if(pump)Object.assign(pump.c.pose,{x:-128800,y:12700,h:0});
  }
  if(domeStart)Object.assign(game.units[0].c.pose,{x:-345000,y:-155000,h:180});
  // The foot of the first hill on the north loop, facing east.
  if(xl&&startJob==="hills")Object.assign(game.units[0].c.pose,{x:-585000,y:417400,h:0});
  if(stadium&&startJob==="dome")Object.assign(game.units[0].c.pose,{x:-306500,y:-155000,h:180});
  if(xl&&startJob==="ring")Object.assign(game.units[0].c.pose,{x:-466500,y:-155000,h:180});
  if(lift)Object.assign(game.units[0].c.pose,startJob==="crane-pad"?{x:-471550,y:-155000,h:180}:{h:180});
  if(job){
    if(startJob==="dig"){job.excavating=!!job.bucket;Object.assign(game.units[0].c.pose,{x:-603438,y:-141102,h:1.47})}
    else if(job.crawler&&(job.crawler.nearTruck(job.crawler.x,job.crawler.y,{x:-1,y:0,h:0,v:0},2.65)||
      job.layers.some((v,i)=>{if(!v)return false;const p=earth!.digCentre(i);return job.crawler!.nearTruck(p.x,p.y,{x:-1,y:0,h:0,v:0},.8)}))){
      game.units[0].c.pose.h=180;
    }else Object.assign(game.units[0].c.pose,job.tooth&&!job.tooth.removedML?{x:-470562,y:-154898,h:181.47}:{x:-473500,y:-155000,h:0});
  }
  if(xl&&types[0]==="flatbed"&&url.searchParams.get("start")==="klitsa")
    Object.assign(game.units[0].c.pose,{x:500000,y:-536000,h:-90});
  // At the top of the quay, a truck's width off the line. The two trials of the status line start here.
  if(job&&url.searchParams.get("from")==="quay")Object.assign(game.units[0].c.pose,{x:500700,y:-482000,h:-90});
  if(atAccess)Object.assign(game.units[0].c.pose,{x:73000,y:46900,h:90});
  if(atRamp)Object.assign(game.units[0].c.pose,{x:url.searchParams.get("start")==="short"?270000:332000,y:96000,h:180});
  // Back on North Road, on the Station 9 side of the Build Day gate.
  if(atSite)Object.assign(game.units[0].c.pose,{x:86000,y:10000,h:0});
  // The access lab starts with the truck standing in bay 3's doorway.
  doors?.load(undefined,game.units);
  if(atYard)Object.assign(game.units[0].c.pose,{x:187000,y:58000,h:0});
  else if(run)game.units[0].c.pose.h=0;
  const cleanup=run&&types[1]==="telehandler"?salvage?.enableLoader(game.units[1]):undefined;
  if(cleanup){
    const {installCleanup}=await import("../station9/cleanup-view");
    installCleanup(view,cleanup);
  }
  const rigName=(i:number)=>job&&i===0?"Dump truck":lift&&i===0?"Dome crane":cleanup&&i===1?"Bucket loader":freeNames[types[i]];
  const truck=()=>earth!.localTruck(game.units[0].c);
  function digAction(){
    if(loader?.active){if(!paused)loader.begin(job!,truck());return}
    if(job&&!follow&&!paused&&!walk?.active&&!jump?.active&&!lab?.active)job.request(truck());
  }
  function station(){
    const p=game.units[0].c.pose;
    return {x:p.x/1000+472.5,y:p.y/1000+155,h:p.h*Math.PI/180};
  }
  function operate(pack=false){
    if(!lift||paused||follow!==0||walk?.active||jump?.active)return;
    if(pack||lift.count===3)lift.stow();else lift.action(station(),game.units[0].c.v);
  }
  if(atWinter){
    const {winter:{x,y}}=await import("../station9/winter");
    Object.assign(game.units[0].c.pose,{x:x*1000,y:(y-35)*1000,h:90});
    Object.assign(game.units[1].c.pose,{x:(x+16)*1000,y:(y-20)*1000,h:90});
  }
  if(atFreight&&range){
    const {x,y}=range.freight;
    Object.assign(game.units[0].c.pose,{x:x*1000,y:(y-37)*1000,h:90});
    Object.assign(game.units[1].c.pose,{x:(x+10)*1000,y:(y-28)*1000,h:90});
  }
  let inputs:Frame[]=[],hashes:string[]=[],playback:{inputs:Frame[],hashes:string[]}|undefined;
  let runPace:typeof profile=profile,legacyCandidate:ReturnType<typeof practice>|undefined;
  const selected=types.map(()=>0),keys=new Set<string>(),queue:Command[]=types.map(()=>({}));
  /** The digger, the crane and the bucket have controls of their own. */
  const toolsOf=(i:number)=>(job||lift)&&i===0||cleanup&&i===1?[]:practiceTools(types[i]);
  // Emit ordinary recorded tool commands. Retract the cot before the rear doors.
  const stow:string[][][]=types.map(()=>[]);
  function stowAll(i:number){
    const u=game.units[i];
    if(paused||watch||playback||u.c.v)return;
    const out=practiceTools(u.t).filter(id=>u.q[id]||u.targets[id]!==undefined);
    stow[i]=[out.filter(id=>id==="cot"),out.filter(id=>id!=="cot")].filter(group=>group.length);
    queue[i]={};
  }
  const camInput=new FreeCameraInput(vp=>cameras[split?vp:follow]);
  const walkingKeys=new Set<string>();
  let glass:ReturnType<typeof import("../station9/glass").glass>|undefined;
  function releaseControls(){
    keys.clear();walkingKeys.clear();camInput.clearAll();
    walk?.cancelInput();root.dispatchEvent(new Event("xlRelease"));
  }
  /** The arrows drive like W A S D, unless a second player has them. */
  const twin:Record<string,string>=split?{}:{KeyW:"ArrowUp",KeyS:"ArrowDown",KeyA:"ArrowLeft",KeyD:"ArrowRight"};
  const held=(code:string)=>Number(keys.has(code)||keys.has(twin[code]));
  const asLetter=(code:string)=>Object.keys(twin).find(k=>twin[k]===code)??code;
  if(xl){
    Object.assign(cameras[0],createFreeCameraState(atRamp?{zoom:15,yaw:-.23,pitch:.21}:atYard?{zoom:13,yaw:-.48,pitch:.31}:atWinter?{zoom:17,yaw:.09,pitch:-.055}:atFreight?{zoom:15,yaw:.16,pitch:.17}:{zoom:12.8,yaw:-.12,pitch:.25}));
    if(atWinter)cameras[0].pan[2]=4;
    Object.assign(cameras[1],createFreeCameraState(cleanup?{zoom:10.2,yaw:.68,pitch:.34}:{zoom:15,yaw:-.65,pitch:.36}));
  }
  const root=document.createElement("div");root.id="free";document.body.append(root);
  root.innerHTML=`<style>
  #free{position:fixed;inset:0;pointer-events:none;background:linear-gradient(#0b172435,transparent 15%,transparent 75%,#08121a65);font-size:13px}
  #free nav,#free footer{position:absolute;display:flex;gap:6px;align-items:center}
  #free nav{right:18px;top:18px;pointer-events:auto;flex-wrap:wrap;justify-content:flex-end;max-width:76%}
  #free button,#free select{pointer-events:auto;font-size:12px;padding:10px 12px;background:#0a1723ec}
  #free button:hover,#free button.on{background:#ffae65;color:#10171d}
  #free button[data-toys="xl-road-toys/1"]{
    position:absolute;right:var(--safeR,14px);top:31%;max-width:48%;min-height:46px;padding:9px 16px;
    border:0;border-radius:26px;background:var(--gPane,#142d31f5);color:var(--gMint,#aaf1d6);box-shadow:var(--gEdge);
    font:550 var(--gSize,15px)/1.25 var(--gFace,system-ui);letter-spacing:-.015em;touch-action:manipulation
  }
  #free button[data-toys="xl-road-toys/1"]:disabled{opacity:1;color:var(--gSoft,#d6e6df);pointer-events:none}
  #free button[data-toys="xl-road-toys/1"]:active{background:#aaf1d6;color:#142d31}
  #free:is([data-tray],.paused,.clean,.northWork,.servicing,.plantSurvey,.ternOpen,.bay-open) button[data-toys="xl-road-toys/1"]{display:none}
  #free footer{bottom:18px;left:0;right:0;justify-content:space-around;align-items:flex-end}
  #free section{width:min(490px,92%);background:#091621ed;padding:15px 18px;border:1px solid #d1e4f04a;border-radius:8px;pointer-events:auto}
  #free section+section,#free section:has(+ section){width:min(445px,47%)}
  #free .speedrow{display:flex;align-items:baseline;justify-content:space-between;gap:9px}
  #free .speedrow strong{font-size:22px;letter-spacing:-.02em;font-weight:800}
  #free .tools,#free .cam-bar{display:flex;gap:6px;padding-top:11px}#free .tools select{flex:1;min-width:70px}
  #free .cam-bar{padding-top:8px}#free .cam-bar button{padding:7px 10px}
  #free .prompt,#free .gates{color:#72eddc;font-weight:600;margin-top:7px}
  #free .aloud{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  #free .guide{font-size:12px;color:#d2dee6;margin-top:8px}
  #free .gates{display:flex;flex-wrap:wrap;gap:5px}#free .gates button{padding:7px 9px}
  #free .gates span{width:100%;margin-top:4px}#free .divider{position:absolute;inset:0 auto 0 50%;width:3px;background:#101720}
  #free .paused{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);font-size:28px;font-weight:bold;padding:12px 20px;background:#091621e8;text-align:center}
  #free .paused button{display:block;margin:12px auto 2px;min-height:44px;padding:8px 14px;font-size:16px}
  @media(max-width:760px){#free nav{max-width:96%}#free .speedrow strong{font-size:16px}#free section{padding:10px}#free button{padding:8px}}
  #free.walking>footer,#free.walking>nav,#free:not(.walking) #walkUI{display:none}
  #free #walkUI{position:absolute;bottom:24px;width:min(94vw,460px);left:50%;transform:translateX(-50%);background:#081b29ed;padding:15px;border-radius:10px}
  #free #walkUI small{color:#ffcc70;font:bold 12px monospace}
  #free #rise{float:right}#free #progress{background:#80f0d2;height:3px;margin:10px 0}
  #free #goWalk:enabled,#free #goDrive,#free #climbUp,#free #glide{color:#071821;background:#ffcc70}
  #free .walk-buttons{display:flex;flex-wrap:wrap;gap:5px}
  #free.walking #heldFree{pointer-events:auto}
  #free #rerack{position:absolute;left:18px;top:18px;pointer-events:auto}
  #free #yardNote{position:absolute;top:20%;left:50%;transform:translateX(-50%);padding:10px 14px;border-radius:8px;background:#091621ed;color:#ffda85;text-align:center}
  #free.clean #rerack,#free.clean #yardNote,#free.clean>footer,#free.clean>nav,#free.clean #walkUI{display:none}
  #free #walkUI{width:min(96vw,535px);padding:12px 15px}
  #free #walkUI .guide{margin-top:6px}
  #free .walk-buttons button{padding:9px;touch-action:none}
  #free #goDrive{font-weight:700}
  #free .stow{color:#9bf0d4}
  @media(min-width:1080px){#free.single footer{left:18px;right:auto;justify-content:flex-start}
  #free.single footer section{width:min(385px,35vw);padding:12px 14px}
  #free.single .guide{font-size:11px}#free.single .tools button{padding:8px}}
  @media(max-height:440px) and (orientation:landscape){
   #free.xl.single footer{bottom:0;left:0;right:auto}
   #free.xl.single footer section,#free.xl.single #walkUI{max-height:34vh;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:5px;pointer-events:auto}
   #free.xl.single footer section{width:min(420px,86vw)}
   #free.xl.single #walkUI{bottom:0}
   #free.xl.single nav{top:3px;max-width:85%;max-height:42px;overflow:auto}
   #free.xl.single .guide{display:none}
  }
  </style>
  <nav><button id="directorFree">${watch?"Follow":"Swap cab"}　V</button><button id="saveFree">Save run</button><button id="openFree">Open run</button><input hidden type="file" accept=".json" id="replayFree"><button id="pauseFree">Pause</button><button id="exitFree">Garage ↗</button></nav>
  ${split?'<div class="divider"></div>':""}<div id="heldFree" class="paused" hidden>Paused</div><footer></footer>`;
  root.classList.toggle("single",!split);root.classList.toggle("xl",!!xl);
  get("lobby").hidden=true;get("hud").hidden=true;root.hidden=press;
  if(!split&&!watch){
    const launch=document.createElement("button");
    if(xl)launch.className="shortcut";
    launch.textContent=xl?"Northwest pad":"Station 9 · XL";
    launch.onclick=()=>{
      const partner=xl?types[1]:types.find(t=>t!=="flatbed")??"pumper";
      location.search="?intro=0&map="+(xl?"works":"works-xl")+"&shift=free&mode=solo&pick=flatbed&other="+partner;
    };
    root.querySelector("nav")!.prepend(launch);
  }
  let northButton:HTMLButtonElement|undefined;
  function backToTrip(){
    url.searchParams.set("start","dig-west");url.searchParams.set("pick","flatbed");
    url.searchParams.delete("other");location.href=url.href;
  }
  if(xl){
    const freight=document.createElement("button");
    freight.textContent=atFreight?"Restart drive":"Freight yard";
    freight.onclick=()=>{url.searchParams.set("start","freight");location.href=url.href};
    const route=document.createElement("button");
    route.textContent=run&&!atYard?"Restart run":"Salvage run";
    route.onclick=()=>{url.searchParams.set("start","salvage");url.searchParams.set("pick","flatbed");url.searchParams.set("other","telehandler");location.href=url.href};
    const wheel=document.createElement("button");
    wheel.textContent=atWinter?"Restart fair":"Winter Wheel · Tideglass";
    wheel.onclick=()=>{url.searchParams.set("start","winter");location.href=url.href};
    const ramp=document.createElement("button");
    ramp.textContent=atRamp?"Restart jump":"Roof run";
    ramp.onclick=()=>{url.searchParams.set("start","ramp");url.searchParams.set("pick","flatbed");url.searchParams.set("other","pumper");location.href=url.href};
    // The family's drive opens where it was left, so every other start has a way back to it.
    const trip=document.createElement("button");trip.textContent="Back to the trip";
    trip.onclick=backToTrip;
    const gateway=document.createElement("button");
    gateway.textContent=atSite?"Restart at the gate":"Build Day";
    gateway.onclick=()=>{url.searchParams.set("start","build-day");url.searchParams.set("pick","flatbed");url.searchParams.delete("other");location.href=url.href};
    const {northRoad}=await import("../station9/visits"),{creekEnabled}=await import("../station9/creek-grade");
    const north=document.createElement("button");northButton=north;
    north.textContent=crossing?"Restart North Road":"North Road bridge";
    north.onclick=()=>location.assign(northRoad(url));
    const service=document.createElement("button");service.id="visitLift";service.className="shortcut";
    service.textContent=startJob==="high-lift"?"Restart High Lift":"High Lift · First Shift";
    service.onclick=()=>location.assign(northRoad(url,"high-lift"));
    const works=document.createElement("button");
    works.textContent=layout?.siteName??"";works.onclick=()=>location.assign(northRoad(url,"plant"));
    for(const b of [gateway,north,works,ramp,route,freight,wheel,get("exitFree"),trip])b.className="shortcut";
    if(stadium){
      const dig=document.createElement("button");dig.id="visitDig";dig.className="shortcut";dig.textContent="Dome excavation";
      dig.onclick=()=>location.assign(northRoad(url,"dig"));root.querySelector("nav")!.prepend(dig);
    }
    if(startJob&&startJob!=="dig-west")root.querySelector("nav")!.prepend(trip);
    const light=document.createElement("select");light.id="light";light.setAttribute("aria-label","Time of day and weather");
    light.innerHTML=["Day","Cold snap","Dusk","Night","Day, rain","Dusk, rain","Night, rain"].map(t=>`<option value="${t.toLowerCase()}">${t}</option>`).join("");
    // The address remembers it, so a reload or a shared link opens at the same hour.
    light.onchange=async()=>{
      const [hour,rain]=light.value.split(", ");
      url.searchParams.set("light",hour);if(rain)url.searchParams.set("rain","1");else url.searchParams.delete("rain");
      history.replaceState(null,"",url);light.blur();
      if(hour==="cold snap"&&!frost){
        const mod=await import("../station9/cold-snap");
        if(light.value!==hour)return;
        frost??=mod.coldSnap(view.scene,isTouchViewport()||url.searchParams.get("tier")==="low");
      }
      frost?.show(hour==="cold snap");
      if(frost&&hour==="dusk")view.hour!.refresh();
      view.hour!.set(hour==="cold snap"?"dusk":hour as "day",!!rain);draw(false);
    };
    get("pauseFree").before(light);
    root.querySelector("nav")!.prepend(...siteAddress?[gateway]:[],...creekEnabled()?[north,works,service]:[],ramp,route,freight,wheel);
    root.insertAdjacentHTML("beforeend",'<button id="rerack" hidden>Y · Reset yard</button><div role="status" id="yardNote" hidden></div>');
    get("rerack").onclick=()=>{if(!paused&&!jump?.active)yard?.request()};
    for(const id of ["saveFree","openFree"])get(id).hidden=true;
    root.insertAdjacentHTML("beforeend",`<div id="walkUI"><small id="stairName"></small><span id="rise"></span><div id="progress"></div>
    <div class="walk-buttons"><button id="climbUp" hidden>${isTouchViewport()?"":"C　"}Climb</button><button id="glide" hidden>${isTouchViewport()?"":"T　"}Glide</button><button id="goDrive">E　Board</button><button id="eye">V　Eyes</button><button data-walk="a">A ←</button><button data-walk="w">W ↑</button><button data-walk="s">S ↓</button><button data-walk="d">D →</button><button id="hopFoot">${isTouchViewport()?"":"Space　"}Jump</button><button id="walkMap">M　Map</button></div>
    <div class="guide">WASD or arrows walk　·　Shift run　·　Space jump　·　Drag to look　·　E board beside a cab</div></div>`);
    root.querySelectorAll<HTMLButtonElement>("[data-walk]").forEach(b=>{
      // A thumb has no Shift. Held for a second, straight ahead becomes a run.
      let hurry=0;
      root.addEventListener("xlRelease",()=>clearTimeout(hurry));
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);walkingKeys.add(b.dataset.walk!);if(b.dataset.walk==="w")hurry=window.setTimeout(()=>walkingKeys.add("shift"),900)};
      b.onlostpointercapture=()=>{clearTimeout(hurry);walkingKeys.delete(b.dataset.walk!);if(b.dataset.walk==="w")walkingKeys.delete("shift")};
    });
  }
  const fair=xl?(await import("../station9/winter-set")).mountWinter(view.scene,root,()=>mix?.ding(2)):undefined;
  let mix:ReturnType<typeof import("../voice/xl-audio").install>|undefined;
  const midway=xl&&!watch&&!split&&!press?(await import("../station9/tide-play")).midway(root,view.scene,doors,id=>mix?.toyFX(id),()=>northWeather?.creek):undefined;
  const radio=xl?(await import("../station9/cab-radio")).cabRadio(root):undefined;
  const visit=xl?(await import("../station9/visits")).visits(root,keys,
    ()=>!paused&&!walk?.active&&!lab?.active&&!playback,()=>{cameras[follow].wide=false},()=>{
     Object.assign(cameras[follow],createFreeCameraState({zoom:17,yaw:.09,pitch:-.055}));
     cameras[follow].pan[2]=4;
    },()=>radio?.station):undefined;
  const map=xl?(await import("../station9/map")).freeMap(root,u=>rigName(game.units.indexOf(u)),u=>game.units.indexOf(u)+1,
    machinery,view.scene.userData.freightMark):undefined;
  let skid:ReturnType<typeof import("../station9/skid").skidYard>|undefined;
  let highLift:import("../station9/high-lift/index.js").HighLift|undefined;
  let watchTown:((tick:number)=>void)|undefined;
  let tern:ReturnType<typeof import("../station9/ternwater-desk").ternwaterDesk>|undefined;
  const walk=xl?await (await import("../station9/walk")).walkMode(view.renderer,walkingKeys,()=>{
    releaseControls();map?.close();
    // Whoever is picked while paused is out of the cab, and a tow would leave them behind.
    document.getElementById("towFree")?.remove();
  },view.scene,game.units,()=>follow,i=>{
    follow=i;settle(i);build();
  },()=>game.match.tick,(x,y)=>!!(plant?.plantHit(x,y)||row?.blocked(x,y)||salvage?.blocked(x,y)||doors?.stops(x,y)||skid?.blocks(x,y)||highLift?.blocks(x,y)||view.scene.userData.bankStops?.(x,y)),rigName,(a,b)=>Math.min(doors?.clear(a,b)??1,xl.eyeClear(world.obstacles,a,b)),url.searchParams.get("climb")!=="off",doors):undefined;
  const lab=xl? (await import("../station9/access")).accessLab(view.scene,view.renderer,root,()=>game.units,world.obstacles,()=>{
    keys.clear();walkingKeys.clear();camInput.clearAll();map?.close();
  }):undefined;
  const bench=xl?(await import("../bench/workshop")).workshop(view,root,on=>{pause(on);get("heldFree").hidden=true}):undefined;
  function labReady(){return !paused&&!playback&&!jump?.active&&game.units.every(u=>Math.abs(u.c.v)<.01)}
  const flood=xl&&!split&&!watch?(await import("../station9/flood")).apron(view.scene,root,xl.ground.heightM,
    ()=>!paused&&!playback&&!walk?.choosing&&!jump?.active&&!follow):undefined;
  function changeLoader(){
    if(!loader||!job||paused||follow||walk?.active||jump?.active||job.busy||job.bucket||loader.cycle||truck().v||!job.spotted(truck()))return;
    loader.active=!loader.active;job.excavating=true;ink=cab=false;keys.clear();resetCamera(0);hud();
  }
  function sidecast(){
    if(!job||paused||follow||walk?.active||!job.excavating||job.busy)return;
    if(loader?.active)loader.begin(job,truck(),true);
    else if(job.bucket)job.action(truck(),true);
  }
  if(lab)lab.launch.onclick=lab.foot.onclick=()=>{if(labReady())lab.open()};
  const night=job?(await import("../station9/after-hours")).afterHours(()=>{
    const t=truck(),p=job.centre(t);
    return !loader?.active&&!follow&&labReady()&&!walk?.active&&!walk?.choosing&&!lab?.active&&!bench?.active&&
      !job.busy&&!job.bucket&&!t.v&&Math.hypot(p.x,p.y)<=6;
  },on=>{
    map?.close();pause(on);get("heldFree").hidden=true;
    if(!on)canvas.focus({preventScroll:true});
  }):undefined;
  const ring=xl&&!stadium&&!job&&!lift?(await import("../station9/ring-inspection")).ringInspection(view.scene,root,()=>{
    const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);
    return {x:p.x,y:p.y,ready:labReady()&&!lab?.active&&!bench?.active&&!walk?.choosing};
  },on=>{
    map?.close(); pause(on); get("heldFree").hidden=true;
    if(!on)canvas.focus({preventScroll:true});
  }):undefined;
  const moon=xl&&!split&&!watch?(await import("../station9/moon")).moonStage(view.scene,root,()=>{
    const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);
    return {x:p.x,y:p.y,ready:labReady()&&!ring?.active&&!night?.active&&!job?.busy&&!lab?.active&&!bench?.active&&!walk?.choosing};
  },on=>{
    map?.close(); pause(on); get("heldFree").hidden=true;
    if(!on)canvas.focus({preventScroll:true});
  }):undefined;
  if(walk){root.addEventListener("pointerdown",walk.wake);addEventListener("keydown",()=>{if(walk.active)walk.wake()});get("walkMap").onclick=()=>map?.toggle();get("hopFoot").onpointerdown=()=>{if(!paused)walk.key(" ")};for(const [id,k] of [["climbUp","c"],["glide","t"]])get(id).onpointerdown=()=>{if(!paused){walk.key(k);walkingKeys.delete(k)}}}
  const doorCard=doors&&!split&&!watch?(await import("../station9/door-panel")).doorPanel(root,doors,()=>{
    if(walk?.choosing||jump?.active||lab?.active)return;
    if(walk?.active){const {x,y}=walk.draw(false);return {x,y,reach:9}}
    // From the bumper that is nearer the wall, so a long truck hears about it as early as a short one.
    const u=game.units[follow],{x,y,h}=u.c.pose,s=Math.sin(h*Math.PI/180)/1000,ends=u.c.def.layers.flatMap(l=>l.x.map(f=>y/1000+f*s));
    return {x:x/1000,y:Math.max(Math.min(...ends),Math.min(Math.max(...ends),46.323)),reach:26};
  },id=>{const i=game.units.findIndex(u=>u.c.id===id);return i<0?id:"the "+rigName(i).toLowerCase()}):undefined;
  const clearance=job?.crawler&&walk?await import("../station9/cabs"):undefined;
  const crew=job?.crawler&&walk?(await import("../station9/survey")).survey(view.scene,root,job,
    ()=>walk.active&&!walk.choosing&&!paused&&!lab?.active&&!bench?.active&&!night?.active?walk.draw(false):undefined,
    p=>!clearance!.blocksRig(game.units,p,.4)&&!row?.blocked(p.x,p.y)&&!salvage?.blocked(p.x,p.y)):undefined;
  // The family's own drive carries on where it was left. Every other start= link begins where it says, and leaves this save alone.
  const drive=xl&&startJob==="dig-west"&&types[0]==="flatbed"&&url.searchParams.get("resume")!=="off"&&row&&salvage&&yard&&contacts&&flood?
    (await import("../station9/drive-save")).openDrive({game,world,machinery,stands:stadium?.drive,job,shift,flood:flood.f,row,salvage,yard,contacts,jump,walk,
      seat:{get follow(){return follow},set follow(i){follow=i},get fair(){return fairTick},set fair(n){fairTick=n}}}):undefined;
  const standDesk=stadium&&walk?stadium.controls(root,view.scene,stadium.drive,()=>game.units,
    ()=>walk.active?walk.person():undefined,()=>!paused&&!playback&&!walk.choosing&&!lab?.active&&!night?.active&&!bench?.active&&!skid?.active&&!highLift?.active,
    stadium.prepare):undefined;
  if(drive){
    // After the dig and the water, which are listening already, so all three are written in one order.
    window.addEventListener("pagehide",drive.flush);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)drive.flush()});
  }
  const footer=root.querySelector("footer")!,panels:HTMLElement[]=[];
  const others=()=>game.units.filter((_,i)=>i!==follow);
  const garage=xl&&types.length>2?(await import("../station9/rides")).rides(root,()=>game.units,()=>walk?.active?-1:follow,
    ()=>walk?.active?walk.draw(false):xl.pose(game.units[follow]),rigName,ride):undefined;
  /** The road view, unless this cab's camera was left somewhere on purpose. */
  function settle(i:number){mix?.changeCab();if(xl&&cameras[i].mode==="follow")resetFreeCamera(cameras[i],{zoom:12.8,yaw:-.12,pitch:.25});cameras[i].wide=false}
  /** Straight into another cab. Returns why not. */
  function ride(i:number){
    if(watch||playback)return "Not while a run is playing";
    if(paused)return "Carry on first";
    if(jump?.active)return "Land first";
    if(lift?.locked)return "Finish the lift first";
    if(job?.locked||loader?.cycle)return "Let the bucket finish";
    if(lab?.active||walk?.choosing||bench?.active||ring?.active||moon?.active||night?.active)return "Close this one first";
    keys.clear();walkingKeys.clear();camInput.clearAll();
    if(walk?.active){if(!walk.enter(i))return "Land first";return}
    if(loader?.active&&job){loader.active=false;job.excavating=false}
    if(i===follow)return;
    cameras[follow].wide=false;cutaway=false;follow=i;settle(i);build();hud();
  }
  // Wait for the drive clock and the lot before installing the creek.
  const jobVisit=flood&&!drive&&url.searchParams.get("resume")!=="off"&&
    (crossing||startJob==="high-lift"||startJob==="plant"||startJob==="dig");
  const visitClock=jobVisit?(await import("../station9/drive-save")).visitWorld(()=>fairTick):undefined;
  if(visitClock)fairTick=visitClock.start;
  const northWeather=flood?(await import("../station9/job-weather")).installWeather(view,root,()=>game.units,()=>fairTick,url.searchParams,{obstacles:world.obstacles,person:()=>walk?.active&&!paused&&!walk.choosing?walk.person():undefined}):undefined;
  const trip=drive??visitClock;
  const ridge=trip?.ridge??(northWeather?.stream?(await import("../station9/drive-save")).ridgeBakery():undefined);
  if(xl)northWeather?.stream?.pumps.surface.bind(xl.surfaceAt,northWeather.stream.c.depth);
  let archX:number|undefined;
  if(northWeather?.stream&&walk&&ridge&&(startJob==="dig-west"||startJob==="high-lift")){
    highLift=(await import("../station9/high-lift/index.js")).mount({
      scene:view.scene,root,units:()=>game.units,obstacles:world.obstacles,walk,surfaceAt:xl!.surfaceAt,
      bakery:ridge.read,arrive:()=>{
        const first=ridge.receive(fairTick);
        if(first)trip?.flush();
        return first;
      },
      available:()=>!paused&&!playback&&!walk.choosing&&!lab?.active&&!bench?.active&&!night?.active&&!root.dataset.tray&&!root.classList.contains("clean")&&(!map||get("planXL").hidden),
      release:()=>{releaseControls();map?.close()},
      back:startJob==="high-lift"?backToTrip:undefined
    });
  }
  if(xl&&walk&&startJob==="dig-west"&&!watch&&!split&&!press){
    skid=(await import("../station9/skid")).skidYard({
      scene:view.scene,root,walk,units:()=>game.units,obstacles:world.obstacles,surfaceAt:xl.surfaceAt,
      release:releaseControls,write:()=>drive?.flush(),close:()=>{
        garage?.close();map?.close();if(root.dataset.tray)get("xlMenu").click();
      },
      available:()=>!paused&&!playback&&!walk.choosing&&!lab?.active&&!bench?.active&&!night?.active&&!jump?.active&&!lift?.locked&&!job?.locked&&!loader?.cycle&&
        !highLift?.active&&!tern?.active&&!ring?.active&&!moon?.active&&!fair?.riding&&!game.units[follow].c.v&&
        !root.classList.contains("clean")&&(!map||get("planXL").hidden)
    });
    if(drive)drive.attachSkid(skid);else skid.resume(undefined);
  }
  // Restore the trip, including off-fleet equipment, before admitting new posts.
  // The demo alone gets the forced approach and practice foam.
  const transfer=xl&&(startJob==="road-toys"||url.searchParams.get("toys")==="xl-road-toys/1"||
    drive&&!split&&!watch&&!press&&url.searchParams.get("toys")!=="off")?
    (await import("../station9/road-toys-view")).mountRoadToys(game,world,view.scene,root,xl.extraContacts,walk,
      ()=>paused||walk?.active||walk?.choosing||jump?.active||playback?-1:follow,
      startJob==="road-toys",()=>mix?.ding(),()=>!paused&&!walk?.choosing&&!playback&&!jump?.active&&!skid?.active&&
        !highLift?.active&&!lab?.active&&!bench?.active&&!night?.active&&!tern?.active&&!root.dataset.tray&&
        !root.classList.contains("clean")&&(!map||get("planXL").hidden),!!drive):undefined;
  if(transfer&&drive){drive.attachTransfer(transfer.toys);transfer.draw()}
  if((drive||visitClock&&!crossing)&&northWeather?.stream&&(await import("../station9/crossing-save")).repaired()){
    archX=(await import("../station9/creek-grade")).X;
    const {finishedCrossing}=await import("../station9/crossing-view");
    northWeather.stream.restore(finishedCrossing(view.scene));
    if(northButton)northButton.textContent="Restart North Road";
  }
  if(jobVisit&&northWeather?.stream){
    if(visitClock?.attach(northWeather.stream)){
      window.addEventListener("pagehide",visitClock.flush);
      document.addEventListener("visibilitychange",()=>{if(document.hidden)visitClock.flush()});
      northWeather.stream.actions.saveTrip=()=>visitClock.flush()?"Trip saved":"Trip not saved";
    }else{
      fairTick=0;
      yard?.say("This visit cannot update the saved trip. Playing separately.",900);
    }
  }
  if(drive&&northWeather?.stream){
    drive.attachNorth(northWeather.stream);
    northWeather.stream.actions.saveTrip=()=>{
      if(jump?.active)return "Land first";
      drive.flush();
      try{if(drive.status==="Saved"&&drive.mine())return "Trip saved"}catch{}
      return "Trip not saved";
    };
  }
  const culvert=northWeather?.stream&&walk&&!crossing&&!watch&&!split?
    (await import("../station9/culvert-call")).culvertCall(root,northWeather.stream,
      ()=>walk.active&&!paused&&!playback&&!walk.choosing&&!lab?.active&&!bench?.active&&!night?.active&&
        !ring?.active&&!moon?.active&&!highLift?.active&&!fair?.riding&&!tern?.active&&game.units[follow].c.v===0
        ?walk.draw(false):undefined,
      (x,y)=>walk.facePoint(x,y)):undefined;
  if(xl)(await import("./steady")).steady(root);
  tell?.(.75);
  let showPit=types.map(()=>false),lastGates=types.map(()=>"");
  function bounds():CameraViewportBounds{
    const rect=canvas.getBoundingClientRect();
    return {left:rect.left,top:rect.top,width:rect.width||innerWidth,height:rect.height||innerHeight,split};
  }
  function queueTool(i:number,id:string|undefined){
    if(id&&toolsOf(i).includes(id)&&!watch&&!playback&&!paused){
      cameras[i].wide=false;
      stow[i]=[];
      queue[i]={use:[id]};
      const idx=practiceTools(types[i]).indexOf(id);
      if(idx>=0)selected[i]=idx;
    }
  }
  function resetCamera(i:number){
    resetFreeCamera(cameras[i],xl?{zoom:12.8,yaw:-.12,pitch:.25}:{zoom:defaultZoom});
    cutaway=false;
    if(paused)draw(false);
  }
  function focusCamera(i:number){
    const list=practiceTools(types[i]);
    const toolId=list[selected[i]];
    const partOffset=toolId?view.partTarget(i,toolId):undefined;
    if(toolId&&partOffset){
      focusFreeCamera(cameras[i],{id:toolId,target:partOffset,zoom:toolId==="mast"?11.5:6.8});
    }else{
      focusFreeCamera(cameras[i],{id:"rig",target:[0,0,.6],zoom:7.5});
    }
    cutaway=false;
    if(paused)draw(false);
  }
  // Cab-only sound switches stay outside the simulation, saves and tapes.
  let signal:"siren"|"pump"|undefined,refreshSignal:(()=>void)|undefined;
  function signalOff(){if(signal){signal=undefined;refreshSignal?.()}}
  function build(){
    signal=undefined;refreshSignal=undefined;
    footer.replaceChildren();panels.length=0;lastGates=types.map(()=>"");
    for(const i of split?[0,1]:[follow]){
      const t=types[i],section=document.createElement("section"),spectator=watch||!!playback;
      const resetKey=i&&split?"\\":"R";
      section.innerHTML=`<div class="speedrow"><strong>${rigName(i)}</strong><b class="readout mono"></b></div>
        <div class="prompt"></div><div class="aloud" role="status"></div>
        ${spectator?'':!toolsOf(i).length?'':`
        <div class="tools"><select aria-label="${freeNames[t]} mechanism">${practiceTools(t).map(k=>'<option value="'+k+'">'+toolName(t,k)+'</option>').join("")}</select>
        <button class="use">${xl?"Space":i&&split?"/":"E"}　Use</button><button class="pit">Pit stop</button></div>
        <div class="gates" hidden></div>`}
        <div class="cam-bar"><button type="button" class="cam-focus">Focus</button><button type="button" class="cam-reset">Follow　${resetKey}</button></div>
        ${spectator?'<div class="guide">V　Follow crew　·　Drag orbit · Right/Shift pan · Scroll/pinch zoom</div>':!toolsOf(i).length?`<div class="guide">${i&&split?"Arrows":split?"WASD":"WASD or arrows"}　Drive　·　Drag orbit · Right/Shift pan · Scroll/pinch zoom</div>`:`
        <div class="guide">${i&&split?"Arrows　Drive　 ·　 , .　Select":(split?"WASD":"WASD or arrows")+"　Drive　 ·　 [ ]　Select"}　 ·　 Tap a part or select a tool · Drag orbit · Right/Shift pan</div>`}`;
      panels[i]=section;footer.append(section);
      if(job&&i===0){
        const bar=section.querySelector<HTMLElement>(".cam-bar")!;
        bar.style.flexWrap="wrap";
        const act=document.createElement("button");act.id="digAct";act.onclick=digAction;
        act.style.cssText="background:#ffb340;color:#102637;font-weight:800";bar.prepend(act);
        if(drawJob?.inspect)for(const [code,label] of [["KeyB","B · Cab"],["KeyX","X · Inspect"]]){
          const b=document.createElement("button");b.id="drawing"+code;b.type="button";b.textContent=label;
          b.onclick=()=>{inspection(code);b.blur()};bar.append(b);
        }
        const pair=document.createElement("button");pair.id="pairDig";pair.type="button";
        pair.onclick=()=>{if(!paused&&!job.busy){job.onePress=!job.onePress;hud()}};
        const late=document.createElement("button");late.id="afterHours";late.type="button";
        late.textContent="J　After Hours";late.onclick=()=>night?.open();
        const plan=document.createElement("button");plan.id="civilPhases";plan.type="button";
        plan.textContent="Ground phases";plan.onclick=()=>night?.open(true);
        const fleet=document.createElement("button");fleet.id="machineYard";fleet.type="button";
        fleet.textContent="U · Machine yard";fleet.onclick=()=>night?.open("yard");
        bar.append(pair,late,plan,fleet);
        if(job.tooth){
          const rain=document.createElement("button");rain.id="hollowRain";rain.type="button";rain.textContent="G · Rain";
          rain.onclick=()=>{if(!paused)job.tooth!.shower.restart();rain.blur()};bar.append(rain);
        }
        if(loader)for(const [id,fn] of [["loaderKey",changeLoader],["castKey",sidecast]] as const){
          const b=document.createElement("button");b.type="button";b.id=id;b.onclick=()=>{fn();b.blur()};bar.append(b);
        }
        if(job.crawler)for(const [label,code] of [["↶","KeyA"],["↑","KeyW"],["↓","KeyS"],["↷","KeyD"]]){
          const b=document.createElement("button");b.className="track-key";b.textContent=label;b.style.touchAction="none";
          b.onpointerdown=e=>{if(!paused){b.setPointerCapture(e.pointerId);keys.add(code)}};b.onlostpointercapture=()=>keys.delete(code);bar.append(b);
        }
        if(!job.crawler)for(const dir of [-1,1]){
          const b=document.createElement("button");b.className="dig-lane";b.textContent=dir<0?"A　‹":"D　›";
          b.setAttribute("aria-label",dir<0?"Select western cut":"Select eastern cut");
          b.onclick=()=>{if(!paused)job.select(dir)};bar.append(b);
        }
        section.querySelector(".cam-focus")?.remove();
      }
      if(lift&&i===0){
        const bar=section.querySelector<HTMLElement>(".cam-bar")!;
        const act=document.createElement("button"),pack=document.createElement("button");
        act.id="liftAct";act.onclick=()=>operate();act.style.cssText="background:#ffb340;color:#102637;font-weight:800";
        pack.id="liftPack";pack.textContent="X　Stow";pack.onclick=()=>operate(true);
        bar.style.flexWrap="wrap";bar.prepend(act,pack);
      }
      if(t==="pickup")section.querySelector(".prompt")!.setAttribute("title","Grade rises forward. Cross slope rises to the left. Flex is the largest vertical gap between a wheel contact and the fitted plane.");
      if(!split)section.querySelector(".guide")!.append("  ·  H hide");
      if(xl)get("directorFree").textContent="V　"+rigName((follow+1)%types.length);
      if(xl&&toolsOf(i).length)section.querySelector(".guide")!.textContent="WASD or arrows drive　·　"+(isResponseRig(t)?"Click a part or press Space":"Space works the part shown")+"　·　"+(types.length===10?"1–9, 0":"1 to "+types.length)+" rides";
      if(walk){
        const exit=document.createElement("button");exit.id="goWalk";exit.textContent="E　Exit cab";
        exit.onclick=()=>{if(!paused&&!jump?.active&&!lift?.locked&&!job?.locked)walk.toggle()};
        section.querySelector(".cam-bar")!.prepend(exit);
        if(cleanup&&i===1){
          const use=document.createElement("button");use.id="bucket";
          use.textContent="Hold Space · Scoop";
          use.onpointerdown=e=>{if(!paused){use.setPointerCapture(e.pointerId);keys.add("Space")}};
          use.onlostpointercapture=()=>keys.delete("Space");
          section.querySelector(".cam-focus")!.replaceWith(use);
        }
        if(t==="flatbed")section.querySelector("strong")!.textContent=lift&&i===0?"09　/　Dome crane":"09　/　Flatbed";
      }
      showPit[i]=false;
      section.querySelector<HTMLButtonElement>(".cam-reset")!.onclick=()=>resetCamera(i);
      const focus=section.querySelector<HTMLButtonElement>(".cam-focus");
      if(focus)focus.onclick=()=>focusCamera(i);
      if(spectator||!toolsOf(i).length)continue;
      if(xl&&(t==="ambulance"||t==="pumper")){
        const bar=section.querySelector<HTMLElement>(".cam-bar")!,key=t==="ambulance"?"siren":"pump";
        const button=document.createElement("button");button.type="button";button.id="cabSignal";
        const paint=()=>{
          const on=signal===key;
          button.setAttribute("aria-pressed",String(on));button.classList.toggle("on",on);
          button.textContent=(key==="siren"?"Siren":"Pump")+(on?" · On":" · Off");
        };
        button.onclick=()=>{
          if(!paused&&!walk?.active&&follow===i){signal=signal===key?undefined:key;paint()}
          button.blur();
        };
        button.style.cssText="grid-column:span 5;min-height:44px";bar.style.flexWrap="wrap";bar.prepend(button);refreshSignal=paint;paint();
      }
      const fold=document.createElement("button");fold.className="stow";fold.textContent="Stow all";fold.hidden=true;
      fold.onclick=()=>stowAll(i);section.querySelector(".cam-bar")!.prepend(fold);
      const select=section.querySelector("select")!;
      select.selectedIndex=selected[i];select.onchange=()=>{selected[i]=select.selectedIndex;select.blur()};
      section.querySelector<HTMLButtonElement>(".use")!.onclick=()=>queueTool(i,select.value);
      const pit=section.querySelector<HTMLButtonElement>(".pit")!,gates=section.querySelector<HTMLElement>(".gates")!;
      pit.onclick=()=>{showPit[i]=!showPit[i];gates.hidden=!showPit[i];pit.classList.toggle("on",showPit[i])};
      for(const k of practiceTools(t)){
        const b=document.createElement("button");b.textContent=toolName(t,k);b.dataset.tool=k;
        b.onclick=()=>queueTool(i,k);gates.append(b);
      }
      gates.append(document.createElement("span"));
      bayTrial?.mount(gates,game.units[i],()=>!paused&&!walk?.active&&!playback&&follow===i);
    }
  }
  const words=job?await import("../station9/say"):undefined,say=words?.speaker(words.chosen(url.searchParams));
  function hud(){
    if(press)return;
    map?.draw(game.units[follow],others(),undefined,bayTrial?.hint(game.units[follow]));garage?.draw();
    const at=game.units[follow].c.pose,going=walk?.active?"":map?.going.line(at.x/1000,at.y/1000,at.h*Math.PI/180);
    for(const i of split?[0,1]:[follow]){
      const panel=panels[i],u=game.units[i],c=u.c;
      const speed=panel.querySelector(".readout")!,status=panel.querySelector(".prompt")!;
      const inner=isResponseRig(u.t)?Math.abs(cut(u.t,c.steer,c.steer>0)):Math.abs(c.steer);
      const side=inner<.05?"":c.steer>0?"L ":"R ";
      const readout=(c.v<0?"REV ":"")+Math.round(Math.abs(c.v)*.0036)+" km/h　·　"+side+inner.toFixed(1)+(isResponseRig(u.t)?"° inside":"° steer");
      if(speed.textContent!==readout)speed.textContent=readout;
      const active=Object.keys(u.targets)[0],msg=active?toolName(u.t,active)+"　"+Math.round(100*u.q[active])+"%":
        u.until>game.match.tick?(xl?xl.plain:displayNotice)(u.notice):locked(u)?stowPrompt(u):watch?"Living Yard　/　First aid":"Northwest pad　/　Tap part · Drag orbit · Right/Shift pan · Zoom";
      if(cleanup&&i===1){
        const button=get("bucket");
        button.textContent=cleanup.carry===null?"Hold Space · Scoop":"Space · Dump";
        button.classList.toggle("on",cleanup.ready);
        button.hidden=!salvage?.down;
      }
      const showGoal=cleanup&&i===1||u.until<=game.match.tick||salvage&&salvage.age<180||row?.falling||row?.hits&&u.notice.includes("Freight 0");
      const approach=atYard&&i===0&&c.pose.x>=180000&&c.pose.x<202000&&Math.abs(c.pose.y-58000)<6000;
      const hint=jump&&(atRamp||jump.nearby)&&i===0&&!active&&!locked(u)&&showGoal?jump.hint:xl&&!active&&!locked(u)&&showGoal?i===follow&&going||(approach?"Straight through the cones · Y resets the yard":salvage?.prompt(u,run)??row?.prompt(u)??xl.prompt(u,url.searchParams.get("start")==="chester")):msg;
      if(xl)(get("goWalk") as HTMLButtonElement).disabled=c.v!==0||paused||!!jump?.active;
      let told=cleanup&&i===1&&salvage&&!salvage.down?"Use the flatbed to drop a bay first · V":hint;
      if(bayTrial&&showGoal&&!active&&!locked(u)&&!going&&!walk?.active)told=bayTrial.hint(u)||told;
      if(xl&&u.t==="pickup"&&showGoal&&!going){
        const p=xl.pose(u);
        // Positive slopes rise toward the nose and the driver's left.
        const slope=(r:number)=>(100*Math.tan(r)).toFixed(1)+"%";
        told=p.supported?"Grade "+slope(p.pitch)+" · Cross "+slope(p.roll)+" · Flex "+Math.round(p.residual*1000)+" mm":"No ground reading";
      }
      if(job&&i===0){
        if(drawJob?.inspect)for(const code of ["KeyB","KeyX"]){
          const b=get("drawing"+code);b.hidden=!job.excavating||!!loader?.active;
          const on=code==="KeyB"?cab:ink;
          b.setAttribute("aria-pressed",String(on));b.style.background=on?"#a5ffdc":"";b.style.color=on?"#102637":"";
        }
        const t=truck(),dig=job.excavating,act=get("digAct") as HTMLButtonElement,there=dig||words!.atDig(t);
        // The dig's own counters stay at the dig, or with a loaded bed.
        const name=panel.querySelector("strong")!;
        let site=panel.querySelector<HTMLElement>(".job-place");
        if(!site){
          site=document.createElement("span");site.className="job-place";
          site.style.cssText="display:block;color:#93edcf;font:700 12px system-ui";
          name.parentElement!.before(site);
        }
        site.textContent=there?(job.historic?"North hollow":"Astrodome"):"";
        name.textContent=dig?"Excavator":"Dump truck";
        speed.textContent=(dig?"":Math.round(Math.abs(c.v)*.0036)+" km/h")+(!there&&!job.bed?"":(dig?"":"   ·   ")+(job.bed/1000).toFixed(1)+" / "+(job.capacity/1000).toFixed(1)+" m³"+(job.tooth?" game soil":job.historic?" bank":""));
        const closer=jump?.nearby?jump.hint:approach?hint:salvage?.prompt(u,run)??row?.prompt(u);
        told=say!(u,game.match.tick,job,closer,going);
        root.classList.toggle("atDig",there);root.classList.toggle("digging",dig);
        act.hidden=dig?!job.crawler&&!job.bucket&&(!job.remaining||job.bed===job.capacity):!job.bed||!job.spoil(t);
        act.disabled=paused||!job.canAct(t);
        const pair=get("pairDig") as HTMLButtonElement;
        const late=get("afterHours") as HTMLButtonElement;
        late.disabled=!night?.ready();
        const plan=get("civilPhases") as HTMLButtonElement;
        plan.hidden=late.disabled;
        get("machineYard").hidden=late.disabled;
        plan.title="Explore the 1962 southwest grading drawings";
        late.title=late.disabled?"Stop within 6 m of the mint bay with the bucket empty":"Dig in the rain and retry with a ghost";
        pair.hidden=!dig;pair.disabled=paused||job.busy;
        pair.setAttribute("aria-pressed",String(job.onePress));
        pair.textContent=job.onePress?"One press on":"One press off";
        panel.querySelectorAll<HTMLButtonElement>(".track-key").forEach(b=>b.hidden=!dig||!!job.bucket||job.busy);
        act.textContent=dig?job.bucket?"C　"+job.destination(t):job.onePress?"C　Dig + "+job.destination(t):"C　Dig":job.localTip(t)?"C　Tip here":"C　Tip";
        panel.querySelectorAll<HTMLButtonElement>(".dig-lane").forEach(b=>b.hidden=!dig||job.busy||!!job.bucket||!job.remaining||job.bed===job.capacity);
        const swap=get("directorFree") as HTMLButtonElement;
        swap.textContent=dig?"V　Drive truck":"V　Excavator";
        swap.disabled=paused||!!t.v||!!job.bucket||job.busy||(!dig&&!job.spotted(t));
        get("goWalk").hidden=job.locked;
        if(loader){
          get("hollowRain").hidden=job.tooth!.shower.active;
          const k=get("loaderKey") as HTMLButtonElement,q=get("castKey") as HTMLButtonElement;
          k.hidden=!job.spotted(t);k.disabled=!!t.v||!!job.bucket||job.busy||!!loader.cycle||paused;
          k.textContent=loader.active?"K · Excavator":"K · Loader";
          q.hidden=!dig||job.busy||(loader.active?!loader.held||!!loader.cycle:!job.bucket);
          q.textContent=loader.active?"Q · Set down":"Q · Sidecast";
          if(loader.active){
            name.textContent="Loader 03";
            told=loader.hint(job,t);
            speed.textContent=Math.round(loader.held/1000)+" L bucket · "+Math.round(job.bed)+" L truck";
            act.hidden=false;act.disabled=paused||!loader.ready(job,t);act.textContent=loader.held?"C · Tip":"C · Scoop";
            swap.disabled=!!loader.cycle||paused;pair.hidden=late.hidden=true;
          }else late.hidden=false;
        }
        if(!dig&&job.localTip(t))told=t.v?"Stop to tip at the mint ring":"C  Tip at the mint ring · V  Excavator";
        if(crew&&!dig&&!t.v&&!job.locked&&Math.hypot(t.x,t.y)<18)told+=" · E exit for survey · Q stake";
        const first=!dig&&game.units[0].metres<40&&Math.hypot(game.units[0].c.pose.x-73000,game.units[0].c.pose.y-10000)<45000&&!job.tooth?.removedML&&!job.bed;
        const west=first&&startJob==="dig-west";
        const destination=job.crawler??{x:0,y:6};
        const seek="Excavator · "+(job.historic?"North hollow":"Astrodome")+" · "+Math.round(Math.hypot(t.x-destination.x,t.y-destination.y))+" m west";
        // A phone has no small text, except for this one line.
        panel.querySelector(".guide")!.classList.toggle("first",first);panel.querySelector(".guide")!.textContent=west?seek+" · M map":first?"The family’s at 519 Chester. The ferry’s just past it · M map":!there?shift!.status+" · WASD or arrows drive · M map":(job.crawler?shift!.status+" · "+(dig?"Tracks "+job.crawler.travel.toFixed(1)+" m · "+(job.destination(t)==="Load"?"Tray in reach":"Sidecast"):"WASD or arrows drive")+" · Piled "+(job.cast/1000).toFixed(1):dig?job.historic&&job.remaining?"SW-1 · "+job.cut+"/24 bites · ~"+job.targetDepth.toFixed(1)+" m to SW-2":"Drag to orbit":"WASD drive · M map · After Hours at mint bay")+"   ·   "+(job.tooth?"Dug ":"Cut ")+(job.tooth?job.tooth.removedML/1e6:job.cut*job.litres/1000).toFixed(job.tooth?3:1)+"   ·   Bucket "+(job.bucket/1000).toFixed(1)+"   ·   Delivered "+((job.dumped-job.cast)/1000).toFixed(1)+" m³";
      }
      if(i===0&&loader?.active)panel.querySelector(".guide")!.textContent="W/S drive · A/D steer · Mint ring = ready · "+shift!.status;
      if(lift&&i===0){
        const p=station(),dist=Math.hypot(p.x,p.y);
        const act=get("liftAct") as HTMLButtonElement,pack=get("liftPack");
        act.hidden=lift.count===3&&!lift.locked||!lift.locked&&dist>4;
        act.disabled=paused||!!lift.busy||!!c.v;
        act.textContent="C　"+lift.label();
        pack.hidden=!lift.locked||!!lift.busy||lift.held||lift.count===3;
        if(lift.locked)(get("goWalk") as HTMLButtonElement).disabled=true;
        panel.querySelector(".guide")!.textContent=lift.locked?"C advance · R follow · Drag orbit · Scroll zoom":"WASD or arrows drive · M map · Drag orbit · H hide";
        told=lift.locked?lift.count+" / 3　"+(lift.held&&!lift.busy?"A/D swing · W/S reach · "+lift.error.toFixed(2)+" m to seat":lift.label()):lift.count===3?"Steel up!　E to walk the frame":dist>4?"M　Amber route · "+Math.ceil(dist)+" m to the gold circle":c.v?"Stop inside the circle":"Ready to lift · C";
      }
      if(status.textContent!==told)status.textContent=told;
      // Read aloud when the words change, not each time a distance does.
      const aloud=panel.querySelector<HTMLElement>(".aloud")!,gist=told.replace(/[\d.]+/g,"#");
      if(aloud.dataset.gist!==gist){aloud.dataset.gist=gist;aloud.textContent=told}
      panel.querySelector<HTMLButtonElement>(".cam-reset")?.classList.toggle("on",cameras[i].mode==="manual");
      panel.querySelector<HTMLButtonElement>(".cam-focus")?.classList.toggle("on",cameras[i].focus!==null);
      const select=panel.querySelector("select");if(!select)continue;
      select.selectedIndex=selected[i];
      const fold=panel.querySelector<HTMLButtonElement>(".stow")!;
      fold.hidden=!practiceTools(u.t).some(id=>u.q[id]||u.targets[id]!==undefined);
      fold.disabled=paused||!!c.v;
      if(!showPit[i])continue;
      const key=JSON.stringify(u.q);if(lastGates[i]===key)continue;
      lastGates[i]=key;
      panel.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach(b=>b.classList.toggle("on",!!u.q[b.dataset.tool!]));
      const w=Math.max(...c.def.layers.map(l=>l.y[1]))-Math.min(...c.def.layers.map(l=>l.y[0]));
      panel.querySelector(".gates span")!.textContent=xl?"Station 9   ·   "+(Math.max(...c.def.layers.map(l=>l.z[1]),c.def.mast?c.mast:0)/1000).toFixed(2)+" m high   ·   "+(w/1000).toFixed(2)+" m wide   ·   4.27 m square opening":(Math.max(...c.def.layers.map(l=>l.z[1]))/1000).toFixed(2)+" m high　·　"+(w/1000).toFixed(2)+" m wide　·　"+(u.t==="pumper"?"Gun Bay "+testGate(c.def,gunBay):"Low Bay "+testGate(c.def,low))+"　·　Needle "+testGate(c.def,needle);
    }
  }
  function pause(on:boolean,message="Paused"){
    mix?.pause(on);
    if(on)yard?.cancel();
    paused=on;root.classList.toggle("paused",on);releaseControls();get("heldFree").hidden=!on;get("heldFree").textContent=message;
    // Reloading opens the drive where it stopped, so a stuck truck needs another way out.
    if(on&&drive&&message.startsWith("Paused")){const go=document.createElement("button");go.id="goOn";go.textContent="Carry on";go.style.cssText="background:#ffcc70;color:#071821;font-weight:700";get("heldFree").append(go)}
    if(on&&drive?.towable&&message.startsWith("Paused")){
      const tow=document.createElement("button");tow.id="towFree";tow.textContent="Tow the truck to Station 9";
      tow.onclick=e=>{e.stopPropagation();
        // It cannot be undone, and it sits where a finger lands to carry on. So it asks once.
        if(!tow.dataset.sure||e.detail>1){tow.dataset.sure="1";tow.textContent="Press again to tow it home";return}
        if(drive.towable)drive.tow();
        resetCamera(0);pause(false);hud()};get("heldFree").append(tow);
    }
    if(walk){get("walkUI").inert=on;get("heldFree").onclick=()=>pause(false)}get("pauseFree").textContent=on?"Resume":"Pause";
  }
  function switchView(){
    if(loader?.active&&job){
      if(!paused&&!loader.cycle){loader.active=false;job.excavating=false;keys.clear();resetCamera(0);hud()}
      return;
    }
    if(job&&!follow){
      if(!paused&&!walk?.active&&!jump?.active&&job.swapOnce(truck())){keys.clear();resetCamera(0);hud()}
      return;
    }
    if(lift?.locked)return;
    if(split||walk?.active||jump?.active)return;
    if(xl){keys.clear();camInput.clearAll()}
    cameras[follow].wide=false;
    if(cutaway)cutaway=false;else follow=(follow+1)%types.length;
    settle(follow);
    get("directorFree").textContent=watch?"Next crew　V":"Swap cab　V";build();
    if(paused)draw(false);
  }
  get("directorFree").hidden=split;get("directorFree").onclick=switchView;
  get("exitFree").onclick=()=>{if(xl){location.search=window.name==="row-solo"?"":"?garage=1";return}url.searchParams.delete("mode");url.searchParams.delete("bench");location.href=url.href};
  get("pauseFree").onclick=()=>pause(!paused);
  get("saveFree").onclick=()=>{
    const link=document.createElement("a");link.download="Free-drive.json";
    link.href=URL.createObjectURL(new Blob([JSON.stringify({format:"free-drive/1",pace:runPace,types,inputs,hashes})],{type:"application/json"}));
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  };
  const file=get("replayFree") as HTMLInputElement;
  get("openFree").onclick=()=>file.click();
  file.onchange=async()=>{
    pause(true,"Checking run…");
    try{
      const f=file.files?.[0];if(!f||f.size>16000000)throw Error("Choose a run under 16 MB");
      const data=JSON.parse(await f.text());
      if(data.format!=="free-drive/1"||!Array.isArray(data.types)||data.types.length!==2||!data.types.every(isFreeRig))throw Error("Choose a Free-drive run");
      if(data.types.join()!==types.join())throw Error("Select "+data.types.map((t:FreeRig)=>freeNames[t]).join(" + ")+" in the garage");
      if(!Array.isArray(data.inputs)||!data.inputs.length||data.inputs.length>72000||!Array.isArray(data.hashes)||data.hashes.length!==Math.floor(data.inputs.length/30))throw Error("Invalid replay length");
      for(const frame of data.inputs){
        if(!Array.isArray(frame)||frame.length!==2)throw Error("Expected two crews");
        frame.forEach((cmd:Command,i:number)=>{
          if(!cmd||typeof cmd!=="object"||![cmd.throttle,cmd.steer,cmd.set].every(n=>n===undefined||Number.isFinite(n)&&Math.abs(n)<=1)||
            (cmd.set??0)<0||cmd.use!==undefined&&(!Array.isArray(cmd.use)||cmd.use.length>20||!cmd.use.every(k=>practiceTools(types[i]).includes(k))))throw Error("Invalid controls");
        });
      }
      if(data.pace!==undefined&&data.pace!==profile&&data.pace!=="legacy")throw Error("Run requires a different handling profile");
      reset(data.pace);playback=data;
      // Early Quick and original runs shared the untagged format. Compare both
      // only until a checkpoint distinguishes them. Never forgive a bad hash.
      if(data.pace===undefined&&profile!=="legacy")legacyCandidate=practice(types,world,"legacy");
      pause(false);build();
    }catch(e){pause(true,(e as Error).message)}
    file.value="";
  };
  canvas.style.touchAction="none";
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();pause(true,"WebGL context lost")});
  canvas.onpointerdown=e=>{
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    const act=camInput.pointerDown(e,bounds());
    if(act.type==="camera"){cutaway=false;if(paused)draw(false)}
  };
  canvas.onpointerup=e=>{
    try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)}catch{}
    const act=camInput.pointerUp(e,bounds());
    if(act.type==="tap"){
      const unit=split?act.viewport:follow;
      const id=view.pick(act.viewport,act.x,act.y,unit);
      if(id&&practiceTools(types[unit]).includes(id))queueTool(unit,id);
    }
    canvas.style.cursor="grab";
  };
  canvas.onpointercancel=e=>{camInput.pointerCancel(e.pointerId);canvas.style.cursor="grab"};
  canvas.onlostpointercapture=e=>{camInput.lostPointerCapture(e.pointerId);canvas.style.cursor="grab"};
  canvas.onpointermove=e=>{
    const b=bounds();
    if(camInput.activePointerCount>0){
      const act=camInput.pointerMove(e,b);
      if(act.type==="camera"){cutaway=false;canvas.style.cursor="grabbing";if(paused)draw(false)}
      return;
    }
    const vp=split&&e.clientX-b.left>=b.width/2?1:0;
    const unit=split?vp:follow,id=view.pick(vp,e.clientX-b.left,e.clientY-b.top,unit);
    const actionable=id&&practiceTools(types[unit]).includes(id);
    canvas.style.cursor=actionable&&!watch&&!playback&&!paused?"pointer":"grab";
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    const act=camInput.wheel(e,bounds());
    if(act.type==="camera"){cutaway=false;if(paused)draw(false)}
  };
  // The crew inside this page, with the yard kept as it stands. Asked for by crew=inside until the site lets itself be framed;
  // without it the Build Day button goes to the site as before.
  if(xl&&siteAddress&&walk&&url.searchParams.get("crew")==="inside")(await import("../station9/build-day")).installBuildDay({root,walk,pause,ready:labReady,station:()=>radio?.station});
  // Whether the last way of moving round the buttons was Tab or a finger.
  let tabbed=false;window.addEventListener("pointerdown",()=>{tabbed=false},true);
  window.addEventListener("keydown",e=>{
    mix?.wake();
    if(tern?.active||plant&&root.classList.contains("plantSurvey"))return;
    if(crossing&&root.classList.contains("northWork"))return;
    if(glass?.key(e))return;
    if(e.target instanceof Element&&e.target.closest("#xlSound"))return;
    if(e.code==="Tab")tabbed=true;
    if(night?.active||moon?.active||ring?.active||lab?.active||bench?.active||walk?.choosing)return;
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    if(!e.repeat&&standDesk?.key(e.code)){e.preventDefault();e.stopImmediatePropagation();return}
    if(e.code==="KeyC"&&!e.repeat&&walk?.active&&culvert?.pull()){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(!e.repeat&&fair?.key(e.code)){e.preventDefault();e.stopImmediatePropagation();return}
    if(!e.repeat&&flood?.action(e.code)){e.preventDefault();e.stopImmediatePropagation();return}
    if(e.code==="KeyG"&&job?.tooth&&!paused&&!e.repeat&&!walk?.active&&!follow){job.tooth.shower.restart();return}
    if(loader&&!follow&&!walk?.active&&!e.repeat&&(e.code==="KeyK"||e.code==="KeyQ")){
      e.preventDefault();e.code==="KeyK"?changeLoader():sidecast();return;
    }
    if(crew&&walk?.active&&e.code==="KeyQ"){if(!e.repeat)crew.stake();e.preventDefault();return}
    if(e.code==="KeyU"&&!e.repeat&&night?.open("yard")){e.preventDefault();e.stopImmediatePropagation();return}
    if(e.code==="KeyJ"&&!e.repeat&&night?.open()){e.preventDefault();e.stopImmediatePropagation();return}
    if(e.code==="KeyF"&&!e.repeat&&moon?.open(true)){e.preventDefault();return}
    if(e.code==="KeyT"&&!e.repeat&&(!walk?.active||get("glide").hidden)&&moon?.open()){e.preventDefault();return}
    if(e.code==="KeyI"&&!e.repeat&&ring?.open()){e.preventDefault();return}
    if(lab&&e.code==="KeyL"&&!e.repeat&&!lab.launch.hidden&&labReady()){e.preventDefault();lab.open();return}
    e.stopImmediatePropagation();
    // A drive key belongs to the truck, even when the light menu was the last thing touched.
    if(e.target===document.getElementById("light")&&(/^Key[WASD]$/.test(e.code)||!split&&!tabbed&&e.code.startsWith("Arrow"))){e.preventDefault();(e.target as HTMLElement).blur();if(e.repeat)return}
    // Holding Enter would press a button again and again, and answer what it asks.
    else if(e.repeat||e.target instanceof HTMLSelectElement){if(e.repeat&&e.code==="Enter"&&e.target instanceof HTMLButtonElement)e.preventDefault();return}
    // Space presses a button that was reached with Tab. After a click it still works the dig.
    if(e.code==="Space"&&e.target instanceof HTMLButtonElement&&tabbed)return;
    if(garage?.open&&e.code==="Escape"){garage.close();e.preventDefault();return}
    if(e.code==="Escape"){root.classList.remove("clean");pause(!paused);return}
    if(e.code==="KeyH"&&!paused){root.classList.toggle("clean");return}
    if(job&&!follow&&!walk?.active){
      if(!loader?.active&&drawJob?.inspect&&(e.code==="KeyB"||e.code==="KeyX")){e.preventDefault();inspection(e.code);return}
      if(e.code==="Space"&&e.target instanceof HTMLButtonElement&&e.target.id.startsWith("drawing"))return;
      if(e.code==="Space"&&e.target instanceof HTMLButtonElement&&["pairDig","afterHours","civilPhases","machineYard"].includes(e.target.id))return;
      if(!job.crawler&&job.excavating&&!paused&&["KeyA","KeyD"].includes(asLetter(e.code))){e.preventDefault();job.select(asLetter(e.code)==="KeyA"?-1:1);return}
      if(e.code==="KeyC"||e.code==="Space"){e.preventDefault();digAction();return}
      if(job.locked&&e.code==="KeyE")return;
    }
    if(lift&&follow===0&&!walk?.active){
      if(e.code==="KeyC"||e.code==="KeyX"){operate(e.code==="KeyX");return}
      if(lift.locked&&["KeyE","KeyV","Space"].includes(e.code))return;
    }
    if(jump?.active&&["KeyY","KeyE","KeyV","Space"].includes(e.code))return;
    if(radio&&e.code==="KeyZ"&&!e.repeat){radio.toggle();return}
    if(doorCard&&!paused&&e.code==="KeyO"){doorCard.press();return}
    if(yard&&!paused&&e.code==="KeyY"){if(!get("rerack").hidden)yard.request();return}
    if(walk&&!paused&&e.code==="KeyE"){root.classList.remove("clean");walk.toggle();return}
    if(map&&e.code==="KeyM"){map.toggle();draw(false);return}
    // Any ride, from the cab or on foot.
    if(garage&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&/^Digit[0-9]$/.test(e.code)){garage.pick((+e.code[5]||10)-1);return}
    if(walk?.active){if(e.code.startsWith("Arrow")||e.code==="Space")e.preventDefault();if(!paused)walk.key(e.key.toLowerCase());return}
    if(xl&&e.code==="Space")e.preventDefault();
    if(e.code==="KeyV"){switchView();return}
    if(e.code==="KeyR"){resetCamera(split?0:follow);return}
    if(split&&e.code==="Backslash"){resetCamera(1);return}
    if(watch||playback||paused)return;
    if(["KeyW","KeyS","KeyA","KeyD"].includes(asLetter(e.code)))cameras[split?0:follow].wide=false;
    if(split&&e.code.startsWith("Arrow"))cameras[1].wide=false;
    keys.add(e.code);
    for(const i of split?[0,1]:[follow]){
      const list=toolsOf(i),p2=i&&split;
      if(!list.length)continue;
      if(e.code===(xl?"Space":p2?"Slash":"KeyE"))queueTool(i,list[selected[i]]);
      if(e.code===(p2?"Comma":"BracketLeft"))selected[i]=(selected[i]+list.length-1)%list.length;
      if(e.code===(p2?"Period":"BracketRight"))selected[i]=(selected[i]+1)%list.length;
    }
    if(e.code.startsWith("Arrow"))e.preventDefault();
  },true);
  window.addEventListener("keyup",e=>{keys.delete(e.code);walkingKeys.delete(e.key.toLowerCase())});
  const leave=()=>{releaseControls();if(skid?.active){skid.pause(true);return}if(highLift?.active){highLift.pause();return}if(tern?.active||plant&&root.classList.contains("plantSurvey"))return;if(crossing&&root.classList.contains("northWork"))return;if(!test&&(!pair||document.hidden)&&!walk?.choosing&&!ring?.active&&!moon?.active&&!night?.active)pause(true)};
  window.addEventListener("blur",leave);document.addEventListener("visibilitychange",()=>{if(document.hidden)leave()});
  function reset(pace:typeof profile=profile){machinery?.load(undefined);signalOff();mix?.reset();contacts?.reset();runPace=pace;legacyCandidate=undefined;stow.fill([]);game=practice(types,world,pace,boost);doors?.load(undefined,game.units);inputs=[];hashes=[];queue.forEach((_,i)=>queue[i]={})}
  let pair:Awaited<ReturnType<typeof import("../station9/together").together>>|undefined;
  function controls(i:number):Command{
    if(job?.locked&&i===0)return {};
    if(lift?.locked&&i===0)return {};
    const u=game.units[i],next=stow[i][0];
    if(next){
      if(next.includes("doorL")||next.includes("doorR")){
        if(u.targets.cot!==undefined)return {};
        if(u.q.cot){stow[i]=[];return {}}
      }
      stow[i].shift();
      return {use:next,set:0};
    }
    if(!split&&i!==follow)return {};
    const on=held,p2=split&&i;
    const cmd={...queue[i],throttle:on(p2?"ArrowUp":"KeyW")-on(p2?"ArrowDown":"KeyS"),steer:on(p2?"ArrowLeft":"KeyA")-on(p2?"ArrowRight":"KeyD")};queue[i]={};
    if(xl&&i===0&&u.t==="flatbed"&&u.c.pose.y< -505000&&(on("ShiftLeft")||on("ShiftRight")))cmd.throttle*=(cmd.throttle<0?.4:.18)*(boost?8/quick.flatbed.top:1);
    if(pair&&i===0)cmd.throttle=pair.throttle(cmd.throttle);
    return cmd;
  }
  /** The ferry, and who is on foot near her. She waits for shoes as well as tyres, and for a driver who has gone off in the other rig. */
  const ferry=world.surface instanceof Object&&"people" in world.surface?world.surface as Berth:undefined;
  // Manual signal uses the same berth interlocks and leaves the normal
  // countdown alone. Never act for a spectator or a recorded drive.
  const pull=ferry&&!watch&&!playback&&!split?document.createElement("button"):undefined;
  if(pull&&ferry){
    pull.textContent="⚑  Signal departure";pull.type="button";pull.hidden=true;
    pull.style.cssText="position:absolute;left:50%;top:25%;transform:translateX(-50%);min-height:44px;pointer-events:auto;background:#ffcf72;color:#12252e;border:2px solid #132631;border-radius:8px;font-weight:bold";
    pull.onclick=()=>{if(!paused&&ferry.parked>0&&!walk?.active)ferry.depart();pull.blur()};
    root.append(pull);
  }
  function shoes(){
    if(!ferry)return;
    const {x,y}=game.units[follow].c.pose;
    ferry.people=walk?.active?[walk.party()]:!split&&follow?[{id:rigName(follow),driver:true,touch:[[x/1000,y/1000]]}]:[];
  }
  function worldTick(service=false){
    if(fair){fairTick++;fair.step()}
    standDesk?.step();
    machinery?.step(game.units,walk?.active?walk.person():undefined);
    view.scene.userData.lotStep?.();
    // Settle the load before a visit checkpoint on this same tick.
    if(service)highLift!.step();
    visitClock?.step();
  }
  function step(bot=watch){
    if(northWeather?.stream?.works?.paused||highLift?.active&&highLift.paused)return;
    if(skid?.active){
      if(!skid.paused){drive?.step();worldTick();skid.step()}
      return;
    }
    if(highLift?.active){drive?.step();worldTick(true);return}
    advanceWorld(bot);
    if(guide&&!walk?.choosing&&!lab?.active)guide.tick(fairTick,game.units[0],follow,walk?.active?walk.draw(false):undefined,northWeather);
      if(mix&&xl&&(fair||yard)&&!paused&&!lab?.active&&!walk?.choosing){
        const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);
        const car=walk?.hoistCar;
        const heavy=!!(northWeather?.wetAt(p.y)||flood?.f.raining||
          (!northWeather?.stream&&job?.tooth?.shower.active&&job.tooth.shower.s.generation!==1));
        const light=(get("light") as HTMLSelectElement).value,u=game.units[follow];
        const actor="climb" in p?{speed:p.speed,climb:p.climb,chair:p.character==="Sam"}:{ride:u.t,q:u.q,speed:u.c.v/1000};
        if(walk?.active)signalOff();
        mix.draw({x:p.x,y:p.y,z:p.z,...actor,siren:signal==="siren",pump:signal==="pump",radio:radio?.state==="on",station:radio?.station,night:light.startsWith("night"),
          rain:light.includes("rain")||heavy,doors:doors?.doors,earth:job?.tooth?.removedML,bed:job?.bed,
          ferry:ferry?.shift,world:{heavy,creek:northWeather?.creek,turning:northWeather?.turning,
            placement:northWeather?.placement,ramp:ferry?.rampSound,
            car:car&&{gateA:car.gateA,gateB:car.gateB,floor:car.floor}}},game.match.log,u.c.id,contacts?.last);
      }
  }
  let wetHollow=false;
  function advanceWorld(bot=watch){
    drive?.step();
    if(lab?.active||walk?.choosing)return;
    shoes();
    if(doors)doors.people=walk?.active?[walk.person()]:[];
    if(midway&&xl)midway.step(walk?.active?walk.person():xl.pose(game.units[follow]),!playback&&!paused&&!fair?.riding);
    worldTick();
    if(fair?.riding&&walk?.active)return;
    yard?.advance(game.units,walk?.active?walk.draw(false):undefined);
    if(cleanup)cleanup.use=follow===1&&!walk?.active&&keys.has("Space");
    if(job?.tooth){
      const rain=!!(northWeather?.weather.raining||flood?.f.raining||(get("light") as HTMLSelectElement).value.includes("rain"));
      if(rain&&!wetHollow)job.tooth.shower.restart();
      wetHollow=rain;job.tooth.shower.tick();
    }
    flood?.f.tick();
    if(walk?.active){map?.run.cancel("On foot");shift?.step();contacts?.advance();row?.advance();salvage?.advance();yard?.scatter(game.units);ferry?.begin(game.units);doors?.begin(game.units);walk.step();return}
    const tick=game.match.tick;
    if(job?.crawler&&!follow&&!walk?.active){
      const gas=held("KeyW")-held("KeyS"),turn=held("KeyA")-held("KeyD");
      if(loader?.active)loader.step(job,truck(),gas,turn);
      else job.crawl(gas,turn,truck());
    }
    job?.tick(job.busy&&job.onePress?truck():undefined);
    shift?.step();
    if(lift?.locked)lift.tick(held("KeyA")-held("KeyD"),held("KeyW")-held("KeyS"));
    if(playback&&tick>=playback.inputs.length){legacyCandidate=undefined;playback=undefined;pause(true,"Run complete");build();return}
    if(!playback&&bot&&tick===1200)reset();
    if(!xl&&game.match.tick>=72000){pause(true,"Run complete · save or return to the garage");return}
    const frame=playback?.inputs[tick]??(bot?botFrame(types,game.match.tick):types.map((_,i)=>controls(i)));
    if(row){
      const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
      if(jump)jump.step(frame);else game.step(frame);
      map?.run.observe(game.units[follow],game.match.tick);
      bayTrial?.observe(game.units[follow],game.match.tick,game.match.state.blocked);
      row.step(game,start,speeds);salvage?.step(game,start,speeds);contacts?.step(game,start,speeds);yard?.scatter(game.units);
      return;
    }
    game.step(frame);legacyCandidate?.step(frame);inputs.push(frame);
    if(!(game.match.tick%30)){
      let hash=game.hash();
      if(legacyCandidate&&playback){
        const old=legacyCandidate.hash();
        if(old!==hash||old!==playback.hashes[hashes.length]){
          if(old===playback.hashes[hashes.length]){game=legacyCandidate;runPace="legacy";hash=old}
          legacyCandidate=undefined;
        }
      }
      hashes.push(hash);
      if(playback&&playback.hashes[hashes.length-1]!==hash){playback=undefined;pause(true,"Replay mismatch at tick "+game.match.tick);build()}
    }
  }
  const levels=document.createElement("canvas");
  levels.width=264;levels.height=254;
  levels.id="digLevels";levels.style.cssText="position:absolute;top:76px;left:12px;width:min(194px,34vw,30vh);height:auto;border-radius:10px;pointer-events:none;z-index:3";
  levels.setAttribute("aria-label","North hollow water depth. Gold dot is excavator. White circle is deepest water.");
  if(job?.tooth)root.append(levels);
  let hydrology=-1;
  function drawLevels(){
    if(!job?.tooth)return;
    const s=job.tooth.shower,m=job.crawler!,l=job.tooth.loader;
    levels.hidden=!!(ink||paused||walk?.active||lab?.active||night?.active||follow||!job.excavating);
    if(levels.hidden||hydrology===s.version)return;
    hydrology=s.version;
    const c=levels.getContext("2d")!,p=s.pool;
    c.fillStyle="#0a1c29";c.fillRect(0,0,264,254);
    c.font="700 17px system-ui";c.fillStyle="#f5f6ef";c.fillText("R09   /   "+(s.active?"RAIN":"POOL"),10,22);
    c.fillStyle="#8fe4f4";c.textAlign="right";c.fillText(Math.round(s.peak)+" mm",254,22);c.textAlign="left";
    for(let i=0;i<p.depth.length;i++){
      const mm=p.depth[i]*1000;
      c.fillStyle=!Number.isFinite(p.floor[i])?"#101921":mm<1?"#605347":mm<4?"#305264":mm<8?"#237c96":mm<16?"#2caac1":mm<40?"#65dce5":"#c2faff";
      const x=i%66*4,y=226-Math.floor(i/66)*4;
      c.fillRect(x,y,4,4);
      if(s.s.z[i]<s.initial[i]){c.fillStyle="#f29452";c.fillRect(x,y,4,1)}
    }
    if(s.peak>0){c.beginPath();c.arc(2+s.wettest%66*4,228-Math.floor(s.wettest/66)*4,8,0,2*Math.PI);c.strokeStyle="white";c.lineWidth=2;c.stroke()}
    const at=l.active?l:m;
    c.fillStyle="#ffbb48";c.beginPath();c.arc((at.x-p.x0)*4,230-(at.y-p.n0)*4,5,0,2*Math.PI);c.fill();
    c.font="600 15px system-ui";c.fillStyle="#ffc777";c.fillText("● Rig",9,247);c.fillStyle="#fbfeff";c.fillText("○ Deepest",64,247);c.fillStyle="#81deef";c.fillText("1 m cells",190,247)
  }
  let backing=false,astern=false,syncParked=!!stadium;
  const draw=(film=false,shot=-1)=>{
    // Keep the hollow's training shower local on the shared watershed.
    view.hour?.tick(fairTick,!!(flood?.f.raining||!northWeather?.stream&&job?.tooth?.shower.active&&job.tooth.shower.s.generation!==1));
    watchTown?.(fairTick);
    view.scene.userData.drawYard?.();
    standDesk?.show();
    skid?.draw();
    if(skid?.active&&walk){walk.draw();return}
    highLift?.draw();
    if(highLift?.active&&walk){walk.draw();return}
    frost?.draw(fairTick,game.units,doors?.doors??[],walk?.active?-1:follow,walk?.active?walk.save().foot:undefined);
    if(film)levels.hidden=true;else drawLevels();
    drawLift?.();
    drawJob?.(truck());
    loaderDraw?.(truck());
    if(flood&&xl){const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);flood.draw(p.x,p.y)}
    if(drawJob?.inspect){
      if(!job?.excavating||walk?.active||follow||film){cab=false;ink=false}
      drawJob.inspect.show(ink&&!night?.active&&!lab?.active&&!ring?.active,canvas);
    }
    crew?.draw();
    // The lab measures an open bay, so it is shown one.
    drawDoors?.update(lab?.active?doors!.doors.map(()=>({q:1,target:1,held:null})):doors!.doors);
    mix?.pause(paused||!!walk?.choosing||!!lab?.active);
    if(walk?.choosing)return;
    if(lab?.active){lab.draw();return}
    if(lab){
      lab.launch.disabled=lab.foot.disabled=!labReady();
      lab.launch.title=labReady()?"Check Station 9 Bay C":"Stop both rigs to open the lab";
    }
    if(film&&!press){
      const crew=game.match.tick>=404&&game.match.tick<828?1:0;
      if(crew!==follow){follow=crew;build()}
    }
    view.scene.userData.klitsaDraw?.();
    view.scene.userData.lotDraw?.();
    if(tern?.draw())return;
    freightDraw?.();drawShed?.(contacts?.last,game.match.tick);
    if(jump)view.scene.userData.eastRamp.draw(jump.active?jump.pose:null);
    if(jump&&(!job||follow))get("directorFree").toggleAttribute("disabled",jump.active);
    doorCard?.draw();radio?.cab(!walk?.active);culvert?.draw();
    if((fair||yard)&&xl){
      const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);
      bench?.near(p.x,p.y,labReady());
      ring?.update(p.x,p.y);
      moon?.update(p.x,p.y);
      // Retain the pause-menu replay, but retire the roadside repair prompt at this stop.
      const atArch=archX!==undefined&&Math.hypot(p.x-archX,p.y-10)<=16;
      visit?.(p.x,p.y,!atArch&&labReady(),!!walk?.active);
      if(lab)lab.launch.hidden=lab.foot.hidden=!paused&&Math.hypot(p.x-73,p.y-35)>45;
      fair?.(fairTick,p.x,p.y,!!walk?.active&&"climb" in p&&p.climb==="ground"&&!p.lift,paused||!!walk?.choosing||!!moon?.active);
      if(yard){
        yard.draw(p.x,p.y);
        get("rerack").hidden=paused||!!jump?.active||p.x<150||p.x>265||p.y<15||p.y>145;
        const note=get("yardNote");
        note.hidden=paused||!yard.notice;
        if(note.textContent!==yard.notice)note.textContent=yard.notice;
      }
    }
    if(pull&&ferry)pull.hidden=paused||!!walk?.active||follow!==0||ferry.parked===0||!!ferry.trip&&!ferry.docked||ferry.asked||root.classList.contains("clean");
    // She may have carried the parked truck along since the last picture.
    // A trip reopened on foot hasn't drawn the parked rigs through a cab camera yet.
    if(walk?.active&&(ferry?.current||pair||syncParked)){
      view.draw(game,follow,cameras,false,-1,true);syncParked=false;
    }
    if(walk?.active){const p=walk.draw();map?.draw(game.units[follow],others(),p);garage?.draw();glass?.draw();return}
    const cam=cameras[follow],t=row?.elapsed??0;
    const voyage=ferry?.voyage??0;
    // Backing up turns the view round to look past the truck. On the ferry's deck that view goes through her wheelhouse, so there it stays behind the truck.
    const back=!!(job||stadium)&&game.units[0].c.v< -100;if(back&&!backing)astern=!!ferry?.current?.tyres.some((t:any)=>t.owner==="deck");backing=back;
    if(back&&!astern&&!job?.locked&&follow===0&&cam.mode==="follow"){
      const pair:FreeCameraState[]=[...cameras];
      pair[0]={...cam,wide:false,zoom:16,pitch:.35,yaw:Math.PI-.19,pan:[-2.5,0,.5]};
      view.draw(game,follow,pair,film,shot);
    }else if(job?.crawler&&job.excavating&&follow===0){
      const pair:FreeCameraState[]=[...cameras],t=truck(),m=loader?.active?loader:job.crawler;
      const auto=cam.mode==="follow",dx=m.x-t.x+2*Math.cos(m.heading),dy=m.y-t.y+2*Math.sin(m.heading);
      pair[0]={...cam,wide:false,...(auto?{zoom:Math.max(21,20*canvas.clientHeight/canvas.clientWidth),pitch:.58,yaw:t.h-m.heading+.63}:{}),
       pan:[dx*Math.cos(t.h)+dy*Math.sin(t.h)-1.55+cam.pan[0],dy*Math.cos(t.h)-dx*Math.sin(t.h)+cam.pan[1],.65+cam.pan[2]]};
      if(cab){Object.assign(pair[0],{cab:drawJob?.house,yaw:cam.yaw,pitch:cam.pitch})}
      view.draw(game,follow,pair,film,shot);
    }else if(job?.locked&&follow===0&&cam.mode==="follow"){
      const pair:FreeCameraState[]=[...cameras];
      const h=truck().h,sgn=Math.cos(h)>0?1:-1;
      pair[0]={...cam,wide:false,zoom:job.excavating?Math.max(22,22*canvas.clientHeight/canvas.clientWidth):17,pitch:.48,yaw:job.excavating?h-.36:1.0,pan:job.excavating?[-1,6*sgn,.5]:[-3,0,1]};
      view.draw(game,follow,pair,film,shot);
    }else if(lift?.locked&&follow===0&&cam.mode==="follow"){
      const pair:FreeCameraState[]=[...cameras];
      pair[0]={...cam,zoom:Math.max(34,37*canvas.clientHeight/canvas.clientWidth),pitch:.46,yaw:.28,pan:[-1,0,3.4]};
      view.draw(game,follow,pair,film,shot);
    }else if(lift&&follow===0&&cam.mode==="follow"){
      const pair:FreeCameraState[]=[...cameras];
      pair[0]={...cam,zoom:17,pitch:.31,yaw:-.32,pan:[0,0,1.3]};
      view.draw(game,follow,pair,film,shot);
    }else if(domeStart&&follow===0&&cam.mode==="follow"&&game.match.tick<360){
      const k=Math.min(1,(360-game.match.tick)/180),s=k*k*(3-2*k);
      const pair:FreeCameraState[]=[...cameras];
      pair[0]={...cam,zoom:cam.zoom+(25-cam.zoom)*s,pitch:cam.pitch+(-.105-cam.pitch)*s,pan:[0,0,4*s]};
      view.draw(game,follow,pair,film,shot);
    }else if(voyage>0&&follow===0&&cam.mode==="follow"){
      const k=Math.min(1,voyage/16),s=k*k*(3-2*k);
      const pair:FreeCameraState[]=[...cameras];
      pair[0]={...cam,zoom:cam.zoom+(55-cam.zoom)*s,yaw:cam.yaw+(-1.1-cam.yaw)*s,pitch:cam.pitch+(.48-cam.pitch)*s};
      view.draw(game,follow,pair,film,shot);
    }else if(jump?.nearby&&follow===0&&cam.mode==="follow"&&game.units[0].c.pose.x<285000&&game.units[0].c.pose.x>190000){
      const e=game.units[0].c.pose.x/1000;
      const k=Math.min(1,(285-e)/32,(e-190)/22),s=k*k*(3-2*k);
      const pair:FreeCameraState[]=[...cameras];
      pair[0]={...cam,zoom:cam.zoom+(24-cam.zoom)*s,yaw:cam.yaw+(-1.24-cam.yaw)*s,pitch:cam.pitch+(.26-cam.pitch)*s,pan:[7*s,0,1.2*s]};
      view.draw(game,follow,pair,film,shot);
    }else if(salvage&&salvage.age<220&&cam.mode==="follow"&&follow===salvage.owner){
      const k=Math.min(1,salvage.age/32,(220-salvage.age)/55),s=k*k*(3-2*k);
      const pair:FreeCameraState[]=[...cameras];
      pair[follow]={...cam,zoom:cam.zoom+(22-cam.zoom)*s,yaw:cam.yaw+(.52-cam.yaw)*s,
        pitch:cam.pitch+(.39-cam.pitch)*s,pan:[6*s,-2*s,1.8*s]};
      view.draw(game,follow,pair,film,shot);
    }else if(row&&range&&t>0&&t<420&&cam.mode==="follow"&&follow===row.piles[0].owner&&row.prompt(game.units[follow])){
      // A temporary wide shot. Manual orbit always wins, and the driver's
      // chosen follow settings are never overwritten.
      const k=Math.min(1,t/62,(420-t)/70),s=k*k*(3-2*k);
      const shotCam={...cam,zoom:cam.zoom+(40-cam.zoom)*s,yaw:cam.yaw+(-1.06-cam.yaw)*s,
        pitch:cam.pitch+(.54-cam.pitch)*s,pan:[19*s,0,2.5*s] as [number,number,number]};
      const pair:FreeCameraState[]=[...cameras];pair[follow]=shotCam;
      view.draw(game,follow,pair,film,shot);
    }else view.draw(game,follow,cameras,film,shot);
    hud();glass?.draw();
  };
  const filmOK=types[0]==="ambulance"&&types[1]==="pumper";
  if(xl){
    canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Works XL. Press / for controls, M for map or E to get out.");
    const light=get("light") as HTMLSelectElement,asked=url.searchParams.get("light"),rain=url.searchParams.get("rain")==="1";
    const hour=asked==="dusk"||asked==="night"?asked:"day";
    light.value=hour+(rain?", rain":"");view.hour!.set(hour,rain);
  }
  try{
    build();draw(cutaway&&filmOK);tell?.(.9);await view.ready();
    if(plant&&walk){
      const visiting=startJob==="plant";
      if(visiting){
        const sam=url.searchParams.get("operator")!=="walk";
        if(sam)await walk.hireCrew();
        if(!walk.load({who:0,crew:sam?6:undefined,foot:plant.spawn.slice()}))throw Error("Plant entrance obstructed");
      }
      if(northWeather?.stream&&(startJob==="dig-west"||visiting)){
        const {pumps,actions}=northWeather.stream;
        tern=(await import("../station9/ternwater-desk")).ternwaterDesk(view.scene,view.renderer,root,pumps,actions,
          ()=>!paused&&!jump?.active&&!highLift?.active&&!walk.choosing&&!lab?.active&&!fair?.riding&&(walk.active||!game.units[follow].c.v),
          ()=>{keys.clear();walkingKeys.clear();camInput.clearAll();map?.close()},
          drive?()=>{
            const u=game.units[0],p=u.c.pose;
            return {units:game.units,truck:u.c.id,flatbed:u.t==="flatbed",driving:!walk.active&&follow===0,stopped:u.c.v===0,
              x:p.x/1000,y:p.y/1000,heading:p.h*Math.PI/180,foot:walk.active?walk.draw(false):undefined};
          }:undefined,(x,y)=>walk.facePoint(x,y,Math.PI/4));
        window.addEventListener("pagehide",e=>{if(!e.persisted)tern?.dispose()});
      }
      const yard=(await import("../station9/plant-tour")).plantTour(view.scene,root,walk,visiting,tern?.open);
      window.addEventListener("pagehide",e=>{if(!e.persisted)yard.dispose()});
    }
    if(highLift&&walk&&startJob==="high-lift"){
      if(!walk.load({who:0,foot:[-595.85,436,0,Math.PI/2,Math.PI/2]}))throw Error("Service bay obstructed");
    }
    if(crossing&&walk&&northWeather?.stream){
      const {crossingPlay}=await import("../station9/crossing-play");
      const sam=url.searchParams.get("operator")!=="walk";
      if(sam)await walk.hireCrew();
      if(!walk.load({who:0,crew:sam?6:undefined,foot:[-123.8,7,0,.18,.18]}))throw Error("North Road approach obstructed");
      const work=crossingPlay(view.scene,view.deck,root,northWeather.stream,fairTick,sam?"Sam · wheelchair":"On foot",backToTrip,()=>northWeather.weather);
      // Exploring the finished work on foot hides the cab's pause menu.
      const back=document.createElement("button");
      back.textContent="Back to the trip";back.onclick=backToTrip;
      root.querySelector(".walk-buttons")!.prepend(back);
      window.addEventListener("pagehide",e=>{if(!e.persisted)work.dispose()});
    }
    if(walk&&startJob==="creek"&&!drive){
      const {creekEnabled,bridge,X}=await import("../station9/creek-grade");
      const north=Math.PI/2+.035;
      if(creekEnabled()&&walk.load({who:0,foot:[X+.45,bridge.north+bridge.half-.33,bridge.rise,north,north]}))
        walk.lookFromEyes(.41);
    }
    // Start on foot at the gate to the hills, or up at the lookout facing back down the valley.
    if(walk&&(startJob==="headwaters"||startJob==="lookout")&&!drive){
      const {headwaters,gate,end,height}=await import("../station9/headwaters");
      const top=startJob==="lookout",h=top?-Math.PI/2:Math.PI/2,at=top?[end[0],end[1],height(end[0],end[1])]:[gate.x,464,0];
      if(headwaters())walk.load({who:0,foot:[at[0],at[1],at[2],h,h]});
    }
    // On low tier unless explicitly disabled: skip the parts of the still scenery behind the camera. It waits for the models, or it would tile the boxes they replace.
    if(xl&&url.searchParams.get("tier")==="low"&&url.searchParams.get("tiles")!=="0"){await view.scene.getObjectByName("Scenery")?.userData.ready;(await import("../station9/frame-tiles")).installFrameTiles(view.scene)}
    if(xl&&url.searchParams.get("light")==="cold snap"){
      const light=get("light") as HTMLSelectElement;
      light.value="cold snap";
      await light.onchange?.(new Event("change"));
    }
    view.hour?.refresh();draw(cutaway&&filmOK);tell?.(1);await open?.();
    if(xl)mix=(await import("../voice/xl-audio")).install(root,v=>radio?.level(v));
    if(xl&&!split)(await import("../station9/storm-layout")).stormLayout(root);
    if(northWeather?.stream&&!watch&&!split&&!press&&!playback&&
      (startJob==="dig-west"||startJob==="high-lift"||startJob==="plant"||crossing)){
      watchTown=(await import("../station9/stormwatch")).stormwatch(root,northWeather.stream,northWeather.plan,ridge?.read);
      watchTown(fairTick);
    }
    if(first&&walk)guide=(await import("../station9/first-shift")).firstShift(root,view.scene);
    const seat=url.searchParams.get("pair");
    if(xl&&walk&&url.origin==="http://127.0.0.1:8979"&&startJob==="west"&&types[0]==="flatbed"&&types.length===2&&(seat==="guide"||seat==="driver"))
      pair=await (await import("../station9/together")).together(seat,view.scene,root,()=>game.units[0],walk,()=>!follow&&!paused&&!walk.choosing&&!playback);
    if(xl&&!split&&!watch&&!press&&!pair&&!playback){
      glass=(await import("../station9/roam")).roam(root,canvas,{
        release:releaseControls,
        read:()=>{
          const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);
          return {x:p.x,y:p.y,vehicle:walk?.active?"On foot":rigName(follow),
            wet:northWeather?.wetAt(p.y)??!!flood?.f.raining};
        },
        free:()=>!!walk&&!paused&&!walk.choosing&&!lab?.active&&!bench?.active&&!night?.active&&
          !moon?.active&&!ring?.active&&!highLift?.active&&!tern?.active&&!jump?.active&&
          !walkingKeys.size&&!keys.size&&(walk.active||!game.units[follow].c.v),
        save:northWeather?.stream?.actions.saveTrip,
        status:()=>drive?.status
      });
    }
    canvas.focus();if(atAccess){lab?.open();draw()}
  }catch(err){
    root.remove();
    throw err;
  }
  // Left while rolling: nobody has a hand on the wheel yet.
  if(drive&&!test&&game.units.some(u=>u.c.v))pause(true,"Paused");
  let previous=0,debt=0;
  function loop(now:number){
    if(!paused){debt+=Math.min(6,(now-(previous||now))*.06);while(debt>=1&&!paused){step();debt--}view.pace(now-previous);draw(cutaway&&filmOK)}
    previous=now;requestAnimationFrame(loop);
  }
  if(!test)requestAnimationFrame(loop);
  else (window as any).hero={
    replay(){if(!playback)throw Error("No run loaded");const n=playback.inputs.length;
      while(game.match.tick<n&&!paused)step(false);
      if(paused)throw Error(get("heldFree").textContent??"Replay interrupted");
      return {tick:game.match.tick,hashes};
    },
    at(t:number,shot=-1){if(t<game.match.tick)reset();while(game.match.tick<t&&!lab?.active)step(true);draw(press&&filmOK,shot);return {tick:game.match.tick,hashes,draws:view.renderer.info.render.calls}},
    frame(){return canvas.toDataURL("image/jpeg",.955).split(",")[1]},
    state(){
      return {
        highLift:highLift?.read(),skid:skid?.read(),
        dome:stadium&&{...stadium.state(),support:xl?.pose(game.units[0])},
        transfer:transfer&&{wash:transfer.toys.ready("wash"),boom:transfer.toys.ready("boom"),turn:transfer.toys.ready("turn"),
          state:transfer.toys.save(),foam:transfer.toys.foam.length,coverage:transfer.toys.coverage,spraying:transfer.toys.spraying},
        drops:view.hour?.drops,rainFilm:view.hour?.rain,weather:northWeather?.weather,northern:northWeather?.stream?.north(),culvert:culvert?.report(),
        loading:loader&&{...loader.record(),active:loader.active,cycle:loader.cycle,bed:job!.bed,bucket:job!.bucket,removed:job!.tooth!.removedML,piles:job!.piles,ready:loader.ready(job!,truck())},
        localTip:job?.tooth&&job.localTip(truck()),hollow:job?.tooth?.shower.stats(),apron:flood&&{depth:flood.f.depth,open:flood.f.opened,time:flood.f.s.ms,notice:flood.f.notice},
        machinery:machinery?.report(),tick:game.match.tick,paused:paused||!!lab?.active,follow,split,watch,cutaway,fairTick,jump:jump?.pose,wrecked:jump?.wrecked,impact:contacts?.last,knock:contacts?.knock(),yard:yard?.snapshot(),cleanup:cleanup&&{carry:cleanup.carry,delivered:cleanup.delivered,ready:cleanup.ready,progress:cleanup.progress},salvage:salvage&&{down:salvage.down,tick:salvage.sim.tick,bays:salvage.bays},freight:row&&{hits:row.hits,falling:row.falling,elapsed:row.elapsed},station:xl&&{parked:!!xl.parked(game.units[follow]),pose:xl.pose(game.units[follow]),walk:walk?.active?walk.draw(false):null},
        doors:doors?.doors.map(d=>({...d})),
        cameras:cameras.map(c=>({...c,pan:[...c.pan]})),
        units:game.units.map(u=>({t:u.t,pose:{...u.c.pose},v:u.c.v,steer:u.c.steer,q:{...u.q},targets:{...u.targets},notice:u.notice,locked:locked(u)})),
      };
    },
    driveKeys(sequence:[number,number,number][]){
      for(const [ticks,gas,turn] of sequence){
        keys.clear();if(gas)keys.add(gas>0?"KeyW":"KeyS");if(turn)keys.add(turn>0?"KeyA":"KeyD");
        for(let i=0;i<ticks&&!paused;i++)step(false);
      }
      keys.clear();draw(false);return (window as any).hero.state();
    },
    stepTicks(n:number,bot=false){
      for(let k=0;k<n&&!paused;k++)step(bot);
      draw(false);
      return (window as any).hero.state();
    },
    project(vp:number,unit:number,toolId:string){return view.projectPart(vp,unit,toolId)},
    setCamera(unit:number,patch:Partial<FreeCameraState>){
      const c=cameras[unit];
      if(patch.mode!==undefined)c.mode=patch.mode;
      if(patch.yaw!==undefined)c.yaw=patch.yaw;
      if(patch.pitch!==undefined)c.pitch=patch.pitch;
      if(patch.zoom!==undefined)c.zoom=patch.zoom;
      if(patch.pan!==undefined)c.pan=[patch.pan[0],patch.pan[1],patch.pan[2]];
      if(patch.focus!==undefined)c.focus=patch.focus;
      if(patch.wide!==undefined)c.wide=patch.wide;
      draw(false);
    },
    resetCamera(unit:number){resetCamera(unit);draw(false)},
    focus(unit:number){focusCamera(unit);draw(false)},
    pause(on:boolean){pause(on);draw(false)},
    async bench(n:number){
      reset();const times:number[]=[];let prev=0;
      for(let j=0;j<n+60;j++){const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve));if(j>=60)times.push(now-prev);prev=now;step(true);draw()}
      const gl=view.renderer.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
      return {times,renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):"",width:canvas.width,height:canvas.height,draws:view.renderer.info.render.calls};
    }
  };
}
