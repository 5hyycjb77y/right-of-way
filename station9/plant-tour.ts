import * as T from "three";
import {plantView} from "./plant-view";
import {siteName,structures,stops,route} from "./plant";
import type {walkMode} from "./walk";

type Walk=Awaited<ReturnType<typeof walkMode>>;
export function plantTour(scene:T.Scene,root:HTMLElement,walk:Walk,visiting:boolean,pumps?:()=>void){
 const model=plantView(scene);
 const panel=document.createElement("div");panel.id="plantReview";
 const launch=document.createElement("button");launch.id="viewPlant";launch.textContent="Plant view";launch.hidden=true;
 const views=["Plant","North Road","Sea route"];
 const points=[...stops.map((s,i)=>({x:-48,n:s.n,h:structures[i].h+1.15,label:"0"+(i+1)})),
  {x:-68,n:39.2,h:8.5,label:"Digesters"},{x:-68,n:27.5,h:5.6,label:"Odour"}];
 panel.innerHTML=`<style>
 #free.plantSurvey > :not(#plantReview){display:none!important}
 #free #plantReview{position:fixed;inset:0;pointer-events:none;z-index:48;color:#effaf6;text-align:left;font:15px/1.35 system-ui}
 #free #plantReview *{box-sizing:border-box}
 #free #plantReview[hidden],#free #viewPlant[hidden],#free #plantReview [hidden],#free:not(.walking) #viewPlant,#free.northWork #viewPlant{display:none!important}
 #free #viewPlant{position:absolute;top:118px;left:18px;z-index:9;background:#10383d;color:#fbf8e9;border:1px solid #94dfca;pointer-events:auto;border-radius:9px;font-size:14px;padding:10px 15px}
 #plantReview .prbar,#plantReview .prfoot{display:flex;align-items:center;gap:6px;position:absolute;background:#09262bea;pointer-events:auto;box-shadow:0 5px 20px #0a242534;padding:9px;border-radius:13px;border:1px solid #a8e3cb50}
 #plantReview .prbar{left:16px;top:15px;right:16px}
 #plantReview .prname{margin:0 auto 0 9px;line-height:1.15}
 #plantReview .prname b{display:block;font-size:21px;letter-spacing:-.5px}
 #plantReview small{color:#a1e5d6;font-size:11px;text-transform:uppercase;font-weight:700;letter-spacing:1.2px}
 #free #plantReview button{font:600 14px system-ui;border:1px solid transparent;border-radius:8px;color:#f5faed;background:#28494c;cursor:pointer;min-height:42px;position:static;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 13px;margin:0;pointer-events:auto;transform:none}
 #free #plantReview button:hover,#free #viewPlant:hover{border-color:#abffda}
 #free #plantReview button:focus-visible{outline:3px solid white;outline-offset:3px}
 #free #plantReview button[aria-pressed=true]{background:#a1ebd6;color:#143336}
 #free #plantReview #prwalk{background:#ffd181;color:#1a3337}
 #plantReview .prfoot{bottom:16px;left:50%;transform:translateX(-50%);width:max-content;max-width:96%;flex-direction:column;align-items:stretch}
 #plantReview .prsteps{display:flex;gap:5px}
 #free #plantReview .prsteps button{flex:1;white-space:nowrap}
 #plantReview .prcopy{padding:4px 6px;max-width:680px;font-size:14px;color:#deefee}
 #plantReview .prcopy b{color:#ffd181}
 #free #plantReview .prpin{position:absolute;min-width:33px;min-height:33px;transform:translate(-50%,-100%);background:#11343bed;color:#fffcdd;border:1px solid #fffccebf;border-radius:20px;font-size:13px;font-weight:750;padding:5px 8px;box-shadow:0 3px 10px #13272a59}
 #free #plantReview .prpin:after{content:"";position:absolute;bottom:-7px;border-top:7px solid #143d40;border-left:5px solid transparent;border-right:5px solid transparent}
 #free #plantReview .prpin[aria-pressed=true]{background:#ffcf71;color:#132d32}
 @media(max-width:730px){
 #plantReview .prbar{left:6px;right:6px;top:6px;padding:7px;gap:4px;flex-wrap:wrap}
 #plantReview .prname{flex-basis:100%;display:flex;align-items:center;justify-content:space-between;gap:5px;margin:0 4px 5px}
 #plantReview .prname b{font-size:18px}
 #plantReview small{letter-spacing:.5px;font-size:9px}
 #free #plantReview button{font-size:12px;padding:6px;min-height:37px;flex:auto}
 #free #plantReview .prsteps button{white-space:normal;flex-direction:column;font-size:11px;gap:1px;padding:5px 2px;line-height:1.2}
 #plantReview .prsteps{gap:3px}#plantReview .prcopy{font-size:12px}#plantReview .prfoot{padding:6px;bottom:7px}
 #free #plantReview .prpin{font-size:11px;min-height:26px;min-width:26px;padding:4px 6px}
 }
 @media(max-height:540px){#plantReview .prbar{top:4px;padding:4px}#plantReview .prname small{display:none}#plantReview .prcopy{font-size:11px;padding:0 4px}#plantReview .prfoot{bottom:4px;padding:4px}#plantReview .prname{flex-basis:auto}#free #plantReview .prsteps button{min-height:26px}}
 </style>
 <div class="prbar"><div class="prname"><b>${siteName}</b><small>Wastewater &nbsp; / &nbsp; Fictional layout</small></div>
 ${views.map((v,i)=>`<button data-view="${i}">${v}</button>`).join("")}<button id="prwalk">Walk site</button></div>
 <div class="prpins"></div>
 <div class="prfoot"><div class="prsteps">${stops.map((s,i)=>`<button data-step="${i}"><span>0${i+1}</span> ${s.label}</button>`).join("")}</div>
 <div class="prcopy" role="status"></div></div>`;
 root.append(panel,launch);
 if(pumps){
  const b=document.createElement("button");b.textContent="Pump call";b.id="prPumps";b.onclick=pumps;
  panel.querySelector("#prwalk")!.before(b);
 }
 const menu=Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-view]")),steps=Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-step]"));
 const pins=points.map((p,i)=>{
  const b=document.createElement("button");b.className="prpin";b.textContent=p.label;
  b.setAttribute("aria-label",stops[i]?.title??p.label);b.onclick=()=>select(0,i);panel.querySelector(".prpins")!.append(b);return b;
 });
 const home=panel.querySelector<HTMLButtonElement>("#prwalk")!,caption=panel.querySelector<HTMLElement>(".prcopy")!;
 let active=false,tab=0,focus=-1,lastLayout="";
 const [outX,outN]=route[route.length-1];
 const local=[
  ["Digesters","Sludge from settling is stabilised in the two enclosed tanks."],
  ["Odour control","The air treatment building sits beside the digesters and screen house."]];
 function select(view:number,k=-1){
  tab=view;focus=k;
  const st=stops[k],info=st?[st.title,st.info]:k>=5?local[k-5]:
   [["Follow the water","Select a numbered stage for a closer look or enter the yard at the striped crossing."],
    ["North Road","The plant entrance is east of the creek. The gate stays accessible from Station 9 during bridge work."],
    ["Separate outfall","The buried main turns south along the east walk, crosses below North Road and ends offshore at the yellow marker."]][view];
  caption.innerHTML=`<b>${info[0]}</b> &nbsp; ${info[1]}`;
  menu.forEach((b,i)=>b.setAttribute("aria-pressed",String(tab===i&&focus<0)));
  steps.forEach((b,i)=>b.setAttribute("aria-pressed",String(focus===i)));
  pins.forEach((b,i)=>b.setAttribute("aria-pressed",String(focus===i)));
 }
 function toggle(on:boolean){
  active=on;panel.hidden=!on;root.classList.toggle("plantSurvey",on);launch.hidden=on;
  if(on)select(0);
 }
 menu.forEach((b,i)=>b.onclick=()=>select(i));
 steps.forEach((b,i)=>b.onclick=()=>select(0,i));
 launch.onclick=()=>toggle(true);home.onclick=()=>toggle(false);
 const key=(e:KeyboardEvent)=>{
  if(root.classList.contains("ternOpen")||!active||e.metaKey||e.ctrlKey||e.altKey||e.code==="Tab")return;
  if(e.code==="Enter"||e.code==="Space"){e.stopImmediatePropagation();return}
  e.stopImmediatePropagation();e.preventDefault();
  if(e.code==="Escape")toggle(false);
  if(/^Digit[1-5]$/.test(e.code))select(0,+e.code.slice(-1)-1);
  if(e.code==="ArrowRight")select(0,(focus+1)%5);
  if(e.code==="ArrowLeft")select(0,focus<=0?4:(focus-1)%5);
 };
 window.addEventListener("keydown",key,true);
 for(const event of ["click","pointerdown","pointerup"])panel.addEventListener(event,e=>e.stopPropagation());
 const tmp=new T.Vector3();
 const lens=(camera:T.PerspectiveCamera)=>{
  if(!active){
   const p=walk.person();
   launch.hidden=!!scene.userData.northLens||Math.hypot(p.x+55,p.y-52)>65;
   return;
  }
  const portrait=camera.aspect<.95;
  const fit=Math.max(1,(portrait?.65:1.48)/camera.aspect);
  function look(x:number,n:number,h:number,dx:number,dn:number,dz:number){
   camera.position.set(x+fit*dx,h+fit*dz,-n-fit*dn);camera.lookAt(x,h,-n);
  }
  camera.fov=42;camera.near=.35;
  if(tab===1)portrait?look(-80,40,0,0,-137,182):look(-83,29,0,-82,-98,102);
  else if(tab===2)look(outX,outN+7,-6,portrait?8:14,-39,19);
  else if(focus>=0){
   const b=structures[focus<5?focus:focus===5?6:5],scale=portrait?1.25:1;
   look(b.x,b.n+(focus===5?3:0),b.h*.45,-17*scale,-17*scale,16*scale);
  }else if(portrait)look(-55,54,0,8,-60,96);
  else look(-54,56,0,60,-31,58);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  const layout=`${tab}/${focus}/${camera.aspect}`;
  if(layout===lastLayout)return;
  lastLayout=layout;
  const labels=tab===1?[[-114,10,2,portrait?"Crossing":"North Road crossing"],[-59.5,21,.35,"Plant gate"],[-48,64,5,siteName],[-114,65,0,"The creek"]]:
   tab===2?[[outX,outN,-1,"Offshore outfall"]]:points.map(p=>[p.x,p.n,p.h,p.label]);
  for(let i=0;i<pins.length;i++){
   const b=pins[i],p=labels[i];b.hidden=!p||focus>=0||portrait&&tab===0&&i>4;
   if(b.hidden)continue;
   tmp.set(+p[0],+p[2],-Number(p[1])).project(camera);
   b.style.left=(50+50*tmp.x)+"%";b.style.top=(50-50*tmp.y)+"%";
   if(b.textContent!==String(p[3]))b.textContent=String(p[3]);
   b.setAttribute("aria-label",tab===0?stops[i]?.title??b.textContent!:String(p[3]));
   b.onclick=tab===0?()=>select(0,i):()=>select(0);
  }
 };
 scene.userData.plantLens=lens;
 toggle(visiting);
 return {dispose(){if(scene.userData.plantLens===lens)delete scene.userData.plantLens;
  window.removeEventListener("keydown",key,true);panel.remove();launch.remove();root.classList.remove("plantSurvey");model.dispose()}};
}
