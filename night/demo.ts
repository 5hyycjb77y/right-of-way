import type {Lens} from "../modes/demo-day/camera";
import type {YardRadio} from "../sound";
import {order} from "../modes/demo-day/order";
import {siteOf,title} from "../modes/demo-day/sites";
import {DemoGame,total} from "../modes/demo-day/game";
import {bank,crewName,elapsed,progress,slot,verdict,type Quay} from "../modes/demo-day/rivals";
import {createView} from "../modes/demo-day/view";
import {demoLog,observeDemo} from "../highlights/demo";
import {tapeHighlight,type Play} from "../highlights/tape";
import type {Observation} from "../highlights/pick";
import type {Tape} from "../net/protocol";
import type {QualityPreset} from "../render/quality";

export {DemoGame};
const time=(ticks:number)=>(ticks/60).toFixed(3)+" s";
export function demoResult(game:DemoGame){
 if(!game.pair)return (game.state.finished?"Road cleared in "+time(game.state.finished):"Shift ended")+" · "+total(game.state)+" crew points";
 const {winner,photo}=verdict(game.pair);
 const title=winner>=0?crewName(winner)+" wins":photo?"Dead heat":"Time up";
 return [title,...game.pair.map((q,i)=>crewName(i)+" "+(q.finished?time(elapsed(q)):"DNF"))].join(" · ");
}

// The existing quay view owns a window resize listener. Keep one full-size
// canvas across rounds and lend it to the replay dialog while it is open.
let screen:HTMLCanvasElement,draw:ReturnType<typeof createView>;
function attach(parent:HTMLElement,low:boolean){
 if(!screen){
  screen=document.createElement("canvas");
  screen.style.cssText="position:fixed;inset:0;width:100%;height:100%;pointer-events:none";
  screen.setAttribute("aria-hidden","true");
 }
 parent.prepend(screen);screen.style.visibility="visible";
 draw??=createView(screen,low);
}
function park(){screen.style.visibility="hidden";document.body.append(screen)}
function paint(game:DemoGame,side:number,id:number,snap:boolean,lens?:Lens){
 if(game.pair)draw(game.pair,side,id,lens??(id<0?"auto":side?"tide":"amber"),snap);
 else{
  // The amber lens renders only the near bank. Supply a view of the shared
  // yard, leaving the eight-seat co-op state and its fingerprint untouched.
  const quay={...game.state,seed:game.plan.seed,penalty:0,incidents:0};
  draw([quay,quay],0,id,"amber",snap);
 }
}
export function demoHighlight(tape:Tape,host:Play,tier:QualityPreset|"auto",signal:AbortSignal){
 const rows:Observation[]=[];
 let side=0;
 return tapeHighlight(tape,()=>new DemoGame(tape.plan),game=>{
  // The winning bank isn't known yet at the start of the replay window.
  if(game.pair&&verdict(game.pair).winner===1)side=1;
  return demoLog(game,rows);
 },(canvas,game,moment)=>{
  attach(canvas.parentElement!,tier==="low"||innerWidth<820);canvas.remove();
  let first=true;
  return {paint(){paint(game,side,moment.seat,first);first=false},close:park};
 },signal,host,game=>observeDemo(game,rows));
}

const codes:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,
 ShiftLeft:64,ShiftRight:64,KeyE:16,KeyR:128,KeyX:256};
const stage=(q:Quay)=>q.finished?time(elapsed(q)):Math.floor(progress(q)*100/3)+"%"+(q.penalty?" +"+q.penalty/60+"s":"");
export function mountDemo(root:HTMLElement,game:DemoGame,seat:number,low:boolean,reduced:boolean,radio:YardRadio){
 const index=game.plan.seats.indexOf(seat),watch=index<0;
 const side=game.pair&&!watch?bank(index,game.round):0,id=watch?-1:game.pair?slot(index):seat;
 const panel=document.createElement("section");panel.id="activity-quays";
 panel.innerHTML=`<style>
 #activity-quays{position:fixed;inset:0;pointer-events:none;font:bold 14px/1.3 system-ui;--deck:#081a27ed;--gold:#ffc06a;--mint:#79f6da;--foot:12px}
 #activity-quays header,#activity-quays footer{position:absolute;left:max(10px,var(--al,env(safe-area-inset-left)));right:max(10px,var(--ar,env(safe-area-inset-right)));display:flex;justify-content:center;gap:6px;align-items:center}
 #activity-quays header{top:max(9px,var(--at,env(safe-area-inset-top)))}
 #activity-quays header>*{border-radius:7px;background:var(--deck);padding:7px 12px}
 #activity-quays header strong{position:relative;min-width:min(22vw,154px);text-align:center;color:var(--gold);overflow:hidden}
 #activity-quays strong:last-child{color:var(--mint)}
 #activity-quays strong:after{position:absolute;content:"";inset:auto 0 0;height:3px;background:currentColor;transform-origin:left;transform:scaleX(var(--done,0))}
 #activity-quays footer{bottom:max(8px,var(--ab,env(safe-area-inset-bottom)));flex-wrap:wrap}
 #activity-quays .orders,#activity-quays .camera{background:var(--deck);padding:9px 14px;border-radius:8px}
 #activity-quays .orders{border-left:4px solid var(--gold);font-size:13px}
 #activity-quays .orders b{color:#b4cbd8}
 #activity-quays .orders span{display:block;font-size:17px;color:var(--gold)}
 #activity-quays button{pointer-events:auto;min-height:44px;font:bold 14px system-ui;color:white;padding:7px;background:#102d40eb}
 #activity-quays button[data-next]{background:var(--gold);color:#081a27;box-shadow:0 0 0 2px #fff9dd}
 #activity-quays button:active{background:var(--mint);color:#081a27}
 #activity-quays output{position:absolute;top:17%;left:50%;transform:translateX(-50%);border-radius:5px;background:var(--deck);color:var(--mint);padding:6px 12px;text-align:center;white-space:nowrap;font-size:clamp(12px,2vw,18px)}
 #activity-quays output:empty,#activity-quays nav{display:none}
 @media(any-pointer:coarse),(max-width:820px){
 #activity-quays nav{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;width:100%;max-width:700px;flex-basis:100%}
 #activity-quays footer{max-width:710px;margin:auto}
 #activity-quays button{font-size:12px;padding:3px}
 #activity-quays .orders,#activity-quays .camera{padding:5px 8px}
 #activity-quays .orders span{font-size:14px}
 #activity-quays header>*{font-size:11px;padding:6px}
 }
 @media(max-width:520px){#activity-quays nav{grid-template-columns:repeat(4,1fr)}}
 @media(max-width:1060px){
 body:has(.hype.bar.racing) #activity-quays header{top:calc(max(14px,var(--at,env(safe-area-inset-top))) + 50px)}
 body:has(.hype.bar.racing) #activity-quays output{top:max(112px,18%)}
 }
 @media(max-width:374px){body:has(.hype.bar.racing) #activity-quays header{top:12px}}
 @media(max-height:460px){#activity-quays nav{grid-template-columns:repeat(8,1fr)}
 #activity-quays .orders b{margin-right:8px}#activity-quays .orders span{display:inline}
 #activity-quays .orders{font-size:11px}#activity-quays footer{gap:4px}#activity-quays output{top:14%}}
 </style><header><strong></strong><time></time><strong></strong></header><output></output>
 <footer><div class="orders"><b></b><span></span></div><button class="camera"></button><nav aria-label="Machine controls"></nav></footer>`;
 const crew=panel.querySelector("b")!,job=panel.querySelector("span")!,clock=panel.querySelector("time")!;
 const scores=panel.querySelectorAll("strong"),notice=panel.querySelector("output")!,camera=panel.querySelector("button")!;
 const lenses:Lens[]=["race","amber","tide","auto"];
 let lens:Lens=watch?"auto":reduced?"race":side?"tide":"amber";
 const label=()=>camera.textContent="View · "+({race:"Both",auto:"Director",amber:"Amber",tide:"Tide",photo:"Photo",reel:"Play"})[lens];
 camera.hidden=!game.pair;label();
 camera.onclick=()=>{lens=lenses[(lenses.indexOf(lens)+1)%lenses.length];label()};
 const controller=new AbortController(),{signal}=controller;
 const held=new Map<string,number>(),buttons=new Map<number,HTMLButtonElement>();
 let tap=0,raf=0,first=true,unavailable=false,heard=game.tick;
 function press(key:string,k:number){if(k&game.heldMask)held.set(key,k);else tap|=k}
 if(watch)panel.querySelector("nav")!.remove();
 else{
  window.addEventListener("keydown",e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||!codes[e.code])return;
   e.preventDefault();if(!e.repeat)press(e.code,codes[e.code]);
  },{capture:true,signal});
  window.addEventListener("keyup",e=>held.delete(e.code),{signal});
  function release(){held.clear();tap=0}
  window.addEventListener("blur",release,{signal});
  document.addEventListener("visibilitychange",release,{signal});
  for(const [label,k] of [["←",4],["→",8],["↓",2],["↑",1],["Lift",64],["E",16],["X",256],["Recover",128]] as const){
   const btn=document.createElement("button");btn.textContent=label;buttons.set(k,btn);
   btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);press(String(e.pointerId),k)};
   btn.onlostpointercapture=e=>held.delete(String(e.pointerId));
   btn.onclick=e=>{if(e.detail===0&&!(k&game.heldMask))press("keyboard",k)};
   panel.querySelector("nav")!.append(btn);
  }
 }
 function render(){
  raf=0;
  const q=game.pair?.[side]??game.state;
  const site=title[siteOf(q)],current=order(q);
  const name=watch?"Watching":["Wheel loader","Reach stacker","Flatbed","Telehandler"][id%4];
  crew.textContent=(game.pair?watch?"Rival quays":crewName(side):"Co-op")+" · "+name;
  clock.textContent=site+" · "+Math.ceil((game.plan.limit-game.tick)/60)+" s";
  if(game.pair)game.pair.forEach((p,i)=>{
   scores[i].textContent=crewName(i)+" "+stage(p);
   scores[i].style.setProperty("--done",String(progress(p)/3));
  });
  else{scores[0].textContent=total(q)+" pts";scores[1].textContent=q.map.blocked?"Blocked":"Open"}
  job.textContent=watch?"First to clear the road wins":current.key===16&&!q.stacks?"↑ Drive or E • Pull":current.text;
  for(const [key,b] of buttons)b.toggleAttribute("data-next",key===current.key);
  const event=q.calls.at(-1);
  notice.textContent=event&&q.tick-event.tick<85?event.text+(event.points>0?"  +"+event.points:""):"";
  notice.style.color=event&&event.points<0?"#ff977e":"";
  if(event&&event.tick>heard){
   heard=event.tick;
   if(event.kind==="collapse"||event.kind==="drop"){
    radio.introTone(112,32,.38,.16);
    if(!watch&&!reduced&&event.points>0)navigator.vibrate?.([24,26,42]);
   }else if(event.kind==="cut")radio.introTone(420,165,.08,.06);
  }
  if(!unavailable)try{
   if(first)attach(panel,low);
   paint(game,side,id,first,lens);first=false;
  }catch{
   unavailable=true;if(screen?.parentNode===panel)park();
  }
  if(unavailable)crew.textContent+=" · View unavailable";
 }
 function frame(){if(!raf&&!signal.aborted)raf=requestAnimationFrame(render)}
 root.append(panel);frame();
 return {frame,input(){let key=tap;tap=0;for(const k of held.values())key|=k;return key},
  close(){controller.abort();cancelAnimationFrame(raf);if(screen?.parentNode===panel)park();panel.remove()}};
}
