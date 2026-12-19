import {roomVersion} from "./protocol";
// Only carry game choices into solo. Never forward a room ID, grant or pass.
function choices(){
 const source=new URLSearchParams(location.search),next=new URLSearchParams();
 for(const name of ["map","shift","pick","other","bodies","physics","route","tier","rain","bots","toys","items","bell","cup","chief","touch","intro"]){
  const value=source.get(name);if(value!==null)next.set(name,value);
 }
 if(!next.has("map"))next.set("map","works");
 if(!next.has("shift"))next.set("shift","prix");
 return next;
}
const messages={
 busy:["Online rooms are resting","The servers are busy. Your picks are ready for solo play.","Play solo"],
 ended:["This room has ended","Keep your picks and head back to The Works.","Play solo"],
 link:["This link has expired or changed","Ask the host for a new link.","Copy request"],
 stale:["This page is out of date","Reload to get the current game.","Reload"],
 removed:["The host removed your seat","You can still drive on your own.","Play solo"],
 full:["The viewing area is full","All driver and spectator places are taken.","Play solo"],
 assets:["The track didn’t load","Reload to try downloading the yard and machines again.","Reload"],
 network:["Couldn’t connect to the room","Check your connection and try again.","Reload"]
};
export function resting(){problem("busy")}
export function connectionError(){problem("network")}
export function problem(reason:keyof typeof messages){
 const [title,detail,action]=messages[reason];
 if(globalThis.ROW_HOSTED&&window.rowActivity){
  window.rowActivity.session?.leave();window.rowActivity.notice(title);return;
 }
 if(document.getElementById("rooms-resting"))return;
 const card=document.createElement("dialog");card.id="rooms-resting";
 card.style.cssText="margin:auto;width:min(90vw,420px);background:#091925;color:#fff9ed;border:1px solid #405563;border-top:5px solid #ffa158;border-radius:12px;padding:28px;font:16px/1.45 system-ui";
 card.innerHTML='<style>#rooms-resting::backdrop{background:#05131ef5}#rooms-resting button{background:#ffac50;color:#081621;font-weight:800}</style><h2 style="margin:0;font-size:28px;line-height:1.1"></h2><p></p><button class="go"></button>';
 card.querySelector("h2")!.textContent=title;
 card.querySelector("p")!.textContent=detail;
 const button=card.querySelector("button")!;button.textContent=action;
 button.onclick=async()=>{
  if(action==="Reload")return location.reload();
  if(action==="Copy request"){
   const request="Could you send me a fresh Right of Way room link?";
   try{await navigator.clipboard.writeText(request);button.textContent="Copied"}
   catch{card.querySelector("p")!.textContent=request}
   return;
  }
  const next=choices();next.set("mode","solo");next.set("intro","0");
  location.replace("/?"+next);
 };
 card.addEventListener("close",()=>card.remove());
 document.body.append(card);card.showModal();
}
export async function roomRequest(path:string,init:RequestInit){
 const response=await fetch(path,init);
 if(!response.ok){
  if(response.status===429||/1103|offline_fallback/.test(await response.clone().text()))resting();
  else if(response.status===410)problem("ended");
  else if(response.status===426)problem("stale");
  else if(response.status>=500)connectionError();
 }
 return response;
}
// Keep bearer material out of request URLs, history and referrers.
export async function createRoom(toys:boolean){
 const response=await roomRequest("/api/rooms",{method:"POST"});
 if(!response.ok){connectionError();return}
 const {room,host,crew}=await response.json();
 const next=choices();next.set("room",room);next.set("toys",toys?"on":"off");
 location.href="/?"+next+"#"+new URLSearchParams({ticket:host,invite:crew});
 return true;
}
export function rememberTicket(room:string,params:URLSearchParams){
 try{sessionStorage.setItem("room-tickets/"+room,params.toString())}catch{}
}
export async function credentials(room:string){
 const key="room-tickets/"+room;
 const params=new URLSearchParams(location.hash.slice(1));
 if(!params.has("ticket")){
  try{new URLSearchParams(sessionStorage.getItem(key)??"").forEach((v,k)=>params.set(k,v))}catch{}
  if(!params.has("crew"))return params
 }
 history.replaceState(null,"",location.pathname+location.search);
 if(params.has("crew")){
  rememberTicket(room,params);
  const r=await roomRequest("/api/rooms/"+room+"/redeem?v="+roomVersion,{method:"POST",headers:authorize(params.get("ticket")!)});
  if(!r.ok){problem(r.status===409?"full":"link");return new URLSearchParams()}
  params.set("ticket",(await r.json()).ticket);params.delete("crew");
 }
 rememberTicket(room,params);
 return params;
}
export const authorize=(ticket:string)=>({Authorization:"Bearer "+ticket});
