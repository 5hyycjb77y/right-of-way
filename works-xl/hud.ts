import {Presses} from "./drive-input";
import {xl,Key} from "./track";
import {traps} from "./traps";
import type {Phase} from "./machine";

type Site={id:string;code?:string;district:string;title:string;tag:"hazard"|"shortcut"|"objective";anchorM:readonly number[]};
type Pin={site:Site;x:number;y:number;u:number;v:number};
export const tagInk={hazard:"#ff9479",shortcut:"#72ebd0",objective:"#ffcc6c"};
const calls:Record<string,string>={
 "zone-crossdock8":"The scissor lift marks the loading deck at Crossdock 8.",
 "zone-channel":"Watch the counterweight. When it drops, the bridge goes up.",
 "zone-rail-spur":"Freight has the right of way. Watch the crossing arms.",
 "zone-crane-yard":"Look up. The tower crane marks the turn at the shed.",
 "zone-batch":"The grain leg marks the plant. Look for the belt below.",
 "zone-forge":"Follow the gantry to the ladle above the forge floor.",
 "zone-dig":"Watch the excavator bucket swing across the pit."
};

// The extra swinging gates on the west approach aren't one of T01–T24.
export function chartSites(sites:readonly Site[]):Site[]{
 const west=traps.find(m=>m.id==="West gates")!;
 const [x,y,u,v]=west.barrier!;
 return [...sites,{id:west.id,code:"W",district:"zone-crane-yard",title:west.id,tag:"hazard",anchorM:[(x+u)/2,(y+v)/2]}];
}

export function nearestSite(sites:readonly Site[],p:{x:number;y:number}){
 let nearest:Site|undefined,dist=120*120;
 for(const site of sites){
  const [x,y]=site.anchorM,d=(x-p.x)**2+(y-p.y)**2;
  if(d<dist){nearest=site;dist=d}
 }
 return nearest;
}
export function districtCall(site:Site){return calls[site.district]}

// Small maps show the exact anchor. On expanded charts the number can move
// away from a neighbour, with a leader pointing back to its actual position.
export function sitePins(g:CanvasRenderingContext2D,sites:readonly Site[],
 X:(n:number)=>number,Y:(n:number)=>number,r:number,selected="",district=""){
 const pins:Pin[]=[];
 g.save();g.textAlign="center";g.textBaseline="middle";g.font="bold "+Math.round(r*1.02)+"px monospace";
 for(const site of sites){
  const x=X(site.anchorM[0]),y=Y(site.anchorM[1]);
  let u=x,v=y;
  if(r>5)for(let i=0;pins.some(p=>Math.hypot(u-p.u,v-p.v)<r*2.27);i++){
   const angle=(i%12)*Math.PI/6,offset=r*(2.32+Math.floor(i/12));
   u=x+offset*Math.cos(angle);v=y+offset*Math.sin(angle);
  }
  pins.push({site,x,y,u,v});
  if(x!==u||y!==v){
   g.strokeStyle=g.fillStyle=tagInk[site.tag];g.lineWidth=2;
   g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fill();
  }
 }
 for(const {site,u,v} of pins){
  const dim=selected?selected!==site.id:district&&district!==site.district;
  g.globalAlpha=dim?0.3:1;
  g.beginPath();g.arc(u,v,r,0,Math.PI*2);
  g.fillStyle=tagInk[site.tag];g.strokeStyle=selected===site.id?"white":"#081b29";
  g.lineWidth=selected===site.id?5:r>5?2:1;g.fill();g.stroke();
  if(r>5){g.fillStyle="#081b29";g.fillText(site.code??site.id.slice(1),u,v+1,r*1.75)}
 }
 g.restore();
 return pins;
}

export function yardGuide(root:HTMLElement,sites:readonly Site[],draw:(g:CanvasRenderingContext2D)=>void,touch=false){
 const dialog=document.createElement("dialog");dialog.id="xlGuide";dialog.setAttribute("aria-labelledby","xlGuideTitle");
 dialog.innerHTML=`<style>
 #xlGuide{background:#0b202e;border:1px solid #3e5662;color:#fff7df;margin:auto;width:min(1580px,98vw);max-width:none;max-height:96dvh;padding:clamp(14px,1.8vw,32px);border-radius:8px}
 #xlGuide::backdrop{background:#06111af5}
 #xlGuide h2{font-size:clamp(26px,2.8vw,42px);margin:0 auto 0 0}
 #xlGuide header{padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid #304853}
 #xlGuide .plot{position:relative;width:100%;height:auto;touch-action:pan-y;border:1px solid #2c4857;border-radius:4px;cursor:crosshair}
 #xlGuide .chart{display:grid;grid-template-columns:1.1fr minmax(560px,1fr);gap:clamp(14px,2vw,28px);align-items:center}
 #xlGuide .directory{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
 #xlGuide h4{font:bold 12px/1.4 monospace;letter-spacing:.06em;color:#92b2c3;text-transform:uppercase;margin:14px 0 5px}
 #xlGuide :first-child>h4{margin-top:0}
 #xlGuide .entry{width:100%;display:grid;grid-template-columns:2em 1fr auto;align-items:center;gap:6px;padding:10px 2px;background:none;border:0;border-top:1px solid #28404d;border-radius:0;font:600 clamp(13px,1vw,16px)/1.2 Helvetica,Arial,sans-serif;text-align:left}
 #xlGuide .entry:hover,#xlGuide .entry[aria-pressed=true]{background:#224051;color:#fff}
 #xlGuide .entry span{color:var(--tag);text-transform:uppercase;font:bold 11px/1 monospace}
 #xlGuide .entry b{background:var(--tag);color:#081b29;padding:4px 0;border-radius:2px;font:bold 12px/1 monospace;text-align:center}
 #xlGuide .brief{font-size:15px;line-height:1.5;color:#dae7e9;min-height:3em;margin:.8em 0 0}
 #xlGuide .brief b{color:#75edce;font:700 13px monospace;text-transform:uppercase}
 #xlGuide .filtered{grid-template-columns:1fr}
 #xlGuide .filtered .entry{padding:16px 4px;font-size:16px}
 #xlGuide .filtered>div:empty{display:none}
 @media(max-height:740px){#xlGuide .entry{padding-block:6px}}
 @media(max-width:1070px){#xlGuide .chart{grid-template-columns:1fr}#xlGuide .plot{max-width:690px;margin:auto}}
 @media(max-width:650px){#xlGuide .directory{grid-template-columns:1fr}#xlGuide .entry{padding-block:12px}#xlGuide header{gap:8px}#xlGuide h2,#xlGuide small{width:100%}#xl #xlGuide select{flex:1;min-width:214px;padding-inline:6px;font-size:14px}#xl #xlClose{padding-inline:10px}}
 /* Keep the selector, map and back button in view while browsing the index. */
 @media(max-width:1070px),(max-height:720px){
 #xl #xlGuide[open]{--gt:max(6px,var(--xl-t,env(safe-area-inset-top)));--gb:max(6px,var(--xl-b,env(safe-area-inset-bottom)));
 --gl:max(6px,var(--xl-l,env(safe-area-inset-left)));--gr:max(6px,var(--xl-r,env(safe-area-inset-right)));
 inset:var(--gt) var(--gr) var(--gb) var(--gl);width:auto;height:auto;max-height:none;margin:0;padding:10px;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);overflow:clip}
 #xl #xlGuide header{display:flex;min-width:0;flex-wrap:nowrap;gap:6px;padding-bottom:8px;margin-bottom:8px}
 #xl #xlGuide h2{font-size:19px;width:auto;white-space:nowrap}
 #xl #xlGuide small{display:none}
 #xl #xlGuide select,#xl #xlClose{min-width:0;width:auto;padding:6px;font-size:14px;height:40px}
 #xl #xlGuide select{flex:1 1 0;width:0;max-width:280px}
 #xl #xlGuide .chart{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:stretch;min-height:0;gap:12px}
 #xl #xlGuide .chart>div:first-child{display:flex;min-height:0;flex-direction:column;justify-content:center}
 #xl #xlGuide .plot{position:relative;min-height:0;width:auto;height:auto;max-width:100%;aspect-ratio:1080/828;align-self:center;flex-shrink:1;margin:0}
 #xl #xlGuide .brief{flex-shrink:0;max-height:38%;font-size:14px;line-height:1.3;margin:6px 0 0;min-height:0;overflow:auto;touch-action:pan-y}
 #xl #xlGuide .brief b{font-size:12px}
 #xl #xlGuide .directory{min-height:0;overflow:auto;overscroll-behavior:contain;display:block;touch-action:pan-y;scrollbar-width:thin}
 #xl #xlGuide .entry{position:relative;padding:6px 2px;min-height:44px;font-size:14px;touch-action:pan-y}
 #xl #xlGuide .entry span{font-size:10px}
 }
 @media(max-width:590px),(max-height:450px){
 #xl #xlGuide[open]{padding:7px}
 #xl #xlGuide header{padding:0 0 5px;margin-bottom:5px}
 #xl #xlGuide .chart{gap:8px}
 #xl #xlGuide .entry{font-size:13px;gap:4px}
 #xl #xlGuide .entry span{position:absolute;clip-path:inset(100%)}
 #xl #xlGuide .brief,#xl #xlGuide .brief b{font-size:12px}
 #xl #xlGuide h2{font-size:16px;letter-spacing:-.045em}
 }
 @media(max-width:440px){#xl #xlGuide h2{position:absolute;clip-path:inset(100%)}}
 @media(max-width:650px) and (orientation:portrait){
 #xl #xlGuide .chart{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}
 #xl #xlGuide .plot{width:min(100%,49dvh)}
 #xl #xlGuide .entry{font-size:14px}
 #xl #xlGuide .entry span{position:static;clip-path:none}
 #xl #xlGuide .brief,#xl #xlGuide .brief b{max-height:none;font-size:14px}
 }
 </style>
 <header><h2 id="xlGuideTitle">Works <em>XL</em>　/　Yard map</h2>
 <small>${sites.filter(s=>!s.code).length} SITES　/　${xl.districts.length} DISTRICTS</small>
 <select id="xlDistrict" aria-label="Choose a district"><option value="">All districts</option></select>
 <button id="xlClose">${touch?"Back":"Back　M"}</button></header>
 <div class="chart"><div><canvas class="plot" width="1080" height="828" aria-label="Yard plan, numbered by site"></canvas>
 <p class="brief" aria-live="polite"></p></div><div class="directory"></div></div>`;
 root.append(dialog);
 const canvas=dialog.querySelector("canvas")!,g=canvas.getContext("2d")!,district=dialog.querySelector("select")!,
  brief=dialog.querySelector<HTMLElement>(".brief")!,list=dialog.querySelector<HTMLElement>(".directory")!;
 for(const d of xl.districts)district.add(new Option(d.name,d.zoneId));
 const pinSize=()=>matchMedia("(max-width:650px)").matches?27:20;
 let selected="",pins:Pin[]=[],phase:((id:string)=>Phase)|undefined;
 function focus(id:string){
  selected=id;
  draw(g);
  const scale=Math.min(canvas.width/1330,canvas.height/1020);
  pins=sitePins(g,sites,x=>canvas.width/2+x*scale,y=>canvas.height/2-y*scale,pinSize(),id,district.value);
  for(const row of list.querySelectorAll("button"))row.setAttribute("aria-pressed",String(row.dataset.site===selected));
  const site=sites.find(s=>s.id===selected);
  const d=xl.districts.find(d=>d.zoneId===(site?.district||district.value));
  const line=document.createElement("b");
  line.textContent=site?(site.code??site.id)+"  /  "+site.title+"  ·  "+site.tag+(phase?"  ·  "+phase(site.id):""):d?.name??"Site index";
  const note=site?.code==="W"?"Watch for the amber signal before the gates swing across the west approach.":d?calls[d.zoneId]:"Choose a district or a site to locate it on the course.";
  brief.replaceChildren(line,document.createElement("br"),note);
 }
 function populate(){
  const columns=[document.createElement("div"),document.createElement("div")];
  list.scrollTop=0;list.replaceChildren(...columns);list.classList.toggle("filtered",!!district.value);
  for(const d of xl.districts){
   if(district.value&&d.zoneId!==district.value)continue;
   const section=document.createElement("section"),heading=document.createElement("h4");heading.textContent=d.name;section.append(heading);
   for(const site of sites.filter(s=>s.district===d.zoneId)){
    const row=document.createElement("button"),num=document.createElement("b"),tag=document.createElement("span");
    row.className="entry";row.dataset.site=site.id;row.style.setProperty("--tag",tagInk[site.tag]);
    num.textContent=site.code??site.id;tag.textContent=site.tag;
    row.append(num,site.title,tag);row.onclick=()=>{
     focus(selected===site.id?"":site.id);
     if(canvas.getBoundingClientRect().bottom<0)dialog.scrollTop=0;
    };section.append(row);
   }
   const left=["zone-crane-yard","zone-channel","zone-crossdock8"].includes(d.zoneId);
   if(section.childElementCount>1)columns[+!left].append(section);
  }
  focus("");
 }
 canvas.onclick=e=>{
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;
  const pin=pins.find(p=>Math.hypot(p.u-x,p.v-y)<pinSize()+4);
  if(pin&&district.value&&pin.site.district!==district.value){district.value=pin.site.district;populate()}
  focus(pin&&pin.site.id!==selected?pin.site.id:"");
 };
 district.onchange=populate;
 dialog.querySelector("button")!.onclick=()=>dialog.close();
 return {dialog,refresh(){if(dialog.open)focus(selected)},open(readPhase?:typeof phase){phase=readPhase;district.value="";populate();dialog.showModal();dialog.scrollTop=0}};
}

// Map touches to the same key masks as a keyboard. Keep a short tap until
// the next simulation tick, even when no frame ran between down and up.
export function touchPad(root:HTMLElement){
 const pad=document.createElement("nav");pad.id="xlPad";pad.hidden=true;
 root.append(pad);
 pad.setAttribute("aria-label","Driving controls");
 const presses=new Presses<number>();
 const buttons=new Map<HTMLElement,number>();
 const paint=()=>{
  for(const [button,bit] of buttons)button.classList.toggle("held",presses.active(bit));
 };
 const clear=()=>{presses.clear();paint()};
 function mount(royale:boolean,watch:boolean){
  clear();buttons.clear();pad.replaceChildren();pad.hidden=watch;
  if(watch)return;
  const commands:[number,string][]=[
   [Key.Left,royale?"Home":"Left"],[Key.Right,royale?"Ticket":"Right"],
   royale?[Key.Pickup,"Use"]:[Key.Fire,"Tag"],[Key.Brake,"Brake"],[Key.Gas,royale?"Move":"Gas"]
  ];
  for(const [bit,label] of commands){
   const b=document.createElement("button");b.textContent=label;
   buttons.set(b,bit);
   b.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();b.setPointerCapture(e.pointerId);
    presses.down(e.pointerId,bit);paint();
   };
   // Slide a thumb between paired controls without lifting it. Leaving the
   // pair is neutral. Crossing the action button must never fire a tag.
   const pair=bit===Key.Left||bit===Key.Right?Key.Left|Key.Right:
     bit===Key.Gas||bit===Key.Brake?Key.Gas|Key.Brake:0;
   b.onpointermove=e=>{
    if(!pair||!presses.has(e.pointerId))return;
    const hit=document.elementFromPoint(e.clientX,e.clientY);
    const next=hit instanceof HTMLElement?buttons.get(hit):0;
    presses.down(e.pointerId,pair&(next??0));paint();
   };
   b.onpointerup=e=>{presses.up(e.pointerId);paint()};
   b.onlostpointercapture=b.onpointercancel=e=>{presses.cancel(e.pointerId);paint()};
   b.onclick=e=>{if(!e.detail)presses.tap(bit)};
   pad.append(b);
  }
 }
 return {mount,sample:()=>presses.sample(),clear,hide(){clear();pad.hidden=true}};
}
