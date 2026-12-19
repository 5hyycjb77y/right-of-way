import {readCinePrefs,setCineDisabled} from "./prefs";
export function cut(works:boolean,reduced:boolean,t:number){
 if(!works)return {duration:6,pose:0,paper:t<2.5?t:7};
 if(reduced)return {duration:6,pose:t<4?9.8:26,paper:t};
 return {duration:26,pose:t,paper:t};
}
export function mountOverlay(works:boolean,skip:()=>void){
 const root=document.createElement("section");
 root.id="cineHud";root.setAttribute("aria-label","Shift change intro");
 root.innerHTML=`<style>
 #cineHud{position:fixed;inset:0;z-index:10000;background:#081722;color:#f6f6ed;isolation:isolate;font:700 clamp(10px,1vw,13px)/1.5 Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;touch-action:manipulation}
 #cineHud canvas,#cineSheet,#cineHud:after{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 #cineHud:after{content:"";background:linear-gradient(#061526ad,transparent 15%,transparent 67%,#02111de0);z-index:2}
 #cineSheet{background:#e8eee9;display:grid;place-items:center;z-index:1}
 #cineSheet svg{height:100%;width:100%;max-width:140vh;max-height:100vh;position:absolute}
 #cineSheet:after{content:"";position:absolute;background:#ff9846;top:var(--head,0);height:2px;left:0;right:0}
 #cineHud header,#cineHud footer,#cineHud .cineLog,#cineHud h1{position:absolute;z-index:3;left:4vw;right:4vw}
 #cineHud header,#cineHud footer{display:flex;align-items:center;justify-content:space-between;gap:1em;flex-wrap:wrap}
 #cineHud header{top:max(4vh,env(safe-area-inset-top))}#cineHud footer{bottom:max(5vh,env(safe-area-inset-bottom))}
 #cineHud header span{padding:.65em 1em;background:#081c2ceb;border-left:4px solid #ff9b50}
 #cineHud nav{display:flex;gap:6px;flex-wrap:wrap}
 #cineHud button{font:inherit;letter-spacing:.04em;padding:.7em 1.2em;border-radius:100px;background:#0a1a28ec;color:white;border:1px solid #ffffff80;min-height:42px}
 #cineHud button:focus-visible{outline:3px solid #ffad54}
 #cineHud .cineLog{bottom:17%;right:auto;background:#081a28ed;letter-spacing:0;text-transform:none;color:#9ff9df;padding:1.1em 1.5em;max-width:85vw;line-height:1.85;white-space:pre-wrap}
 #cineHud .cineLog:empty{display:none}
 #cineHud footer strong{color:#94ffe6;font-size:1.18em;text-shadow:0 1px 4px #061826}
 #cineHud h1{font:italic 1000 clamp(48px,10vw,155px)/.79 Helvetica,Arial,sans-serif;letter-spacing:-.08em;margin:0;top:30%;text-shadow:0 5px 35px #04131a88}
 #cineHud h1 em{color:#ffac55}
 #cineHud .rail{height:3px;background:#ffab55;position:absolute;bottom:0;left:0;z-index:4}
 </style><canvas aria-hidden="true"></canvas><header><span></span><nav>
 <button id="cineAudioBtn" hidden>Sound on</button><button id="cineDisableBtn" hidden>Intro off</button><button id="cineSkip">Skip ↗</button></nav></header>
 <h1 hidden>Right<br><em>of Way</em></h1><footer><strong></strong><output>Preparing site…</output></footer><div class="rail"></div>`;
 document.body.append(root);
 const get=(s:string)=>root.querySelector<HTMLElement>(s)!;
 const off=get("#cineDisableBtn"),audio=get("#cineAudioBtn"),stamp=get("header span");
 const repeat=readCinePrefs().seen;
 stamp.textContent=works?"The Works  /  Shift change":"Crossdock 8  /  Shift change";
 const ctrl=new AbortController();
 const key=(e:KeyboardEvent)=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.code==="Tab"||e.code.startsWith("Shift"))return;
  if(e.target instanceof HTMLButtonElement&&["Enter","Space"].includes(e.code))return;
  e.preventDefault();e.stopImmediatePropagation();skip();
 };
 window.addEventListener("keydown",key,{capture:true,signal:ctrl.signal});
 root.onpointerdown=e=>{
  if(e.target!==audio&&e.target!==off){e.preventDefault();skip()}
 };
 root.onclick=e=>{
  if(e.target===audio)return;
  if(e.target===off)setCineDisabled(true);
  skip();
 };
 let held=true;
 return {root,audio,canvas:root.querySelector("canvas")!,remove(){ctrl.abort();root.remove()},
  update(t:number,duration:number,caption:string,progress:string,still:boolean){
   off.hidden=!repeat||t<.2;
   get("footer strong").textContent=caption;get("output").textContent=progress;
   get("h1").hidden=!works||(still?t<4:t<24.2||t>25.8);
   get(".rail").style.width=Math.min(100,100*t/duration)+"%";
   const pressed=Array.from(navigator.getGamepads?.()??[]).some(p=>p?.buttons.some(b=>b.pressed));
   if(!held&&pressed)skip();held=pressed;
  }};
}
