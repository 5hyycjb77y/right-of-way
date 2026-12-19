import {DemoGame} from "../modes/demo-day/game";
import {bank,slot,crewName,cutKey,verdict,elapsed,progress} from "../modes/demo-day/rivals";
import type {Lens} from "../modes/demo-day/camera";
import {createView} from "../modes/demo-day/view";
import {demoHighlight} from "../highlights/demo";
import type {Play} from "../highlights/tape";
import type {RoomGame} from "../net/game";
import type {Member,Tape} from "../net/protocol";
import styles from "./quays.css";

const controls:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,
 ShiftLeft:64,ShiftRight:64,KeyE:16,KeyR:128,KeyX:256};
const rigs=["Wheel loader","Reach stacker","Flatbed","Telehandler"];
const seconds=(n:number)=>(n/60).toFixed(1)+" s";

export function assignments(members:Member[],host:number,round:number){
 const order=members.filter(m=>m.seat>=0).sort((a,b)=>Number(b.id===host)-Number(a.id===host)||a.id-b.id);
 const seats=order.map(m=>m.seat);
 for(let i=0;i<8;i++)if(!seats.includes(i))seats.push(i);
 return Array.from({length:8},(_,seat)=>{
  const index=seats.indexOf(seat);
  return crewName(bank(index,round))+" · "+rigs[slot(index)];
 });
}

// One renderer per room, also lent to the verified tape player. The normal
// lobby owns the connection, start button, result card and rematch throughout.
export class Quays {
 readonly DemoGame=DemoGame;
 readonly assignments=assignments;
 private winner=0;
 live=false;
 private stage=document.createElement("section");
 private screen=document.createElement("canvas");
 private draw?:ReturnType<typeof createView>;
 private held=0;
 private taps=0;
 private frame=0;
 private game?:DemoGame;
 private seat=-1;
 private lens:Lens="race";
 constructor(private low:boolean,signal:AbortSignal){
  const stage=this.stage;
  stage.id="activity-quays";stage.hidden=true;
  stage.innerHTML='<style>'+styles+'</style><header><strong>Amber</strong><time></time><strong>Tide</strong></header>'+
   '<div class="orders"><b></b><span></span></div><button class="camera">Camera</button><footer></footer>';
  stage.prepend(this.screen);
  const change=stage.querySelector("button")!;
  change.onclick=()=>{
   const lenses:Lens[]=["race","amber","tide","auto"];
   this.lens=lenses[(lenses.indexOf(this.lens)+1)%lenses.length];
   change.textContent="View · "+(this.lens==="race"?"Both":this.lens);
  };
  const press=(k:number)=>{if(k&79)this.held|=k;else this.taps|=k};
  for(const [key,label] of [[4,"◀"],[8,"▶"],[2,"↓"],[1,"↑"],[64,"Lift"],[16,"E"],[256,"X"],[128,"Recover"]] as const){
   const button=document.createElement("button");
   button.textContent=label;button.dataset.key=String(key);
   button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);press(key)};
   button.onlostpointercapture=()=>{this.held&=~key};
   stage.querySelector("footer")!.append(button);
  }
  window.addEventListener("keydown",e=>{
   if(!this.live||this.seat<0||!controls[e.code]||e.metaKey||e.ctrlKey||e.altKey)return;
   e.preventDefault();if(!e.repeat)press(controls[e.code]);
  },{signal});
  window.addEventListener("keyup",e=>{this.held&=~controls[e.code]},{signal});
  const clear=()=>{this.held=this.taps=0};
  window.addEventListener("blur",clear,{signal});
  document.addEventListener("visibilitychange",clear,{signal});
  signal.addEventListener("abort",()=>{this.stop();stage.remove()},{once:true});
 }
 input(){const keys=this.held|this.taps;this.taps=0;return this.seat<0?0:keys}
 start(me:Member,game:RoomGame){
  if(!(game instanceof DemoGame))return false;
  if(!game.pair)throw Error("Rival quays required");
  const stage=this.stage;
  this.game=game;this.seat=me.seat;this.held=this.taps=0;
  this.lens=me.seat<0?"auto":"race";
  stage.querySelector("button")!.textContent=me.seat<0?"View · Director":"View · Both";
  stage.querySelector("footer")!.hidden=me.seat<0;
  if(!stage.isConnected)document.body.append(stage);
  stage.hidden=false;this.live=true;
  this.draw??=createView(this.screen,this.low||innerWidth<820);
  const index=game.plan.seats.indexOf(me.seat);
  const side=index<0?0:bank(index,game.round),id=index<0?-1:slot(index);
  const tags=stage.querySelectorAll("strong"),clock=stage.querySelector("time")!;
  const title=stage.querySelector("b")!,order=stage.querySelector("span")!;
  title.textContent=index<0?"Watching both quays":crewName(side)+" · "+rigs[id];
  let last=-1;
  const paint=()=>{
   const pair=game.pair!,q=pair[side];
   this.draw!(pair,side,id,this.lens,last<0);
   if(Math.floor(game.tick/6)!==last){
    last=Math.floor(game.tick/6);
    clock.textContent="R"+game.round+" · "+seconds(game.tick);
    pair.forEach((p,i)=>tags[i].textContent=crewName(i)+" "+Math.round(progress(p)*100/3)+"%");
    order.textContent=index<0?"First to clear the road wins":q.finished?"Road clear!":!q.stacks?"↑ / W · Tip the stacks":
     !q.shed?(cutKey(q)===16?"E":"X")+" · Cut the marked catch":"R · Recover the loads";
   }
   this.frame=requestAnimationFrame(paint);
  };
  cancelAnimationFrame(this.frame);paint();
  return true;
 }
 stop(){
  cancelAnimationFrame(this.frame);this.stage.hidden=true;this.live=false;
  const pair=this.game?.pair;this.game=undefined;
  if(!pair)return "";
  const {winner,photo}=verdict(pair);this.winner=winner===1?1:0;
  return (winner<0?photo?"Dead heat":"Shift ended":crewName(winner)+" wins")+" · "+
   pair.map((q,i)=>crewName(i)+" "+(q.finished?seconds(elapsed(q)):"DNF")).join(" / ");
 }
 async highlight(tape:Tape,play:Play,signal:AbortSignal){
  const clip=await demoHighlight(tape,signal,this.screen,(game,seat,snap)=>{
   const pair=game.pair!,side=this.winner;
   this.draw!(pair,side,seat,side?"tide":"amber",snap);
  },()=>{},play);
  if(clip&&!signal.aborted)window.rowActivity?.session?.share(clip.moment.caption,signal);
  return clip;
 }
}
