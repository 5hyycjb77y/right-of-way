import {practice,site,botFrame,type Frame,type Command,locked,stowPrompt,displayNotice,testGate,low,needle,gunBay,practiceTools} from "../machines/free";
import {isFreeRig,isResponseRig,freeNames,type FreeRig} from "../machines/free-fleet";
import {profile} from "../shared-driving/pace";
import {labels,cut} from "../machines/rig";
import {
  FreeCameraInput,
  createFreeCameraState,
  focusFreeCamera,
  resetFreeCamera,
  type CameraViewportBounds,
  type FreeCameraState,
} from "./free-camera";
import {responseView} from "./response";

const get=(id:string)=>document.getElementById(id)!;
export async function launchFree(mode:string,types:FreeRig[],test:boolean){
  const split=mode==="split",watch=mode==="watch",canvas=get("scene") as HTMLCanvasElement;
  const url=new URL(location.href),press=test&&url.searchParams.has("press");
  const xl=mode==="solo"&&url.searchParams.get("map")==="works-xl"?await import("../station9/site"):undefined;
  get("load").textContent=xl?"Opening North Road…":"Opening the Northwest pad…";
  const world=xl?xl.site(types[0]==="flatbed"&&url.searchParams.get("berth")!=="off"):site(),view=await responseView(canvas,world,types,split,press,xl);
  const range=xl?await import("../station9/impact"):undefined;
  const row=range?new range.ImpactRow(world):undefined;
  const freightDraw=row?(await import("../station9/freight")).freightView(view.scene,row):undefined;
  const salvage=xl?new (await import("../station9/salvage-drive")).SalvageDrive(world):undefined;
  const drawShed=salvage?(await import("../station9/salvage-yard")).yardView(view.scene,salvage):undefined;
  const yard=row&&salvage?(await import("../station9/yard-round")).yardRound(view.scene,row,salvage):undefined;
  const contacts=xl?(await import("../station9/contacts")).contactResponse(world):undefined;
  const atRamp=!!xl&&types[0]==="flatbed"&&["ramp","short"].includes(url.searchParams.get("start")??"");
  const atYard=!!xl&&url.searchParams.get("start")==="yard";
  const run=atYard||!!xl&&url.searchParams.get("start")==="salvage";
  const fair=xl?(await import("../station9/winter-set")).mountWinter(view.scene):undefined;
  const atWinter=!!xl&&url.searchParams.get("start")==="winter";
  let fairTick=0;
  const atFreight=!!xl&&url.searchParams.get("start")==="freight";
  const defaultZoom=split?13:9.1;
  const cameras:[FreeCameraState,FreeCameraState]=[
    createFreeCameraState({zoom:defaultZoom,wide:!split&&!watch}),
    createFreeCameraState({zoom:defaultZoom,wide:!split&&!watch}),
  ];
  let game=xl?xl.spawn(practice(types,world)):practice(types,world),follow=0,paused=false,cutaway=watch;
  const jump=types[0]==="flatbed"&&salvage?(await import("../station9/roof-drive")).roofDrive(game,world,salvage):undefined;
  const atAccess=!!xl&&types[0]==="flatbed"&&url.searchParams.get("start")==="access";
  if(xl&&url.searchParams.get("start")==="chester")game.units[0].c.pose.h=0;
  if(xl&&types[0]==="flatbed"&&url.searchParams.get("start")==="klitsa")
    Object.assign(game.units[0].c.pose,{x:500000,y:-536000,h:-90});
  if(atAccess)Object.assign(game.units[0].c.pose,{x:73000,y:46900,h:90});
  if(atRamp)Object.assign(game.units[0].c.pose,{x:url.searchParams.get("start")==="short"?270000:332000,y:96000,h:180});
  if(atYard)Object.assign(game.units[0].c.pose,{x:187000,y:58000,h:0});
  else if(run)game.units[0].c.pose.h=0;
  const cleanup=run&&types[1]==="telehandler"?salvage?.enableLoader(game.units[1]):undefined;
  if(cleanup){
    const {installCleanup}=await import("../station9/cleanup-view");
    installCleanup(view,cleanup);
  }
  const rigName=(i:number)=>cleanup&&i===1?"Bucket loader":freeNames[types[i]];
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
  const selected=[0,0],keys=new Set<string>(),queue:Command[]=[{},{}];
  // Emit ordinary recorded tool commands. Retract the cot before the rear doors.
  const stow:[string[][],string[][]]=[[],[]];
  function stowAll(i:number){
    const u=game.units[i];
    if(paused||watch||playback||u.c.v)return;
    const out=practiceTools(u.t).filter(id=>u.q[id]||u.targets[id]!==undefined);
    stow[i]=[out.filter(id=>id==="cot"),out.filter(id=>id!=="cot")].filter(group=>group.length);
    queue[i]={};
  }
  const camInput=new FreeCameraInput(vp=>cameras[split?vp:follow]);
  const walkingKeys=new Set<string>();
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
  #free footer{bottom:18px;left:0;right:0;justify-content:space-around;align-items:flex-end}
  #free section{width:min(490px,92%);background:#091621ed;padding:15px 18px;border:1px solid #d1e4f04a;border-radius:8px;pointer-events:auto}
  #free section+section,#free section:has(+ section){width:min(445px,47%)}
  #free .speedrow{display:flex;align-items:baseline;justify-content:space-between;gap:9px}
  #free .speedrow strong{font-size:22px;letter-spacing:-.02em;font-weight:800}
  #free .tools,#free .cam-bar{display:flex;gap:6px;padding-top:11px}#free .tools select{flex:1;min-width:70px}
  #free .cam-bar{padding-top:8px}#free .cam-bar button{padding:7px 10px}
  #free .prompt,#free .gates{color:#72eddc;font-weight:600;margin-top:7px}
  #free .guide{font-size:12px;color:#d2dee6;margin-top:8px}
  #free .gates{display:flex;flex-wrap:wrap;gap:5px}#free .gates button{padding:7px 9px}
  #free .gates span{width:100%;margin-top:4px}#free .divider{position:absolute;inset:0 auto 0 50%;width:3px;background:#101720}
  #free .paused{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);font-size:28px;font-weight:bold;padding:12px 20px;background:#091621e8}
  @media(max-width:760px){#free nav{max-width:96%}#free .speedrow strong{font-size:16px}#free section{padding:10px}#free button{padding:8px}}
  #free.walking>footer,#free.walking>nav,#free:not(.walking) #walkUI{display:none}
  #free #walkUI{position:absolute;bottom:24px;width:min(94vw,460px);left:50%;transform:translateX(-50%);background:#081b29ed;padding:15px;border-radius:10px}
  #free #walkUI small{color:#ffcc70;font:bold 12px monospace}
  #free #rise{float:right}#free #progress{background:#80f0d2;height:3px;margin:10px 0}
  #free #goWalk:enabled,#free #goDrive{color:#071821;background:#ffcc70}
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
  </style>
  <nav><button id="directorFree">${watch?"Follow":"Swap cab"}　V</button><button id="saveFree">Save run</button><button id="openFree">Open run</button><input hidden type="file" accept=".json" id="replayFree"><button id="pauseFree">Pause</button><button id="exitFree">Garage ↗</button></nav>
  ${split?'<div class="divider"></div>':""}<div id="heldFree" class="paused" hidden>Paused</div><footer></footer>`;
  root.classList.toggle("single",!split);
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
  if(xl){
    const freight=document.createElement("button");
    freight.textContent=atFreight?"Restart drive":"Freight yard";
    freight.onclick=()=>{url.searchParams.set("start","freight");location.href=url.href};
    const route=document.createElement("button");
    route.textContent=run&&!atYard?"Restart run":"Salvage run";
    route.onclick=()=>{url.searchParams.set("start","salvage");url.searchParams.set("pick","flatbed");url.searchParams.set("other","telehandler");location.href=url.href};
    const wheel=document.createElement("button");
    wheel.textContent=atWinter?"Restart fair":"Winter Wheel";
    wheel.onclick=()=>{url.searchParams.set("start","winter");location.href=url.href};
    const ramp=document.createElement("button");
    ramp.textContent=atRamp?"Restart jump":"Roof run";
    ramp.onclick=()=>{url.searchParams.set("start","ramp");url.searchParams.set("pick","flatbed");url.searchParams.set("other","pumper");location.href=url.href};
    for(const b of [ramp,route,freight,wheel,get("exitFree")])b.className="shortcut";
    root.querySelector("nav")!.prepend(ramp,route,freight,wheel);
    root.insertAdjacentHTML("beforeend",'<button id="rerack" hidden>Y · Reset yard</button><div role="status" id="yardNote" hidden></div>');
    get("rerack").onclick=()=>{if(!paused&&!jump?.active)yard?.request()};
    for(const id of ["saveFree","openFree"])get(id).hidden=true;
    root.insertAdjacentHTML("beforeend",`<div id="walkUI"><small id="stairName"></small><span id="rise"></span><div id="progress"></div>
    <div class="walk-buttons"><button id="goDrive">E　Board</button><button id="eye">V　Eyes</button><button data-walk="a">A ←</button><button data-walk="w">W ↑</button><button data-walk="s">S ↓</button><button data-walk="d">D →</button><button id="walkMap">M　Map</button></div>
    <div class="guide">WASD walk　·　Shift run　·　Drag to look　·　E board beside a cab</div></div>`);
    root.querySelectorAll<HTMLButtonElement>("[data-walk]").forEach(b=>{
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);walkingKeys.add(b.dataset.walk!)};
      b.onlostpointercapture=()=>walkingKeys.delete(b.dataset.walk!);
    });
  }
  const visit=xl?(await import("../station9/visits")).visits(root,keys,
    ()=>!paused&&!walk?.active&&!lab?.active&&!playback,()=>{cameras[follow].wide=false},()=>{
     Object.assign(cameras[follow],createFreeCameraState({zoom:17,yaw:.09,pitch:-.055}));
     cameras[follow].pan[2]=4;
    }):undefined;
  const map=xl?(await import("../station9/map")).freeMap(root,u=>cleanup&&u===cleanup.loader?"Bucket loader":freeNames[u.t]):undefined;
  const walk=xl?await (await import("../station9/walk")).walkMode(view.renderer,walkingKeys,()=>{
    keys.clear();walkingKeys.clear();camInput.clearAll();map?.close();
  },view.scene,game.units,()=>follow,i=>{
    follow=i;build();cameras[follow].wide=false;
  },()=>game.match.tick,(x,y)=>!!(row?.blocked(x,y)||salvage?.blocked(x,y)),rigName):undefined;
  const lab=xl? (await import("../station9/access")).accessLab(view.scene,view.renderer,root,()=>game.units,world.obstacles,()=>{
    keys.clear();walkingKeys.clear();camInput.clearAll();map?.close();
  }):undefined;
  function labReady(){return !paused&&!playback&&!jump?.active&&game.units.every(u=>Math.abs(u.c.v)<.01)}
  if(lab)lab.launch.onclick=lab.foot.onclick=()=>{if(labReady())lab.open()};
  if(walk)get("walkMap").onclick=()=>map?.toggle();
  const footer=root.querySelector("footer")!,panels:HTMLElement[]=[];
  let showPit=[false,false],lastGates=["",""];
  function bounds():CameraViewportBounds{
    const rect=canvas.getBoundingClientRect();
    return {left:rect.left,top:rect.top,width:rect.width||innerWidth,height:rect.height||innerHeight,split};
  }
  function queueTool(i:number,id:string|undefined){
    if(id&&!watch&&!playback&&!paused){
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
  function build(){
    footer.replaceChildren();panels.length=0;lastGates=["",""];
    for(const i of split?[0,1]:[follow]){
      const t=types[i],section=document.createElement("section"),spectator=watch||!!playback;
      const resetKey=i&&split?"\\":"R";
      section.innerHTML=`<div class="speedrow"><strong>${rigName(i)}</strong><b class="readout mono"></b></div>
        <div class="prompt" aria-live="polite"></div>
        ${spectator?'':!isResponseRig(t)?'':`
        <div class="tools"><select aria-label="${freeNames[t]} mechanism">${practiceTools(t).map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join("")}</select>
        <button class="use">${xl?"Space":i&&split?"/":"E"}　Use</button><button class="pit">Pit stop</button></div>
        <div class="gates" hidden></div>`}
        <div class="cam-bar"><button type="button" class="cam-focus">Focus</button><button type="button" class="cam-reset">Follow　${resetKey}</button></div>
        ${spectator?'<div class="guide">V　Follow crew　·　Drag orbit · Right/Shift pan · Scroll/pinch zoom</div>':!isResponseRig(t)?`<div class="guide">${i&&split?"Arrows":"WASD"}　Drive　·　Drag orbit · Right/Shift pan · Scroll/pinch zoom</div>`:`
        <div class="guide">${i&&split?"Arrows　Drive　 ·　 , .　Select":"WASD　Drive　 ·　 [ ]　Select"}　 ·　 Tap a part or select a tool · Drag orbit · Right/Shift pan</div>`}`;
      panels[i]=section;footer.append(section);
      if(!split)section.querySelector(".guide")!.append("  ·  H hide");
      if(xl)get("directorFree").textContent="V　"+rigName(1-follow);
      if(xl&&t!=="flatbed"&&isResponseRig(t))section.querySelector(".guide")!.textContent="WASD drive　·　Click a part or press Space　·　H hide";
      if(walk){
        const exit=document.createElement("button");exit.id="goWalk";exit.textContent="E　Exit cab";
        exit.onclick=()=>{if(!paused&&!jump?.active)walk.toggle()};
        section.querySelector(".cam-bar")!.prepend(exit);
        if(cleanup&&i===1){
          const use=document.createElement("button");use.id="bucket";
          use.textContent="Hold Space · Scoop";
          use.onpointerdown=e=>{if(!paused){use.setPointerCapture(e.pointerId);keys.add("Space")}};
          use.onlostpointercapture=()=>keys.delete("Space");
          section.querySelector(".cam-focus")!.replaceWith(use);
        }
        if(t==="flatbed")section.querySelector("strong")!.textContent="09　/　Flatbed";
      }
      showPit[i]=false;
      section.querySelector<HTMLButtonElement>(".cam-reset")!.onclick=()=>resetCamera(i);
      const focus=section.querySelector<HTMLButtonElement>(".cam-focus");
      if(focus)focus.onclick=()=>focusCamera(i);
      if(spectator||!isResponseRig(t))continue;
      const fold=document.createElement("button");fold.className="stow";fold.textContent="Stow all";fold.hidden=true;
      fold.onclick=()=>stowAll(i);section.querySelector(".cam-bar")!.prepend(fold);
      const select=section.querySelector("select")!;
      select.selectedIndex=selected[i];select.onchange=()=>{selected[i]=select.selectedIndex;select.blur()};
      section.querySelector<HTMLButtonElement>(".use")!.onclick=()=>queueTool(i,select.value);
      const pit=section.querySelector<HTMLButtonElement>(".pit")!,gates=section.querySelector<HTMLElement>(".gates")!;
      pit.onclick=()=>{showPit[i]=!showPit[i];gates.hidden=!showPit[i];pit.classList.toggle("on",showPit[i])};
      for(const k of practiceTools(t)){
        const b=document.createElement("button");b.textContent=labels[k];b.dataset.tool=k;
        b.onclick=()=>queueTool(i,k);gates.append(b);
      }
      gates.append(document.createElement("span"));
    }
  }
  function hud(){
    if(press)return;
    map?.draw(game.units[follow],game.units[1-follow]);
    for(const i of split?[0,1]:[follow]){
      const panel=panels[i],u=game.units[i],c=u.c;
      const speed=panel.querySelector(".readout")!,status=panel.querySelector(".prompt")!;
      const inner=isResponseRig(u.t)?Math.abs(cut(u.t,c.steer,c.steer>0)):Math.abs(c.steer);
      const side=inner<.05?"":c.steer>0?"L ":"R ";
      const readout=(c.v<0?"REV ":"")+Math.round(Math.abs(c.v)*.0036)+" km/h　·　"+side+inner.toFixed(1)+(isResponseRig(u.t)?"° inside":"° steer");
      if(speed.textContent!==readout)speed.textContent=readout;
      const active=Object.keys(u.targets)[0],msg=active?labels[active]+"　"+Math.round(100*u.q[active])+"%":
        u.until>game.match.tick?displayNotice(u.notice):locked(u)?stowPrompt(u):watch?"Living Yard　/　First aid":"Northwest pad　/　Tap part · Drag orbit · Right/Shift pan · Zoom";
      if(cleanup&&i===1){
        const button=get("bucket");
        button.textContent=cleanup.carry===null?"Hold Space · Scoop":"Space · Dump";
        button.classList.toggle("on",cleanup.ready);
      }
      const showGoal=cleanup&&i===1||u.until<=game.match.tick||salvage&&salvage.age<180||row?.falling||row?.hits&&u.notice.includes("Freight 0");
      const approach=atYard&&i===0&&c.pose.x>=180000&&c.pose.x<202000&&Math.abs(c.pose.y-58000)<6000;
      const hint=jump&&(atRamp||jump.nearby)&&i===0&&!active&&!locked(u)&&showGoal?jump.hint:xl&&!active&&!locked(u)&&showGoal?(approach?"Straight through the cones · Y resets the yard":salvage?.prompt(u,run)??row?.prompt(u)??xl.prompt(u,url.searchParams.get("start")==="chester")):msg;
      if(xl)(get("goWalk") as HTMLButtonElement).disabled=c.pose.y< -542000||c.v!==0||paused||!!jump?.active;
      if(status.textContent!==hint)status.textContent=hint;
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
      panel.querySelector(".gates span")!.textContent=xl?"Station 9   ·   "+(Math.max(...c.def.layers.map(l=>l.z[1]))/1000).toFixed(2)+" m high   ·   "+(w/1000).toFixed(2)+" m wide   ·   4.27 m square opening":(Math.max(...c.def.layers.map(l=>l.z[1]))/1000).toFixed(2)+" m high　·　"+(w/1000).toFixed(2)+" m wide　·　"+(u.t==="pumper"?"Gun Bay "+testGate(c.def,gunBay):"Low Bay "+testGate(c.def,low))+"　·　Needle "+testGate(c.def,needle);
    }
  }
  function pause(on:boolean,message="Paused"){
    if(on)yard?.cancel();
    paused=on;root.classList.toggle("paused",on);walkingKeys.clear();keys.clear();camInput.clearAll();get("heldFree").hidden=!on;get("heldFree").textContent=message;
    if(walk){get("walkUI").inert=on;get("heldFree").onclick=()=>pause(false)}get("pauseFree").textContent=on?"Resume":"Pause";
  }
  function switchView(){
    if(split||walk?.active||jump?.active)return;
    if(xl){keys.clear();camInput.clearAll()}
    cameras[follow].wide=false;
    if(cutaway)cutaway=false;else follow=1-follow;
    cameras[follow].wide=false;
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
  window.addEventListener("keydown",e=>{
    if(lab?.active||walk?.choosing)return;
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    if(lab&&e.code==="KeyL"&&!e.repeat&&labReady()){e.preventDefault();lab.open();return}
    e.stopImmediatePropagation();
    if(e.repeat||e.target instanceof HTMLSelectElement)return;
    if(e.code==="Escape"){root.classList.remove("clean");pause(!paused);return}
    if(e.code==="KeyH"&&!paused){root.classList.toggle("clean");return}
    if(jump?.active&&["KeyY","KeyE","KeyV","Space"].includes(e.code))return;
    if(yard&&!paused&&e.code==="KeyY"){yard.request();return}
    if(walk&&!paused&&e.code==="KeyE"){if(!walk.active&&game.units[follow].c.pose.y< -542000)return;root.classList.remove("clean");walk.toggle();return}
    if(map&&e.code==="KeyM"){map.toggle();draw(false);return}
    if(walk?.active){if(!paused)walk.key(e.key.toLowerCase());return}
    if(xl&&e.code==="Space")e.preventDefault();
    if(e.code==="KeyV"){switchView();return}
    if(e.code==="KeyR"){resetCamera(split?0:follow);return}
    if(split&&e.code==="Backslash"){resetCamera(1);return}
    if(watch||playback||paused)return;
    if(["KeyW","KeyS","KeyA","KeyD"].includes(e.code))cameras[split?0:follow].wide=false;
    if(split&&e.code.startsWith("Arrow"))cameras[1].wide=false;
    keys.add(e.code);
    for(const i of split?[0,1]:[follow]){
      const list=practiceTools(types[i]),p2=i&&split;
      if(!list.length)continue;
      if(e.code===(xl?"Space":p2?"Slash":"KeyE"))queueTool(i,list[selected[i]]);
      if(e.code===(p2?"Comma":"BracketLeft"))selected[i]=(selected[i]+list.length-1)%list.length;
      if(e.code===(p2?"Period":"BracketRight"))selected[i]=(selected[i]+1)%list.length;
    }
    if(e.code.startsWith("Arrow"))e.preventDefault();
  },true);
  window.addEventListener("keyup",e=>{keys.delete(e.code);walkingKeys.delete(e.key.toLowerCase())});
  window.addEventListener("blur",()=>{keys.clear();camInput.clearAll();if(!test&&!walk?.choosing)pause(true)});
  function reset(pace:typeof profile=profile){runPace=pace;legacyCandidate=undefined;stow[0]=[];stow[1]=[];game=practice(types,world,pace);inputs=[];hashes=[];queue[0]={};queue[1]={}}
  function controls(i:number):Command{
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
    const on=(k:string)=>Number(keys.has(k)),p2=split&&i;
    const cmd={...queue[i],throttle:on(p2?"ArrowUp":"KeyW")-on(p2?"ArrowDown":"KeyS"),steer:on(p2?"ArrowLeft":"KeyA")-on(p2?"ArrowRight":"KeyD")};queue[i]={};
    if(xl&&i===0&&u.t==="flatbed"&&u.c.pose.y< -505000&&(on("ShiftLeft")||on("ShiftRight")))cmd.throttle*=cmd.throttle<0?.4:.18;
    return cmd;
  }
  function step(bot=watch){
    if(lab?.active||walk?.choosing)return;
    if(fair)fairTick++;
    yard?.advance(game.units,walk?.active?walk.draw(false):undefined);
    if(cleanup)cleanup.use=follow===1&&!walk?.active&&keys.has("Space");
    if(walk?.active){row?.advance();salvage?.advance();yard?.scatter(game.units);walk.step();return}
    const tick=game.match.tick;
    if(playback&&tick>=playback.inputs.length){legacyCandidate=undefined;playback=undefined;pause(true,"Run complete");build();return}
    if(!playback&&bot&&tick===1200)reset();
    if(!xl&&game.match.tick>=72000){pause(true,"Run complete · save or return to the garage");return}
    const frame=playback?.inputs[tick]??(bot?botFrame(types,game.match.tick):[controls(0),controls(1)]);
    if(row){
      const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
      if(jump)jump.step(frame);else game.step(frame);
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
  const draw=(film=false,shot=-1)=>{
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
    freightDraw?.();drawShed?.(contacts?.last,game.match.tick);
    if(jump)view.scene.userData.eastRamp.draw(jump.active?jump.pose:null);
    if(jump)get("directorFree").toggleAttribute("disabled",jump.active);
    if((fair||yard)&&xl){
      const p=walk?.active?walk.draw(false):xl.pose(game.units[follow]);
      visit?.(p.x,p.y,labReady(),!!walk?.active);
      if(lab)lab.launch.hidden=lab.foot.hidden=!paused&&Math.hypot(p.x-73,p.y-35)>45;
      fair?.(fairTick,p.x,p.y);
      if(yard){
        yard.draw(p.x,p.y);
        get("rerack").hidden=paused||!!jump?.active||p.x<150||p.x>265||p.y<15||p.y>145;
        const note=get("yardNote");
        note.hidden=paused||!yard.notice;
        if(note.textContent!==yard.notice)note.textContent=yard.notice;
      }
    }
    if(walk?.active){const p=walk.draw();map?.draw(game.units[follow],game.units[1-follow],p);return}
    const cam=cameras[follow],t=row?.elapsed??0;
    const ferry=xl&&world.surface&&"shift" in world.surface?Number(world.surface.shift):0;
    if(ferry>0&&follow===0&&cam.mode==="follow"){
      const k=Math.min(1,ferry/16),s=k*k*(3-2*k);
      const pair:[FreeCameraState,FreeCameraState]=[...cameras];
      pair[0]={...cam,zoom:cam.zoom+(55-cam.zoom)*s,yaw:cam.yaw+(-1.1-cam.yaw)*s,pitch:cam.pitch+(.48-cam.pitch)*s};
      view.draw(game,follow,pair,film,shot);
    }else if(jump?.nearby&&follow===0&&cam.mode==="follow"&&game.units[0].c.pose.x<285000&&game.units[0].c.pose.x>190000){
      const e=game.units[0].c.pose.x/1000;
      const k=Math.min(1,(285-e)/32,(e-190)/22),s=k*k*(3-2*k);
      const pair:[FreeCameraState,FreeCameraState]=[...cameras];
      pair[0]={...cam,zoom:cam.zoom+(24-cam.zoom)*s,yaw:cam.yaw+(-1.24-cam.yaw)*s,pitch:cam.pitch+(.26-cam.pitch)*s,pan:[7*s,0,1.2*s]};
      view.draw(game,follow,pair,film,shot);
    }else if(salvage&&salvage.age<220&&cam.mode==="follow"&&follow===salvage.owner){
      const k=Math.min(1,salvage.age/32,(220-salvage.age)/55),s=k*k*(3-2*k);
      const pair:[FreeCameraState,FreeCameraState]=[...cameras];
      pair[follow]={...cam,zoom:cam.zoom+(22-cam.zoom)*s,yaw:cam.yaw+(.52-cam.yaw)*s,
        pitch:cam.pitch+(.39-cam.pitch)*s,pan:[6*s,-2*s,1.8*s]};
      view.draw(game,follow,pair,film,shot);
    }else if(row&&range&&t>0&&t<420&&cam.mode==="follow"&&follow===row.piles[0].owner&&row.prompt(game.units[follow])){
      // A temporary wide shot. Manual orbit always wins, and the driver's
      // chosen follow settings are never overwritten.
      const k=Math.min(1,t/62,(420-t)/70),s=k*k*(3-2*k);
      const shotCam={...cam,zoom:cam.zoom+(40-cam.zoom)*s,yaw:cam.yaw+(-1.06-cam.yaw)*s,
        pitch:cam.pitch+(.54-cam.pitch)*s,pan:[19*s,0,2.5*s] as [number,number,number]};
      const pair:[FreeCameraState,FreeCameraState]=[...cameras];pair[follow]=shotCam;
      view.draw(game,follow,pair,film,shot);
    }else view.draw(game,follow,cameras,film,shot);
    hud();
  };
  const filmOK=types[0]==="ambulance"&&types[1]==="pumper";
  try{
    build();draw(cutaway&&filmOK);await view.ready();draw(cutaway&&filmOK);canvas.focus();if(walk&&!test&&!url.searchParams.has("start"))walk.open();if(atAccess){lab?.open();draw()}
  }catch(err){
    root.remove();
    throw err;
  }
  let previous=0,debt=0;
  function loop(now:number){
    if(!paused){debt+=Math.min(6,(now-(previous||now))*.06);while(debt>=1&&!paused){step();debt--}draw(cutaway&&filmOK)}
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
        tick:game.match.tick,paused:paused||!!lab?.active,follow,split,watch,cutaway,fairTick,jump:jump?.pose,wrecked:jump?.wrecked,impact:contacts?.last,yard:yard?.snapshot(),cleanup:cleanup&&{carry:cleanup.carry,delivered:cleanup.delivered,ready:cleanup.ready,progress:cleanup.progress},salvage:salvage&&{down:salvage.down,tick:salvage.sim.tick,bays:salvage.bays},freight:row&&{hits:row.hits,falling:row.falling,elapsed:row.elapsed},station:xl&&{parked:!!xl.parked(game.units[follow]),pose:xl.pose(game.units[follow]),walk:walk?.active?walk.draw(false):null},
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
