import {mountHighlight} from "../../highlights/player";
import {demoHighlight} from "../../highlights/demo";
import {resultTape} from "../../highlights/download";
import type {Result} from "../../net/client";
import {bot,DemoGame,planFor,nextBay,total,step,type Yard} from "./game";
import {framing} from "./camera";
import {createView} from "./view";
import {connectRoom} from "../../net/client";
import {authorize,credentials,rememberTicket} from "../../net/invite";
import type {Frame} from "../../net/protocol";
import {clamp} from "./numeric";

const $=(id:string)=>document.getElementById(id)!;
const query=new URLSearchParams(location.search),room=query.get("room");
const low=innerWidth<820||query.get("tier")==="low";
let results=false;
const screen=document.querySelector("canvas")!,draw=createView(screen,low);
let removePlay:(()=>void)|undefined;
let game=new DemoGame(planFor()),seat=0,held=0,tapped=0,live=false,watch=false,direct=true;
let sound:AudioContext|undefined,lastCall=-1,frame=0,now=0,carry=0,calls=0,lastHud=-10;
let tape:Frame[]=[],hashes:string[]=[];
const rig=["Wheel loader","Reach stacker","Flatbed","Telehandler"];
const names=game.state.machines.map(b=>rig[b.id%4]);
const codes:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,ShiftLeft:64,ShiftRight:64,KeyE:16,KeyR:128,KeyX:256};
function press(k:number){if(k&79)held|=k;else tapped|=k}
function input(){const n=held|tapped;tapped=0;return n}
window.onkeydown=e=>{if(!e.repeat&&live&&codes[e.code]){e.preventDefault();press(codes[e.code])}};
window.onkeyup=e=>{held&=~codes[e.code]};
window.onblur=()=>{held=tapped=0};
for(const el of document.querySelectorAll<HTMLButtonElement>("[data-key]")){
 const k=Number(el.dataset.key);
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);press(k)};
 el.onlostpointercapture=()=>{held&=~k};
}
function unlock(){sound??=new AudioContext();void sound.resume()}
function cue(brake:boolean){
 if(!sound)return;
 const ctx=sound,n=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
 osc.type=brake?"sawtooth":"triangle";osc.frequency.setValueAtTime(brake?940:113,n);
 osc.frequency.exponentialRampToValueAtTime(brake?280:28,n+.38);
 gain.gain.setValueAtTime(brake?.028:.24,n);gain.gain.exponentialRampToValueAtTime(.0001,n+.48);
 osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(n+.5);
}
function render(s:Yard,snap=false){
 calls=draw(s,seat,direct,snap);
 if(!snap&&!s.finished&&s.tick>=lastHud&&s.tick-lastHud<6&&lastCall===(s.calls.at(-1)?.tick??-1))return;
 lastHud=s.tick;
 const last=s.calls.at(-1),bay=nextBay(s);
 $("crew").textContent=seat<0?(framing(s,seat,direct,low).cut?"Collapse cam":direct?"Director  /  08 crews":"Following 01"):"0"+(seat+1)+"  /  "+names[seat];
 const falling=s.piles.some(p=>p.phase==="tip"),left=s.piles.filter(p=>p.phase!=="clear").length;
 $("job").textContent=!s.stacks?falling?"1/3  •  Stand clear":"1/3  •  Drive or E to pull":
  !s.shed?bay?"2/3  •  E  "+(bay.removed&256?"Cut supports":"Strip roof")+" 0"+(bay.id+1):"2/3  •  Settling":
  left?"3/3  •  R  Recover ×"+left:"3/3  •  Road clear";
 $("road").textContent=s.map.blocked?"BLOCKED":falling?"DROPPING":s.shed&&left?"LOADING":"OPEN";
 $("road").style.color=s.map.blocked?"#ff815e":"#88efc8";
 $("score").textContent=total(s)+" pts";
 $("clock").textContent=Math.ceil((10800-s.tick)/60)+" s left";
 $("call").hidden=!last||s.tick-last.tick>125;
 if(last&&last.tick!==lastCall){
  lastCall=last.tick;$("call").textContent=last.text+(last.points?"   "+(last.points>0?"+":"")+last.points:"");
  if(last.kind==="collapse"||last.kind==="drop"||last.kind==="brake")cue(last.kind==="brake");
 }
}
function show(...ids:string[]){
 for(const btn of document.querySelectorAll("nav button:not(.watch-play)"))(btn as HTMLElement).hidden=!ids.includes(btn.id);
}
function finish(reason:string,result?:Result,ticket?:string){
 live=false;cancelAnimationFrame(frame);render(game.state,true);$("panel").hidden=false;$("hud").hidden=true;
 $("title").textContent=game.state.finished?"Yard clear":"Shift ended";
 const s=game.state;
 results=true;
 $("brief").textContent=(s.finished?"All three jobs complete":reason)+" · "+total(s)+" pts";
 const row=(label:string,t:number)=>(t?"✓ ":"— ")+label.padEnd(22)+(t?(t/60).toFixed(1)+" s":"Pending");
 const points=(label:string,n:string)=>label.padEnd(24)+n;
 $("roster").textContent=[row("01  Drop five stacks",s.stacks),row("02  Strip the shed",s.shed),row("03  Clear the road",s.finished),
  "",points("Crew",String(s.crew)),points("Time bonus","+"+s.bonus),points("Safety faults","−"+s.faults),points("Total",total(s)+" pts")].join("\n");
 show("again","save");
 removePlay?.();
 if(!room||result?.play&&ticket&&result.round&&reason==="finish"&&!result.split){
  removePlay=mountHighlight($("start").parentElement!,async signal=>{
   const data=room?await resultTape(room,ticket!,result!.round!,signal):{plan:game.plan,frames:tape,hashes,log:[]};
   return demoHighlight(data,signal,screen,(replay,i,snap)=>draw(replay.state,i,true,snap),
    ()=>draw(game.state,seat,direct,true),result?.play);
  },$("start") as HTMLButtonElement);
 }
}
function loop(t:number){
 if(!live)return;
 if(!room){
  carry+=clamp(t-now,0,120);now=t;
  while(carry>=1000/60&&!game.done){
   carry-=1000/60;
   const key=watch?bot(game.state,0):input();
   if(game.tick%3===0)tape.push({seq:game.tick/3,idle:0,keys:[[0,0,0]]});
   tape[tape.length-1].keys[0][game.tick%3]=key;
   step(game.state,game.state.machines.map(b=>b.id?bot(game.state,b.id):key));
   hashes.push(game.fingerprint());
  }
 }
 render(game.state);
 if(!room&&game.done){
  while(game.tick%3){step(game.state,game.state.machines.map(b=>b.id?bot(game.state,b.id):0));hashes.push(game.fingerprint())}
  return finish(game.state.finished?"Road open and all bays settled":"Time expired");
 }
 frame=requestAnimationFrame(loop);
}
function begin(){
 removePlay?.();removePlay=undefined;
 $("status").textContent="";results=false;held=tapped=carry=0;lastCall=-1;lastHud=-10;
 $("panel").hidden=true;$("hud").hidden=false;$("tools").hidden=seat<0;
 $("cam").textContent=direct?"Follow crew":"Director";
 live=true;now=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop);
}
$("cam").onclick=()=>{direct=!direct;$("cam").textContent=direct?"Follow crew":"Director"};
$("again").onclick=$("exit").onclick=()=>location.assign(location.pathname);
$("solo").onclick=()=>{unlock();direct=false;begin()};
$("watch").onclick=()=>{unlock();watch=true;seat=-1;begin()};
function download(blob:Blob){
 const a=document.createElement("a");a.download="demolition-day.json";a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
$("save").onclick=()=>download(new Blob([JSON.stringify({plan:game.plan,frames:tape,hashes,log:[]})],{type:"application/json"}));
$("host").hidden=location.protocol==="file:";
$("host").onclick=async()=>{
 try{
  const r=await fetch("/api/rooms",{method:"POST"});if(!r.ok)throw Error();
  const {room,host,crew}=await r.json();
  location.href=location.pathname+"?room="+room+"#ticket="+host+"&invite="+crew;
 }catch{$("brief").textContent="Rooms are unavailable. Drive solo or watch the crews."}
};
async function online(code:string){
 show("again");$("brief").textContent="Connecting to the yard…";
 const auth=await credentials(code);let ticket=auth.get("ticket")!;
 if(!ticket)throw Error("Expired invite");
 const client=connectRoom(code,ticket,input,{
  promoted:(value,invite)=>{ticket=value;if(invite)auth.set("invite",invite);auth.set("ticket",ticket);rememberTicket(code,auth)},
  lobby({members,host,self,loading,rematch}){
   const mine=self.id===host;
   ($("start") as HTMLButtonElement).disabled=!!loading.length;
   $("start").textContent=rematch?"Run it back":"Start shift";
   if(rematch&&results){
    $("status").textContent=mine?"Same crew • Ready for another shift?":"Waiting for the host to run it back";
    show(...mine?["start","save","again"]:["save","again"]);return;
   }
   $("brief").textContent=mine?"Invite your crew or start with bots.":self.seat<0?"Room full • Watching":"Waiting for the host";
   $("roster").textContent=members.map(m=>(m.seat<0?"Spectator":"0"+(m.seat+1)+"   "+names[m.seat])+(m.id===self.id?"   · You":"")).join("\n");
   show(...mine?["copy","start"]:["again"]);
  },
  start(me,race){if(!(race instanceof DemoGame))throw Error("Wrong mode");game=race as DemoGame;seat=me.seat;direct=seat<0;begin()},
  frame(){},end(r){finish(r.reason,r,ticket)}
 });
 $("copy").onclick=async()=>{
  const link=location.origin+location.pathname+"?room="+code+"#ticket="+auth.get("invite")+"&crew=1";
  try{await navigator.clipboard.writeText(link);$("copy").textContent="Copied"}catch{prompt("Crew link",link)}
 };
 $("start").onclick=()=>{unlock();client.start("demo","steady",false)};
 $("save").onclick=async()=>{
  const r=await fetch("/room/"+code+"/tape",{headers:authorize(ticket)});if(r.ok)download(await r.blob());
 };
}
render(game.state,true);
if(room)void online(room).catch(()=>{$("brief").textContent="Room unavailable. Ask for a fresh link."});
if(query.has("capture")&&!room){
 Object.assign(window,{demo:{
  seek(t:number){if(game.tick>t)game=new DemoGame(planFor());seat=-1;direct=true;$("panel").hidden=true;$("hud").hidden=false;
   while(game.tick<t)step(game.state,game.state.machines.map(b=>bot(game.state,b.id)));
   render(game.state,true);return {tick:game.tick,calls,chain:game.state.piles.map(p=>p.chain),shot:game.state.shot.tick,bays:game.state.bays.map(b=>b.start)}},
  stats:()=>({tick:game.tick,calls,low})
 }});
}
