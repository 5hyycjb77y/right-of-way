import type {CrewCall,Member} from "../net/protocol";
import {controls} from "./controls";
import {distance,horn,type Machine,type Tone} from "./horn";
import {allowed,CallMutes,captions,type Cue} from "./model";
import {style} from "./style";

type Peer=Pick<Member,"id"|"seat">;
export type Anchor=(seat:number)=>{x:number,y:number}|undefined;
type Source={
 before:Element,quay?:boolean,reduceMotion:boolean,lobbyMachine?:(index:number)=>string,
 machine:(seat:number)=>Machine|undefined,listener:()=>number,anchor:Anchor,
 wake:()=>void,tone:Tone
};
const muteKey="row-crew-calls-muted";
const name=({seat,id}:Peer)=>seat<0?"Spectator "+id:"Crew "+(seat+1);

export function mountCalls(source:Source){
 const abort=new AbortController(),{signal}=abort;
 const css=document.createElement("style");css.textContent=style;
 const bar=document.createElement("div"),layer=document.createElement("div");
 bar.hidden=true;bar.className="hype bar";layer.className="hype float";
 for(const el of [bar,layer])el.classList.toggle("quay",!!source.quay);
 layer.classList.toggle("reduced",source.reduceMotion);
 layer.innerHTML=`<div class="live" aria-live="polite" aria-atomic="true"></div><div class="feed"></div>
 <div class="wheel" role="group" hidden></div><div class="options" role="group" aria-label="Call settings" hidden>
 <header>Call settings<button type="button" aria-label="Close call settings">×</button></header>
 <label><input type="checkbox">Mute all calls</label><div class="people"></div></div>`;
 document.head.append(css);source.before.before(bar);document.body.append(layer);
 const all=layer.querySelector("input")!,people=layer.querySelector<HTMLElement>(".people")!;
 const feed=layer.querySelector<HTMLElement>(".feed")!,live=layer.querySelector<HTMLElement>(".live")!;
 const prefs=new CallMutes(),roster=new Map<number,Peer>();
 try{prefs.all=localStorage.getItem(muteKey)==="1"}catch{}
 all.checked=prefs.all;
 let me:Member|undefined,racing=false,raf=0,lastFrom=0,send:(id:Cue)=>void=()=>{};
 let machines:string[]=[];
 const active=new Map<number,{el:HTMLDivElement,seat:number,timer:number,inset?:number}>();
 const keys=controls(bar,layer,id=>send(id),()=>{
  try{source.wake()}catch{/* Captions work when the audio device is unavailable. */}
 },signal);
 const last=bar.querySelector<HTMLElement>(".last")!;
 function placeholder(){
  lastFrom=0;last.textContent=prefs.all?"Calls muted":me&&me.seat<0?"React with 1–3":"Press 1–8 or hold Q";
 }
 function remove(id:number){
  const old=active.get(id);
  if(old){clearTimeout(old.timer);old.el.remove();active.delete(id)}
 }
 function silence(){
  for(const id of active.keys())if(!prefs.allows(id))remove(id);
  if(!lastFrom||!prefs.allows(lastFrom)){live.textContent="";placeholder()}
 }
 all.onchange=()=>{
  prefs.all=all.checked;
  try{localStorage.setItem(muteKey,prefs.all?"1":"0")}catch{}
  silence();
 };
 function list(){
  people.replaceChildren();
  for(const member of roster.values()){
   if(member.id===me?.id)continue;
   const label=document.createElement("label"),box=document.createElement("input");
   box.type="checkbox";box.checked=prefs.has(member.id);
   box.onchange=()=>{prefs.toggle(member.id);silence()};
   label.append(box,"Mute "+name(member));people.append(label);
  }
 }
 function known(member:Peer){
  if(roster.get(member.id)?.seat===member.seat)return;
  roster.set(member.id,member);list();
 }
 function position(){
  raf=0;
  for(const entry of active.values()){
   const {el,seat}=entry;
   if(seat<0)continue;
   const p=source.anchor(seat);
   // A camera cut or off-screen caller gets a readable HUD caption.
   if(!p||p.x<0||p.x>1||p.y<0||p.y>1){
    if(el.parentElement!==feed){el.classList.remove("pinned");feed.append(el)}
   }else{
    if(el.parentElement!==layer){el.classList.add("pinned");layer.append(el)}
    const edge=entry.inset??=Math.ceil(el.offsetWidth/2)+4;
    el.style.left="clamp("+edge+"px,"+p.x*100+"%,calc(100% - "+edge+"px))";
    el.style.top="clamp(53px,"+p.y*100+"%,calc(100% - 15px))";
   }
  }
  // Also bound the stack when a camera cut moves several callers off screen.
  if(feed.childElementCount>3){
   const oldest=[...feed.children].slice(0,-3);
   for(const [id,{el}] of active)if(oldest.includes(el))remove(id);
  }
  if(racing&&active.size)raf=requestAnimationFrame(position);
 }
 function hear(call:CrewCall){
  const {from,seat,id}=call;
  if(!me||!Number.isSafeInteger(from)||from<1||!Number.isInteger(seat)||seat< -1||seat>7||!allowed(id,seat<0))return;
  known({id:from,seat});
  if(!prefs.allows(from)||document.hidden||document.querySelector("dialog.play-replay[open]"))return;
  const caller=name({id:from,seat}),subject=racing&&seat>=0?source.machine(seat):undefined;
  const rig=subject?.rig??machines[seat]??"";
  const text=id==="horn"&&rig?rig+" · Honk!":captions[id];
  const who=document.createElement("b");who.textContent=caller;
  last.replaceChildren(who,text);lastFrom=from;
  live.replaceChildren(caller+" · "+text);
  if(racing||seat<0){
   remove(from);
   const el=document.createElement("div");el.className="bubble"+(seat<0?" reaction":"");
   el.append(who.cloneNode(true),text);
   feed.append(el);
   active.set(from,{el,seat,timer:window.setTimeout(()=>remove(from),2000)});
   if(!raf)position();
  }
  if(id==="horn"){
   const listener=racing?source.machine(source.listener()):undefined;
   try{horn(rig,distance(subject,listener),source.tone)}catch{/* Silent audio fallback. */}
  }
 }
 function reset(){
  keys.close();cancelAnimationFrame(raf);raf=0;live.textContent="";
  for(const id of active.keys())remove(id);
  for(const el of [bar,layer])el.classList.toggle("racing",racing);
 }
 function dispose(){
  abort.abort();reset();bar.remove();layer.remove();css.remove();
 }
 window.addEventListener("pagehide",e=>{if(!e.persisted)dispose()},{signal});
 return {
  bind(fn:typeof send){send=fn},
  lobby(info:{members:Member[],self:Member,machines:string[],host:number}){
   me=info.self;machines=info.machines;
   if(source.lobbyMachine){
    const drivers=info.members.filter(m=>m.seat>=0).sort((a,b)=>Number(b.id===info.host)-Number(a.id===info.host)||a.id-b.id);
    machines=[];drivers.forEach((m,i)=>machines[m.seat]=source.lobbyMachine!(i));
   }
   roster.clear();for(const m of info.members)if(!m.agent)roster.set(m.id,m);
   list();keys.role(me.seat<0);if(!lastFrom)placeholder();
   bar.hidden=false;
  },
  start(self:Member){
   racing=true;me=self;reset();keys.role(me.seat<0);
   document.body.append(bar);bar.hidden=false;placeholder();
  },
  end(){
   racing=false;reset();bar.hidden=true;keys.stop();
   source.before.before(bar);
  },
  hear,dispose
 };
}
export type RoomCalls=ReturnType<typeof mountCalls>;
