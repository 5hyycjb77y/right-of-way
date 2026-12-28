import {position,isWet,stations} from "./rainfront";
import {stormPhase} from "./clouds";
import {bad} from "./creek";
import {invert,roads} from "./creek-grade";
import type {installCreek} from "./creek-play";
import {capacity,type Plan} from "./ternwater";

type Stream=ReturnType<typeof installCreek>;
const number=new Intl.NumberFormat("en-CA",{maximumFractionDigits:0});
const litres=(v:number)=>(v>0&&v<1?"<1":number.format(v))+" L";
const rate=(q:number)=>(q>0&&q<.1?"<0.1":q.toFixed(1))+" L/s";
const clock=(s:number)=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
const fill=(x:number)=>Math.max(0,Math.min(1,x));
const roadLevel=.015-invert(roads[bad]);
const line=(name:string,value:string,note:string,fraction:number,alarm=false)=>({name,value,note,fraction:fill(fraction),alarm});

// A snapshot of committed states. A field dispatch, a missing model and
// an unstaffed desk are different from a measured zero or a failed pump.
function plant({pumps:p}:Stream){
 const r=p.run,w=p.water;
 if(p.blocked)return line("Ternwater","Unavailable","Check the saved pump model",0,true);
 if(!r&&!w)return line("Ternwater",p.field?"Dispatched":"No call",p.field?"Awaiting the crew":"The creek → Ternwater",0);
 const volume=w?.litres??r?.litres??0;
 const live=r&&p.now>=r.trip&&r.finished<0;
 const fault=r?.fault==="main"?"Board":r?.fault==="east"?"East":"West";
 const offline=live||r?.fault==="main"&&r.finished>=0;
 const status=offline?fault+" out · "+(p.running?"spare on":r&&r.pressed>=0?"start refused":"spare off"):
  !r?"Crew dispatched":r.finished>=0?w?.lead?"Lead running":"Between storms":p.now<r.trip?"Call armed":"On watch";
 const spill=w?.spill??0;
 const receipt=p.surface.flow;
 const note=spill?status+" · "+litres(spill)+" spilled this trip · "+
  (receipt?litres(receipt.creekMl/1000)+" to creek":"Route unknown"):status;
 return line("Ternwater",litres(volume),note,volume/capacity,!!offline&&!p.running||volume>=capacity);
}

export function town(s:Stream){
 const h=s.north(),p=s.pools,d=s.s.diversion,level=s.c.depth[bad],flood=s.c.flood();
 const road=d?.failed?"Dam breached":flood?"Flooded":s.excavated?"Excavated":s.works?.closed?"Work zone":
  s.s.blocked?"Pipe blocked":s.s.large?"Larger opening":"Pipe clear";
 const held=p?.total()??0;
 const storage=p?.banks.reduce((v,b)=>v+b.cells.reduce((a,c)=>a+c.capacity,0),0)??0;
 const plantRow=plant(s);
 const priority=d?.failed?"Dam breached":flood?"Road flooded":s.pumps.blocked?"Plant unknown":plantRow.alarm?plantRow.note.split(" · ")[0]:
  s.s.blocked?"Pipe blocked":s.excavated?"Excavation":null;
 return {priority,rows:[
  line("Headwaters",rate(h.rate/1e6),litres((h.moving+h.detained)/1e6)+" pending · "+litres(h.sent/1e6)+" delivered",h.rain?h.sent/h.rain:0),
  line("North Road",level.toFixed(2)+" m rise",road+" · "+(d&&!d.failed&&d.gate<1?d.crest.toFixed(2)+" m dam crest":
   roadLevel.toFixed(2)+" m flood level"),level/(d&&!d.failed&&d.gate<1?d.crest:roadLevel),!!d?.failed||flood||s.s.blocked),
  line("Ditch pockets",p?litres(held/1e6):"Unavailable",p?(p.pump>=0?"Pumping · ":"Held · ")+litres(storage/1e6)+" capacity":"Survey unavailable",storage?held/storage:0),
  plantRow
 ]};
}

const css=`
#free #xlPanels #xlWest>#stormwatch{order:1;flex:1 0 100%;width:100%!important;border:1px solid #99e6e541;background:linear-gradient(130deg,#102e3bf7,#071b27f5);border-radius:12px;color:#effaff;box-shadow:0 5px 18px #06233327;pointer-events:auto;text-align:left;font:500 13px/1.24 system-ui;font-variant-numeric:tabular-nums}
#stormwatch *{box-sizing:border-box}
@media(min-width:941px) and (min-height:541px) and (pointer:fine){
 #free #xlPanels #xlWest:has(#stormwatch[open]){max-height:calc(100% - 225px)}
}
#free #xlPanels #stormwatch summary{display:flex;gap:9px;align-items:center;min-height:46px;line-height:1.2;list-style:none;padding:5px 11px;white-space:normal;text-align:left}
#stormwatch summary::-webkit-details-marker{display:none}
#stormwatch summary:focus-visible{outline:2px solid #ffcd7b;border-radius:10px}
#stormwatch summary svg{flex:none;color:#8ce2db;width:29px}
#stormwatch summary:after{content:"";width:7px;height:7px;border-bottom:2px solid #9ac7cf;border-right:2px solid #9ac7cf;transform:rotate(45deg);margin:-3px 2px 0 1px}
#stormwatch[open] summary:after{transform:rotate(225deg);margin-top:4px}
#stormwatch summary strong{font-weight:720;font-size:14px}
#stormwatch summary span{flex:1;text-align:right;color:#a3eae7;font-size:12px;font-weight:700}
#stormwatch summary em{color:#ffd186;font-size:17px;font-style:normal;font-weight:700}
#stormwatch .swBody{padding:0 12px}
#stormwatch .swMeta{display:flex;justify-content:space-between;font:700 10px/1.5 system-ui;letter-spacing:1px;text-transform:uppercase;color:#a2cecf}
#stormwatch .swForecast{padding:7px 0;border-block:1px solid #8cc7cb40}
#stormwatch .swTrack{position:relative;height:11px;background:#35505c;border-radius:3px;overflow:hidden;margin:4px 0}
#stormwatch .swTrack i{position:absolute;top:0;height:100%;background:repeating-linear-gradient(-55deg,#62d3e6 0 4px,#9ce9fa 4px 6px)}
#stormwatch .swTrack:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,#0b202cbb 0 1px,transparent 1px 25%)}
#stormwatch .swRow{padding:7px 0 2px;--ink:#76ddca}
#stormwatch .swRow[data-alert=true]{--ink:#ffab76}
#stormwatch .swRow b{float:right;color:var(--ink);font-weight:750}
#stormwatch .swRow small{display:block;font-size:11.5px;color:#c4dcdf;margin:2px 0 4px}
#stormwatch .swRow i{display:block;height:3px;border-radius:3px;background:linear-gradient(to right,var(--ink) var(--fill),#2e4b59 var(--fill))}
#stormwatch .swPath{display:flex;gap:3px;align-items:center;height:16px;margin-top:5px}
#stormwatch .swPath i{flex:1;height:6px;background:#47606b;border-radius:2px}
#stormwatch .swPath i:nth-child(4){margin-right:5px}
#stormwatch .swPath i:nth-child(8){box-shadow:0 0 0 1.5px #ffcc7b}
#stormwatch .swPath i[data-wet=true]{height:12px;background:repeating-linear-gradient(-62deg,#61cee9 0 3px,#aff3fb 3px 5px)}
#stormwatch .swPlaces{display:flex;justify-content:space-between;font:650 11px/1.3 system-ui;color:#b4dadc}
#stormwatch .swPlaces strong{color:#ffd186;position:absolute;left:58%;transform:translateX(-50%)}
#stormwatch .swPlaces{position:relative}
#stormwatch .swLegend{font-size:10.5px;color:#adc9d1;margin-top:5px}
#stormwatch summary small{display:block;color:#ffb17a;font-size:11px;font-weight:650}
#stormwatch[open] summary small,#stormwatch summary small:empty{display:none}
.swRemote{color:#9ce9e2;font:650 12px/1.3 system-ui;margin-top:5px}
#highLift.idle .swRemote{display:none}
@media(max-width:940px),(pointer:coarse),(max-height:540px){
 #free.single #xlPanels:has(#stormwatch[open]){max-height:calc(100% - 332px - env(safe-area-inset-bottom))}
 #free.single #xlPanels:has(#stormwatch[open]) #xlWest>:not(#stormwatch),#free.single #xlPanels:has(#stormwatch[open]) #xlEast>*{display:none!important}
 #free #xlPanels #stormwatch summary{min-height:44px}
 #stormwatch .swRow{padding-top:5px}
}
@media(max-height:480px){
 #free.single #xlPanels #stormwatch summary{gap:6px;padding-inline:8px}
 #stormwatch summary svg,.swRemote{display:none}
 #free.single #xlPanels #xlWest:has(#stormwatch[open]){left:auto;right:var(--far);max-height:calc(100% - 134px);width:min(340px,47vw)}
 #stormwatch .swLegend{display:none}
 #stormwatch .swForecast{padding:2px 0}
 #stormwatch .swTrack{margin:2px 0;height:8px}
 #stormwatch .swRow{padding:4px 0 0;font-size:12px}
 #stormwatch .swRow small{font-size:11px;margin:1px 0 2px}
 #free.single #xlPanels #stormwatch[open] summary{position:sticky;top:0;background:#102c39;z-index:1}
}
@media(max-width:360px){#stormwatch summary svg{display:none}}
`;

export function stormwatch(root:HTMLElement,s:Stream,plan:Plan,bakery?:ReturnType<typeof import("./drive-save").ridgeBakery>["read"]){
 const panel=document.createElement("details");
 panel.id="stormwatch";
 panel.innerHTML=`<style>${css}</style>
 <summary><svg viewBox="0 0 34 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
 <path d="M9 20H7a6 6 0 0 1 0-12 9 9 0 0 1 17 2 5 5 0 1 1 2 10h-3"/>
 <path d="m12 17-3 7m10-8-5 12m9-4-2 5" stroke="#ffcc7b"/></svg>
 <strong>Stormwatch<small></small></strong><span></span><em></em></summary>
 <div class="swBody"><div class="swForecast">
 <div class="swMeta"><span id="swPhase"></span><span>North Road</span></div>
 <div class="swTrack" role="img"><i></i><i></i></div>
 <div class="swMeta"><span>Now</span><span>+1 min</span><span>+2 min</span></div>
 <div class="swPath" role="img">${stations.map(()=>"<i></i>").join("")}</div>
 <div class="swPlaces"><span>Hills</span><strong>North Road</strong><span>Coast</span></div></div>
 ${["hill","road","pools","well"].map(k=>`<div class="swRow" data-station="${k}"><b></b><strong></strong><small></small><i></i></div>`).join("")}
 <div id="ridgeReceipt" hidden style="font-size:13px;border-top:1px solid #ffffff30;padding:6px 0;color:#ffda95">
 <strong>Ridge Bakery</strong> · <span></span><div style="color:#cfe2e6"></div></div>
 <div class="swLegend">Rain moves south · Hill bar tracks delivery to creek.</div></div>`;
 const slip=panel.querySelector<HTMLElement>("#ridgeReceipt")!,stock=slip.querySelector("span")!;
 const header=panel.querySelector("summary")!,label=header.querySelector("span")!,timer=header.querySelector("em")!;
 const phase=panel.querySelector("#swPhase")!,track=panel.querySelector(".swTrack")!,alert=header.querySelector("small")!;
 const path=panel.querySelector(".swPath")!,cells=Array.from(path.querySelectorAll("i"));
 const northFirst=[...stations.slice(0,4).reverse(),...stations.slice(4)];
 const windows=Array.from(track.querySelectorAll("i"));
 const rows=Array.from(panel.querySelectorAll<HTMLElement>(".swRow"),el=>({
  el,name:el.querySelector("strong")!,value:el.querySelector("b")!,note:el.querySelector("small")!,bar:el.querySelector("i")!
 }));
 const remote=Array.from(root.querySelectorAll("#northRoad .brief,#highLift .liftNote"),host=>{
  const a=document.createElement("div");a.className="swRemote";host.append(a);return a;
 });
 const write=(e:Element,v:string)=>{if(e.textContent!==v)e.textContent=v};
 let last=-1;
 function update(t:number){
  const batch=Math.floor(t/6);
  if(batch===last)return;
  last=batch;
  const f=stormPhase(batch*6,plan),{priority,rows:reading}=town(s);
  const title=f.wet?"Clears in":"Rain in",time=clock(Math.ceil(f.change/60));
  const state=f.wet?"Raining":f.change<=1080?"Approaching":f.sky.cover?"Clearing":"Dry";
  const age=position(batch*6,plan),moving=s.moving(batch*6);
  const wet=northFirst.map(n=>moving?isWet(age,n):f.wet);
  const hills=wet.slice(0,4).some(Boolean),coast=wet.at(-1);
  const report=!moving?"Uniform rain cycle":!f.wet&&hills?"Rain in hills":!f.wet&&coast?"Rain on coast":
   f.wet&&!hills?"Hills clearing":f.wet&&!coast?"Front at road":f.wet?"All gauges wet":"";
  write(label,title);write(alert,priority||report);write(timer,time);
  header.setAttribute("aria-label","Stormwatch · "+title+" "+time+(priority||report?" · "+(priority||report):""));
  for(const a of remote)write(a,a.closest("#northRoad")?
   (priority??"Hills · "+reading[0].value):title+" "+time+" · "+(priority??"Creek "+reading[1].value));
  if(!panel.open)return;
  const r=bakery?.();
  if(r){
   slip.hidden=false;
   write(stock,r.stock===null?"Stock unavailable":r.stock+" sacks");
   write(slip.lastElementChild!,r.stock===null?"Trip record protected":r.at===undefined?"Awaiting High Lift":
    "High Lift +3 at "+clock(Math.floor(r.at/60))+" into trip"+(r.kept?" · Saved":" · Unsaved"));
  }
  write(phase,state);
  path.setAttribute("aria-label",(report||"Dry")+" · "+wet.filter(Boolean).length+" of 13 gauges raining, north to south");
  cells.forEach((e,i)=>{if(e.dataset.wet!==String(wet[i]))e.dataset.wet=String(wet[i])});
  track.setAttribute("aria-label",f.windows.filter(([l,r])=>r>l).map(([l,r])=>"Rain from +"+clock(Math.round(l*120))+" to +"+clock(Math.round(r*120))).join(". "));
  f.windows.forEach(([l,r],i)=>{windows[i].style.left=l*100+"%";windows[i].style.width=(r-l)*100+"%"});
  rows.forEach(({el,name,value,note,bar},i)=>{
   const r=reading[i];
   write(name,r.name);write(value,r.value);write(note,r.note);
   el.dataset.alert=String(r.alarm);bar.style.setProperty("--fill",r.fraction*100+"%");
  });
 }
 for(const type of ["pointerdown","click","keydown","keyup"])panel.addEventListener(type,e=>e.stopPropagation());
 panel.ontoggle=()=>{const t=last;last=-1;update(Math.max(0,t)*6)};
 root.querySelector("#xlWest")!.append(panel);
 return update;
}
