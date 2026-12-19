import {assetUrl} from "./assets";

// This module lives with the lazy turntable. Never hold up the first Play.
const briefs:Record<string,[string,string]>={
 prix:["Grand Prix","Thread the gates. Steal the inside line. Beat seven crews."],
 driven:["Last Crew Rolling","The roads are closing. Get to the next post before they do."],
 free:["Free drive","Pick a machine and take the yard apart at your own pace."],
 demo:["Demolition Day","Pull the stacks. Cut the supports. Get the road open first."],
 xl:["Works XL","Seven yards, one long haul. Hit the pads and tag your rivals."],
 rooms:["Online rooms","Bring up to eight drivers. Race, wreck, then settle it on points."],
 invite:["Invite your crew","Bring friends into the yard and host a night together."]
};
export function garageShow(canvas:HTMLCanvasElement){
 const grid=document.getElementById("modeGrid")!,stage=canvas.parentElement!;
 const activity=!!document.getElementById("activity-invite");
 const board=document.createElement("div");
 board.className="yard-show";board.setAttribute("aria-hidden","true");
 board.innerHTML=`<style>
 .yard-show,.yard-show video,.yard-show::after{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .yard-show{background:linear-gradient(145deg,#305567,#0c2432 55%,#1d4152);overflow:hidden}
 .yard-show video{object-fit:cover;opacity:.54;filter:saturate(.82)}
 .yard-show::after{content:"";background:linear-gradient(100deg,#04131ee8,transparent 76%),linear-gradient(0deg,#07111a 1%,#081a26cc 20%,transparent 65%,#0a1d2833)}
 .yard-show header{position:absolute;z-index:1;top:6%;left:4%;right:4%;color:#fff7e8;text-shadow:0 2px 12px #07131e}
 .yard-show header small{display:flex;align-items:center;gap:10px;color:#8fffe1;font:800 11px/1.2 Menlo,monospace;letter-spacing:.15em}
 .yard-show header small::before{content:"";width:36px;height:10px;transform:skewX(-28deg);background:repeating-linear-gradient(90deg,#ff9f4a 0 7px,transparent 7px 12px)}
 .yard-show strong{display:block;margin:8px 0 5px;font:italic 1000 clamp(30px,4vw,56px)/.96 "Helvetica Neue",Arial,sans-serif;letter-spacing:-.055em;text-transform:uppercase}
 .yard-show header div{font:600 15px/1.35 "Helvetica Neue",Arial;color:#e3f2f8;max-width:440px}
 #modeGrid:has(#xl-tile){grid-template-columns:repeat(3,minmax(0,1fr))}
 #modeGrid #xl-tile{color:var(--amber);text-decoration:none}
 #modeGrid>:is(button,a):hover{border-color:#9dffea;background-color:#193846}
 #modeGrid #net-create{background:#123c42;border-color:#57d6bd;color:#b7ffea}
 #lobby #heroStage{box-shadow:inset 0 0 0 1px #bcefff1c}
 @media(min-width:970px) and (min-height:521px){#modeGrid:has(#xl-tile){grid-template-columns:repeat(6,minmax(0,1fr))}
 #modeGrid:has(#xl-tile)>*{font-size:13px;gap:2px;padding:10px}}
 @media(max-width:969px){#modeGrid:has(#xl-tile){grid-template-columns:repeat(2,minmax(0,1fr))}
 .yard-show header{top:5%;left:5%}.yard-show header div{font-size:14px;max-width:330px}.yard-show::after{background:linear-gradient(0deg,#07111a 2%,#071823bd 28%,#0b1f2c44 55%,#071824cc)}}
 @media(max-height:640px){.yard-show header{top:12px}.yard-show strong{font-size:25px}.yard-show header div{font-size:12px}}
 @media(max-height:520px){.yard-show header,#modeGrid #xl-tile{display:none}}
 @media(max-width:969px) and (min-height:521px){
 #modeGrid:has(#xl-tile) #net-create:nth-child(odd){grid-column:1/-1}
 #modeGrid:has(#xl-tile) #net-create:nth-child(odd)::after{content:"2–8 DRIVERS   ↗";font:700 11px Menlo,monospace;color:#89f4db}}
 #heroStage{container-type:size}
 @container(max-height:300px){.yard-show header{display:none}}
 @container(min-height:301px) and (max-height:400px){.yard-show header small,.yard-show header div{display:none}.yard-show strong{font-size:28px}}
 </style><header><small>THE WORKS &nbsp; / &nbsp; <span></span></small><strong></strong><div></div></header>`;
 canvas.before(board);
 const xl=document.createElement("button");
 if(!activity&&grid.querySelector("#demo-tile")){
  xl.type="button";xl.id="xl-tile";xl.className="mode-tile";xl.textContent="Works XL ↗";
  xl.onclick=()=>document.getElementById("moreXL")!.click();
  grid.querySelector("#net-create")?.before(xl);
 }
 const controller=new AbortController(),signal=controller.signal;
 function brief(tile?:HTMLElement|null){
  tile??=grid.querySelector<HTMLElement>('[aria-pressed="true"]');
  const mode=tile?.dataset.modeTile??(tile?.id==="demo-tile"?"demo":tile===xl?"xl":tile?.id==="activity-invite"?"invite":"prix");
  const [title,copy]=briefs[mode]??briefs.prix;
  board.querySelector("span")!.textContent=mode==="rooms"||mode==="invite"?"CREW NIGHT":"DRIVER BRIEF";
  board.querySelector("strong")!.textContent=title;
  board.querySelector("header div")!.textContent=copy;
 }
 for(const el of grid.querySelectorAll<HTMLElement>("button,a")){
  for(const type of ["pointerenter","focus"])el.addEventListener(type,()=>brief(el),{signal});
  for(const type of ["pointerleave","blur"])el.addEventListener(type,()=>brief(),{signal});
 }
 const selection=new MutationObserver(()=>brief());
 selection.observe(grid,{attributes:true,subtree:true,attributeFilter:["aria-pressed"]});brief();
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 let reduced=false,film:HTMLVideoElement|undefined;
 const stop=()=>{if(film){film.pause();film.removeAttribute("src");film.load();film.remove();film=undefined}};
 function sync(){
  const src=assetUrl("yard-flight.mp4");
  if(reduced||motion.matches||document.hidden||!src||(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData){stop();return}
  if(!film){
   film=document.createElement("video");film.muted=true;film.loop=true;film.playsInline=true;
   film.src=src;board.prepend(film);void film.play().catch(()=>{});
  }
 }
 motion.addEventListener("change",sync,{signal});
 document.addEventListener("visibilitychange",sync,{signal});
 return {reduce(value:boolean){reduced=value;sync()},get still(){return motion.matches||reduced},
  dispose(){controller.abort();selection.disconnect();stop();board.remove();xl.remove()}};
}
