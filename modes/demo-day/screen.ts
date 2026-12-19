import {demoHighlight} from "../../highlights/demo";
import {mountHighlight} from "../../highlights/player";
import {resultTape} from "../../highlights/download";
import {loadSite} from "./load-site";
import {markedCut,rebind,rotation,roundSite,siteOf,structure,title,type Site} from "./sites";
import {DemoGame,nextBay,total} from "./game";
import {rivalPlan,crewName,verdict,bank,slot,progress,completed,elapsed,cutKey,type Pair,type Quay} from "./rivals";
import {shotFor,type Lens} from "./camera";
import {createView} from "./view";
import {demoCalls} from "../../hype/demo";
import {connectRoom,type Result} from "../../net/client";
import {authorize,credentials,rememberTicket} from "../../net/invite";
import type {Frame} from "../../net/protocol";
import {clamp} from "./numeric";

const $=(id:string)=>document.getElementById(id)!;
const query=new URLSearchParams(location.search),room=query.get("room");
const low=innerWidth<820||query.get("tier")==="low";
let results=false;
const screen=document.querySelector("canvas")!,draw=createView(screen,low);
let removePlay:(()=>void)|undefined,epoch=0;
const picker=$("site") as HTMLSelectElement;
const embedded=$("bake")?.dataset.site??"shed";
const initial=location.protocol==="file:"?embedded:query.get("building");
picker.value=rotation.find(id=>id===initial)??"shed";
const seed=query.has("capture")?5312:crypto.getRandomValues(new Uint32Array(1))[0];
let game=new DemoGame(rivalPlan(seed)),seat=0,held=0,tapped=0,live=false,watch=false;
let side=0,id=-1,lens:Lens="race";
let sound:AudioContext|undefined,lastCall=-1,frame=0,now=0,carry=0,calls=0,lastHud=-10;
let tape:Frame[]=[],hashes:string[]=[];
const rig=["Wheel loader","Reach stacker","Flatbed","Telehandler"];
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
const seconds=(n:number)=>(n/60).toFixed(3)+" s";
const lensLabel={race:"Wide",auto:"Director",amber:"Amber",tide:"Tide",photo:"Photo",reel:"Replay"};
let lastPhoto=0;
const history:string[]=[],clips:string[][]=[[],[]],best=[-1,-1];
function sample(){
 if(!game.pair||game.tick%3)return;
 // Keep enough lead-in for the full domino, then follow every span to rest.
 if(game.pair.every(q=>q.shed))return;
 history.push(JSON.stringify(game.pair));if(history.length>44)history.shift();
 game.pair.forEach((q,i)=>{
  const lead=q.calls.find(c=>c.kind==="collapse");
  if(lead&&lead.tick!==best[i]){
   best[i]=lead.tick;clips[i]=history.slice();
  }else if(lead&&q.tick<=lead.tick+(q.buildingId==="shed"?36:117))clips[i].push(history[history.length-1]);
 });
}
function render(snap=false){
 const pair=game.pair!;
 const view=shotFor(pair,lens,side,id,innerWidth<innerHeight*.85);
 const focus=seat<0?view.focus:side,q=pair[focus],other=pair[1-focus],last=q.calls.at(-1);
 calls=draw(pair,side,id,lens,snap);
 if(!snap&&!game.done&&q.tick>=lastHud&&q.tick-lastHud<4&&lastCall===(last?.tick??-1))return;
 lastHud=q.tick;
 pair.forEach((p,i)=>{
  $("bar"+i).style.width=(progress(p)*100/3)+"%";
  $("stage"+i).textContent=p.finished?seconds(elapsed(p)):["1 / Stacks","2 / "+title[siteOf(p)],"3 / Road"][completed(p)];
 });
 $("crew").textContent=crewName(focus)+"  /  "+(seat<0?view.cut?"Collapse cam":lensLabel[lens]:rig[id]);
 $("crew").classList.toggle("tide",focus===1);
 const falling=q.piles.some(p=>p.phase==="tip"),left=q.piles.filter(p=>p.phase!=="clear").length,bay=nextBay(q);
 const site=siteOf(q),cut=markedCut(q);
 $("job").textContent=!q.stacks?falling?"Stand clear":"W • Drive or E • Pull":
  !q.shed&&site!=="shed"?cut?(cut.key===16?"E":"X")+" • "+cut.name+" 0"+(cut.i+1):title[site]+" settling":
  !q.shed?bay?(cutKey(q)===16?"E":"X")+" • "+(bay.removed&256?"Cut supports":"Strip roof")+" 0"+(bay.id+1):"Shed settling":
  left?"R • Recover ×"+left:"Road clear";
 $("road").textContent=q.map.blocked?"BLOCKED":falling?"DROPPING":q.shed&&left?"LOADING":"OPEN";
 $("road").style.color=q.map.blocked?"#ff815e":"#88efc8";
 $("score").textContent=total(q)+" pts"+(q.penalty?" +"+q.penalty/60+"s":"");
 $("clock").textContent=Math.floor(game.tick/3600)+":"+String(Math.floor(game.tick/60)%60).padStart(2,"0")+"."+Math.floor(game.tick%60/6);
 const hero=q.calls.find(c=>c.kind==="collapse"&&c.points===300&&q.tick-c.tick<114);
 const rival=other.stacks>0&&q.tick-other.stacks<110&&!(last&&last.points<0&&q.tick-last.tick<60);
 $("call").hidden=!hero&&!rival&&(!last||q.tick-last.tick>110);
 if(last&&last.tick!==lastCall){
  lastCall=last.tick;
  if(last.kind==="collapse"||last.kind==="drop"||last.kind==="brake")cue(last.kind==="brake");
 }
 $("call").textContent=hero?crewName(focus)+" • "+hero.text:rival?crewName(1-focus)+" • They're on the "+title[site].toLowerCase()+"!":last?last.text+(last.points?"  "+(last.points>0?"+":"")+last.points:""):"";
 $("cam").textContent=lensLabel[lens]+"  /  Switch";
}
function show(...ids:string[]){
 for(const btn of document.querySelectorAll("nav button:not(.watch-play)"))(btn as HTMLElement).hidden=!ids.includes(btn.id);
}
function film(tag:string,text:string,replay=false){
 $("film").hidden=false;$("film").classList.toggle("replay",replay);
 $("tag").textContent=tag;$("caption").textContent=text;
}
function photos(pair:Pair){
 const result=verdict(pair);
 draw(pair,side,-1,"photo",true);
 film("Photo finish  /  "+(result.gap===1?"1 tick":seconds(result.gap)),
  (result.winner<0?"Dead heat":crewName(result.winner)+" wins")+"\nAmber  "+seconds(elapsed(pair[0]))+"  /  Tide  "+seconds(elapsed(pair[1])));
}
function finish(reason:string,checked?:Result,ticket?:string){
 ++epoch;
 live=false;cancelAnimationFrame(frame);render(true);$("hud").hidden=true;
 const pair=game.pair!,result=verdict(pair),lead=result.winner;
 results=true;
 $("panel").classList.add("results");$("panel").hidden=false;
 $("title").textContent=lead>=0?crewName(lead)+" wins":result.photo?"Dead heat":"Shift ended";
 $("brief").textContent=!result.done?reason:result.photo?"Photo finish • "+seconds(result.gap)+" apart":"Fastest adjusted time wins";
 $("roster").textContent="";
 const row=(name:string,get:(q:Quay)=>string)=>"<tr><td>"+name+"</td>"+pair.map(q=>"<td>"+get(q)+"</td>").join("")+"</tr>";
 $("card").hidden=false;
 $("card").innerHTML="<thead><tr><th>Job</th><th>Amber</th><th>Tide</th></tr></thead><tbody>"+
  row("Stacks",q=>q.stacks?seconds(q.stacks):"—")+row(title[siteOf(pair[0])],q=>q.shed?seconds(q.shed):"—")+
  row("Road",q=>q.finished?seconds(q.finished):"DNF")+row("Points",q=>String(total(q)))+
  row("Faults",q=>q.incidents+"  (+"+q.penalty/60+" s)")+row("Adjusted",q=>q.finished?seconds(elapsed(q)):"DNF")+"</tbody>";
 show("again","save",!room&&clips[lead<0?0:lead].length?"reel":"");
 if(room&&ticket&&checked?.round&&checked.play&&reason==="finish"&&!checked.split){
  const winner=lead===1?1:0,host=checked.play,round=checked.round;
  const cue=pair[winner].calls.find(c=>c.kind==="collapse"&&c.tick===host.tick);
  const again=$("start") as HTMLButtonElement;
  removePlay=mountHighlight(again.parentElement!,async signal=>{
   const data=await resultTape(room,ticket,round,signal);
   const clip=await demoHighlight(data,signal,screen,(replay,_seat,snap)=>{
    const banks=replay.pair!;
    if(!cue||Math.abs(replay.tick-cue.tick)>140)return void draw(banks,winner,-1,"race",snap);
    // Point a separate view at the verified cue without mutating replay hashes.
    const view:Pair=[...banks];
    view[winner]={...banks[winner],shot:{tick:cue.tick,x:cue.x,z:cue.z}};
    draw(view,winner,-1,"reel",snap);
   },()=>draw(pair,side,-1,"photo",true),host);
   if(!clip)return;
   const name=crewName(winner)+(cue?" • "+cue.text:"");
   return {...clip,moment:{...clip.moment,caption:name+"  /  "+clip.moment.caption}};
  },again);
 }
 if(result.photo){
  photos(pair);$("panel").hidden=true;
  lastPhoto=window.setTimeout(()=>{$("film").hidden=true;$("panel").hidden=false},2300);
 }
}
$("reel").onclick=()=>{
 const winner=verdict(game.pair!).winner,first=winner<0?0:winner;
 const order=[first,1-first].filter(i=>clips[i].length);
 if(!order.length)return;
 $("panel").hidden=true;
 let start=performance.now(),part=0;
 function play(t:number){
  const i=order[part],n=Math.floor((t-start)/60);
  if(n>=clips[i].length){
   if(++part===order.length){
    $("film").hidden=true;$("panel").hidden=false;draw(game.pair!,side,-1,"photo",true);return;
   }
   start=t;
  }else{
   const pair=JSON.parse(clips[i][Math.max(0,n)]) as Pair;
   pair.forEach(rebind);
   // Keep the lens on the winning collapse for its entire lead-in.
   const at=game.pair![i].calls.find(c=>c.kind==="collapse");
   if(at)pair[i].shot={tick:at.tick,x:at.x,z:at.z};
   film("Collapse replay  /  "+(part+1)+" of "+order.length,crewName(i)+" • "+(game.pair![i].calls.find(c=>c.kind==="collapse")?.text??"Best drop"),true);
   draw(pair,i,-1,"reel",true);
  }
  frame=requestAnimationFrame(play);
 }
 frame=requestAnimationFrame(play);
};
function localTick(){
 const inputs=[watch?0:input()];
 if(game.tick%3===0)tape.push({seq:game.tick/3,idle:0,keys:[[0,0,0]]});
 game.advance(inputs,watch?1:0);
 tape[tape.length-1].keys[0][(game.tick-1)%3]=inputs[0];hashes.push(game.fingerprint());sample();
}
function loop(t:number){
 if(!live)return;
 if(!room){
  carry+=clamp(t-now,0,120);now=t;
  while(carry>=1000/60&&!game.done){carry-=1000/60;localTick()}
  if(game.done){while(game.tick%3)localTick();return finish("Shift ended")}
 }
 render();frame=requestAnimationFrame(loop);
}
function begin(){
 $("choice").hidden=true;
 clearTimeout(lastPhoto);$("film").hidden=true;$("status").textContent="";
 history.length=clips[0].length=clips[1].length=0;best.fill(-1);
 results=false;held=tapped=carry=0;lastCall=-1;lastHud=-10;
 $("panel").hidden=true;$("hud").hidden=false;$("tools").hidden=seat<0;
 const index=game.plan.seats.indexOf(seat);
 side=index<0?0:bank(index,game.round);id=index<0?-1:slot(index);lens=seat<0?"auto":"race";
 live=true;now=performance.now();cancelAnimationFrame(frame);render(true);frame=requestAnimationFrame(loop);
}
$("cam").onclick=()=>{
 const modes:Lens[]=["race","auto","amber","tide"];
 lens=modes[(modes.indexOf(lens)+1)%modes.length];render(true);
};
$("again").onclick=$("exit").onclick=()=>location.assign(location.pathname);
function unavailable(){
 $("panel").hidden=false;$("hud").hidden=true;
 $("status").textContent="Couldn’t verify this building. Reload to try again.";
 if(room)show("again");
}
async function local(bots:boolean){
 unlock();
 const version=++epoch,site=picker.value as Site;
 if(location.protocol==="file:"&&site!==embedded){
  location.assign("Demolition-Day"+(site==="shed"?"":"-"+site)+".html?play="+(bots?"bots":"solo"));return;
 }
 $("status").textContent="Preparing "+title[site].toLowerCase()+"…";
 try{
  await loadSite(site);
  if(version!==epoch)return;
  game=new DemoGame(rivalPlan(seed,[0],1,site));watch=bots;seat=bots?-1:0;begin();
 }catch{if(version===epoch)unavailable()}
}
$("solo").onclick=()=>void local(false);
$("watch").onclick=()=>void local(true);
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
 $("choice").hidden=true;show("again");$("brief").textContent="Connecting to the yard…";
 const auth=await credentials(code);let ticket=auth.get("ticket")!;
 if(!ticket)throw Error("Expired invite");
 const client=connectRoom(code,ticket,input,{
  calls:demoCalls(()=>game,()=>seat,rig,draw.anchor,()=>sound,unlock),
  promoted:(value,invite)=>{ticket=value;if(invite)auth.set("invite",invite);auth.set("ticket",ticket);rememberTicket(code,auth)},
  lobby({members,host,self,loading,rematch,round}){
   const mine=self.id===host;
   ($("start") as HTMLButtonElement).disabled=!!loading.length;
   $("start").textContent=rematch?"Run it back":"Start shift";
   const next=title[roundSite(round+Number(rematch))];
   if(rematch&&results){
    $("status").textContent=mine?"Next up • "+next+" • Crews swap sides":"Next up • "+next+" • Waiting for host";
    show(...mine?["start","save","again"]:["save","again"]);return;
   }
   $("status").textContent=next+" first • Shed → Silos → Deck → Portal";
   $("brief").textContent=mine?"Invite your crew or start with bots.":self.seat<0?"Room full • Watching":"Waiting for the host";
   const roster=members.filter(m=>m.seat>=0).sort((a,b)=>Number(b.id===host)-Number(a.id===host)||a.id-b.id);
   $("roster").textContent=members.map(m=>{
    const i=roster.indexOf(m);
    return (i<0?"Spectator":crewName(bank(i,round+Number(rematch)))+"   /   "+rig[slot(i)])+(m.id===self.id?"   · You":"");
   }).join("\n");
   show(...mine?["copy","start"]:["again"]);
  },
  start(me,race){
   if(!(race instanceof DemoGame))throw Error("Wrong mode");
   removePlay?.();removePlay=undefined;clearTimeout(lastPhoto);
   live=false;cancelAnimationFrame(frame);$("film").hidden=true;
   game=race as DemoGame;seat=me.seat;
   const version=++epoch;
   $("status").textContent="Preparing "+title[siteOf(game.state)].toLowerCase()+"…";
   void loadSite(siteOf(game.state)).then(()=>{if(version===epoch)begin()}).catch(()=>{if(version===epoch)unavailable()});
  },
  frame(){},end(r){
   if(!live){++epoch;unavailable();return}
   finish(r.reason,r,ticket);
  }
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
render(true);
if(room)void online(room).catch(()=>{$("brief").textContent="Room unavailable. Ask for a fresh link."});
else if(query.has("play"))void local(query.get("play")==="bots");
if(query.has("capture")&&!room)void loadSite(picker.value as Site).then(()=>{
 game=new DemoGame(rivalPlan(seed,[0],1,picker.value as Site));
 Object.assign(window,{demo:{
  seek(t:number,mode:Lens="race"){
   if(game.tick>t)game=new DemoGame(game.plan);
   seat=id=-1;lens=mode;$("panel").hidden=true;$("hud").hidden=false;$("film").hidden=true;
   while(game.tick<t&&!game.done)game.advance([0],1);
   render(true);
   if(game.done){$("hud").hidden=true;photos(game.pair!)}
   return {tick:game.tick,calls,chain:game.pair!.map(q=>q.piles[4].chain),...verdict(game.pair!)};
  },stats:()=>({tick:game.tick,calls,low,building:game.state.buildingId})
 }});
}).catch(unavailable);
