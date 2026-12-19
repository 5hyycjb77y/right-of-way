// Only carry game choices into solo. Never forward a room ID, grant or pass.
function choices(){
 const source=new URLSearchParams(location.search),next=new URLSearchParams();
 for(const name of ["map","shift","pick","other","bodies","physics","route","tier","rain","bots","toys","items","bell","cup","chief","touch"]){
  const value=source.get(name);if(value!==null)next.set(name,value);
 }
 if(!next.has("map"))next.set("map","works");
 if(!next.has("shift"))next.set("shift","prix");
 return next;
}
export function resting(){
 if(document.getElementById("rooms-resting"))return;
 const card=document.createElement("dialog");card.id="rooms-resting";
 card.style.cssText="margin:auto;width:min(90vw,420px);background:#091925;color:#fff9ed;border:1px solid #405563;border-top:5px solid #ffa158;border-radius:12px;padding:28px;font:16px/1.45 system-ui";
 card.innerHTML='<h2 style="margin:0">Online rooms are resting</h2><p>Your picks are ready for solo play.</p><button style="background:#ffb247;color:#091925;padding:13px 22px;border-radius:8px;font-weight:bold">Play solo</button>　<a style="color:#79f6da" href="/">Garage</a>';
 card.querySelector("button")!.onclick=()=>{
  const next=choices();next.set("mode","solo");next.set("intro","0");
  location.replace("/?"+next);
 };
 card.addEventListener("close",()=>card.remove());
 document.body.append(card);card.showModal();
}
export async function roomRequest(path:string,init:RequestInit){
 const response=await fetch(path,init);
 if(response.status===429||!response.ok&&(response.status>=500||/1103/.test(await response.clone().text())))resting();
 return response;
}
// Keep bearer material out of request URLs, history and referrers.
export async function createRoom(toys:boolean){
 const response=await roomRequest("/api/rooms",{method:"POST"});
 if(!response.ok)throw Error("Room creation unavailable");
 const {room,host,seat}=await response.json();
 const next=choices();next.set("room",room);next.set("toys",toys?"on":"off");
 location.href="/?"+next+"#"+new URLSearchParams({ticket:host,invite:seat});
}
export function credentials(room:string){
 const key="room-tickets/"+room;
 const params=new URLSearchParams(location.hash.slice(1));
 try{
  if(params.has("ticket"))sessionStorage.setItem(key,params.toString());
  else return new URLSearchParams(sessionStorage.getItem(key)??"");
 }catch{}
 if(params.has("ticket"))history.replaceState(null,"",location.pathname+location.search);
 return params;
}
export const authorize=(ticket:string)=>({Authorization:"Bearer "+ticket});
