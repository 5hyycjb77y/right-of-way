// SPDX-License-Identifier: Apache-2.0
// The radio in Free Drive: two stations and an off button. Z opens it.
import {LiveRadio,type Station} from "../radio/live";
import {assetUrl} from "../web/assets";
import {isTouchViewport} from "../web/viewport";

const slot="row.air.1",touch=isTouchViewport();
const stations:readonly (readonly [Station|"",string,string])[]=[["site-radio","Site Radio","Clean"],["chump-fm","CHUMP FM","Explicit"],["","Off",""]];
/** Nothing on a page that carries no songs. */
export function cabRadio(root:HTMLElement){
 const list=assetUrl("radio/tracks.json");if(!list)return;
 const box=document.createElement("div"),open=document.createElement("button");
 open.id="radioXL";open.textContent=touch?"♪":"Radio　Z";open.setAttribute("aria-label","Radio");open.setAttribute("aria-expanded","false");
 box.id="radioBox";box.hidden=true;
 box.innerHTML=`<style>
 #free #radioBox{position:absolute;right:10px;top:64px;width:min(250px,calc(100vw - 20px));box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #79ffdd44;background:#092231f2;color:#fff6df;font:14px/1.35 system-ui;pointer-events:auto;z-index:5}
 #free.touchXL #radioBox{top:calc(104px + env(safe-area-inset-top))}
 #free #radioBox[hidden],#free.clean #radioBox{display:none}
 #free #radioFoot{position:absolute;left:max(12px,env(safe-area-inset-left));top:calc(12px + env(safe-area-inset-top));min-width:48px;min-height:44px;z-index:5}
 #free:not(.walking) #radioFoot,#free:is(.clean,.paused) #radioFoot{display:none}
 #free #radioBox button{display:flex;justify-content:space-between;width:100%;min-height:44px;margin:0 0 6px;padding:8px 12px;border:1px solid #ffffff30;border-radius:7px;background:#17394a;color:#fff6df;font:600 14px system-ui;align-items:center;touch-action:manipulation}
 #free #radioBox button[aria-pressed=true]{background:#ffcf75;color:#102637}
 #free #radioBox small{font-weight:400;opacity:.8}#free #radioBox p{margin:4px 2px 0;min-height:38px}
 #free #radioXL.on,#free #radioFoot.on{background:#0a1723ec;border-color:#ffcf75;color:#ffcf75}
 </style><div></div><p role="status"></p>`;
 const row=box.querySelector("div")!,says=box.querySelector("p")!;
 const radio=new LiveRadio(async()=>{const r=await fetch(list);if(!r.ok)throw Error("No song list");return r.json()},document.baseURI,paint,true);
 const buttons=stations.map(([id,name,kind])=>{
  const b=document.createElement("button");b.type="button";b.dataset.station=id;b.append(name);
  if(kind){const s=document.createElement("small");s.textContent=kind;b.append(s)}
  b.onclick=()=>{pick(id||undefined);b.blur()};row.append(b);return b;
 });
 function pick(station?:Station){
  try{station?sessionStorage.setItem(slot,station):sessionStorage.removeItem(slot)}catch{}
  radio.tune(station);
 }
 function paint(){
  for(const b of buttons)b.setAttribute("aria-pressed",String(b.dataset.station===(radio.station??"")));
  for(const b of [open,document.getElementById("radioFoot")])b?.classList.toggle("on",radio.state==="on");
  const song=radio.song&&radio.song.title+" · "+radio.song.artist;
  says.textContent=radio.state==="on"?song!:radio.state==="tuning"?"Tuning in…":radio.state==="lost"?"Lost the signal. Pick a station to try again.":"Everyone hears the same song at the same time.";
 }
 function toggle(on=box.hidden){box.hidden=!on;open.setAttribute("aria-expanded",String(on))}
 open.onclick=()=>{toggle();open.blur()};
 root.querySelector("nav")!.prepend(open);root.append(box);
 // The top row is away while you walk, so there is one with the walking buttons too.
 const foot=open.cloneNode(true) as HTMLButtonElement;foot.id="radioFoot";foot.onclick=()=>{toggle();foot.blur()};root.append(foot);
 paint();
 // Restarting a run loads the page again. The station they had comes back with the first key or tap.
 let had:string|null=null;try{had=sessionStorage.getItem(slot)}catch{}
 if(had==="site-radio"||had==="chump-fm"){
  const station=had,stop=new AbortController();
  for(const kind of ["keydown","pointerdown"])window.addEventListener(kind,()=>{stop.abort();if(!radio.station)radio.tune(station)},{capture:true,signal:stop.signal});
 }
 return {toggle,level:(v:number)=>radio.level(v),cab:(driving:boolean)=>radio.cab(driving),get station(){return radio.station},get state(){return radio.state},get song(){return radio.song?.id}};
}
