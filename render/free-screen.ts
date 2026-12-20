import {practice,site,botFrame,type Frame,type Command,locked,testGate,low,needle,gunBay,practiceTools} from "../machines/free";
import {isFreeRig,isResponseRig,freeNames,type FreeRig} from "../machines/free-fleet";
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
  get("load").textContent="Opening the Northwest pad…";
  const world=site(),view=await responseView(canvas,world,types,split,press);
  const defaultZoom=split?13:9.1;
  const cameras:[FreeCameraState,FreeCameraState]=[
    createFreeCameraState({zoom:defaultZoom,wide:!split&&!watch}),
    createFreeCameraState({zoom:defaultZoom,wide:!split&&!watch}),
  ];
  let game=practice(types,world),follow=0,paused=false,cutaway=watch;
  let inputs:Frame[]=[],hashes:string[]=[],playback:{inputs:Frame[],hashes:string[]}|undefined;
  const selected=[0,0],keys=new Set<string>(),queue:Command[]=[{},{}];
  const camInput=new FreeCameraInput(vp=>cameras[split?vp:follow]);
  const root=document.createElement("div");root.id="free";document.body.append(root);
  root.innerHTML=`<style>
  #free{position:fixed;inset:0;pointer-events:none;background:linear-gradient(#0b172435,transparent 15%,transparent 75%,#08121a65);font-size:13px}
  #free nav,#free footer{position:absolute;display:flex;gap:6px;align-items:center}
  #free nav{right:18px;top:18px;pointer-events:auto;flex-wrap:wrap;justify-content:flex-end;max-width:67%}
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
  </style>
  <nav><button id="directorFree">${watch?"Follow":"Swap cab"}　V</button><button id="saveFree">Save run</button><button id="openFree">Open run</button><input hidden type="file" accept=".json" id="replayFree"><button id="pauseFree">Pause</button><button id="exitFree">Garage ↗</button></nav>
  ${split?'<div class="divider"></div>':""}<div id="heldFree" class="paused" hidden>Paused</div><footer></footer>`;
  get("lobby").hidden=true;get("hud").hidden=true;root.hidden=press;
  const footer=root.querySelector("footer")!,panels:HTMLElement[]=[];
  let showPit=[false,false],lastGates=["",""];
  function bounds():CameraViewportBounds{
    const rect=canvas.getBoundingClientRect();
    return {left:rect.left,top:rect.top,width:rect.width||innerWidth,height:rect.height||innerHeight,split};
  }
  function queueTool(i:number,id:string|undefined){
    if(id&&!watch&&!playback&&!paused){
      cameras[i].wide=false;
      queue[i]={use:[id]};
      const idx=practiceTools(types[i]).indexOf(id);
      if(idx>=0)selected[i]=idx;
    }
  }
  function resetCamera(i:number){
    resetFreeCamera(cameras[i],{zoom:defaultZoom});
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
      section.innerHTML=`<div class="speedrow"><strong>${freeNames[t]}</strong><b class="readout mono"></b></div>
        <div class="prompt" aria-live="polite"></div>
        ${spectator?'':!isResponseRig(t)?'':`
        <div class="tools"><select aria-label="${freeNames[t]} mechanism">${practiceTools(t).map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join("")}</select>
        <button class="use">${i&&split?"/":"E"}　Use</button><button class="pit">Pit stop</button></div>
        <div class="gates" hidden></div>`}
        <div class="cam-bar"><button type="button" class="cam-focus">Focus</button><button type="button" class="cam-reset">Follow　${resetKey}</button></div>
        ${spectator?'<div class="guide">V　Follow crew　·　Drag orbit · Right/Shift pan · Scroll/pinch zoom</div>':!isResponseRig(t)?`<div class="guide">${i&&split?"Arrows":"WASD"}　Drive　·　Drag orbit · Right/Shift pan · Scroll/pinch zoom</div>`:`
        <div class="guide">${i&&split?"Arrows　Drive　 ·　 , .　Select":"WASD　Drive　 ·　 [ ]　Select"}　 ·　 Tap a part or select a tool · Drag orbit · Right/Shift pan</div>`}`;
      panels[i]=section;footer.append(section);
      showPit[i]=false;
      section.querySelector<HTMLButtonElement>(".cam-reset")!.onclick=()=>resetCamera(i);
      section.querySelector<HTMLButtonElement>(".cam-focus")!.onclick=()=>focusCamera(i);
      if(spectator||!isResponseRig(t))continue;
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
    for(const i of split?[0,1]:[follow]){
      const panel=panels[i],u=game.units[i],c=u.c;
      const speed=panel.querySelector(".readout")!,status=panel.querySelector(".prompt")!;
      const inner=isResponseRig(u.t)?Math.abs(cut(u.t,c.steer,c.steer>0)):Math.abs(c.steer);
      const readout=Math.round(Math.abs(c.v)*.0036)+" km/h　·　"+inner.toFixed(1)+(isResponseRig(u.t)?"° inside":"° steer");
      if(speed.textContent!==readout)speed.textContent=readout;
      const active=Object.keys(u.targets)[0],msg=active?labels[active]+"　"+Math.round(100*u.q[active])+"%":
        u.until>game.match.tick?u.notice:locked(u)?"Parked　/　Stow before driving":watch?"Living Yard　/　First aid":"Northwest pad　/　Tap part · Drag orbit · Right/Shift pan · Zoom";
      if(status.textContent!==msg)status.textContent=msg;
      panel.querySelector<HTMLButtonElement>(".cam-reset")?.classList.toggle("on",cameras[i].mode==="manual");
      panel.querySelector<HTMLButtonElement>(".cam-focus")?.classList.toggle("on",cameras[i].focus!==null);
      const select=panel.querySelector("select");if(!select)continue;
      select.selectedIndex=selected[i];
      if(!showPit[i])continue;
      const key=JSON.stringify(u.q);if(lastGates[i]===key)continue;
      lastGates[i]=key;
      panel.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach(b=>b.classList.toggle("on",!!u.q[b.dataset.tool!]));
      const w=Math.max(...c.def.layers.map(l=>l.y[1]))-Math.min(...c.def.layers.map(l=>l.y[0]));
      panel.querySelector(".gates span")!.textContent=(Math.max(...c.def.layers.map(l=>l.z[1]))/1000).toFixed(2)+" m high　·　"+(w/1000).toFixed(2)+" m wide　·　"+(u.t==="pumper"?"Gun Bay "+testGate(c.def,gunBay):"Low Bay "+testGate(c.def,low))+"　·　Needle "+testGate(c.def,needle);
    }
  }
  function pause(on:boolean,message="Paused"){
    paused=on;keys.clear();camInput.clearAll();get("heldFree").hidden=!on;get("heldFree").textContent=message;get("pauseFree").textContent=on?"Resume":"Pause";
  }
  function switchView(){
    if(split)return;
    cameras[follow].wide=false;
    if(cutaway)cutaway=false;else follow=1-follow;
    cameras[follow].wide=false;
    get("directorFree").textContent=watch?"Next crew　V":"Swap cab　V";build();
    if(paused)draw(false);
  }
  get("directorFree").hidden=split;get("directorFree").onclick=switchView;
  get("exitFree").onclick=()=>{url.searchParams.delete("mode");url.searchParams.delete("bench");location.href=url.href};
  get("pauseFree").onclick=()=>pause(!paused);
  get("saveFree").onclick=()=>{
    const link=document.createElement("a");link.download="Free-drive.json";
    link.href=URL.createObjectURL(new Blob([JSON.stringify({format:"free-drive/1",types,inputs,hashes})],{type:"application/json"}));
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
      reset();playback=data;pause(false);build();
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
    if(id&&practiceTools(types[unit]).includes(id))selected[unit]=practiceTools(types[unit]).indexOf(id);
    canvas.style.cursor=id&&!watch&&!playback&&!paused?"pointer":"grab";
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    const act=camInput.wheel(e,bounds());
    if(act.type==="camera"){cutaway=false;if(paused)draw(false)}
  };
  window.addEventListener("keydown",e=>{
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    e.stopImmediatePropagation();
    if(e.repeat||e.target instanceof HTMLSelectElement)return;
    if(e.code==="Escape"){pause(!paused);return}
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
      if(e.code===(p2?"Slash":"KeyE"))queueTool(i,list[selected[i]]);
      if(e.code===(p2?"Comma":"BracketLeft"))selected[i]=(selected[i]+list.length-1)%list.length;
      if(e.code===(p2?"Period":"BracketRight"))selected[i]=(selected[i]+1)%list.length;
    }
    if(e.code.startsWith("Arrow"))e.preventDefault();
  },true);
  window.addEventListener("keyup",e=>keys.delete(e.code));
  window.addEventListener("blur",()=>{keys.clear();camInput.clearAll();if(!test)pause(true)});
  function reset(){game=practice(types,world);inputs=[];hashes=[];queue[0]={};queue[1]={}}
  function controls(i:number):Command{
    if(!split&&i!==follow)return {};
    const on=(k:string)=>Number(keys.has(k)),p2=split&&i;
    const cmd={...queue[i],throttle:on(p2?"ArrowUp":"KeyW")-on(p2?"ArrowDown":"KeyS"),steer:on(p2?"ArrowLeft":"KeyA")-on(p2?"ArrowRight":"KeyD")};queue[i]={};return cmd;
  }
  function step(bot=watch){
    const tick=game.match.tick;
    if(playback&&tick>=playback.inputs.length){playback=undefined;pause(true,"Run complete");build();return}
    if(!playback&&bot&&tick===1200)reset();
    if(game.match.tick>=72000){pause(true,"Run complete · save or return to the garage");return}
    const frame=playback?.inputs[tick]??(bot?botFrame(types,game.match.tick):[controls(0),controls(1)]);
    game.step(frame);inputs.push(frame);
    if(!(game.match.tick%30)){
      const hash=game.hash();hashes.push(hash);
      if(playback&&playback.hashes[hashes.length-1]!==hash){playback=undefined;pause(true,"Replay mismatch at tick "+game.match.tick);build()}
    }
  }
  const draw=(film=false,shot=-1)=>{
    if(film&&!press){
      const crew=game.match.tick>=404&&game.match.tick<828?1:0;
      if(crew!==follow){follow=crew;build()}
    }
    view.draw(game,follow,cameras,film,shot);hud();
  };
  const filmOK=types[0]==="ambulance"&&types[1]==="pumper";
  try{
    build();draw(cutaway&&filmOK);await view.ready();draw(cutaway&&filmOK);canvas.focus();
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
    at(t:number,shot=-1){if(t<game.match.tick)reset();while(game.match.tick<t)step(true);draw(press&&filmOK,shot);return {tick:game.match.tick,hashes,draws:view.renderer.info.render.calls}},
    frame(){return canvas.toDataURL("image/jpeg",.955).split(",")[1]},
    state(){
      return {
        tick:game.match.tick,paused,follow,split,watch,cutaway,
        cameras:cameras.map(c=>({...c,pan:[...c.pan]})),
        units:game.units.map(u=>({t:u.t,pose:{...u.c.pose},v:u.c.v,steer:u.c.steer,q:{...u.q},targets:{...u.targets},notice:u.notice,locked:locked(u)})),
      };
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
