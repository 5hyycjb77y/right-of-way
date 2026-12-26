// What you see while the XL Map loads: its plan is drawn, then the plan becomes the real place and a short film flies
// through it. Every picture was filmed in the game. The film plays off the main thread, so it stays smooth while the map
// is being built. It never makes anyone wait: a tap goes in as soon as the map is ready, and so does a second visit.
import {xl,edges,segment} from "../works-xl/track";
import {districtPads} from "../works-xl/hud-plot";
import {road,chesterRoad} from "../station9/inlet";
import {dome,domeRoute} from "../station9/dome";
import {assetUrl} from "../web/assets";
import {readCinePrefs,markFlightSeen} from "./prefs";

/** Where each shot starts in the film, in seconds, and the still that stands for it when motion is off. */
export const shots:readonly {at:number;say:string;still:number}[]=[
 {at:2.5,say:"Climb the crane",still:4.1},
 {at:4.4,say:"Glide off it",still:6.9},
 {at:7.34,say:"Knock things over",still:10.2},
 {at:10.6,say:"Visit the Astrodome",still:11.4},
 {at:13.07,say:"Dig a hole",still:14.4},
 {at:15.87,say:"Catch the ferry",still:17.6},
 {at:18.34,say:"Start at Station 9",still:21.3},
];
export const length=21.83;
// The film opens straight down from 1,500 m. This is the same view, so the drawn roads lie on the filmed ones.
const W=1280,H=720,K=H/(2*1500*Math.tan(Math.PI/8)),px=(x:number)=>W/2+x*K,py=(y:number)=>H/2-(y+120)*K;
const names:readonly (readonly [string,number,number])[]=[["Crane",-222,178],["Station 9",73,66],["Astrodome",dome.x,dome.y+16],["519 Chester",96,-572],["Ferry",560,-520]];

function drawPlan(g:CanvasRenderingContext2D){
 g.fillStyle="#e8eee9";g.fillRect(0,0,W,H);
 g.strokeStyle="#c9d6d2";g.lineWidth=1;g.beginPath();
 for(let x=-1100;x<=1100;x+=100){g.moveTo(px(x),0);g.lineTo(px(x),H)}
 for(let y=-800;y<=600;y+=100){g.moveTo(0,py(y));g.lineTo(W,py(y))}
 g.stroke();
 districtPads(g,xl.districts,px,py,K,"#cfdcd8");
 g.lineCap=g.lineJoin="round";g.strokeStyle="#1d4356";
 const run=(line:readonly (readonly number[])[],width:number)=>{
  g.lineWidth=width;g.beginPath();line.forEach(([x,y],i)=>i?g.lineTo(px(x),py(y)):g.moveTo(px(x),py(y)));g.stroke();
 };
 for(const id in edges){const p=segment(id,edges[id].a);run([[p.x,p.y],[p.x+p.len*p.dx,p.y+p.len*p.dy]],Math.max(3,p.width*K))}
 run(road,5);run(chesterRoad,3);run(domeRoute,5);
 g.lineWidth=5;g.fillStyle="#e8eee9";g.beginPath();g.arc(px(dome.x),py(dome.y),88*K,0,Math.PI*2);g.fill();g.stroke();
 g.fillStyle="#ff9846";g.fillRect(px(49),py(52),48*K,34*K);
}

export function xlFilm({still}:{still:boolean}){
 const src=assetUrl("xl-flight.mp4"),again=readCinePrefs().flight;
 const root=document.createElement("section");
 root.id="xlFilm";root.setAttribute("aria-label","Opening film");
 root.innerHTML=`<style>
 #xlFilm{position:fixed;inset:0;z-index:10000;overflow:hidden;background:#081722;color:#f6f6ed;font:600 15px/1.4 system-ui;touch-action:manipulation;cursor:pointer;transition:opacity .45s}
 #xlFilm.gone{opacity:0;pointer-events:none}
 #xlFilm .stage{position:absolute;left:50%;top:50%;width:max(100vw,177.78vh);aspect-ratio:16/9;transform:translate(-50%,-50%)}
 #xlFilm .stage>*{position:absolute;inset:0;width:100%;height:100%}
 #xlFilm .plan{transition:opacity .7s}
 #xlFilm .plan canvas{width:100%;height:100%;animation:xlDraw 1.1s cubic-bezier(.3,0,.5,1) both}
 #xlFilm .plan i{position:absolute;left:0;top:0;width:100%;height:100%;border-top:3px solid #ff9846;animation:xlScan 1.1s cubic-bezier(.3,0,.5,1) both}
 #xlFilm .plan b{position:absolute;transform:translate(-50%,-100%);padding:.2em .55em;border-radius:4px;background:#0d2a39;color:#fff;font-size:clamp(10px,1.25vw,19px);white-space:nowrap;animation:xlName .3s .9s both}
 #xlFilm.film .plan{opacity:0}
 @keyframes xlDraw{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0)}}
 @keyframes xlScan{from{transform:none;opacity:1}96%{opacity:1}to{transform:translateY(100%);opacity:0}}
 @keyframes xlName{from{opacity:0}}
 #xlFilm.still :is(canvas,i,b){animation:none}#xlFilm.still i{display:none}#xlFilm.still .plan{transition:none}
 #xlFilm .shade{position:absolute;inset:0;background:linear-gradient(transparent 52%,#02111dd9);opacity:0;transition:opacity .5s}#xlFilm.film .shade{opacity:1}
 #xlFilm h2{position:absolute;left:5vw;right:5vw;bottom:max(92px,15vh);margin:0;font:italic 1000 clamp(38px,7.4vw,112px)/.9 Helvetica,Arial,sans-serif;letter-spacing:-.055em;text-shadow:0 3px 26px #04131acc;opacity:0;will-change:opacity}
 #xlFilm h2.title{color:#0d2a39;text-shadow:0 0 22px #e8eee9,0 0 22px #e8eee9;opacity:1;transition:opacity .4s}
 #xlFilm.film h2.title{opacity:0}
 #xlFilm footer{position:absolute;left:5vw;right:5vw;bottom:max(24px,env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:space-between;gap:16px}
 #xlFilm output{color:#0d2a39;transition:color .5s}#xlFilm.film output{color:#f6f6ed;text-shadow:0 1px 6px #04131a}
 #xlFilm button{min-height:44px;padding:0 22px;border:0;border-radius:22px;background:#ff9846;color:#081722;font:700 16px system-ui;cursor:pointer}
 #xlFilm button:focus-visible{outline:3px solid #fff;outline-offset:3px}
 #xlFilm .rail{position:absolute;left:0;bottom:0;width:100%;height:4px;background:#ffffff2e}
 #xlFilm .rail span{display:block;height:100%;background:#ff9846;transform-origin:0 0;transform:scaleX(0);transition:transform .5s}
 @media(orientation:portrait){#xlFilm .stage{width:100vw;top:38%}#xlFilm .shade{display:none}#xlFilm h2{bottom:auto;top:calc(38% + 28.2vw + 20px)}#xlFilm h2.title{color:#f6f6ed;text-shadow:none}#xlFilm output{color:#f6f6ed}}
 </style><div class="stage"><video muted playsinline preload="auto" aria-hidden="true"></video><div class="plan"><canvas width="${W}" height="${H}" aria-hidden="true"></canvas><i></i></div></div>
 <div class="shade"></div><h2 class="title">Works XL</h2><footer><output aria-live="off">Loading the map</output><button type="button">Skip</button></footer><div class="rail"><span></span></div>`;
 if(still)root.classList.add("still");
 const get=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const video=get<HTMLVideoElement>("video"),button=get<HTMLButtonElement>("button"),words=get<HTMLOutputElement>("output"),rail=get("footer + .rail span"),plan=get(".plan");
 drawPlan(get<HTMLCanvasElement>("canvas").getContext("2d")!);
 for(const [name,x,y] of names){const b=document.createElement("b");b.textContent=name;b.style.left=px(x)/W*100+"%";b.style.top=py(y)/H*100+"%";plan.append(b)}
 // The words run on the film's clock but fade on their own, so they keep time even while the map is busy loading.
 const captions=shots.map(({at,say},i)=>{
  const h=document.createElement("h2");h.textContent=say;get(".shade").after(h);
  const end=shots[i+1]?.at??length+9,run=end-at,soft=Math.min(.12,.22/run);
  const a=h.animate([{opacity:0},{opacity:1,offset:soft},{opacity:1,offset:1-soft/2},{opacity:0}],{delay:at*1000,duration:run*1000,fill:"both"});a.pause();return a;
 });
 const clock=(s:number)=>{for(const a of captions)a.currentTime=s*1000};
 const hands=new AbortController(),{signal}=hands;
 let ready=false,asked=false,over=false,left=false,go=()=>{},began=0,cut=-1,timer=0,pad=true;
 const leave=()=>{if(ready&&!left&&(asked||over||again)){left=true;go()}};
 const ask=()=>{asked=true;if(!ready){button.textContent="Starting…";button.disabled=true}leave()};
 button.onclick=e=>{e.stopPropagation();ask()};root.onclick=ask;
 window.addEventListener("keydown",e=>{
  if(left||e.ctrlKey||e.altKey||e.metaKey||e.code==="Tab"||e.code.startsWith("Shift"))return;
  if(e.target===button&&["Enter","Space"].includes(e.code))return;
  e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)ask();
 },{capture:true,signal});
 const showFilm=()=>root.classList.add("film");
 if(src&&still){
  // Motion is off: the same tour as still pictures, one cut at a time.
  const next=()=>{cut++;if(cut>=shots.length){over=true;leave();return}video.currentTime=shots[cut].still;clock(shots[cut].still)};
  video.addEventListener("seeked",showFilm,{signal});
  video.addEventListener("loadeddata",()=>{timer=window.setInterval(next,2300)},{once:true,signal});
 }else if(src){
  const sync=()=>{const t=video.currentTime;if(Math.abs(Number(captions[0].currentTime)/1000-t)>.2)clock(t)};
  video.addEventListener("playing",()=>{showFilm();sync();captions.forEach(a=>a.play())},{signal});
  for(const type of ["waiting","pause"])video.addEventListener(type,()=>captions.forEach(a=>a.pause()),{signal});
  video.addEventListener("timeupdate",sync,{signal});
  // A long load goes round again from the crane. Once the map is there, the end of the film is the way in.
  video.addEventListener("ended",()=>{over=true;leave();if(!left){video.currentTime=shots[0].at;void video.play().catch(()=>{})}},{signal});
  const start=()=>{void video.play().catch(()=>{over=true;leave()})};
  // The plan is drawn first, and its names stay up long enough to read.
  video.addEventListener("canplay",()=>{window.setTimeout(start,Math.max(0,2300-(performance.now()-began)))},{once:true,signal});
 }else over=true;
 video.addEventListener("error",()=>{over=true;leave()},{signal});
 if(src)video.src=src;
 const pads=window.setInterval(()=>{const down=Array.from(navigator.getGamepads?.()??[]).some(p=>p?.buttons.some(b=>b.pressed));if(down&&!pad)ask();pad=down},90);
 function close(){left=true;hands.abort();clearInterval(timer);clearInterval(pads);captions.forEach(a=>a.cancel());video.pause();video.removeAttribute("src");video.load();root.remove()}
 return {
  show(){began=performance.now();document.body.append(root);button.focus({preventScroll:true})},
  progress(_label:string,part:number){if(ready)return;words.textContent="Loading the map "+Math.round(part*100)+"%";rail.style.transform=`scaleX(${part})`},
  /** The map is ready. Resolves when it is time to go in: at a tap, at the end of a first showing, or straight away on a second visit. */
  async hide(){
   if(ready||left)return;
   ready=true;words.setAttribute("aria-live","polite");words.textContent="The map is ready";rail.style.transform="none";
   if(!asked)button.textContent="Start";
   await new Promise<void>(resolve=>{go=resolve;leave()});
   markFlightSeen();hands.abort();root.classList.add("gone");window.setTimeout(close,still?0:460);
  },
  abort:close,
 };
}
