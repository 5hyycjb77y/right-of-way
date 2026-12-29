// SPDX-License-Identifier: Apache-2.0
import * as T from "three";
import {makeSkid} from "./rig.js";
import {makeBank} from "./bank";
import {bank,fit,move,nearSkid,newSkid,obstacle,point,soil,still,sweep,traction,trucks,valid} from "./motion";
import {barrier,occupied,touches} from "../job-bank";
import type {Site,Unit} from "../../machines/free";
import type {TerrainHeight} from "../support";
import type {walkMode} from "../walk";

type Host={root:HTMLElement;scene:T.Scene;units:()=>readonly Unit[];obstacles:Site["obstacles"];
 walk:Awaited<ReturnType<typeof walkMode>>;surfaceAt:TerrainHeight;release:()=>void;available:()=>boolean;
 write:()=>void;close:()=>void};
const pile={x:bank.x+bank.w/2,y:bank.y,w:bank.w,d:2*bank.half,h:1.14};
const routes:Record<string,string>={KeyW:"w",KeyS:"s",KeyA:"a",KeyD:"d",ArrowUp:"w",ArrowDown:"s",ArrowLeft:"a",ArrowRight:"d",Space:"curl",KeyF:"tip",KeyI:"lift",KeyK:"lower"};
export function skidYard({root,scene,units,obstacles,walk,surfaceAt,release,available,write,close}:Host){
 const p=newSkid(),rig=makeSkid(),earth=makeBank();
 const solid=obstacle(p),mound=barrier("Skid stockpile",pile);
 const fixed=()=>obstacles.filter(o=>o!==solid&&o!==mound).concat(trucks(units()));
 earth.position.set(bank.x,surfaceAt(bank.x,bank.y)??0,-bank.y);
 rig.root.visible=earth.visible=false;scene.add(rig.root,earth);
 let placed=false,active=false,paused=false,touched=false,checks=0,notice=0,age=0,aim=0;
 let stuck=false,locked=false,slip=0,quiet=false;
 const panel=document.createElement("div");panel.id="skidPanel";panel.hidden=true;
 const button=(id:string,name:string,code?:string)=>'<button type="button" '+(code?'data-skid="'+code+'"':'id="'+id+'"')+'>'+name+'</button>';
 panel.innerHTML=`<style>
 #free.skidCab>:not(#skidPanel){display:none!important}
 #free #skidPanel{position:absolute;inset:0;z-index:49;pointer-events:none;color:#fff;font:550 14px/1.2 -apple-system,system-ui,sans-serif;--skX:max(14px,env(safe-area-inset-right),env(safe-area-inset-left));--skB:max(14px,env(safe-area-inset-bottom))}
 #free #skidPanel [hidden],#free #skidPanel[hidden],#free #skidPanel.still .skPads,#free #skidPanel.quiet>*{display:none!important}
 #free #skidPanel :is(button,output,.skPads){pointer-events:auto;box-sizing:border-box;border-radius:25px;background:#102627db;border:1px solid #d9f9e640;color:#f8faf6;box-shadow:0 4px 14px #05201727;font:inherit;letter-spacing:-.02em;-webkit-tap-highlight-color:transparent}
 #free #skidPanel button{padding:0 16px;min-width:46px;min-height:46px;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
 #free #skidPanel :is(button:active,button.down){background:#ffd184;color:#182522}
 #free #skidPanel :is(#skidBoard,#skidExit,#skidPause,output,.skPads){position:absolute}
 #free #skidBoard{right:calc(var(--skX) + 60px);bottom:calc(var(--skB) + var(--pad,0px));color:#c5f8e4}
 #free #skidPanel #skidExit{left:var(--skX);top:max(13px,env(safe-area-inset-top))}
 #free #skidPanel #skidPause{right:var(--skX);top:max(13px,env(safe-area-inset-top))}
 #free #skidPanel output{left:50%;bottom:var(--skB);transform:translateX(-50%);max-width:90vw;padding:10px 15px;pointer-events:none;white-space:nowrap;transition:opacity .32s}
 #free #skidPanel .skPads{bottom:var(--skB);display:grid;grid-template-columns:repeat(2,53px);padding:4px;gap:2px}
 #free #skidPanel .skPads button{font-size:14px;min-height:49px;border:0;box-shadow:none;border-radius:21px;padding:0;background:#edf9ef0d}
 #free #skidPanel .skPads button.down{background:#aff7d5;color:#102a22}
 #free #skidPanel #skSteer{left:var(--skX)}
 #free #skidPanel #skTool{right:var(--skX)}
 #free #skidPanel #skSteer button{font-size:23px}
 #free #skidPanel [data-skid=curl]{color:#ffd995}
 #free.touchXL #skidPanel output{bottom:calc(var(--skB) + 116px);font-size:13px}
 #free:not(.touchXL) #skidPanel .skPads{display:none}
 #free:not(.skidCab) #skidPanel>:not(#skidBoard,style){display:none}
 #free:is(.paused,.clean,[data-tray],.servicing,.northWork,.plantSurvey,.ternOpen) #skidPanel{display:none!important}
 #free:has(#skidPanel:not([hidden])) #glassSeat{display:none!important}
 @media (prefers-reduced-motion:reduce){#free #skidPanel output{transition:none}}
 </style>`+button("skidBoard","Board Skid 01")+button("skidExit","Step out")+button("skidPause","Pause")+
 '<output role="status"></output><div class="skPads" id="skSteer">'+button("","←","a")+button("","→","d")+button("","↑","w")+button("","↓","s")+
 '</div><div class="skPads" id="skTool">'+button("","Lift","lift")+button("","Lower","lower")+button("","Tip","tip")+button("","Curl","curl")+'</div>';
 const directions:Record<string,string>={a:"Turn left",d:"Turn right",w:"Drive forward",s:"Reverse"};
 for(const el of panel.querySelectorAll<HTMLButtonElement>("#skSteer button"))el.setAttribute("aria-label",directions[el.dataset.skid!]);
 root.append(panel);
 const get=(id:string)=>panel.querySelector<HTMLButtonElement>("#"+id)!;
 const output=panel.querySelector("output")!,touch=()=>root.classList.contains("touchXL");
 const select=document.createElement("button");select.type="button";select.id="rideSkid";
 select.innerHTML="<b>＋</b><strong>Skid 01</strong><span>Loader</span><i>Station 9 · gravel stockpile</i>";
 root.querySelector("#ridesBox>div")?.prepend(select);
 const pressed=new Set<string>(),pointers=new Map<number,string>();
 const held=(key:string)=>Number(pressed.has(key)||[...pointers.values()].includes(key));
 function clear(){pressed.clear();pointers.clear();panel.querySelectorAll(".down").forEach(b=>b.classList.remove("down"))}
 root.addEventListener("xlRelease",clear);
 function say(s:string,t=135){output.textContent=s;notice=age+t;output.style.opacity="1"}
 function park(){
  if(placed)return;
  const person=walk.active?walk.person():null;
  if(occupied(units(),pile)||!sweep(p,0,0,fixed())||
    person&&!active&&(nearSkid(p,person.x,person.y)||touches(pile,person.x,person.y)))return;
  Object.assign(solid,obstacle(p));obstacles.push(solid,mound);
  placed=true;rig.root.visible=earth.visible=true;
 }
 function boardable(){
  if(!placed||active||!walk.active||!available()||root.dataset.tray||root.classList.contains("clean"))return false;
  const a=walk.draw(false),c=point(p,.48,0);
  return a.climb==="ground"&&!a.lift&&!a.seated&&Math.hypot(c.x-a.x,c.y-a.y)<2.85;
 }
 function stand(){
  for(const side of [1,-1])for(const f of [.48,-.24,1.14]){
   const {x,y}=point(p,f,side*1.83),z=surfaceAt(x,y);
   if(z===null||touches(pile,x,y))continue;
   const a=p.h-side*Math.PI/2;
   if(walk.load({...walk.save(),chair:undefined,foot:[x,y,z,a,a]}))return true;
  }
  return false;
 }
 function take(seated:boolean){
  active=seated;paused=quiet=false;clear();release();root.classList.toggle("skidCab",active);
  panel.classList.remove("still","quiet");get("skidPause").textContent="Pause";
  panel.hidden=!active;get("skidBoard").hidden=active;
  get("skidExit").disabled=false;
  if(active)say(stuck?hint():touch()?"Skid 01":"WASD drive · Space curl · F tip · I/K lift · E exit",220);
 }
 function board(remote=false){
  if(!placed||active||!available()||!remote&&!boardable())return;
  if(remote){
   if(walk.active&&(walk.draw(false).climb!=="ground"||walk.draw(false).lift||walk.draw(false).seated))return;
   if(!stand()){select.querySelector("i")!.textContent="Cab access blocked";return}
  }
  close();take(true);touched=true;write();draw();
 }
 function exit(){
  if(!active||paused)return;
  if(Math.abs(p.v)>.01){say("Stop to step out");return}
  if(!stand()){say("No clear exit");return}
  take(false);write();draw();
 }
 function pause(force?:boolean){
  if(!active)return;
  paused=force??!paused;quiet=false;clear();panel.classList.remove("quiet");panel.classList.toggle("still",paused);
  get("skidPause").textContent=paused?"Resume":"Pause";
  get("skidExit").disabled=paused;
  if(paused){p.v=0;write();say("Skid 01 · Paused")}else if(stuck)say(hint());else notice=0;
 }
 select.onclick=()=>board(true);get("skidBoard").onclick=()=>board();get("skidExit").onclick=exit;
 get("skidPause").onclick=()=>pause();
 function key(e:KeyboardEvent){
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(!active&&!(e.code==="KeyE"&&boardable()))return;
  if(e.code==="Tab")return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.type==="keyup"){pressed.delete(routes[e.code]);return}
  if(e.repeat)return;
  if(e.code==="KeyE"){if(active)exit();else board();return}
  if(e.code==="KeyP"||e.code==="Escape"){pause();return}
  if(paused)return;
  if(e.code==="KeyH"){quiet=!quiet;panel.classList.toggle("quiet",quiet)}
  if(routes[e.code])pressed.add(routes[e.code]);
 }
 window.addEventListener("keydown",key,true);window.addEventListener("keyup",key,true);
 for(const el of panel.querySelectorAll<HTMLButtonElement>("[data-skid]")){
  el.onpointerdown=e=>{if(paused||!active)return;e.preventDefault();el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,el.dataset.skid!);el.classList.add("down")};
  el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{pointers.delete(e.pointerId);el.classList.remove("down")};
 }
 const lens=scene.userData.serviceLens;
 scene.userData.serviceLens=(camera:T.PerspectiveCamera)=>{
  if(!active)return lens?.(camera);
  const {z}=fit(p,surfaceAt),narrow=camera.aspect<.87;
  const yaw=p.h-.78-aim*.37,d=narrow?7.1:6.05,f=point(p,1.15,0);
  camera.fov=narrow?67:49;camera.near=.09;
  camera.position.set(f.x-d*Math.cos(yaw),z+(narrow?4.2:3.25),-f.y+d*Math.sin(yaw));
  camera.lookAt(f.x,z+.83+.7*p.lift,-f.y);return true;
 };
 const hint=()=>touch()?"Curl + reverse":"Space + S · Curl and reverse";
 function step(){
  if(!active||paused)return;
  age++;
  const drive=held("w")-held("s"),turn=held("a")-held("d");
  const r=move(p,{drive,turn,curl:held("curl")-held("tip"),lift:held("lift")-held("lower")},surfaceAt,fixed());
  if(r.checked)checks++;
  if(!stuck&&r.stuck)say(hint());
  if(stuck&&!r.stuck)say("Free",54);
  if(!locked&&r.blocked)say("No clearance",65);
  locked=r.blocked;stuck=r.stuck;
  if(stuck)slip+=drive*.012;
  aim+=(Number(stuck||r.gap<.15)-aim)*.09;
  Object.assign(solid,obstacle(p));
 }
 function draw(){
  if(!placed){park();select.disabled=!placed;if(!placed)return}
  select.disabled=false;
  if(!active)panel.hidden=!boardable();
  output.style.opacity=age<notice?"1":"0";
  const b=fit(p,surfaceAt);
  rig.root.position.set(p.x,b.z,-p.y);rig.root.rotation.set(-b.roll,p.h,b.pitch,"YZX");
  rig.draw({...p,left:p.left+slip,right:p.right+slip,occupied:active});
  const label=select.querySelector("i")!,name=touched?"Parked · E "+Math.round(p.x)+"  N "+Math.round(p.y):"Station 9 · gravel stockpile";
  if(label.textContent!==name)label.textContent=name;
 }
 function resume(saved:unknown){
  const a=saved as {version?:number;pose?:unknown;active?:boolean}|null;
  if(a?.version===1&&valid(a.pose)&&typeof a.active==="boolean"&&still(a.pose,surfaceAt)&&sweep(a.pose,0,0,fixed())){
   // Reopen with the parking brake set. A prior tab may have closed under throttle.
   Object.assign(p,a.pose,{v:0});touched=true;stuck=soil(p,surfaceAt).resistance>=traction;
   if(a.active&&walk.active){aim=Number(stuck);take(true)}
  }
  park();if(!placed&&active)take(false);
  draw();
 }
 return {step,draw,pause,get active(){return active},get paused(){return paused},
  blocks:(x:number,y:number)=>placed&&(nearSkid(p,x,y)||touches(pile,x,y)),
  read:()=>({placed,active,paused,...p,stuck,gap:soil(p,surfaceAt).gap,checks}),
  resume,save:()=>touched?{version:1,active,pose:{...p}}:undefined,
  mark:()=>touched?[active,p.x,p.y,p.h,p.v,p.curl,p.lift,p.load].join():""};
}
