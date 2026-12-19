import {DemoGame,nextBay,total} from "../modes/demo-day/game";
import {bank,crewName,cutKey,elapsed,progress,slot,verdict,type Quay} from "../modes/demo-day/rivals";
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
function paint(game:DemoGame,side:number,id:number,snap:boolean){
 if(game.pair)draw(game.pair,side,id,id<0?"auto":side?"tide":"amber",snap);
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
export function mountDemo(root:HTMLElement,game:DemoGame,seat:number,low:boolean){
 const index=game.plan.seats.indexOf(seat),watch=index<0;
 const side=game.pair&&!watch?bank(index,game.round):0,id=watch?-1:game.pair?slot(index):seat;
 const panel=document.createElement("div");panel.className="night-quay";
 panel.innerHTML=`<style>
 .night-quay{position:fixed;inset:0;pointer-events:none}
 .night-quay header,.night-quay footer{position:absolute;left:50%;transform:translateX(-50%);width:max-content;max-width:96%;background:#091925ed;text-align:center;border-radius:8px;padding:9px 14px;font-size:clamp(12px,2.6vw,15px)}
 .night-quay header{top:max(8px,env(safe-area-inset-top));border-top:3px solid #ffac50}
 .night-quay b{color:#ffbd6d}.night-quay footer{bottom:max(10px,env(safe-area-inset-bottom))}
 #net .night-quay nav{display:none}
 @media(any-pointer:coarse),(max-width:820px){
 .night-quay footer{width:min(96vw,540px);padding:5px}.night-quay footer span{display:none}
 #net .night-quay nav{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;pointer-events:auto}
 #net .night-quay button{min-height:44px;padding:5px 1px;font-size:13px;background:#1c3949}
 #net .night-quay button:active{background:#29756b}}
 </style><header><strong></strong><div></div><b></b></header>
 <footer><span>WASD drive · Shift lift · E / X pull or cut · R recover</span><nav></nav></footer>`;
 const crew=panel.querySelector("strong")!,score=panel.querySelector("div")!,job=panel.querySelector("b")!;
 const controller=new AbortController(),{signal}=controller;
 const held=new Map<string,number>();
 let tap=0,raf=0,first=true,unavailable=false;
 function press(key:string,k:number){if(k&game.heldMask)held.set(key,k);else tap|=k}
 if(watch)panel.querySelector("footer")!.remove();
 else{
  window.addEventListener("keydown",e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||!codes[e.code])return;
   e.preventDefault();if(!e.repeat)press(e.code,codes[e.code]);
  },{capture:true,signal});
  window.addEventListener("keyup",e=>held.delete(e.code),{signal});
  function release(){held.clear();tap=0}
  window.addEventListener("blur",release,{signal});
  document.addEventListener("visibilitychange",release,{signal});
  for(const [label,k] of [["←",4],["→",8],["↓",2],["↑",1],["Lift",64],["E · Pull",16],["X · Pull",256],["Recover",128]] as const){
   const btn=document.createElement("button");btn.textContent=label;
   btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);press(String(e.pointerId),k)};
   btn.onlostpointercapture=e=>held.delete(String(e.pointerId));
   panel.querySelector("nav")!.append(btn);
  }
 }
 function render(){
  raf=0;
  const q=game.pair?.[side]??game.state;
  crew.textContent=(game.pair?(watch?"Rival quays":crewName(side)):"Co-op")+" / "+(watch?"Watching":q.machines[id].rig);
  score.textContent=Math.ceil((game.plan.limit-game.tick)/60)+" s · "+(game.pair?
   "Amber "+stage(game.pair[0])+" · Tide "+stage(game.pair[1]):total(q)+" crew points");
  const bay=nextBay(q);
  job.textContent=watch?"":q.finished?"Road clear":!q.stacks?q.piles.some(p=>p.phase==="tip")?"Stand clear":"W drive · E pull":
   q.shed?"R · Recover loads":!bay?"Shed settling":(game.pair&&cutKey(game.pair[side])===256?"X":"E")+" · "+(bay.removed&256?"Cut supports":"Strip roof");
  if(!unavailable)try{
   if(first)attach(panel,low);
   paint(game,side,id,first);first=false;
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
