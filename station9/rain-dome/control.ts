import type * as T from "three";
import type {Unit} from "../../machines/free";
import {CENTRE} from "./dome-pack";
import {atControls,clearZone,Conversion} from "./turns";
import solver from "../../checks/out/stand-solver.json";

export function controls(root:HTMLElement,scene:T.Scene,d:Conversion,units:()=>Unit[],
 person:()=>{x:number;y:number}|undefined,enabled:()=>boolean,prepare:()=>Promise<boolean>){
 const panel=document.createElement("div");
 panel.id="standDesk";panel.hidden=true;
 panel.innerHTML='<button id="standBack" aria-keyshortcuts="K"></button><button id="standGo" aria-keyshortcuts="I"></button><button id="standEye" aria-label="Toggle stadium view">View</button>';
 const css=document.createElement("style");
 css.textContent=`
 #free #standDesk{position:absolute;z-index:7;right:max(15px,env(safe-area-inset-right));top:max(15%,58px);
  display:flex;align-items:center;gap:5px;pointer-events:none}
 #free #standDesk[hidden],#free #standDesk button[hidden],#free:is([data-tray],.paused,.clean,.servicing,.plantSurvey,.northWork,.ternOpen,.bay-open) #standDesk{display:none!important}
 #free #standDesk button{pointer-events:auto;touch-action:manipulation;min-height:44px;min-width:44px;
  color:#f6f4ea;padding:7px 12px;background:#0c2328e8;border:1px solid #ffffff35;border-radius:24px;
  font:600 14px/1.18 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;box-shadow:0 4px 14px #05121833}
 #free #standDesk #standGo{background:#ffe2a3;color:#202a29}
 #free #standDesk button:active{transform:scale(.96)}
 @media(max-width:640px){#free #standDesk{flex-direction:column;align-items:flex-end;right:10px;top:max(12%,53px)}}
 `;
 panel.append(css);root.append(panel);
 const [back,go,eye]=panel.querySelectorAll("button");
 let sky=false,checking=false,until=0;
 const touch=()=>root.classList.contains("touchXL");
 const here=()=>enabled()&&atControls(person())&&!root.matches("[data-tray],.paused,.clean,.servicing,.plantSurvey,.northWork,.ternOpen,.bay-open");
 const check=async()=>{
  if(d.proof||checking||d.fault)return;
  checking=true;
  try{
   if(!await prepare())throw Error("Invalid layers");
   const bytes=Uint8Array.from(atob(solver.packed),c=>c.charCodeAt(0));
   const script=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
   const url=URL.createObjectURL(new Blob([script],{type:"text/javascript"}));
   try{
    const worker=new Worker(url);
    const timer=setTimeout(()=>{worker.terminate();d.fail("Rail check timed out")},90000);
    function done(){clearTimeout(timer);worker.terminate()}
    worker.onmessage=e=>{done();d.accept(e.data)};
    worker.onerror=()=>{done();d.fail("Rail check unavailable")};
    worker.postMessage(null);
   }finally{URL.revokeObjectURL(url)}
  }catch{d.fail("Check unavailable")}
 };
 const show=()=>{
  panel.hidden=!here();
  if(panel.hidden){sky=false;return}
  void check();
  const label=d.held&&performance.now()<until?d.held:d.label;
  const a=(touch()?"":"I · ")+label,b=(touch()?"":"K · ")+d.back;
  if(go.textContent!==a)go.textContent=a;
  if(back.textContent!==b)back.textContent=b;
  back.hidden=!d.reverse||!d.proof||!!d.fault;
  go.disabled=!d.proof||!!d.fault;
  eye.hidden=!d.proof;
  const lens=sky?"Field":"View";if(eye.textContent!==lens)eye.textContent=lens;
 };
 const act=(reverse:boolean)=>{
  if(!here()||reverse&&!d.reverse)return false;
  d.press(reverse,clearZone(units(),person(),true));
  if(d.held)until=performance.now()+1450;
  show();return true;
 };
 go.onclick=()=>{act(false);go.blur()};
 back.onclick=()=>{act(true);back.blur()};
 eye.onclick=()=>{if(here())sky=!sky;eye.blur();show()};
 scene.userData.standLens=(camera:T.PerspectiveCamera)=>{
  if(!sky||!here())return;
  // The portrait seat is high on the sideline. Both moving rows stay in shot.
  const portrait=camera.aspect<.85;
  camera.near=.2;camera.fov=portrait?108:78;
  camera.position.set(CENTRE.x+(portrait?7:63),portrait?48:37,-CENTRE.y+(portrait?27:0));
  camera.lookAt(CENTRE.x-(portrait?8:18),-6,-CENTRE.y);
  camera.userData.standView=true;
 };
 return {show,key:(code:string)=>code==="KeyI"||code==="KeyK"?act(code==="KeyK"):false,
  step(){
   if(!d.moving)return;
   d.advance(here()&&clearZone(units(),person()));
   if(d.held)until=performance.now()+1450;
  }};
}
