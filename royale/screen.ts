let scoreLight:string|null|undefined;
function soundLighting(){return scoreLight===undefined?scoreLight=new URLSearchParams(location.search).get("lighting"):scoreLight}
import type {BotPace} from "../bot-pace";
import type {ToyboxRule} from "../toybox/rules";
import {rollingToyAction} from "../toybox/rolling";
import {Match,runTrace,rank} from "./match";
import {mapView,colors,crewName,keys,clock} from "./map";
import {R,final} from "./rules";
import {nodes,refuge,eta,posts,inward,depots} from "./roads";
import type {YardRadio} from "../sound";
import {mountTouchControls} from "../web/touch";

export function launchRoyale(watch:boolean,test:boolean,radio:YardRadio,bots?:BotPace,toysMode?:ToyboxRule){
 const query=new URLSearchParams(location.search);
 const seed=Number(query.get("seed"))||384+Math.floor(Math.random()*64);
 const root=document.createElement("section");root.id="rolling";
 document.body.append(root);
 for(const id of ["hud","lobby"])document.getElementById(id)!.hidden=true;
 root.innerHTML=`<style>
 #rolling{position:fixed;inset:0;z-index:40;background:#091621;display:grid;place-items:center;color:#f6f3e8}
 #rolling canvas{width:min(100vw,160vh);height:auto;display:block;touch-action:manipulation}
 #rolling article{background:#102635;border:1px solid #325360;border-top:7px solid #ffb44f;padding:clamp(16px,3vw,44px);width:min(920px,94vw);max-height:94vh;overflow:auto;box-shadow:0 26px 90px #0007;position:absolute}
 #rolling h2{font:italic 900 clamp(32px,5vw,65px)/.98 Helvetica;letter-spacing:-.05em;margin:18px 0;text-transform:uppercase}
 #rolling p{max-width:780px;font-size:16px;margin:12px 0;line-height:1.46}
 #rolling small{font:700 13px Menlo,monospace;letter-spacing:.08em;color:#6aebc0}
 #rolling .line{display:flex;gap:10px;flex-wrap:wrap;margin:15px 0}
 #rolling button,#rolling select{font-weight:700;padding:12px}
 #rolling .start{background:#ffb44f;color:#091621}
 #rolling [hidden]{display:none}
 </style><canvas width="1440" height="900" tabindex="0" aria-label="Dispatch map. V changes crew, space pauses, arrow up changes speed."></canvas><article></article>`;
 const canvas=root.querySelector("canvas")!,panel=root.querySelector("article")!,g=canvas.getContext("2d")!,map=mapView(canvas);
 let m=new Match(seed,[],true,false,bots,toysMode),focus=0,paused=true,rate=1,debt=0,prev=0,count=watch?0:1;
 let roster=[0,1,2,3],seen=0,buttons:{x:number,y:number,w:number,h:number,fn:()=>void}[]=[];
 const ink="#091621",mint="#6aebc0",paper="#f6f3e8",gold="#ffb44f",muted="#a4bbc5";
 function text(x:number,y:number,s:string,size:number,color=paper,w=1370){
  g.textAlign="left";g.fillStyle=color;g.font="bold "+size+"px Helvetica,Arial";g.fillText(s,x,y,w);
 }
 function box(x:number,y:number,w:number,h:number,col:string){
  g.fillStyle=col;g.beginPath();g.roundRect(x,y,w,h,6);g.fill();
 }
 function button(x:number,y:number,w:number,h:number,label:string,fn:()=>void,active=false,enabled=true){
  box(x,y,w,h,!enabled?"#142733":active?gold:"#264151");
  text(x+10,y+h/2+5,label,15,!enabled?"#8499a4":active?ink:paper,w-20);
  if(enabled)buttons.push({x,y,w,h,fn});
 }
 function next(){
  for(let d=1;d<=8;d++){
   const i=(focus+d)%8;if(!m.crews[i].ko){focus=i;break}
  }
 }
 function order(i:number,b:number){if(m.choose(i,b))focus=i}
 function toggle(){
  if(m.finished){location.reload();return}
  radio.wake();paused=!paused;prev=performance.now();
  if(!paused&&m.pending)m.dispatch();
 }
 const focusedToy=()=>!paused&&!m.finished&&m.seats.includes(focus)&&!m.crews[focus].done&&m.t<m.deadline?rollingToyAction(m,focus):undefined;
 const pad=test?undefined:mountTouchControls({
  blocked:()=>!panel.hidden,dispatch:true,press:code=>code==="KeyE"?order(focus,3):toggle(),
  action:()=>focusedToy()??{code:"Space",label:m.finished?"AGAIN":paused?"RUN":"PAUSE"}
 });
 const touch=!!pad?.touch;
 if(touch)canvas.setAttribute("aria-label","Dispatch map. Tap a crew to follow. Tap A to run or pause.");
 window.addEventListener("pagehide",()=>pad?.dispose());
 function speed(){rate=rate===1?2:rate===2?5:1}
 function garage(){location.search="?map=works&shift=royale"}
 function draw(frac=0){
  if(m.crews[focus].ko&&m.live.length)next();
  const {who,last}=map(m,focus,frac,paused,rate);
  buttons=[];
  const players=m.seats.length?m.seats:[focus],width=1376/players.length;
  for(const [j,i] of players.entries()){
   const c=m.crews[i],x=32+j*width,w=width-7,human=m.seats.includes(i),wide=players.length<=2;
   box(x,661,w,165,"#142c3b");
   const key=(b:number)=>human&&!touch?keys[j][b]+"  ":"";
   const a=c.trip?.b??c.at,start=Math.ceil(c.trip?.end??m.t),wait=Math.max(start,m.t);
   const safe=refuge(a,m.wave),etaTo=(to:number)=>eta(a,to,c.rig,c.skill,wait)-m.t;
   const back=eta(posts[2].id,inward,c.rig,c.skill,0);
   const header=(human?"P"+(j+1)+"   ":"")+crewName(c)+(c.ko?" · OUT":c.done?" · BANKED":c.job?" · "+c.job.kind.toUpperCase():"");
   text(x+12,685,header,17,colors[i],w*.58);
   text(x+w*.6,685,last?"↶ "+back.toFixed(1)+"s to East":"Safe "+etaTo(safe).toFixed(1)+"s",14,mint,w*.37);
   const locked=!!(c.job||c.done||c.ko||m.finished||m.t>=m.deadline);
   const space=(w-29)/3;
   for(let b=0;b<3;b++){
    const p=c.offers[b],left=x+10+b*(space+5);
    const pts=p?p.points+R.bonus*(Number(c.rig<2&&R.carryWaves.includes(m.wave))+Number(c.credit&&R.creditWaves.includes(m.wave))):0;
    const title=p?key(b)+(last?p.name:"Flag "+"ABC"[b])+" +"+pts:"—";
    button(left,696,space,34,title,()=>order(i,b),c.pick===b,!!p&&!locked&&(human||!m.seats.length));
    if(p){
     const via=c.renew||c.job?.kind==="renew";
     const leave=c.job?.kind==="renew"?c.job.end:m.t+etaTo(inward)+R.kioskStop;
     const travel=via?eta(inward,p.id,c.rig,c.skill,leave)-m.t:etaTo(p.id);
     const finish=Math.max(p.open-m.t,travel)+p.hold;
     text(left+3,750,(c.done?"—":c.job?.kind==="scan"&&c.pick===b?"Scanning":(wide?"Receipt in ":"")+finish.toFixed(1)+"s"),14,finish+m.t>m.deadline?"#ff8d78":muted,space-4);
    }
   }
   const ready=m.eligible(c)||m.depotPossible(c),side=c.voucher?"Saved +9s":c.spent?"Used +9s":last?"Kiosk +9s":m.depotPossible(c)&&m.stock[depots.indexOf(c.depot)]>=0?"Spare":"Depot +9s";
   const toy=rollingToyAction(m,i);
   button(x+10,759,(w-26)/2,30,key(3)+(toy?.label??side),()=>order(i,3),c.renew||c.detour,(!!toy||ready)&&human&&!locked);
   button(x+16+(w-26)/2,759,(w-26)/2,30,key(4)+"Refuge",()=>order(i,4),c.pick===4,!locked&&human);
   const detail=c.ko?c.ko+(touch?" · tap to follow":" · game rule · V to watch"):c.done?"Receipt "+c.last.toFixed(2)+"s   ·   "+c.score+" pts":
    c.job?"Locked for "+Math.ceil(c.job.end-m.t)+"s":c.renew?"Stopping at East, then "+(c.offers[c.pick]?.name??"refuge"):
    c.detour?"Depot stop · 3s":last?"Choose until scan · "+(isFinite(c.last)?"kiosk closes "+clock(R.renewUntil-m.t):"kiosk unearned"):
    "Safe via "+nodes[safe].x.toFixed(0)+", "+nodes[safe].y.toFixed(0)+" m   ·   "+(c.credit?"earned help":"game rule");
   text(x+12,813,detail,14,paper,w-23);
  }
  button(32,841,201,39,m.finished?"↻   Play again":touch?(paused?"▶   Run":"Ⅱ   Pause"):paused?"▶   Run   [Space]":"Ⅱ   Pause   [Space]",toggle,true);
  button(243,841,201,39,touch?"Follow next crew":"V    Follow next crew",next);
  button(454,841,138,39,"↑    Speed  "+rate+"×",speed);
  button(602,841,135,39,(touch?"":"N    ")+(radio.enabled?"Sound on":"Muted"),()=>{radio.setEnabled(!radio.enabled);radio.wake()});
  button(747,841,122,39,"Garage",garage);
  text(896,867,m.finished?"Points → less outside → exact receipt":last?"Post first, then add a kiosk stop. Auto-return is on.":"Tap a crew to follow. Each wave pauses for orders.",16,muted,504);
 }
 function advance(){
  const old=m.wave;m.step();
  radio.voice?.rolling(m,m.seats,R.end);
  if(m.pending&&old!==m.wave&&!test){paused=true;debt=0}
  if(!test){
   for(const e of m.log.slice(seen)){
    if(e.action==="knockout")radio.signal({kind:"alarm",source:"Game rule",label:e.detail});
    if(e.action==="receipt"&&focus===e.i){radio.reset();radio.update(0,0,[{call:{text:"Delivery verified"}}],[])}
   }
   seen=m.log.length;
   if(m.finished)radio.score.streamScene("results");
   if(m.finished&&m.winner>=0)radio.score.fire(m.seats.length&&!m.seats.includes(m.winner)?"match.end.lose":"match.end.win","game-rule");
  }
 }
 function frame(now:number){
  if(!paused&&!m.finished){
   debt+=Math.min(.25,Math.max(0,(now-prev)/1000))*rate;
   while(debt>=1&&!paused&&!m.finished){debt--;advance()}
  }
  if(!test&&!paused&&!m.finished)radio.score.streamScene(soundLighting()==="night"?"night":"works",{tick:m.t*60,endTick:R.horn*60});
  prev=now;draw(m.finished?0:debt);requestAnimationFrame(frame);
 }
 function start(){
  m=new Match(seed,roster.slice(0,count),true,false,bots,toysMode);focus=m.seats[0]??0;paused=count>0;
  panel.hidden=true;canvas.focus();radio.wake();prev=performance.now();requestAnimationFrame(frame);
 }
 function lobby(){
  panel.innerHTML=`<small>▰▰▰   THE WORKS   /   FIVE WAVES   /   5:30</small>
   <h2>Last Crew Rolling</h2>
   <p>Pick a ticket. Your crew follows the roads and scans on arrival. Mint roads stay inside at the next close. Leave the wet concrete before it sets. Six ticks with every exit denied outside, running out of grace or travelling on cured concrete knocks you out.</p>
   <p>In the final, West and East pay 2. Boundary pays 5 and sends you back to East. Earn a ticket first to unlock the East kiosk. Select your post, then add a three-second kiosk stop for one +9s renewal. Change course until scanning starts.</p>
   <p>Fastest relative delivery earns +1. Earned catch-up and hand-carry points appear on the buttons. The first surviving claimant at each final post earns +2 at the horn. Each wave pauses for local orders. ${touch?"Tap a post, then tap A or press gamepad A to run.":"Use the keys on your panel or click."} Most points wins among survivors, then less time outside, then the exact last receipt. A lone survivor wins from 4:00. All route estimates and knockouts are game rules.</p>
   <div class="line"><select aria-label="Local players" id="seats">${[0,1,2,3,4].map(i=>'<option value="'+i+'" '+(i===count?'selected':'')+'>'+(i?i+' local player'+(i>1?'s':''):'Watch bots')+'</option>').join("")}</select>
    <button class="start">Open dispatch ↗</button><button id="yard">Garage</button><a style="color:#8df1d5" href="?map=works-xl&shift=royale">Royale XL ↗</a></div><div class="line" id="crewSelect"></div><small>SHIFT ${seed}   /   SPARSE STOCK   /   PLAYTEST</small>`;
  const rows=panel.querySelector("#crewSelect")!;
  for(let j=0;j<count;j++){
   const select=document.createElement("select");select.setAttribute("aria-label","Player "+(j+1)+" crew");
   for(const c of m.crews)select.add(new Option("P"+(j+1)+" · "+crewName(c),String(c.i),false,c.i===roster[j]));
   select.onchange=()=>{const ix=roster.indexOf(+select.value);if(ix>=0)roster[ix]=roster[j];roster[j]=+select.value;lobby()};
   rows.append(select);
  }
  panel.querySelector<HTMLSelectElement>("#seats")!.onchange=e=>{count=+(e.target as HTMLSelectElement).value;lobby()};
  panel.querySelector<HTMLButtonElement>(".start")!.onclick=start;panel.querySelector<HTMLButtonElement>("#yard")!.onclick=garage;
 }
 canvas.onclick=e=>{
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*1440/r.width,y=(e.clientY-r.top)*900/r.height;
  if(x>1008&&y>166&&y<574){
   const c=m.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b))[Math.floor((y-166)/51)];
   if(c&&!c.ko)focus=c.i;
  }
  buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.fn();draw(debt);
 };
 window.addEventListener("keydown",e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
  e.stopImmediatePropagation();
  if(!panel.hidden)return;
  e.preventDefault();const key=e.key.toUpperCase();
  if(key===" "||key==="ENTER"||key==="ESCAPE")toggle();
  else if(key==="V"||key==="TAB")next();
  else if(key==="ARROWUP")speed();
  else if(key==="N"){radio.setEnabled(!radio.enabled);radio.wake()}
  else m.seats.forEach((i,j)=>{const b=keys[j].indexOf(key);if(b>=0)order(i,b)});
  draw(debt);
 },true);
 window.addEventListener("blur",()=>{if(!test)paused=true});
 draw();
 if(test){
  panel.hidden=true;paused=false;
  const trace=[m.hash()];
  (window as any).row={ready:true,trace,runTrace,screen:(time:number,i=0)=>{
   while(m.t<Math.floor(time)&&!m.finished){advance();trace.push(m.hash())}
   focus=i;draw(time%1);return canvas.toDataURL("image/jpeg",.91).split(",")[1];
  },state:()=>({t:m.t,winner:m.winner,log:m.log})};
 }else if(watch)start();else lobby();
}
