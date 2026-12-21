import type {DiscordSDK,Participants} from "../vendor/discord-sdk/index.mjs";
import type {QualityPreset} from "../render/quality";
import type {YardRadio} from "../sound";
import css from "./activity.css";

export type Garage={
 modeTiles:HTMLButtonElement[],
 getRadio:()=>Promise<YardRadio>,tier:()=>QualityPreset|"auto",
 toys:()=>boolean,reduceMotion:()=>boolean,bots:()=>string,
 available:()=>boolean,hide:()=>void,back:()=>void
};
type Session={ticket:string,invite:()=>void,leave:()=>void,signal:AbortSignal,names:Record<number,string>,
 quays:typeof import("./quays").quays,lobby:(info:import("../net/client").Lobby)=>void,refresh:()=>void,
 share:(caption:string,signal:AbortSignal)=>void};
declare global{
 var ROW_HOSTED:boolean|undefined;
 interface Window{
  rowActivity?:{
   ready?:boolean,thermal?:number,csp:Map<string,number>,connected:number,
   ticketStatus?:number,negotiated?:boolean,proxies?:number,hot?:boolean,
   session?:Session,exitSolo?:()=>void,notice:(message:string)=>void,inFrame:(action:[string,()=>void])=>boolean
  };
 }
}

const $=(id:string)=>document.getElementById(id)!;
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
 const activity:NonNullable<Window["rowActivity"]>={csp:new Map(),connected:0,notice,inFrame:([label])=>label!=="Works XL"};
 window.rowActivity=activity;
 const sdk=ready(launch);
 const diagnostic=()=>void import("./panel").then(({panel})=>panel(garage));
 let hold=0,x=0,y=0;
 document.addEventListener("pointerdown",e=>{
  x=e.clientX;y=e.clientY;
  if((e.target as Element)?.closest?.(".brand-title,#net-card>small"))hold=window.setTimeout(diagnostic,800);
 });
 document.addEventListener("pointermove",e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)clearTimeout(hold)});
 for(const event of ["pointerup","pointercancel"])document.addEventListener(event,()=>clearTimeout(hold));
 if(launch.has("diag"))diagnostic();
 document.addEventListener("securitypolicyviolation",e=>{
  const key=e.effectiveDirective;
  activity.csp.set(key,(activity.csp.get(key)??0)+1);
 });
 void sdk.then(()=>activity.ready=true,()=>activity.ready=false);
 const invite=()=>void sdk.then(s=>s.commands.openInviteDialog()).catch(()=>notice("Invites aren’t available here."));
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
   const [{enter},client]=await Promise.all([import("./crew"),sdk]);
   const seconds=await enter(client,garage,launch,invite);
   if(seconds){cooldown=Date.now()+seconds*1000;notice("Pit stop · try again in "+seconds+" s")}
  }catch{
   window.rowActivity?.session?.leave();
   notice("Couldn’t join the crew. Play solo or try Host again.");
  }finally{opening=false;host.disabled=false;host.removeAttribute("aria-busy")}
 }
 // Only a selectable event belongs in keyboard cycling. Host and Invite act immediately.
 const host=$("net-create");
 const solo=async(path:string,title:string)=>{
  const {openSolo}=await import("./solo");
  if(!opening&&garage.available())openSolo(garage,path,title,join);
 };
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
  if(tile.dataset.modeTile==="free"){
   tile.textContent="XL Free Drive";
   tile.onclick=()=>void solo("/?mode=solo&map=works-xl&shift=free&pick=flatbed","XL Free Drive");
  }else tile.onclick=()=>void solo("/?mode=solo&map=works&shift=driven",tile.textContent!.trim());
  extra.append(tile);
 }
 const demo=$("demo-tile");demo.textContent="Demolition Day";
 demo.onclick=e=>{e.preventDefault();void solo("/demo-day.html","Demolition Day")};
 extra.append(demo);more.before(extra);more.hidden=true;
 $("moreXL").onclick=()=>void solo("/?map=works-xl","Works XL");
 const participants=({participants}:Participants)=>{
  revision++;activity.connected=participants.length;activity.session?.refresh();
  const next=participants.length>1;
  if(next&&!others)void join();
  others=next;
 };
 void sdk.then(async client=>{
  if(client.platform==="desktop")void client.commands.encourageHardwareAcceleration().catch(()=>{});
  // SDK 2.5.0 uses 2 for SERIOUS and 3 for CRITICAL. Latch for this frame
  // so a cooling device does not immediately jump back to high detail.
  void client.subscribe("THERMAL_STATE_UPDATE",({thermal_state})=>{
   activity.thermal=thermal_state;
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
  // Keep the outer SDK and the normal crew join flow. Launch solo once,
  // only after Discord confirms that nobody else has joined this instance.
  const drive=document.documentElement.dataset.drive;
  if(drive&&activity.connected===1&&!launch.has("diag")&&!activity.exitSolo&&!activity.session){
   await solo(drive,"XL Free Drive");
  }
 }).catch(()=>notice("Discord didn’t connect. Solo is ready."));
}
