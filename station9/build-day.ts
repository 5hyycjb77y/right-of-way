// SPDX-License-Identifier: Apache-2.0
import {siteAddress,sitePass} from "../web/site-pass";
import {gate} from "./build-day-gate";

type Walker={active:boolean;draw?(paint:false):{z:number;lift:number};person():{x:number;y:number}};
type Yard={root:HTMLElement;walk:Walker;pause:(on:boolean,label?:string)=>void;ready:()=>boolean;station:()=>string|undefined};
type Reply="joined"|"here"|"finished"|"dropped";
const topic="row.build-day.1";
export const canJoin=(walk:Walker,ready:boolean)=>{
 if(!ready||!walk.active)return false;
 const foot=walk.draw?.(false);if(foot&&(Math.abs(foot.z)>1e-6||foot.lift>0))return false;
 const {x,y}=walk.person();
 return Math.hypot(x-gate.x,y-gate.y)<=gate.reach;
};
export class Visit {
 state:"waiting"|"crew"|"finished"|"dropped"="waiting";
 private until:number;
 constructor(now:number){this.until=now+30000}
 get over(){return this.state==="finished"||this.state==="dropped"}
 check(now:number){
  if(!this.over&&now>=this.until)this.state="dropped";
  return this.state;
 }
 receive(reply:unknown,now:number){
  this.check(now);
  if(this.over)return;
  if(reply==="dropped"||reply==="finished")this.state=reply;
  else if(reply==="joined"||(this.state==="crew"&&reply==="here")){
   this.state="crew";this.until=now+15000;
  }
 }
}

// Call from the site on entering a live crew, then call the returned function on leave or loss.
// Pass the configured yard origin, never the origin of an incoming message.
export function crewLink(yardOrigin:string,connected:()=>boolean){
 const to=new URL(yardOrigin).origin;
 let closed=false;
 const send=(status:Reply)=>window.parent.postMessage({topic,status},to);
 const end=(result:"finished"|"dropped"="finished")=>{
  if(closed)return;
  closed=true;window.clearInterval(timer);window.removeEventListener("pagehide",lost);send(result);
 };
 const lost=()=>end("dropped");
 const timer=window.setInterval(()=>connected()?send("here"):lost(),2000);
 window.addEventListener("pagehide",lost);
 if(connected())send("joined");else lost();
 return end;
}

// Keep the yard alive. No navigation, serialization, repositioning or separate save slot.
export function installBuildDay({root,walk,pause,ready,station}:Yard){
 const button=root.querySelector<HTMLButtonElement>("#visitXL");
 if(!siteAddress||!button)return;
 const message=document.createElement("output");
 message.style.cssText="position:absolute;left:50%;transform:translateX(-50%);top:32%;padding:.65rem 1rem;background:#081926;color:#f6fbff;border-radius:12px;pointer-events:none;text-align:center;z-index:6";
 root.append(message);message.hidden=true;
 let h=0,close:(()=>void)|undefined;
 function say(text:string){
  message.textContent=text;message.hidden=false;clearTimeout(h);
  h=window.setTimeout(()=>message.hidden=true,4000);
 }
 function enter(event:MouseEvent){
  const action=event.currentTarget as HTMLButtonElement;
  if(!action.textContent?.startsWith("Build Day"))return;
  event.stopImmediatePropagation();event.preventDefault();
  if(close||action.hidden)return;
  if(!canJoin(walk,ready()))return say("Park and step out by the gate to join the crew.");
  const pass=sitePass();
  if(!pass)return say("This crew needs an invitation.");
  if(!navigator.onLine)return say("Offline. Your truck is still parked.");
  const address=new URL(siteAddress.replace(/\/+$/,"")+"/walk",location.href);
  const radio=station();
  address.hash=new URLSearchParams({key:pass,...radio?{radio}:{}}).toString();
  const dialog=document.createElement("dialog"),head=document.createElement("div"),title=document.createElement("strong");
  const back=document.createElement("button"),frame=document.createElement("iframe");
  dialog.setAttribute("aria-label","Build Day");
  dialog.style.cssText="border:none;border-radius:16px;background:#0b2331;color:white;padding:0;margin:auto;width:min(1100px,97vw);height:92dvh;overflow:hidden";
  head.style.cssText="display:flex;align-items:center;justify-content:space-between;padding:0 12px;height:58px;gap:6px;font:16px system-ui";
  title.textContent="Build Day · Joining crew…";back.textContent="Back to gate";
  back.style.cssText="min-height:44px;background:#83f2d2;color:#081926;padding:0 14px;border:0;border-radius:12px;font-weight:700";
  frame.title="Crew workspace";frame.referrerPolicy="no-referrer";
  frame.style.cssText="display:block;border:0;width:100%;height:calc(100% - 58px);background:#fff";
  head.append(title,back);dialog.append(head,frame);document.body.append(dialog);
  const visit=new Visit(performance.now()),abort=new AbortController(),options={signal:abort.signal};
  const finish=(drop=false)=>{
   if(abort.signal.aborted)return;
   abort.abort();window.clearInterval(watch);close=undefined;
   dialog.close();dialog.remove();pause(false);action.focus({preventScroll:true});
   say(drop?"Crew connection lost. You’re back at the gate.":"Back at the gate. Your truck is still parked.");
  };
  const update=()=>{if(visit.over)finish(visit.state==="dropped");else if(visit.state==="crew")title.textContent="Build Day · On site"};
  const watch=window.setInterval(()=>{visit.check(performance.now());update()},1000);
  close=()=>finish();
  window.addEventListener("message",e=>{
   if(e.source!==frame.contentWindow||e.origin!==address.origin||e.data?.topic!==topic)return;
   visit.receive(e.data.status,performance.now());update();
  },options);
  window.addEventListener("offline",()=>finish(true),options);
  dialog.addEventListener("cancel",e=>{e.preventDefault();finish()},options);
  frame.addEventListener("error",()=>finish(true),options);
  back.onclick=close;
  message.hidden=true;pause(true,"Truck parked · Build Day");
  try{dialog.showModal();frame.src=address.href}catch{finish(true)}
 }
 const keys=(e:KeyboardEvent)=>{if(close)e.stopImmediatePropagation()};
 window.addEventListener("keydown",keys,true);
 button.addEventListener("click",enter,true);
 return ()=>{close?.();window.removeEventListener("keydown",keys,true);button.removeEventListener("click",enter,true);window.clearTimeout(h);message.remove()};
}
