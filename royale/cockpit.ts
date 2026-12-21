let scoreLight:string|null|undefined;
function soundLighting(){return scoreLight===undefined?scoreLight=new URLSearchParams(location.search).get("lighting"):scoreLight}
import type {BotPace} from "../bot-pace";
import type {ToyboxRule} from "../toybox/rules";
import {loadMatchKit} from "../crew-assets";
import {newMatch} from "../spine/match";
import {roster} from "../spine/bots";
import {at} from "../spine/boarding";
import {createView} from "../view";
import {rigs} from "../prix/course";
import {Driven,seat,drivenTrace,replayInput} from "./driven";
import {R,final} from "./rules";
import {position,rank} from "./match";
import {nodes,posts,eta,tree,inward,path} from "./roads";
import {course} from "./course";
import {mapView,clock,crewName} from "./map";
import type {YardRadio} from "../sound";
import type {QualityPreset} from "../render/quality";
import {mountTouchControls,touchHelp,isTouchViewport} from "../web/touch";
import {isActionKey,rollingAction,rollingKeys,bearing} from "../web/actions";
import {recordRolling} from "../highlights/rolling";
import {mountHighlight} from "../highlights/player";

const ink="#081724ed",paper="#fff7ea",mint="#73f3cb",gold="#ffb347",muted="#b2c8d2",warn="#ff806c";
const keys=[["KeyW","KeyS","KeyA","KeyD","KeyE","KeyF"],["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Enter","Slash"]];
const definitions=R.roles.map(name=>name==="Mixer"?{...rigs[0],type:"mixer",name:"Transit mixer",cab:2900}:rigs.find(x=>x.type===name.toLowerCase())!);
export async function launchDriven(tier:QualityPreset|"auto",mode:string,pick:string,other:string,test:boolean,radio:YardRadio,
 // Online hook. The room supplies the seated match and owns all inputs and ticks.
 room?:{match:Driven,ready:(draw:(seat:number,map:boolean,watching:boolean)=>void,dispose:()=>void,anchor:ReturnType<typeof createView>["crewAnchor"])=>void},bots?:BotPace,toysMode?:ToyboxRule){
 const params=new URLSearchParams(location.search),seed=room?.match.seed??(Number(params.get("seed"))||384+Math.floor(Math.random()*64));
 let count=room?0:mode==="watch"?0:mode==="split"?2:1;
 const occupied:number[]=[];
 for(const id of [pick,other].slice(0,count)){
  let role=definitions.findIndex(d=>d.type===id);
  while(occupied.includes(seat(seed,role)))role=(role+1)%8;
  occupied.push(seat(seed,role));
 }
 const kit=loadMatchKit(),game=await newMatch(seed,undefined,undefined,undefined,{map:"works",mode:"yard-tag"});await kit;
 const world=game.m,actors=roster(),scene=document.getElementById("scene") as HTMLCanvasElement;
 const m=room?.match??new Driven(seed,occupied,true,bots,toysMode),track=course(m);
 if(!room&&!test)m.enableWheel();
 const tape=room||test||m.physical?undefined:recordRolling(m,bots,toysMode);
 const driver=tape??m;
 world.crews.splice(0,world.crews.length,...actors);world.state.rolling=track;
 actors.forEach((actor,i)=>{
  actor.def=definitions[m.crews[i].rig];actor.human=m.seats.includes(i);
  actor.pose=at(0,0);actor.mast=actor.def.mast?.loweredTop??0;
 });
 const view=createView(scene,tier,world);
 for(const id of ["hud","lobby"])document.getElementById(id)!.hidden=true;
 const root=document.createElement("section");root.id="drive";document.body.append(root);
 if(m.toybox)root.dataset.toys="toybox-2";
 root.innerHTML=`<style>
 #drive{position:fixed;inset:0;z-index:45;display:grid;place-items:center;pointer-events:none}
 #drive canvas{width:100%;height:100%;position:absolute;inset:0}
 #drive article{pointer-events:auto;position:relative;padding:clamp(20px,3vw,40px);max-width:min(740px,93vw);background:#081824f7;border-top:6px solid #ffb347;box-shadow:0 20px 90px #0009;max-height:94vh;overflow:auto}
 #drive h2{font:italic 900 clamp(36px,5.3vw,63px)/1 Helvetica;letter-spacing:-.05em;text-transform:uppercase;margin:16px 0}
 #drive small{font:bold 14px Menlo,monospace;color:#73f3cb}
 #drive p{font-size:16px;max-width:none;margin:13px 0}
 #drive .actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
 #drive .go{background:#ffb347;font-weight:800;color:#081824}#drive [hidden]{display:none}
 </style><canvas width="1440" height="900"></canvas><article hidden></article>`;
 const hud=root.querySelector("canvas")!,ctx=hud.getContext("2d")!,dialog=root.querySelector("article")!;
 const currentAction=()=>rollingAction(m,occupied[0],R.driven.stockWindow);
 const order=(code:string)=>driver.order(occupied[0],rollingKeys[code]);
 const pad=!count||test?undefined:mountTouchControls({
  blocked:()=>!running||!dialog.hidden||m.finished,
  action:currentAction,press:order,swipe:m.physical?undefined:side=>order(side<0?"KeyA":"KeyD"),
  map:()=>{showMap=!showMap},pause:()=>menu(),
  soundOn:()=>radio.enabled,sound:()=>{radio.setEnabled(!radio.enabled);return radio.enabled}
 });
 const compact=!!pad?.touch||!!room&&isTouchViewport();
 let lastPost="";
 const board=document.createElement("canvas");board.width=1440;board.height=900;const chart=mapView(board);
 let running=false,showMap=false,watch=occupied[0]??0,debt=0,prev=0,seen=0;
 const held=[0,0],yaw=Array(8).fill(NaN) as number[];
 const eyes=occupied.length?occupied:[watch];
 const hopCache=new Map<number,number>();
 function nextHop(a:number,goal:number):number|undefined{
  if(a===goal)return undefined;
  const k=(a<<12)|goal;
  let hop=hopCache.get(k);
  if(hop===undefined){hop=path(a,goal)[1]??-1;hopCache.set(k,hop)}
  return hop<0?undefined:hop;
 }
 function text(x:number,y:number,s:string,size=16,col=paper,max=1300,heavy=false){
  ctx.font=heavy?"italic 900 "+size+"px Helvetica":"bold "+size+"px Menlo,monospace";
  ctx.fillStyle=col;ctx.fillText(s,x,y,max);
 }
 function box(x:number,y:number,w:number,h:number,color=ink,r=8){
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
 }
 function observer(){
  if(!m.crews[watch].ko)return watch;
  return m.live.sort(rank)[0]?.i??watch;
 }
 function follow(){
  for(let j=1;j<=8;j++){const i=(watch+j)%8;if(!m.crews[i].ko){watch=i;break}}
 }
 function fullMap(x:number,w:number,seat:number){
  chart(m,observer(),m.frame/60-m.t,false,1);
  const g=board.getContext("2d")!;
  g.fillStyle="#091621";g.fillRect(0,660,1440,240);
  g.font="bold 24px Helvetica";g.fillStyle=mint;g.fillText(m.crews[seat].ko?"OUT  /  "+m.crews[seat].ko.toUpperCase()+"  ·  GAME RULE":"DISPATCH  /  LIVE MAP",36,704);
  g.font="bold 19px Menlo";g.fillStyle=paper;
  g.fillText(compact?"Tap the map again to return":room?"V  Follow next crew     TAB  Return to driving":"V  Follow next crew     TAB  Return to driving     ESC  Pause",36,754);
  const c=m.crews[observer()],p=c.offers[c.pick];
  g.fillText(crewName(c)+"   /   "+(c.done?"Receipt "+c.last.toFixed(2)+" s":p?.name??"Refuge")+"   /   "+c.score+" points",36,800);
  g.fillText("Mint stays inside · Wet roads set in 13 s · Game-rule route estimates assume empty lanes.",36,848);
  box(x,0,w,900,"#091621",0);const h=w/1.6;ctx.drawImage(board,x,(900-h)/2,w,h);
 }
 function hudPane(i:number,j:number,w:number){
  const wheel=m.wheelFor(i),c=m.crews[i],x=j*w,split=w<1000,a=c.trip?.b??c.at,goal=m.destination(c);
  const last=m.wave===final,closing=m.active!==final,until=(closing?R.phases[m.wave][1]:R.horn)-m.t;
  const now=m.frame/60,step=c.trip?.b??nextHop(a,goal);
  const dist=tree(a).dist[goal]+(c.trip?Math.hypot(position(c,now).x-nodes[a].x,position(c,now).y-nodes[a].y):0);
  ctx.save();ctx.translate(x,0);ctx.beginPath();ctx.rect(0,0,w,900);ctx.clip();
  box(20,20,split?242:310,92);text(36,49,"▰▰▰  LAST CREW ROLLING",15,mint,213);
  text(35,90,(count?"P"+(j+1):"WATCH")+"   "+crewName(c).toUpperCase(),26,paper,split?207:273,true);
  box(w-240,20,220,92);text(w-222,49,(closing?"EDGE":"HORN")+"  /  WAVE "+(m.wave+1)+" OF 5",15,muted,190);
  text(w-222,91,clock(until),37,until<10?warn:paper,124,true);text(w-109,87,c.score+" PT",19,gold,77);
  box(20,121,split?242:310,41);text(35,148,m.live.length+" IN   /   "+clock(m.t)+"   /   #"+(m.live.sort(rank).indexOf(c)+1),15,paper,split?212:280);
  let ko:typeof m.log[number]|undefined;
  for(let k=m.log.length-1;k>=0;k--){const e=m.log[k]!;if(m.t-e.t>=6)break;if(e.action==="knockout"){ko=e;break}}
  if(ko){box(20,173,344,62);text(35,198,"OUT   /   "+crewName(m.crews[ko.i]),17,warn);text(35,220,ko.detail.toUpperCase()+"  ·  GAME RULE",14,paper)}
  const p=c.offers[c.pick],name=c.detour?"DEPOT":c.renew?"KIOSK":c.escape&&(a!==inward||c.trip)?"RETURN TO EAST":c.done&&!c.trip?"BANKED":p?(last?p.name.toUpperCase():"POST "+"ABC"[c.pick]):"REFUGE";
  const job=c.job,urgent=c.out>0;
  const state=job?job.kind.toUpperCase()+"   "+Math.max(0,job.end-now).toFixed(1)+" s"+(urgent?"  ·  OUT "+Math.max(0,m.grace(c)-c.out)+"s":""):urgent?"OUTSIDE   "+Math.max(0,m.grace(c)-c.out)+" s":c.queued?"YIELD  /  LANE IN USE":c.escape&&c.at!==inward?"DRIVE BACK TO EAST":c.done&&c.trip?"REPOSITION   /   "+name:c.done?"BANKED   /   "+c.last.toFixed(2)+" s":c.voucher?"KIOSK   +9s READY":c.extra?"RENEWAL   +9s":p&&c.at===p.id&&now<p.open?"OPENS IN   "+Math.ceil(p.open-now)+" s":"NEXT   /   "+name;
  const wide=Math.min(w-40,660),left=(w-wide)/2;
  box(left,662,wide,52,urgent?"#a23322f5":ink);
  text(left+17,697,state,24,urgent?paper:mint,wide-200,true);
  text(left+wide-171,695,wheel?wheel.direction(c):Math.ceil(dist)+" m   "+(step===undefined?"•":Math.abs(nodes[step].x-nodes[c.at].x)>.001?nodes[step].x>nodes[c.at].x?"EAST":"WEST":nodes[step].y>nodes[c.at].y?"NORTH":"SOUTH"),16,paper,155);
  box(20,725,w-40,154);
  const panel=(w-72)/3;
  for(let b=0;b<3;b++){
   const post=c.offers[b],sx=30+b*(panel+6),selected=c.pick===b;
   box(sx,736,panel,51,selected?"#ffb347":"#243c4b",5);
   if(!post)continue;
   const title=last?post.name:"Post "+"ABC"[b];
   text(sx+13,770,title+(c.done?"":"  +"+m.ticketPoints(c,post)),23,selected?"#081622":paper,panel-25,true);
  }
  const back=eta(posts[2].id,inward,c.rig,c.skill,0).toFixed(1);
  const service=c.renew||c.detour?"Cancel stop":m.eligible(c)?"Kiosk +9s":m.t<R.driven.stockWindow&&!c.checked?"Board / swap":"—";
  const hint=last?"BOUNDARY   ↶   EAST IN "+back+" s    /    "+(c.spent?"RENEWAL USED":c.voucher?"RENEWAL READY":"KIOSK AT EAST"):c.done?"BANKED   /   NEXT IN "+clock(m.deadline-m.t)+"   ·   CHOOSE A POST TO REPOSITION":"TICKET   "+clock(m.deadline-m.t)+"   /   SCAN "+(p?.hold??0)+" s   /   "+(c.credit?"EARNED HELP":"GAME RULE");
  text(38,818,wheel?.notice|| (wheel?Math.round(Math.abs(wheel.c.v)*.0036)+" KM/H     ":"")+hint,16,gold,w-75);
  text(38,853,m.physical&&split?(j?"Arrows steer + drive    [ / ] post    Enter service":"WASD steer + drive    Q / R post    E service"):m.physical?"W/S  Drive + reverse    A/D  Steer    ←/→  Post    E  Service    F  Refuge    Tab  Map    Esc  Pause":room?(count?"W/S Drive   A/D Post   E Service   F Refuge   Tab Dispatch":"V Follow next   ·   Tab Dispatch"):!count?"V  Follow next   ·   Tab  Dispatch   ·   Esc  Pause":(j?"↑↓ Drive   ←→ Post   Enter ":"W/S Drive   A/D Post   E ")+service+(split?"":"    F Refuge    Tab Dispatch    Esc Pause"),16,muted,w-75);
  ctx.restore();
 }
 function draw(){
  if(!count)eyes[0]=observer();
  const time=m.frame/60;
  for(const c of m.crews){
   const p=position(c,time),actor=actors[c.i],def=definitions[c.rig];
   actor.def=def;actor.mast=def.mast?.loweredTop??0;
   if(c.axle){
    const car=m.wheelFor(c.i)!.c;
    actor.pose={...car.pose};actor.v=car.v;actor.steer=car.steer;
    yaw[c.i]=car.pose.h*Math.PI/180;
    continue;
   }
   const next=c.trip?.b??nextHop(c.at,m.destination(c));
   const aim=next===undefined?yaw[c.i]:Math.atan2(nodes[next].y-nodes[c.at].y,nodes[next].x-nodes[c.at].x);
   const h=isFinite(aim)?aim:0;
   if(!isFinite(yaw[c.i]))yaw[c.i]=h;
   const delta=h-yaw[c.i];yaw[c.i]+=Math.atan2(Math.sin(delta),Math.cos(delta))*.23;
   actor.pose=at(p.x*1000,p.y*1000,(yaw[c.i]*180/Math.PI+360)%360);
   actor.v=c.trip?1000*R.speeds[c.rig]*(actor.human?m.throttle[c.i]:1):0;
  }
  ctx.clearRect(0,0,1440,900);
  if(showMap||eyes.every(i=>m.crews[i].ko)){fullMap(0,1440,eyes[0]);return}
  track.update(time);
  eyes.forEach((i,j)=>{
   const a=actors[i],x=a.pose.x/1000,y=a.pose.y/1000,C=Math.cos(yaw[i]),S=Math.sin(yaw[i]),foot=m.crews[i].rig<2;
   if(!m.crews[i].axle&&m.wave===final&&x>-32&&Math.abs(y+68)<1){
    // Look across the spine here so East's gantry cannot obscure Boundary or its return.
    view.focus([x-3.5,y-18,13.8],[x,y,1.4],j);return;
   }
   const d=foot?7:15.5,look=4;
   view.focus([x-C*d,y-S*d,foot?5.1:9.4],[x+C*look,y+S*look,foot?1.35:1.75],j);
  });
  world.tick=m.frame;view.draw(world,eyes.map(i=>actors[i].id),false,false);
  const w=1440/eyes.length;
  if(compact){
   const i=eyes[0],c=m.crews[i],a=actors[i],dest=m.destination(c);
   const hop=c.trip?.b??nextHop(c.at,dest),p=position(c,time);
   pad?.status({place:"#"+(m.live.sort(rank).indexOf(c)+1),progress:"Wave "+(m.wave+1)+" · "+c.score+" pt",
    speed:a.v*.0036,turn:hop===undefined?undefined:bearing({...p,h:a.pose.h},nodes[hop])});
   const post=c.job?.kind??(c.out?"Outside the zone":c.detour?"Depot":c.renew?"Kiosk":c.done?"Banked":c.offers[c.pick]?.name??"Refuge");
   if(post!==lastPost){pad?.toast(post,!!c.out||c.done);lastPost=post}
  }else eyes.forEach((i,j)=>{if(m.crews[i].ko)fullMap(w*j,w,i);else hudPane(i,j,w)});
  if(count===2)box(718,0,4,900,"#081622",0);
  if(m.finished){
   box(425,152,590,77);text(459,202,m.winner<0?"DRAW":"WINNER    /    "+crewName(m.crews[m.winner]).toUpperCase(),34,mint,530,true);
  }
 }
 function menu(end=false){
  running=false;held.fill(0);radio.quiet();if(!end)radio.voice?.hush();dialog.hidden=false;
  const heading=end?m.winner<0?"Draw":crewName(m.crews[m.winner])+" wins":m.frame?"On hold":"Last Crew Rolling";
  dialog.innerHTML='<small>▰▰▰   THE WORKS   /   DRIVEN   /   '+seed+'</small><h2>'+heading+'</h2>'+
   (end?'<p>'+m.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b)).map(c=>crewName(c)+"   ·   "+(c.ko?c.ko+" out":c.score+" pts")).join("<br>")+'</p>':
   m.physical&&!count?'<p>V changes the camera. Tab opens the map. Esc pauses.</p>':
   m.physical&&count===2?'<p>Stop under your gold arch to bank a scan.</p><p>P1　WASD drive　Q / R post　E service　F refuge</p><p>P2　Arrow keys drive　[ / ] post　Enter service　/ refuge</p>':
   m.physical&&count?'<p>Follow the mint markers. Brake to a stop under the gold arch to score. Stay inside the closing zone.</p><p><b>W / S</b> Drive and reverse　 <b>A / D</b> Steer<br><b>← / →</b> Pick a post　 <b>Tab</b> Map　 <b>E</b> Service　 <b>F</b> Refuge</p>':
   compact?touchHelp("Swipe to choose a post. Follow the arrow, scan and return inside the zone. A requests a depot, kiosk or refuge. The map shows the next close. Survive five closes and lead on points."):
   '<p>'+(count?occupied.map((i,j)=>"P"+(j+1)+" · "+R.roles[m.crews[i].rig]+"   /   "+(j?"Arrows to drive and choose · Enter to swap · / for refuge":"W/S to drive and brake · A/D to choose · E to swap · F for refuge")).join("<br>"):"Watch eight crews. V changes your camera.")+'</p><p>Follow the mint line. Choose your next post before the scan starts. After banking, choose another post to reposition. The five closes run continuously. Tab opens the live Dispatch map. Esc pauses and N toggles sound.</p><p>Use a depot early to board or swap. In the final, choose Boundary and add a kiosk stop at East for nine extra seconds if you have a receipt. Keep driving back after the scan.</p><p>Game rules · Tender and broom scan a second faster before the final and earn +1 in wave four. Trailers get +1 in wave four and hand carries +1 in the final. Survive the zone and lead on points.</p>')+
   '<div class="actions"><button class="go">'+(end?"Run again":m.frame?"Resume":"Start shift ↗")+'</button><button id="yard">Garage</button></div>';
  dialog.querySelector<HTMLButtonElement>(".go")!.onclick=()=>end?location.reload():resume();
  if(end&&tape)mountHighlight(dialog.querySelector<HTMLElement>(".actions")!,tape.highlight);
  if(compact&&!end&&m.frame){
   const restart=document.createElement("button");restart.textContent="Restart";
   restart.onclick=()=>location.reload();dialog.querySelector("#yard")!.before(restart);
  }
  dialog.querySelector<HTMLButtonElement>("#yard")!.onclick=()=>location.search="?map=works&shift=driven";
 }
 function resume(){dialog.hidden=true;radio.wake();prev=performance.now();running=true}
 function frame(now:number){
  if(running){
   debt+=Math.max(0,Math.min(250,now-prev))*.06;
   while(debt>=1&&!m.finished){
    driver.tick(pad?.touch?[pad.drive(held[0]),held[1]]:held);
    radio.voice?.rolling(m,occupied,R.end);debt--;
   }
   draw();
   const watched=actors[eyes[0]];
   radio.update(watched.v,0,[],[],watched.def.type);
   for(const e of m.log.slice(seen))if(e.action==="knockout")radio.signal({kind:"alarm",label:e.detail,source:"Game rule"});
   seen=m.log.length;
   if(!test&&!m.finished)radio.score.streamScene(soundLighting()==="night"?"night":"works",{tick:m.frame,endTick:R.horn*60});
   if(m.finished){
    menu(true);
    if(!test)radio.score.streamScene("results");
    if(m.winner>=0)radio.score.fire(!count||occupied.includes(m.winner)?"match.end.win":"match.end.lose","game-rule");
   }
  }
  prev=now;requestAnimationFrame(frame);
 }
 if(room){
  room.ready((seat,map,watching)=>{showMap=map;count=Number(!watching);watch=seat;eyes[0]=seat;draw()},()=>{root.remove();view.dispose();game.close()},view.crewAnchor);
  return;
 }
 window.addEventListener("pagehide",()=>{pad?.dispose();view.dispose();game.close()});
 window.addEventListener("keydown",e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;e.stopImmediatePropagation();
  if(e.code==="Escape"){if(!m.finished&&!e.repeat)running?menu():resume();return}
  if(!running&&!test)return;
  e.preventDefault();if(e.repeat)return;
  if(count&&isActionKey(e.code)&&!(count===2&&e.code==="Enter")){order(currentAction().code);return}
  if(e.code==="Tab"){showMap=!showMap;return}
  if(e.code==="KeyV"){follow();return}
  if(e.code==="KeyN"){radio.setEnabled(!radio.enabled);radio.wake();return}
  if(m.physical&&count===2&&["KeyQ","KeyR","BracketLeft","BracketRight"].includes(e.code)){
   driver.order(occupied[Number(e.code.startsWith("Bracket"))],e.code==="KeyQ"||e.code==="BracketLeft"?4:8);return;
  }
  if(m.physical&&count===1&&(e.code==="ArrowLeft"||e.code==="ArrowRight")){driver.order(occupied[0],e.code==="ArrowLeft"?4:8);return}
  occupied.forEach((i,j)=>{const b=keys[j].indexOf(e.code);if(b<0)return;
   if(b<(m.physical?4:2))held[j]|=1<<b;else driver.order(i,1<<b);
  });
 },true);
 window.addEventListener("keyup",e=>{
  e.stopImmediatePropagation();occupied.forEach((i,j)=>{const b=keys[j].indexOf(e.code);if(b>=0&&b<(m.physical?4:2))held[j]&=~(1<<b)});
 },true);
 window.addEventListener("blur",()=>{if(running&&!test)menu()});
 draw();
 if(!test){menu();requestAnimationFrame(frame);return}
 const trace=[m.hash()];
 const combined=document.createElement("canvas");combined.width=1440;combined.height=900;
 const output=combined.getContext("2d")!;
 (window as any).row={ready:true,drivenTrace,trace,state:()=>({log:m.log,winner:m.winner,frame:m.frame}),
  sample:(seconds:number)=>{
   while(m.frame<Math.round(seconds*60)&&!m.finished){replayInput(m);if(!(m.frame%60))trace.push(m.hash())}
   draw();output.drawImage(scene,0,0,1440,900);output.drawImage(hud,0,0);
   return combined.toDataURL("image/jpeg",.91).split(",")[1];
  },
  bench:async()=>{
   let begin=0,prior=0,elapsed=0;const dt:number[]=[];
   for(let n=0;n<400&&elapsed<6000;n++){
    const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve));
    if(n===12)begin=now;
    if(n>12){elapsed=now-begin;dt.push(now-prior)}
    const steps=Math.max(1,Math.round((prior?now-prior:16.67)*.06));prior=now;
    for(let j=0;j<Math.min(steps,15);j++)m.tick(held);
    draw();
   }
   dt.sort((a,b)=>a-b);
   return {players:count,tier,width:scene.width,height:scene.height,frames:dt.length,elapsedMs:elapsed,fps:1000*dt.length/elapsed,p95ms:dt[Math.floor(dt.length*.95)],stats:view.stats(),inputs:held,picks:occupied.map(i=>m.crews[i].pick),positions:occupied.map(i=>position(m.crews[i],m.frame/60))};
  }
 };
}
