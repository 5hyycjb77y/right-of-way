import {reprise} from "./reprise";
import * as T from "three";
import {winter} from "./winter";
import {exhibit} from "../web/station9-src";

type Guest={x:number;y:number;ready:boolean};
export function moonStage(scene:T.Scene, root:HTMLElement, guest:()=>Guest, hold:(on:boolean)=>void) {
  const x=winter.x,y=winter.y-35;
  const near=(a:number,b:number)=>Math.hypot(a-x,b-y)<=13;
  const mat=new T.MeshBasicMaterial({color:0xffc269,side:T.DoubleSide});
  const ring=new T.Mesh(new T.RingGeometry(12.84,13,80),mat);
  ring.rotation.x=-Math.PI/2;ring.position.set(x,.045,-y);scene.add(ring);
  // Floating moon over the south approach. All markers are visual.
  const moon=new T.Mesh(new T.SphereGeometry(1.35,24,16),new T.MeshStandardMaterial({color:0xffc15f,emissive:0x905110,metalness:.45,roughness:.36}));
  moon.position.set(x,7,-y-8);scene.add(moon);
  const hoop=new T.Mesh(new T.TorusGeometry(1.95,.046,8,64),mat);
  hoop.position.copy(moon.position);hoop.rotation.x=.6;scene.add(hoop);
  const button=document.createElement("button");button.id="brassMoon";button.hidden=true;
  button.style.cssText="position:absolute;pointer-events:auto;z-index:9;top:max(85px,21%);left:50%;transform:translateX(-50%);background:#ffd486;color:#102e39;border:2px solid #ffe6ae;border-radius:12px;padding:10px 16px;font:800 15px system-ui;min-height:48px;max-width:84vw";
  const dock=document.createElement("div");
  dock.style.cssText="position:absolute;top:max(85px,21%);left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:9;width:max-content;max-width:92vw;pointer-events:none";
  button.style.position="static";button.style.transform="none";
  const last=button.cloneNode(false) as HTMLButtonElement;
  last.id="lastFerry";last.style.background="#9ce7d5";last.style.borderColor="#d7fff2";
  last.textContent="F　The Last Ferry";
  dock.append(button,last);root.append(dock);
  const dialog=document.createElement("dialog");
  dialog.setAttribute("aria-label","Tideglass • Arthur’s brass moon");
  dialog.style.cssText="width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;border:0;background:#102e39;color:#ffedcd;overflow:hidden";
  dialog.innerHTML='<div style="display:flex;flex-direction:column;height:100%"><header style="display:flex;align-items:center;justify-content:space-between;padding:max(env(safe-area-inset-top),4px) 12px 4px;font:700 14px system-ui"><span>XL　/　Tideglass</span><button style="background:#ffd486;color:#102e39;border:none;border-radius:8px;min-height:44px;padding:0 14px;font:700 15px system-ui">Back to XL</button></header></div>';
  document.body.append(dialog);
  let frame:HTMLIFrameElement|undefined;
  function close(){
    if(!dialog.open)return;
    frame?.remove();frame=undefined;dialog.close();hold(false);
  }
  window.addEventListener("message",event=>{
    if(!frame||event.source!==frame.contentWindow)return;
    if(event.data==="moon-exit")close();
    if(event.data==="moon-ready"){frame.dataset.ready="true";frame.focus()}
  });
  dialog.addEventListener("keydown",event=>{
    if(event.code==="Space"&&event.target!==dialog.querySelector("button")){
      event.preventDefault();
      if(!event.repeat)frame?.contentWindow?.postMessage("moon-press","*");
    }
  });
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.querySelector("button")!.onclick=close;
  function open(second=false){
    const p=guest();
    if(dialog.open||!p.ready||!near(p.x,p.y))return false;
    hold(true);dialog.showModal();
    frame=document.createElement("iframe");frame.title=second?"The Last Ferry":"The Moon Missed the Matinée";
    dialog.setAttribute("aria-label","Tideglass • "+frame.title);
    const control=second?"go":"winch";
    frame.setAttribute("sandbox","allow-scripts");frame.style.cssText="flex:1;width:100%;min-height:0;border:0";
    frame.tabIndex=0;
    const page=frame;
    exhibit(second?"ferry":"moon",html=>{if(frame!==page)return;page.srcdoc=html+`<script>
      ${reprise}
      addEventListener("message",e=>{
        if(e.source===parent&&e.data==="moon-press")document.getElementById("${control}").click();
      });
      addEventListener("load",()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        document.getElementById("${control}").focus({preventScroll:true});
        parent.postMessage("moon-ready","*");
      })));
      document.addEventListener("keydown",e=>{
        if(e.key==="Escape")parent.postMessage("moon-exit","*");
      });
    </script>`;
    dialog.firstElementChild!.append(page);page.focus()});return true;
  }
  button.onclick=()=>open();
  last.onclick=()=>open(true);
  return {open,get active(){return dialog.open},update(a:number,b:number){
    last.hidden=button.hidden=!near(a,b);
    if(button.hidden)return;
    last.disabled=button.disabled=!guest().ready;
    last.hidden=button.disabled;
    const label=button.disabled?"Stop for Tideglass":"T　Brass Moon";
    if(button.textContent!==label)button.textContent=label;
  }};
}
