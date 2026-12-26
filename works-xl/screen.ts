import {Presses,driveKey} from "./drive-input";
import {Heat,Key,points,edges,segment,line,xl,data,preflight,bits,type Fork} from "./track";
import {Contraction,radius,closed} from "./contraction";
import {suite} from "./replay";
import {scene,type Game} from "./scene";
import {FilledHeat,FilledContraction,sites} from "./filled";
import {isTouchViewport} from "../web/viewport";
import {tour,tourCard} from "./tour";
import {districtPads} from "./hud-plot";
import {chartSites,districtCall,nearestSite,sitePins,tagInk,touchPad,yardGuide} from "./hud";

const mint="#75edce",white="#fff7df",gold="#ffb54d",muted="#acc6ce",red="#ff866b";
const clock=(t:number)=>Math.floor(t/3600)+":"+((t%3600)/60).toFixed(2).padStart(5,"0");
export function launchXL(query:URLSearchParams,test:boolean){
 const state=Object.freeze({d17Trench:query.has("d17")?query.get("d17")!:"off"});
 const filled=query.get("rev")!=="1",touch=isTouchViewport();
 const low=query.get("tier")==="low"||(!query.has("tier")&&(touch||matchMedia("(max-width: 780px)").matches));
 const root=document.createElement("section");root.id="xl";document.body.append(root);
 for(const id of ["lobby","hud","scene"])document.getElementById(id)!.hidden=true;
 root.innerHTML=`<style>
 #xl{position:fixed;inset:0;background:#061521;z-index:120;display:grid;place-items:center;color:#fff7df;font:16px Helvetica,Arial}
 #xl canvas{position:absolute;width:min(100vw,160vh);height:auto;display:block;touch-action:none}
 #xl article{position:relative;width:min(1140px,95vw);max-height:95vh;overflow:auto;background:#0c2433;border-top:5px solid #ffb54d;box-shadow:0 24px 80px #0007;padding:clamp(16px,2.4vw,36px);box-sizing:border-box}
 #xl header,#xl nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#xl header{justify-content:space-between}
 #xl small,#xl output{font:bold 14px Menlo,monospace;color:#75edce}#xl a{color:#fff7df}
 #xl h2{font:italic 900 clamp(32px,4.1vw,60px)/1 Helvetica;letter-spacing:-.055em;margin:10px 0 20px;text-transform:uppercase}
 #xl h3{font:italic 900 32px/1.05 Helvetica;letter-spacing:-.03em;margin:12px 0}
 #xl button,#xl select{background:#1b3b4b;border:1px solid #486473;color:#fff7df;padding:11px 15px;font:bold 16px Helvetica;border-radius:6px;cursor:pointer}
 #xl button[aria-pressed=true],#xl #go{background:#ffb54d;color:#081923;border-color:#ffb54d}
 #xl button:hover{border-color:#fff}#xl p{font:16px/1.45 Helvetica;max-width:none;margin:12px 0;color:#d7e5e5}
 #xl main{position:relative;inset:auto;height:auto;width:100%;padding:0;overflow:visible;display:grid;grid-template-columns:minmax(0,1.64fr) minmax(0,1fr);gap:26px;align-items:center;margin-top:20px}
 #xl main canvas{position:relative;min-width:0;width:100%;border-radius:8px;background:#081c29}#xl label{display:flex;align-items:center;justify-content:space-between;margin:7px 0;font-weight:bold}
 #xl [hidden]{display:none!important}#xl #xlTools{position:absolute;right:2vw;bottom:2vh}
 #xl #xlTools button{background:#081c2bf2;padding:10px 12px;font-size:14px}
 #xl #xlMap{margin-left:auto;color:#75edce;border-color:#50968a}
 #xl #xlCourse{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
 #xl #xlCourse h2{margin:6px 0}
 #xl #xlStatus{font-size:13px;color:#9db5c1}
 #xl article>nav{margin:16px 0}
 #xl article h2 em{color:#ffb54d}
 #xl :focus-visible{outline:3px solid #fff7df;outline-offset:3px}
 #xl.touch{--left:max(6px,var(--xl-l,env(safe-area-inset-left)));--right:max(6px,var(--xl-r,env(safe-area-inset-right)));
  --top:max(8px,var(--xl-t,env(safe-area-inset-top)));--bottom:max(6px,var(--xl-b,env(safe-area-inset-bottom)))}
 #xl.touch article{width:min(1140px,95vw,calc(100vw - var(--left) - var(--right)));max-height:calc(100dvh - var(--top) - var(--bottom));position:absolute;inset:var(--top) var(--right) var(--bottom) var(--left);height:max-content;margin:auto}
 #xl.touch>canvas{width:min(100vw,calc((100dvh - var(--top) - var(--bottom) - 110px)*1.6));inset:var(--top) 0 var(--bottom);margin:auto}
 #xl.touch.tall>canvas{inset:0;width:100%;height:100%;margin:0}
 #xl.touch.tall>canvas+canvas{inset:var(--top) var(--right) var(--bottom) var(--left);width:calc(100% - var(--left) - var(--right));height:calc(100% - var(--top) - var(--bottom))}
 #xl.touch #xlTools{top:var(--top);right:var(--right);bottom:auto}
 #xl.touch #xlTools button{min-height:44px}
 #xl.touch #xlPad{position:absolute;bottom:var(--bottom);left:var(--left);right:var(--right);display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
 #xl.touch #xlPad button{font-size:14px;padding:0;min-height:48px;user-select:none;touch-action:none}
 #xl.touch #xlPad button:last-child{background:#ffb54d;color:#081923}
 #xl.touch #xlPad button.held{background:#75edce;color:#081923;box-shadow:inset 0 -4px #36b89a}
 #xl.touch #xlPad button{min-height:54px;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none}
 #xl.touch.tall #xlTools{gap:4px}
 #xl.touch.tall #xlTools button{padding-inline:6px;font-size:13px}
 @media(min-aspect-ratio:9/5){
  #xl.touch>canvas{width:min(calc(100vw - var(--left) - var(--right) - 172px),calc((100dvh - var(--top) - var(--bottom))*1.6));left:var(--left);right:var(--right)}
  #xl.touch #xlTools{flex-direction:column;align-items:stretch;gap:4px;width:80px}
  #xl.touch #xlTools button{padding:8px 4px}
  #xl.touch #xlPad{grid-template-columns:80px 80px;justify-content:space-between;pointer-events:none}
  #xl.touch #xlPad button{pointer-events:auto}
  #xl.touch #xlPad :nth-child(1){grid-area:2/1}
  #xl.touch #xlPad :nth-child(2){grid-area:3/1}
  #xl.touch #xlPad :nth-child(3){grid-area:1/1}
  #xl.touch #xlPad :nth-child(4){grid-area:2/2}
  #xl.touch #xlPad :nth-child(5){grid-area:3/2}
 }
 #xl .xlRead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
 @media(max-width:620px){#xl #xlMap{margin-left:0}#xl #xlCourse h2{font-size:clamp(22px,6.8vw,32px)}#xl #xlCourse{gap:4px}#xl main canvas{margin-bottom:12px}
 #xl article>nav{margin:10px 0}#xl article header,#xl article header small{font-size:11px}#xl article button,#xl article select{font-size:14px;padding:10px}#xl #xlTools button{padding:8px}}
 @media(max-width:780px){#xl main{display:block}#xl main canvas{max-height:32vh;object-fit:contain}}
 </style><canvas width="1280" height="800"></canvas><canvas width="1280" height="800"></canvas>
 <article><header><small>R${filled?2:1}　 /　 1,300 × 1,000 M　 /　 UNRANKED</small><a href="?map=works">Back to Works</a></header>
 <div id="xlCourse"><h2>Works <em>XL</em>　/　Race plan</h2>
 <button id="xlMap" hidden>Yard map · ${sites.length} sites${touch?"":"　M"}</button></div><nav></nav>
 <main><canvas width="800" height="536" aria-label="Works XL route plan"></canvas><div id="choice"></div></main>
 </article><nav id="xlTools" hidden><button id="xlPause" ${touch?"":"hidden"}>Pause</button><button id="xlMapRun" ${filled?"":"hidden"}>${touch?"Map":"M　Map"}</button><button id="back">${touch?"Plan":"Esc　Plan"}</button></nav>
 <div class="xlRead" aria-live="polite" role="status"></div>`;
 const [view,hud,plan]=root.querySelectorAll("canvas"),g=hud.getContext("2d")!,article=root.querySelector("article")!,nav=root.querySelector("nav")!,choice=root.querySelector<HTMLElement>("#choice")!,back=root.querySelector<HTMLButtonElement>("#back")!;
 const tools=root.querySelector<HTMLElement>("#xlTools")!,open=root.querySelector<HTMLButtonElement>("#xlMap")!,
  announcements=root.querySelector<HTMLElement>(".xlRead")!;
 const pauseButton=root.querySelector<HTMLButtonElement>("#xlPause")!,pad=touch?touchPad(root):undefined;
 if(touch)root.classList.add("touch");
 let index=query.get("shift")==="royale"?3:1,mask=5,role="walker",game:Game|undefined,render:ReturnType<typeof scene>|undefined,prev=0,debt=0,paused=false,watch=false,footPilot=false,chairOnly=false;
 const keys=new Presses<string>(),titles=[...data.courses.map(c=>c.name),"Royale XL"];
 if(filled)titles.push(tourCard.name);
 const course=()=>index===4?tour(state):line(index,mask,state);
 const markers=filled?chartSites(sites):[];
 const guide=filled?yardGuide(root,markers,c=>map(c,0,0,c.canvas.width,c.canvas.height,game,true),touch):undefined;
 const mini=document.createElement("canvas");mini.width=275;mini.height=204;
 const called=new Set<string>();
 let caption="",until=0;
 function map(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,run?:Game,expanded=false){
  c.save();c.translate(x,y);c.fillStyle="#081b29";c.fillRect(0,0,w,h);
  const s=Math.min(w/1330,h/1020),X=(a:number)=>w/2+a*s,Y=(a:number)=>h/2-a*s;
  function stroke(x:number,y:number,u:number,v:number,col:string,width:number){
   c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(X(x),Y(y));c.lineTo(X(u),Y(v));c.stroke();
  }
  for(let i=-600;i<=600;i+=100)stroke(i,-480,i,480,"#133243",1);
  for(let i=-400;i<=400;i+=100)stroke(-630,i,630,i,"#133243",1);
  if(filled)districtPads(c,xl.districts,X,Y,s,"#2c4959");
  const royale=run instanceof Contraction?run:undefined,limit=royale?data.royale.radiiM[Math.max(0,royale.wave)]:1065;
  const draw=(id:string,col:string,width:number)=>{
   const e=edges[id],[x,y]=points[e.a],[a,b]=points[e.b];stroke(x,y,a,b,col,width);
  };
  for(const id in edges){
   const e=edges[id];draw(id,index===3&&closed.has(id)?"#243d48":"#415b69",Math.max(1,6*s));
   if(index===3&&!closed.has(id))for(const from of [e.a,e.b]){
    const p=segment(id,from),len=Math.min(p.len,limit-radius[from]);if(len>0)stroke(p.x,p.y,p.x+p.dx*len,p.y+p.dy*len,mint,Math.max(1.5,7*s));
   }
  }
  function dot(x:number,y:number,r:number,col:string){c.fillStyle=col;c.beginPath();c.arc(X(x),Y(y),r,0,Math.PI*2);c.fill()}
  if(filled&&!expanded&&royale)sitePins(c,markers,X,Y,5);
  if(index!==3){
   const track=run instanceof Heat?run.track:course();
   for(const p of track.path)draw(p.id,mint,Math.max(2,10*s));
   for(const p of xl.reloadPads){const [x,y]=p.centerM;c.fillStyle=gold;c.fillRect(X(x)-3,Y(y)-3,6,6)}
   if(index!==4)for(const f of Object.values(data.forks)){const [x,y]=points[f.from];dot(x,y,Math.max(2,10*s),white)}
   const [x,y]=points[track.card.start];dot(x,y,Math.max(3,16*s),gold);
   if(filled&&!expanded)sitePins(c,markers,X,Y,w>400?13:3);
  }else{
   dot(-28,-68,10,gold);
   if(filled&&!expanded&&!royale)sitePins(c,markers,X,Y,13);
   const badges=new Map<string,number>();
   if(royale)for(const a of [...royale.crews].reverse()){
    const p=royale.pos(a),key=Math.round(p.x/20)+","+Math.round(p.y/20),slot=badges.get(key)??0;badges.set(key,slot+1);dot(p.x,p.y,a.i?6:10,a.ko?red:a.i?white:gold);
    c.font="bold 15px Menlo";c.fillStyle=a.i?white:gold;c.fillText(String(a.i+1),X(p.x)+10+11*slot,Y(p.y)-13);
    if(!a.i&&a.target){const [x,y]=points[a.target];c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(X(x)-12,Y(y)-12,24,24)}
   }
  }

  if(run instanceof Heat){const p=run.pos(run.drivers[0]);dot(p.x,p.y,9,gold)}
  if(w>400){
   c.font="bold 17px Menlo,monospace";c.fillStyle=muted;c.fillText("N ↑",18,29);
   c.fillStyle=gold;c.fillText(index===3?"■  CHANNEL   /   MINT = NEXT SAFE NETWORK":"■  RELOAD     ●  GRID"+(index===4?"":"     ○  FORK"),20,h-14);
   c.fillStyle=white;c.fillText("200 m",w-75,h-14);
   c.fillRect(w-87-200*s,h-21,200*s,2);
  }
  c.restore();
 }
 const use=touch?"Use":"E";
 const pickupHelp=()=>chairOnly&&role==="chair"?"This Chair cannot exchange for a shuttle.":use+" boards a shuttle in the first 10 s.";
 function menu(){
  game=undefined;keys.clear();pad?.hide();view.hidden=hud.hidden=tools.hidden=true;article.hidden=false;announcements.textContent="";
  root.classList.remove("tall");
  nav.replaceChildren(...titles.map((name,i)=>{const b=document.createElement("button");b.textContent=name;b.setAttribute("aria-pressed",String(i===index));b.onclick=()=>{index=i;menu()};return b}));
  try{preflight(state)}catch(e){choice.textContent=String(e);plan.hidden=true;return}
  open.hidden=!filled;
  map(plan.getContext("2d")!,0,0,800,536);
  const track=index===3?null:course();
  choice.innerHTML=(track?`<small>${track.card.class.toUpperCase()}　/　${track.total.toLocaleString("en")} M　/　1 LAP</small>
   <h3>${titles[index]}</h3><p>${index===4?"Seven districts · Four guided U-turns · Road 50 km/h · Gallery 20 km/h":["Site 20 km/h · North gates","Road 50 km/h · 945 m north straight","Road 50 · Gallery governed to 20 km/h"][index]}</p>
   ${(Object.keys(bits) as Fork[]).filter(k=>index===2||index!==4&&k==="bridge").map(k=>{
    const f=data.forks[k];return '<label>'+({bridge:"Channel",west:"West gate",gallery:"Pit service"})[k]+'<select data-fork="'+k+'">'+[f.plain,f.controlled].map((name,i)=>'<option value="'+i+'" '+(!!(mask&bits[k])===!!i?"selected":"")+'>'+name.toUpperCase()+'</option>').join("")+'</select></label>'
   }).join("")}
   <p>${touch?"Hold Gas to accelerate. Hold Left or Right to move across the lane. Tap Tag to slow a rival ahead.":"WASD or arrow keys to drive. Up accelerates, down brakes. Space tags a rival ahead."} Turns are guided. Every pad adds one charge, up to three.</p>`:
   `<small>FIVE WAVES　/　5:30</small><h3>Royale XL</h3>
   <label>Near start<select id="role">${["walker","chair","driver"].map(r=>'<option '+(role===r?"selected":"")+'>'+r+'</option>').join("")}</select></label>
   <label>Experimental near starts + kiosk <input type="checkbox" id="footPilot" ${footPilot?"checked":""}></label>
   <label>Chair stays Chair (game rule) <input type="checkbox" id="chairOnly" ${chairOnly?"checked":""}></label>
   <p><span id="xlPickupHelp">${pickupHelp()}</span> ${footPilot?"On foot, "+use+" at Channel from wave three starts a one-time kiosk service. ":""}Hold ${touch?"Move":"W or ↑"} to travel. ${touch?"Ticket":"D or →"} takes the ticket route for two points. ${touch?"Home":"A or ←"} returns to Channel for one. Each wave offers one scan. Stay on mint roads before the close.</p>`)+
   `<nav><button id="go">Drive →</button><button id="watchXL">Watch bots</button></nav>
    <p id="xlStatus">${filled?"Opening the yard map pauses play. Watch for amber warnings before crossings close.":"Original layout · All toys off."} D17 locked off.</p>`;
  choice.querySelectorAll<HTMLSelectElement>("[data-fork]").forEach(el=>el.onchange=()=>{const bit=bits[el.dataset.fork as Fork];mask=el.value==="1"?mask|bit:mask&~bit;menu()});
  const selector=choice.querySelector<HTMLSelectElement>("#role");if(selector)selector.onchange=()=>{role=selector.value;choice.querySelector("#xlPickupHelp")!.textContent=pickupHelp()};
  const fp=choice.querySelector<HTMLInputElement>("#footPilot");if(fp)fp.onchange=()=>{footPilot=fp.checked;menu()};
  const co=choice.querySelector<HTMLInputElement>("#chairOnly");if(co)co.onchange=()=>{chairOnly=co.checked;menu()};
  choice.querySelector<HTMLButtonElement>("#go")!.onclick=()=>start(false);choice.querySelector<HTMLButtonElement>("#watchXL")!.onclick=()=>start(true);
 }
 function start(bot:boolean){
  watch=bot;
  const Race=filled?FilledHeat:Heat,Royale=filled?FilledContraction:Contraction;
  game=index===3?new Royale(state,watch,role,footPilot||chairOnly?{seed:5308,near:footPilot,kiosk:footPilot,chairOnly}:undefined):new Race(index,index===4?0:mask,state,watch);
  if(game instanceof Heat)map(mini.getContext("2d")!,0,0,mini.width,mini.height);
  called.clear();caption="";until=0;pad?.mount(index===3,watch);pauseButton.textContent="Pause";
  article.hidden=true;view.hidden=index===3;hud.hidden=tools.hidden=false;paused=false;debt=0;keys.clear();draw();prev=performance.now();
 }
 function box(x:number,y:number,w:number,h:number){g.fillStyle="#081c2bf2";g.fillRect(x,y,w,h)}
 function text(x:number,y:number,s:string,n=18,col=white,max=1160){g.font="bold "+n+"px Menlo,monospace";g.fillStyle=col;g.fillText(s,x,y,max)}
 function yardCues(m:FilledHeat|FilledContraction,compact=false){
  const race=m instanceof FilledHeat,cue=race?m.yard.cue(m.drivers[0]):undefined;
  const pos=race?m.pos(m.drivers[0]):m.pos(m.crews[0]);
  const site=cue?m.yard.sites.find(s=>s.id===cue.id):nearestSite(m.yard.sites,pos);
  const phase=cue?.phase??(site&&!race?m.yard.phase(site.id):"open");
  const warn=phase!=="open",title=site?.title??cue?.id;
  if(title){
   const x=compact?0:race?25:940,y=compact?186:race?150:540,w=compact?450:race?440:320;
   const color=phase==="closed"?red:warn?gold:site?tagInk[site.tag]:mint;
   const label=(site?.tag??"hazard").toUpperCase()+(cue?"　·　"+Math.ceil(cue.distance)+" M":"");
   const action=phase==="closed"?(cue?"HOLD":"CLOSED"):warn?"CLOSING":cue?"OPEN":site?.id;
   box(x,y,w,63);g.fillStyle=color;g.fillRect(x,y,5,63);
   text(x+17,y+23,action+"　/　"+label,15,color,w-32);
   text(x+17,y+49,title,21,white,w-32);
   if(site&&!warn&&!called.has(site.district)&&m.tick>=until){
    called.add(site.district);caption=districtCall(site);until=m.tick+255;
   }
  }
  const line=warn?"":m.tick<until?caption:"";
  if(line){
   const x=compact?0:race?25:520,y=compact?274:race?596:8,w=compact?720:race?850:735;
   box(x,y,w,46);text(x+15,y+29,"CASTER",14,mint);text(x+91,y+30,line,18,white,w-106);
  }
  const spoken=warn?title+(phase==="closed"?(cue?" closed. Hold.":" closed."):" closing. Slow down."):line;
  if(announcements.textContent!==spoken)announcements.textContent=spoken;
 }
 function portrait(m:Heat){
  const c=m.drivers[0],p=m.track.path[c.index],at=m.pos(c),h=hud.height;
  const pos=1+m.drivers.filter(d=>d.s>c.s).length;
  box(0,0,315,84);text(17,34,"WORKS XL",22,mint);text(17,69,titles[index].toUpperCase(),28,white,278);
  box(0,100,450,82);text(16,132,"LEG "+(p.leg+1)+" / 3   ·   "+Math.ceil(m.track.total-c.s)+" M TO GO",22,mint,418);
  text(16,166,p.name.toUpperCase(),27,white,418);
  g.save();g.translate(478,100);g.scale(.88,.88);g.drawImage(mini,0,0);
  const s=Math.min(mini.width/1330,mini.height/1020);
  g.beginPath();g.arc(mini.width/2+at.x*s,mini.height/2-at.y*s,9,0,2*Math.PI);
  g.fillStyle=gold;g.fill();g.lineWidth=3;g.strokeStyle="#081c2b";g.stroke();g.restore();
  if(m instanceof FilledHeat)yardCues(m,true);
  const y=h-244;
  box(0,y,720,126);text(20,y+55,"P"+pos+"/"+m.drivers.length,42,mint);
  text(182,y+55,Math.round(c.v*3.6)+" KM/H",36,gold);text(482,y+55,clock(m.tick),32,white,220);
  text(20,y+96,watch?"BOT DRIVE":!c.v?"HOLD GAS":"LIMIT "+p.limit+" KM/H",23,white);
  text(485,y+96,"TAG  × "+c.ammo,25,mint);
  g.fillStyle=mint;g.fillRect(0,y+118,720*c.s/m.track.total,8);
  const cue=m.events.slice(-12).reverse().find(e=>e[1]===0&&m.tick-Number(e[0])<90&&["pad","tag","gate","flag"].includes(String(e[2])));
  const line=paused?"PAUSED":m.done?m.dnf?"DNF · NO PROGRESS":"FLAG  "+clock(m.tick):
   !watch&&m.tick<162?"HOLD GAS  ·  "+Math.ceil((162-m.tick)/60):cue?
   cue[2]==="pad"?"RELOAD  × "+cue[4]:cue[2]==="tag"?"TAGGED  "+(Number(cue[3])+1):cue[2]==="gate"?"GATE  "+cue[3]:"FLAG":"";
  if(line){
   const y=Math.round(h*.4);box(100,y,520,paused||m.done?122:74);
   g.textAlign="center";text(360,y+49,line,34,gold,490);
   if(paused||m.done)text(360,y+95,paused?"Tap Resume":"Tap Plan to race again",25);
   g.textAlign="left";
  }
 }
 function draw(){
  const m=game;if(!m)return;
  const tall=touch&&m instanceof Heat&&innerWidth<innerHeight;
  if(root.classList.contains("tall")!==tall)root.classList.toggle("tall",tall);
  const width=tall?720:1280,height=tall?Math.round(720*hud.clientHeight/Math.max(1,hud.clientWidth)):800;
  if(hud.width!==width||hud.height!==height){hud.width=width;hud.height=height}
  g.clearRect(0,0,width,height);
  if(m instanceof Heat){
   render??=scene(view,low);
   if(touch)render.resize();
   render(m);
   if(tall){portrait(m);return}
   const c=m.drivers[0],p=m.track.path[c.index];
   box(25,24,440,114);text(46,56,"WORKS XL    /    "+m.track.card.class.toUpperCase(),16,mint);
   text(45,94,titles[index].toUpperCase(),28,white,398);text(46,122,"LEG "+(p.leg+1)+" / 3   ·   "+p.name.toUpperCase(),15,gold,395);
   g.drawImage(mini,980,24);
   const at=m.pos(c),s=Math.min(mini.width/1330,mini.height/1020);
   g.beginPath();g.arc(980+mini.width/2+at.x*s,24+mini.height/2-at.y*s,5,0,2*Math.PI);
   g.strokeStyle="#081b29";g.lineWidth=2;g.fillStyle=gold;g.fill();g.stroke();
   box(25,658,850,111);text(44,705,(c.v*3.6).toFixed(1)+" KM/H",35,gold);text(285,705,clock(m.tick),31);
   text(521,705,"P"+(1+m.drivers.filter(d=>d.s>c.s).length)+" / "+m.drivers.length,28,mint);
   text(691,705,"× "+c.ammo+" TAG",22);
   text(45,741,(watch?"BOT DRIVE":touch?"HOLD GAS   BRAKE   LEFT / RIGHT   TAG":"W GAS   S BRAKE   A/D LINE   SPACE TAG")+"    /    "+Math.ceil(m.track.total-c.s)+" M LEFT   ·   "+p.limit+" LIMIT",16,muted);
   g.fillStyle=mint;g.fillRect(25,763,850*c.s/m.track.total,6);
   if(!watch&&m.tick<162){box(470,215,340,63);text(503,255,"GRID 4   /   "+((162-m.tick)/60).toFixed(1)+" s",25,gold)}
   const cue=m.events.slice(-12).reverse().find(e=>e[1]===0&&m.tick-Number(e[0])<90&&["pad","tag","gate","flag"].includes(String(e[2])));
   if(cue&&!m.dnf){box(493,302,300,51);text(514,336,cue[2]==="pad"?"RELOAD   × "+cue[4]:cue[2]==="tag"?"TAGGED  "+(Number(cue[3])+1):cue[2]==="gate"?"GATE   "+cue[3]:"FLAG",22,mint)}
  }else{
   const c=m.crews[0],w=Math.max(0,m.wave),r=data.royale;
   box(0,0,1280,800);map(g,20,56,900,694,m);text(32,39,"WORKS XL   /   ROYALE     "+clock(m.tick),23,gold);
   text(943,90,"WAVE "+(w+1)+" / 5",29);text(943,131,"CLOSE  "+r.closeS[w]+" s",20,mint);
   text(943,160,"RADIUS "+r.radiiM[w]+" m",20,mint);
   text(943,199,c.ko?"OUT":c.out?"OUTSIDE  "+(c.out/60).toFixed(1)+" s":c.shuttle?"ON SHUTTLE":c.service>m.tick?"KIOSK SERVICE":c.board?"BOARDING":m.chairLocked(c)?"CHAIR · NO EXCHANGE":m.tick<=600?use+"  PICKUP · "+Math.ceil(10-m.tick/60)+" s":(c.job??role).toUpperCase(),18,c.out?red:gold);
   for(const a of m.crews)text(943,254+39*a.i,"0"+(a.i+1)+"   "+(a.ko?"OUT":a.score+" PTS")+(a.i===0?"   YOU":""),19,a.i?white:gold);
   text(942,630,touch?"HOLD MOVE TO TRAVEL":"W   MOVE     S   STOP",16);text(942,661,touch?"USE   PICKUP / KIOSK":"A   HOME     D   TICKET",16);text(943,692,"HORN   327 s",16,muted);
  }
  if(m instanceof FilledHeat||m instanceof FilledContraction)yardCues(m);
  if(m.done||paused){box(296,317,688,142);text(332,376,paused?"PAUSED":m instanceof Heat?(m.dnf?"DNF   No progress":"FLAG   "+clock(m.tick)):m.winner<0?"NO SURVIVORS":"CREW "+(m.winner+1)+" WINS",36,gold);text(334,420,paused?(touch?"Tap Resume":"P   Resume"):(touch?"Tap Plan to choose another run":"Esc   Choose another run"),20)}
 }
 function input(){return (pad?.sample()??0)|keys.sample()}
 function toggleMap(){
  if(!guide||open.hidden)return;
  keys.clear();pad?.clear();
  if(guide.dialog.open){guide.dialog.close();return}
  const yard=game instanceof FilledHeat||game instanceof FilledContraction?game.yard:undefined;
  guide.open(yard?id=>yard.phase(id):undefined);
 }
 function setPaused(next:boolean){
  keys.clear();pad?.clear();paused=next;pauseButton.textContent=paused?"Resume":"Pause";draw();
 }
 pauseButton.onclick=()=>setPaused(!paused);
 back.onclick=menu;open.onclick=toggleMap;
 root.querySelector<HTMLButtonElement>("#xlMapRun")!.onclick=toggleMap;
 window.addEventListener("keydown",e=>{
  if(e.code==="KeyM"&&guide&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!open.hidden){
   e.stopImmediatePropagation();e.preventDefault();if(!e.repeat)toggleMap();return;
  }
  if(!game||guide?.dialog.open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==="Tab"||e.target instanceof HTMLButtonElement&&e.code==="Enter")return;
  e.stopImmediatePropagation();e.preventDefault();
  if(e.code==="Escape")menu();else if(e.code==="KeyP"&&!e.repeat)setPaused(!paused);else if(!paused&&!watch&&!e.repeat){
   const bit=e.code==="KeyE"?Key.Pickup:driveKey[e.code];
   if(bit)keys.down(e.code,bit);
  }
 },true);
 window.addEventListener("keyup",e=>keys.up(e.code));
 function interrupt(){
  keys.clear();pad?.clear();
  if(game&&!game.done&&!test)setPaused(true);
 }
 window.addEventListener("blur",interrupt);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)interrupt()});
 function frame(now:number){
  if(game&&!game.done&&!paused&&!guide?.dialog.open){debt+=Math.max(0,Math.min(250,now-prev))*.06;while(debt>=1&&!game.done){game.step(input());debt--}draw()}
  prev=now;requestAnimationFrame(frame);
 }
 window.addEventListener("resize",()=>{if(paused||game?.done)draw()});
 menu();if(!test)requestAnimationFrame(frame);
 if(test)(window as any).xl={suite,get game(){return game},stats:()=>render?.stats(),
  shot:(x:number,y:number,z:number,u:number,v:number,w:number)=>render?.shot(x,y,z,u,v,w),
  chase:(x:number,y:number,dx:number,dy:number)=>render?.chase(x,y,dx,dy),
  go:(i:number,m:number)=>{index=i;mask=m;start(true)},sample:(t:number)=>{while(game&&!game.done&&game.tick<t)game.step();draw();return game?.tick},
  bench:async()=>{const samples:number[]=[];let last=performance.now();for(let i=0;i<181;i++){await new Promise(requestAnimationFrame);game!.step();draw();const now=performance.now();if(i)samples.push(now-last);last=now}
   return {fps:1000*samples.length/samples.reduce((a,b)=>a+b),p95:samples.sort((a,b)=>a-b)[170],frames:samples.length}}};
}
