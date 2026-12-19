import {Heat,Key,points,edges,segment,line,xl,data,preflight,bits,type Fork} from "./track";
import {Contraction,radius,closed} from "./contraction";
import {suite} from "./replay";
import {scene,type Game} from "./scene";

const ink="#091c29",mint="#75edce",white="#fff7df",gold="#ffb54d",muted="#acc6ce",red="#ff866b";
const clock=(t:number)=>Math.floor(t/3600)+":"+((t%3600)/60).toFixed(2).padStart(5,"0");
export function launchXL(query:URLSearchParams,test:boolean){
 const state=Object.freeze({d17Trench:query.has("d17")?query.get("d17")!:"off"});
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
 #xl [hidden]{display:none!important}#xl #back{position:absolute;right:2vw;bottom:2vh}
 @media(max-width:780px){#xl main{display:block}#xl main canvas{max-height:32vh;object-fit:contain}}
 </style><canvas width="1280" height="800"></canvas><canvas width="1280" height="800"></canvas>
 <article><header><small>FIELD TRIAL　 /　 1,300 × 1,000 M　 /　 UNRANKED</small><a href="?map=works">Back to Works ↗</a></header>
 <h2>Works <span style="color:#ffb54d">XL</span>　/　Race plan</h2><nav></nav>
 <main><canvas width="800" height="536" aria-label="Works XL route plan"></canvas><div id="choice"></div></main>
 </article><button id="back" hidden>Esc　Plan</button>`;
 const [view,hud,plan]=root.querySelectorAll("canvas"),g=hud.getContext("2d")!,article=root.querySelector("article")!,nav=root.querySelector("nav")!,choice=root.querySelector<HTMLElement>("#choice")!,back=root.querySelector<HTMLButtonElement>("#back")!;
 let index=query.get("shift")==="royale"?3:1,mask=5,role="walker",game:Game|undefined,render:ReturnType<typeof scene>|undefined,prev=0,debt=0,paused=false,watch=false,footPilot=false,chairOnly=false;
 const keys=new Set<string>(),titles=[...data.courses.map(c=>c.name),"Royale XL"];
 function map(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,run?:Game){
  c.save();c.translate(x,y);c.fillStyle="#081b29";c.fillRect(0,0,w,h);
  const s=Math.min(w/1330,h/1020),X=(a:number)=>w/2+a*s,Y=(a:number)=>h/2-a*s;
  function stroke(x:number,y:number,u:number,v:number,col:string,width:number){
   c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(X(x),Y(y));c.lineTo(X(u),Y(v));c.stroke();
  }
  for(let i=-600;i<=600;i+=100)stroke(i,-480,i,480,"#133243",1);
  for(let i=-400;i<=400;i+=100)stroke(-630,i,630,i,"#133243",1);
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
  if(index!==3){
   const track=run instanceof Heat?run.track:line(index,mask,state);
   for(const p of track.path)draw(p.id,mint,Math.max(2,10*s));
   for(const p of xl.reloadPads){const [x,y]=p.centerM;c.fillStyle=gold;c.fillRect(X(x)-3,Y(y)-3,6,6)}
   for(const f of Object.values(data.forks)){const [x,y]=points[f.from];dot(x,y,Math.max(2,10*s),white)}
   const [x,y]=points[track.card.start];dot(x,y,Math.max(3,16*s),gold);
  }else{
   dot(-28,-68,10,gold);
   const badges=new Map<string,number>();
   if(royale)for(const a of [...royale.crews].reverse()){
    const p=royale.pos(a),key=Math.round(p.x/20)+","+Math.round(p.y/20),slot=badges.get(key)??0;badges.set(key,slot+1);dot(p.x,p.y,a.i?6:10,a.ko?red:a.i?white:gold);
    c.font="bold 15px Menlo";c.fillStyle=a.i?white:gold;c.fillText(String(a.i+1),X(p.x)+10+11*slot,Y(p.y)-13);
    if(!a.i&&a.target){const [x,y]=points[a.target];c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(X(x)-12,Y(y)-12,24,24)}
   }
  }
  if(run instanceof Heat){const p=run.pos(run.drivers[0]);dot(p.x,p.y,5,gold)}
  if(w>400){
   c.font="bold 17px Menlo";c.fillStyle=muted;c.fillText("N ↑",18,29);
   c.fillStyle=gold;c.fillText(index===3?"■  CHANNEL   /   MINT = NEXT SAFE NETWORK":"■  RELOAD     ●  GRID     ○  FORK",20,h-14);
   c.fillStyle=white;c.fillText("200 m",w-135,h-18);stroke(345,-465,545,-465,white,2);
  }
  c.restore();
 }
 const pickupHelp=()=>chairOnly&&role==="chair"?"This Chair cannot exchange for a shuttle.":"E boards a shuttle in the first 10 s.";
 function menu(){
  game=undefined;keys.clear();view.hidden=hud.hidden=back.hidden=true;article.hidden=false;
  nav.replaceChildren(...titles.map((name,i)=>{const b=document.createElement("button");b.textContent=name;b.setAttribute("aria-pressed",String(i===index));b.onclick=()=>{index=i;menu()};return b}));
  try{preflight(state)}catch(e){choice.textContent=String(e);plan.hidden=true;return}
  map(plan.getContext("2d")!,0,0,800,536);
  const track=index===3?null:line(index,mask,state);
  choice.innerHTML=(track?`<small>${track.card.class.toUpperCase()}　/　${track.total.toLocaleString("en")} M　/　1 LAP</small>
   <h3>${titles[index]}</h3><p>${["Site 20 km/h · North gates","Road 50 km/h · 945 m north straight","Road 50 · Gallery governed to 20 km/h"][index]}</p>
   ${(Object.keys(bits) as Fork[]).filter(k=>index===2||k==="bridge").map(k=>{
    const f=data.forks[k];return '<label>'+({bridge:"Channel",west:"West gate",gallery:"Pit service"})[k]+'<select data-fork="'+k+'">'+[f.plain,f.controlled].map((name,i)=>'<option value="'+i+'" '+(!!(mask&bits[k])===!!i?"selected":"")+'>'+name.toUpperCase()+'</option>').join("")+'</select></label>'
   }).join("")}
   <p>W to accelerate · S to brake · A/D to move across the lane. Turns are guided. Space tags a rival ahead. Every pad adds one charge, up to three.</p>`:
   `<small>FIVE WAVES　/　5:30</small><h3>Royale XL</h3>
   <label>Near start<select id="role">${["walker","chair","driver"].map(r=>'<option '+(role===r?"selected":"")+'>'+r+'</option>').join("")}</select></label>
   <label>Experimental near starts + kiosk <input type="checkbox" id="footPilot" ${footPilot?"checked":""}></label>
   <label>Chair stays Chair (game rule) <input type="checkbox" id="chairOnly" ${chairOnly?"checked":""}></label>
   <p><span id="xlPickupHelp">${pickupHelp()}</span> ${footPilot?"On foot, E at Channel from wave three starts a one-time kiosk service. ":""}Hold W to travel. D takes the ticket route for two points, A returns to Channel for one. Each wave offers one scan. Stay on mint roads before the close.</p>`)+
   '<nav><button id="go">Drive ↗</button><button id="watchXL">Watch bots</button></nav><p>Greybox · D17 locked off · All 24 toys off and Not proven. No ranked fit or passing claims.</p>';
  choice.querySelectorAll<HTMLSelectElement>("[data-fork]").forEach(el=>el.onchange=()=>{const bit=bits[el.dataset.fork as Fork];mask=el.value==="1"?mask|bit:mask&~bit;menu()});
  const selector=choice.querySelector<HTMLSelectElement>("#role");if(selector)selector.onchange=()=>{role=selector.value;choice.querySelector("#xlPickupHelp")!.textContent=pickupHelp()};
  const fp=choice.querySelector<HTMLInputElement>("#footPilot");if(fp)fp.onchange=()=>{footPilot=fp.checked;menu()};
  const co=choice.querySelector<HTMLInputElement>("#chairOnly");if(co)co.onchange=()=>{chairOnly=co.checked;menu()};
  choice.querySelector<HTMLButtonElement>("#go")!.onclick=()=>start(false);choice.querySelector<HTMLButtonElement>("#watchXL")!.onclick=()=>start(true);
 }
 function start(bot:boolean){
  watch=bot;game=index===3?new Contraction(state,watch,role,footPilot||chairOnly?{seed:5308,near:footPilot,kiosk:footPilot,chairOnly}:undefined):new Heat(index,mask,state,watch);
  article.hidden=true;view.hidden=index===3;hud.hidden=back.hidden=false;paused=false;debt=0;keys.clear();draw();prev=performance.now();
 }
 function box(x:number,y:number,w:number,h:number){g.fillStyle="#081c2bf2";g.fillRect(x,y,w,h)}
 function text(x:number,y:number,s:string,n=18,col=white,max=1160){g.font="bold "+n+"px Menlo,monospace";g.fillStyle=col;g.fillText(s,x,y,max)}
 function draw(){
  const m=game;if(!m)return;g.clearRect(0,0,1280,800);
  if(m instanceof Heat){
   (render??=scene(view))(m);const c=m.drivers[0],p=m.track.path[c.index];
   box(25,24,440,114);text(46,56,"WORKS XL    /    "+m.track.card.class.toUpperCase(),16,mint);
   text(45,94,titles[index].toUpperCase(),28,white,398);text(46,122,"LEG "+(p.leg+1)+" / 3   ·   "+p.name.toUpperCase(),15,gold,395);
   map(g,980,24,275,204,m);
   box(25,658,850,111);text(44,705,(c.v*3.6).toFixed(1)+" KM/H",35,gold);text(285,705,clock(m.tick),31);
   text(521,705,"P"+(1+m.drivers.filter(d=>d.s>c.s).length)+" / 6",28,mint);
   text(691,705,"× "+c.ammo+" TAG",22);
   text(45,741,(watch?"BOT DRIVE":"W GAS   S BRAKE   A/D LINE   SPACE TAG")+"    /    "+Math.ceil(m.track.total-c.s)+" M LEFT   ·   "+p.limit+" LIMIT",16,muted);
   g.fillStyle=mint;g.fillRect(25,763,850*c.s/m.track.total,6);
   if(!watch&&m.tick<162){box(470,215,340,63);text(503,255,"GRID 4   /   "+((162-m.tick)/60).toFixed(1)+" s",25,gold)}
   const cue=m.events.slice(-12).reverse().find(e=>e[1]===0&&m.tick-Number(e[0])<90);
   if(cue&&!m.dnf){box(493,302,300,51);text(514,336,cue[2]==="pad"?"RELOAD   × "+cue[4]:cue[2]==="tag"?"TAGGED  "+(Number(cue[3])+1):cue[2]==="gate"?"GATE   "+cue[3]:"FLAG",22,mint)}
  }else{
   const c=m.crews[0],w=Math.max(0,m.wave),r=data.royale;
   box(0,0,1280,800);map(g,20,56,900,694,m);text(32,39,"WORKS XL   /   ROYALE     "+clock(m.tick),23,gold);
   text(943,90,"WAVE "+(w+1)+" / 5",29);text(943,131,"CLOSE  "+r.closeS[w]+" s",20,mint);
   text(943,160,"RADIUS "+r.radiiM[w]+" m",20,mint);
   text(943,199,c.ko?"OUT":c.out?"OUTSIDE  "+(c.out/60).toFixed(1)+" s":c.shuttle?"ON SHUTTLE":c.service>m.tick?"KIOSK SERVICE":c.board?"BOARDING":m.chairLocked(c)?"CHAIR · NO EXCHANGE":m.tick<=600?"E  PICKUP · "+Math.ceil(10-m.tick/60)+" s":(c.job??role).toUpperCase(),18,c.out?red:gold);
   for(const a of m.crews)text(943,254+39*a.i,"0"+(a.i+1)+"   "+(a.ko?"OUT":a.score+" PTS")+(a.i===0?"   YOU":""),19,a.i?white:gold);
   text(942,608,"W   MOVE     S   STOP",16);text(942,641,"A   HOME     D   TICKET",16);text(943,675,"HORN   327 s",16,muted);
  }
  if(m.done||paused){box(296,317,688,142);text(332,376,paused?"PAUSED":m instanceof Heat?(m.dnf?"DNF   No progress":"FLAG   "+clock(m.tick)):m.winner<0?"NO SURVIVORS":"CREW "+(m.winner+1)+" WINS",36,gold);text(334,420,paused?"P   Resume":"Esc   Choose another run",20)}
 }
 function input(){return (keys.has("KeyW")?Key.Gas:0)|(keys.has("KeyS")?Key.Brake:0)|(keys.has("KeyA")?Key.Left:0)|(keys.has("KeyD")?Key.Right:0)|(keys.has("Space")?Key.Fire:0)|(keys.has("KeyE")?Key.Pickup:0)}
 back.onclick=menu;
 window.addEventListener("keydown",e=>{if(!game)return;e.stopImmediatePropagation();e.preventDefault();if(e.code==="Escape")menu();else if(e.code==="KeyP"&&!e.repeat){paused=!paused;draw()}else keys.add(e.code)},true);
 window.addEventListener("keyup",e=>keys.delete(e.code));window.addEventListener("blur",()=>{keys.clear();if(game&&!game.done&&!test){paused=true;draw()}});
 function frame(now:number){
  if(game&&!game.done&&!paused){debt+=Math.max(0,Math.min(250,now-prev))*.06;while(debt>=1&&!game.done){game.step(input());debt--}draw()}
  prev=now;requestAnimationFrame(frame);
 }
 menu();if(!test)requestAnimationFrame(frame);
 if(test)(window as any).xl={suite,go:(i:number,m:number)=>{index=i;mask=m;start(true)},sample:(t:number)=>{while(game&&!game.done&&game.tick<t)game.step();draw();return game?.tick},
  bench:async()=>{const samples:number[]=[];let last=performance.now();for(let i=0;i<181;i++){await new Promise(requestAnimationFrame);game!.step();draw();const now=performance.now();if(i)samples.push(now-last);last=now}
   return {fps:1000*samples.length/samples.reduce((a,b)=>a+b),p95:samples.sort((a,b)=>a-b)[170],frames:samples.length}}};
}
