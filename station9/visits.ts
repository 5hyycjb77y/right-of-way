import {winter} from "./winter";
import {freight} from "./impact";
import {salvageSite} from "./salvage-site";
import {isTouchViewport} from "../web/viewport";
import {gate} from "./build-day-gate";
import {creekEnabled,X as creekX} from "./creek-grade";
import {goToSite,siteAddress,sitePass} from "../web/site-pass";

/** The bridge job or the plant, from wherever you are. Both need a creek that is running. */
export function northRoad(from:URL|Location,start="crossing"){
 const to=new URL(from.href);
 for(const k of ["weather","creek","plant","other","operator"])to.searchParams.delete(k);
 to.searchParams.set("pick","flatbed");to.searchParams.set("start",start);to.hash="";
 return to.href;
}
export function visits(root:HTMLElement,keys:Set<string>,canDrive:()=>boolean,drive:()=>void,look:()=>void,station:()=>string|undefined=()=>undefined){
 const action=document.createElement("button");
 action.id="visitXL";action.hidden=true;
 root.append(action);
 root.insertAdjacentHTML("beforeend",`<style>
 #free:not(.paused) .shortcut,#free.clean #visitXL,#free.paused #visitXL{display:none}
 #free #visitXL{position:absolute;top:22%;left:50%;transform:translateX(-50%);background:#82f2d2;color:#081926;min-height:44px;white-space:nowrap}
 #free #pedals{display:flex;gap:6px;position:absolute;bottom:max(8px,env(safe-area-inset-bottom));left:max(3%,env(safe-area-inset-left));right:max(3%,env(safe-area-inset-right))}
 #free #pedals button{touch-action:none;user-select:none;-webkit-user-select:none;min-height:48px;flex:1;border:1px solid #89acc3;font-size:15px}
 #free #pedals button:last-child{background:#ffb64b;color:#151d26}
 #free #pedals button:active{background:#80f3d6;color:#071821}
 #free.walking #pedals,#free.clean #pedals,#free.paused #pedals{display:none}
 #free.touchXL footer{bottom:calc(64px + env(safe-area-inset-bottom))}
 #free.touchXL .guide:not(.first){display:none}
 #free.touchXL nav{right:6px;top:8px;gap:4px}
 #free.touchXL nav button{min-height:40px}
 @media(max-height:480px){#free.touchXL footer{left:8px;right:auto;width:46%}#free.touchXL section{padding:6px}#free.touchXL .prompt{display:none}}
 </style>`);
 if(isTouchViewport()){
  root.classList.add("touchXL");
  const pad=document.createElement("div");pad.id="pedals";root.append(pad);
  for(const [code,label] of [["KeyA","Left"],["KeyD","Right"],["KeyS","Brake / R"],["KeyW","Gas"]]){
   const b=document.createElement("button");b.textContent=label;b.dataset.drive=code;pad.append(b);
   let held:number|undefined;
   b.onpointerdown=e=>{
    if(held!==undefined||!canDrive())return;
    e.preventDefault();b.setPointerCapture(e.pointerId);held=e.pointerId;drive();keys.add(code);
   };
   b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
    if(e.pointerId===held){held=undefined;keys.delete(code)}
   };
   // The finger can lift while the window is away, and then nothing here is told. Without this the pedal stays dead.
   const drop=()=>{held=undefined;keys.delete(code)};
   root.addEventListener("xlRelease",drop);
   window.addEventListener("blur",drop);document.addEventListener("visibilitychange",drop);
   b.oncontextmenu=e=>e.preventDefault();
  }
 }
 const stops=[
  ...creekEnabled()&&new URLSearchParams(location.search).get("start")!=="crossing"?[{name:"North Road · Replace the bridge",x:creekX,y:10,r:16,open:()=>location.assign(northRoad(location))}]:[],
  ...siteAddress?[{name:sitePass()?"Build Day · Walk on site":"Build Day · Invited crews only",x:gate.x,y:gate.y,r:gate.reach,open:()=>{goToSite(station())}}]:[],
  {name:"Freight · Grand Prix",x:freight.x,y:freight.y-30,r:23,open:()=>location.assign("/?intro=0&mode=solo&shift=prix&map=works&pick=flatbed")},
  {name:"Salvage · Demolition Day",x:salvageSite.pad[0],y:58,r:17,open:()=>location.assign("/demo-day.html")},
  {name:"Rotary Square · Look up",x:winter.x,y:winter.y-35,r:24,open:look}
 ];
 return (x:number,y:number,ready:boolean,walking:boolean)=>{
  let stop:typeof stops[number]|undefined;
  let closest=Infinity;
  if(ready)for(const s of stops){
   if(s.open!==look&&location.protocol==="file:")continue;
   const distance=Math.hypot(x-s.x,y-s.y);
   if(distance<=s.r&&distance<closest){stop=s;closest=distance}
  }
  action.hidden=!stop||(walking&&stop.open===look);
  if(stop&&action.textContent!==stop.name){action.textContent=stop.name;action.onclick=stop.open}
 };
}
