import type {DiscordSDK} from "../vendor/discord-sdk/index.mjs";
import type {Garage} from "./activity";
import type {Lobby} from "../net/client";
import {online} from "../net/lobby";
import {quays} from "./quays";

const $=(id:string)=>document.getElementById(id)!;
const modes:Record<string,string>={prix:"Grand Prix",sprint:"Sprint",dash:"Dock Dash",rolling:"Last Crew Rolling",demo:"Demolition Day",xl:"Seven Yards · Works XL"};
type Share={shareLink:(args:{message:string})=>Promise<unknown>};

export async function enter(client:DiscordSDK,garage:Garage,launch:URLSearchParams,invite:()=>void){
 const activity=window.rowActivity!;
 const {code}=await client.commands.authorize({client_id:client.clientId,response_type:"code",prompt:"none",scope:["identify"]});
 if(!garage.available())return;
 const response=await fetch("/api/discord/ticket",{method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({code,instanceId:client.instanceId}),cache:"no-store",credentials:"omit",redirect:"error"});
 activity.ticketStatus=response.status;
 if(response.status===429)return Math.max(1,Number(response.headers.get("Retry-After"))||60);
 if(!response.ok)throw Error("Room unavailable");
 const {room,ticket,name,proof}=await response.json();
 if(!/^[a-f0-9]{32}$/.test(room)||!ticket)throw Error("Missing ticket");
 if(!garage.available())return;
 const cancel=new AbortController(),signal=cancel.signal;
 const leave=()=>{
  if(signal.aborted)return;
  cancel.abort();delete activity.session;
  $("net")?.remove();garage.back();
 };
 const names:Record<number,string>={};
 let roster:Lobby|undefined,pending=false,timer=0,retries=0;
 // Only report our own verified display if the new room instance has lost
 // it. Coalesce overlapping broadcasts and bound retries during an outage.
 async function announce(){
  if(pending||signal.aborted||!roster||roster.names?.[roster.self.id]||retries>=3)return;
  clearTimeout(timer);retries++;
  pending=true;
  try{
   const response=await fetch("/api/discord/announce",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+ticket},
    body:JSON.stringify({room,name,proof}),signal,cache:"no-store",credentials:"omit",redirect:"error"});
   if(response.ok||response.status<500)return;
  }catch{if(signal.aborted)return}
  finally{pending=false}
  timer=window.setTimeout(announce,500*2**retries);
 }
 signal.addEventListener("abort",()=>clearTimeout(timer),{once:true});
 const watchers=document.createElement("p");watchers.id="yard-roster";
 function refresh(){
  if(!roster||signal.aborted)return;
  const {members,format,round,rematch}=roster;
  const crew=members.filter(m=>!m.agent),standby=crew.filter(m=>m.seat<0);
  const heading=$("net-card").querySelector("small")!;
  const night=roster.night;
  const stage=night?night.index===night.formats.length?"Night complete":"Crew night · Round "+(night.index+1)+" of "+night.formats.length:
   modes[format]+" · Round "+(round+Number(rematch));
  heading.textContent=stage+" · "+crew.length+" in the yard";
  watchers.replaceChildren();
  for(const [index,m] of standby.entries()){
   const label=document.createElement("bdi");label.textContent=roster.names?.[m.id]||names[m.id]||"Guest "+(index+1);
   watchers.append(index?" · ":"Watching · ",label);
  }
  const arriving=Math.max(0,activity.connected-crew.length);
  if(arriving)watchers.append((standby.length?"  /  ":"")+arriving+" in the Activity outside the yard");
  if(!watchers.isConnected)$("net-people").after(watchers);
 }
 function lobby(info:Lobby){
  roster=info;
  activity.proxies=info.proxyCount;
  for(const id of Object.keys(names))if(!info.members.some(m=>m.id===Number(id)))delete names[Number(id)];
  if(!info.names?.[info.self.id])void announce();
  else{clearTimeout(timer);retries=0}
  if(info.format==="demo")info.machines=quays.assignments(info.members,info.host,info.round+Number(info.rematch));
  refresh();
 }
 // Only a tape-verified, locally generated caption can reach this gesture.
 function share(caption:string,result:AbortSignal){
  const commands=client.commands as typeof client.commands&Partial<Share>;
  if(result.aborted||signal.aborted||!commands.shareLink)return;
  const button=document.createElement("button");
  button.textContent="Share this play";button.id="yard-share";
  button.onclick=()=>void commands.shareLink!({message:"Demolition Day · "+caption+" Come race the rival quays!"})
   .catch(()=>activity.notice("Sharing isn’t available here."));
  $("net-extras").prepend(button);
  result.addEventListener("abort",()=>button.remove(),{once:true});
 }
 activity.session={ticket,invite,leave,signal,names,quays,lobby,refresh,share};
 garage.hide();
 const query=new URLSearchParams({room,bots:garage.bots()});
 if(launch.get("intro")==="0")query.set("intro","0");
 await online(query,garage.tier(),garage.getRadio,garage.toys(),garage.reduceMotion());
}
