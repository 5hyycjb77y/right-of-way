import type {DiscordSDK,Participants} from "../vendor/discord-sdk/index.mjs";
import type {QualityPreset} from "../render/quality";
import type {YardRadio} from "../sound";
import css from "./activity.css";

type Garage={
 modeTiles:HTMLButtonElement[],
 getRadio:()=>Promise<YardRadio>,tier:()=>QualityPreset|"auto",
 toys:()=>boolean,reduceMotion:()=>boolean,bots:()=>string,
 available:()=>boolean,hide:()=>void,back:()=>void
};
type Session={ticket:string,invite:()=>void,leave:()=>void,signal:AbortSignal,names:Record<number,string>};
declare global{
 var ROW_HOSTED:boolean|undefined;
 interface Window{
  rowActivity?:{hot?:boolean,session?:Session,exitSolo?:()=>void,notice:(message:string)=>void,inFrame:(action:[string,()=>void])=>boolean};
 }
}

const $=(id:string)=>document.getElementById(id)!;
// The hosted build writes the public origin into og:url (ROW_PUBLIC_ORIGIN),
// which keeps the domain out of the source.
const site=(()=>{
 const meta=document.querySelector('meta[property="og:url"]')?.getAttribute("content")??"";
 try{return new URL(meta||"/",location.href).href}catch{return location.origin+"/"}
})();
let handshake:Promise<DiscordSDK>|undefined;
export function ready(launch:URLSearchParams){
 return handshake??=(async()=>{
  const id=/^(\d+)\.discordsays\.com$/.exec(location.hostname)?.[1]??launch.get("client_id");
  if(!id||!/^\d{1,20}$/.test(id))throw Error("Missing Activity application");
  const {DiscordSDK}=await import("../vendor/discord-sdk/index.mjs");
  const sdk=new DiscordSDK(id,{disableConsoleLogOverride:true});
  await sdk.ready();
  return sdk;
 })();
}

export function bootActivity(launch:URLSearchParams,garage:Garage){
 document.documentElement.classList.add("activity");
 const style=document.createElement("style");style.textContent=css;document.head.append(style);
 const banner=document.createElement("button");
 banner.id="activity-note";banner.hidden=true;banner.setAttribute("aria-live","polite");
 banner.style.cssText="position:fixed;z-index:95;bottom:12%;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;background:#79f6da;color:#081925;box-shadow:0 6px 25px #0009";
 document.body.append(banner);
 const notice=(message:string)=>{
  banner.textContent=message;banner.hidden=false;banner.onclick=()=>{banner.hidden=true};
 };
 const activity:NonNullable<Window["rowActivity"]>={notice,inFrame:([label])=>label!=="Works XL"};
 window.rowActivity=activity;
 const sdk=ready(launch);
 const invite=()=>void sdk.then(s=>s.commands.openInviteDialog()).catch(()=>notice("Invites aren’t available here."));
 const external=(url:string)=>void sdk.then(s=>s.commands.openExternalLink({url})).catch(()=>notice("Couldn’t open the link."));
 document.addEventListener("click",e=>{
  const link=(e.target as Element)?.closest?.("a[href]") as HTMLAnchorElement|null;
  if(!link||link.download||link.getAttribute("href")?.startsWith("#"))return;
  e.preventDefault();
  if(!/^https?:$/.test(link.protocol))return;
  external(link.origin===location.origin?new URL(link.pathname,site).href:link.href);
 },true);

 let opening=false,cooldown=0,others=false,revision=0;
 async function join(){
  if(opening||activity.session)return;
  if(Date.now()<cooldown){notice("Pit stop · try again in "+Math.ceil((cooldown-Date.now())/1000)+" s");return}
  if(!garage.available()){
   notice("Your crew’s here · Join the yard");
   banner.onclick=()=>{
    if(activity.exitSolo){activity.exitSolo();void join()}
    else notice("Return to the garage, then choose Host to join.");
   };
   return;
  }
  opening=true;banner.hidden=true;
  const host=$("net-create") as HTMLButtonElement;
  host.disabled=true;host.setAttribute("aria-busy","true");
  try{
   const client=await sdk;
   const {code}=await client.commands.authorize({client_id:client.clientId,response_type:"code",prompt:"none",scope:["identify"]});
   if(!garage.available())return;
   const response=await fetch("/api/discord/ticket",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({code,instanceId:client.instanceId}),cache:"no-store",credentials:"omit",redirect:"error"});
   if(response.status===429){
    const seconds=Math.max(1,Number(response.headers.get("Retry-After"))||60);
    cooldown=Date.now()+seconds*1000;notice("Pit stop · try again in "+seconds+" s");return;
   }
   if(!response.ok)throw Error("Room unavailable");
   const {room,ticket}=await response.json();
   if(!/^[a-f0-9]{32}$/.test(room)||!ticket)throw Error("Missing ticket");
   const {online}=await import("../net/lobby");
   if(!garage.available())return;
   const cancel=new AbortController();
   const leave=()=>{
    if(cancel.signal.aborted)return;
    cancel.abort();delete activity.session;
    $("net")?.remove();garage.back();
   };
   activity.session={ticket,invite,leave,signal:cancel.signal,names:{}};
   garage.hide();
   const query=new URLSearchParams({room,bots:garage.bots()});
   if(launch.get("intro")==="0")query.set("intro","0");
   await online(query,garage.tier(),garage.getRadio,garage.toys(),garage.reduceMotion());
  }catch{
   activity.session?.leave();
   notice("Couldn’t join the crew. Play solo or try Host again.");
  }finally{opening=false;host.disabled=false;host.removeAttribute("aria-busy")}
 }
 // Keep the existing in-page Grand Prix and the complete room format picker.
 // Other solo modes navigate to new documents, so offer those on the site.
 const host=$("net-create");
 // Host and external links are actions. Cycling modes must never invoke them.
 const choices=garage.modeTiles.filter(tile=>tile.dataset.modeTile==="prix");
 garage.modeTiles.splice(0,garage.modeTiles.length,...choices);
 host.removeAttribute("aria-pressed");
 host.querySelector("span")!.textContent="Host";
 host.onclick=()=>void join();
 const inviteButton=document.createElement("button");
 inviteButton.id="activity-invite";inviteButton.textContent="Invite";inviteButton.onclick=invite;
 $("modeGrid").append(inviteButton);
 const more=$("moreMenuAnchor");
 const extra=document.createElement("div");extra.className="sheet-grid";
 for(const tile of document.querySelectorAll<HTMLButtonElement>('[data-mode-tile="free"],[data-mode-tile="driven"]')){
  tile.removeAttribute("aria-pressed");
  tile.onclick=()=>external(site+"?map=works&shift="+tile.dataset.modeTile);
  tile.textContent=tile.textContent!.trim()+" ↗";extra.append(tile);
 }
 extra.append($("demo-tile"));more.before(extra);more.hidden=true;
 $("moreXL").onclick=()=>external(site+"?map=works-xl");
 const participants=({participants}:Participants)=>{
  revision++;
  const next=participants.length>1;
  if(next&&!others)void join();
  others=next;
 };
 void sdk.then(async client=>{
  if(client.platform==="desktop")void client.commands.encourageHardwareAcceleration().catch(()=>{});
  // SDK 2.5.0 uses 2 for SERIOUS and 3 for CRITICAL. Latch for this frame
  // so a cooling device does not immediately jump back to high detail.
  void client.subscribe("THERMAL_STATE_UPDATE",({thermal_state})=>{
   if(thermal_state<2)return;
   activity.hot=true;
   ($("tier") as HTMLSelectElement).value="low";
  }).catch(()=>{});
  const refresh=async()=>{
   const version=revision;
   const snapshot=await client.commands.getActivityInstanceConnectedParticipants();
   if(version===revision)participants(snapshot);
  };
  void client.subscribe("ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE",participants)
   .catch(()=>notice("Choose Host to join your crew."));
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refresh().catch(()=>{})});
  await refresh();
 }).catch(()=>notice("Discord didn’t connect. Solo is ready."));
}
