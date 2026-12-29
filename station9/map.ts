import {FreightRun,routes} from "./freight-run";
import {edge,onFoot,trail} from "./trail-guide";
import {salvageSite as s} from "./salvage-site";
import {winter} from "./winter";
import {shore} from "./far-shore";
import {dome} from "./dome";
import {centreOf} from "./crawler";
import {work} from "./bowl";
import {freight} from "./impact";
import {gate} from "./build-day-gate";
import {siteAddress} from "../web/site-pass";
import {drawAtlas} from "./atlas";
import {labels,edgeCue,chartStyle} from "./chart";
import {cabCenter} from "./cabs";
import {guide,places,way,course} from "./way";
import {freeNames} from "../machines/free-fleet";
import type {Unit} from "../machines/free";

// The place belongs to the trip, like the rest of its save. Any other start= has its own words for where to go.
// Storage can be blocked or full. Then the place is only forgotten when the page closes.
const KEY="row.xl.way.1",trip=()=>{const q=new URLSearchParams(location.search);return q.get("start")==="dig-west"&&q.get("resume")!=="off"},kept={read(){try{return trip()?localStorage.getItem(KEY):null}catch{return null}},write(name:string){if(trip())try{name?localStorage.setItem(KEY,name):localStorage.removeItem(KEY)}catch{}}};
export function freeMap(root:HTMLElement,label:(u:Unit)=>string=u=>freeNames[u.t],number:(u:Unit)=>number=()=>2,yard?:import("./live-yard").LiveYard,mark?:(run:FreightRun)=>void){
 const box=document.createElement("div"),plan=document.createElement("canvas"),button=document.createElement("button"),locator=document.createElement("div");
 plan.width=1400;plan.height=1040;box.id="planXL";box.hidden=true;
 plan.setAttribute("aria-label","Works XL road map with truck heading and Station 9");
 // It stays in a corner, clear of the truck and the road ahead. The names are real buttons, so they are the same size on any screen.
 box.innerHTML=`<style>${chartStyle}</style><header><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 6l6-3 8 3 6-3v15l-6 3-8-3-6 3zM8 3v15m8-12v15"/></svg><strong>Town &amp; coast</strong><small></small><button type="button" aria-label="Close map">×</button></header>`;
 const coords=box.querySelector("small")!,cue=edgeCue(root);
 box.querySelector("header button")!.addEventListener("click",()=>toggle());
 const words=document.createElement("p");words.setAttribute("role","status");
 const frame=document.createElement("div");frame.className="sheet";frame.append(plan);box.append(frame,words);
 // Pressing a place says which way to go. Press again to stop.
 const going=guide(kept),run=new FreightRun();
 const selectors:HTMLButtonElement[]=[];
 function reflect(){
  for(const b of selectors)b.setAttribute("aria-pressed",String(run.line===b.dataset.line));
 }
 if(new URLSearchParams(location.search).get("start")==="dig-west"){
  const row=document.createElement("div");row.className="freightChoice";
  row.innerHTML="<strong>Freight Run</strong>";
  for(const line of ["Bridge","Belt"] as const){
   const b=document.createElement("button");b.type="button";b.dataset.line=line;b.textContent=line;
   b.setAttribute("aria-label","Freight Run · "+line);
   b.onclick=()=>{if(going.to)going.pick();run.select(run.line===line&&!run.finish?undefined:line);reflect();press();b.blur()};
   selectors.push(b);row.append(b);
  }
  box.insertBefore(row,words);reflect();
 }
 const press=()=>names.forEach((n,i)=>n.setAttribute("aria-pressed",String(places[i]===going.to)));
 const names=places.map(p=>{
  const b=document.createElement("button"),name=document.createElement("span");
  name.textContent=p.name;b.append(name);b.type="button";
  const [x,y]=labels[p.name]??[(700+p.x)/1400,(431-p.y*.74)/1040];
  b.style.left=x*100+"%";b.style.top=y*100+"%";
  b.onclick=()=>{run.select();reflect();going.pick(going.to===p?undefined:p);press();b.blur()};
  frame.append(b);return b;
 });
 press();
 button.id="mapXL";button.textContent="XL map　M";
 root.querySelector("nav")!.prepend(button);root.append(box);
 locator.style.cssText="position:absolute;right:12px;top:72px;z-index:4;padding:7px 10px;border:1px solid #79ffdd66;border-radius:8px;background:#071b26eF;color:#79ffdd;font:12px monospace;pointer-events:none;display:none";root.append(locator);
 function toggle(){box.hidden=!box.hidden;cue("");button.setAttribute("aria-expanded",String(!box.hidden));button.textContent=box.hidden?"XL map　M":"Close map　M"}
 button.onclick=toggle;
 let previous="";
 const g=plan.getContext("2d")!,px=(x:number)=>700+x,py=(y:number)=>431-y*.74;
 function draw(u:Unit,rest:readonly Unit[],walker?:{x:number;y:number;heading:number},trial=""){
  const walking=!!walker;
  const target=walker&&going.to?.name==="519 Chester"?onFoot(walker.x,walker.y,walker.heading):"";
  const warning=walker?edge(walker.x,walker.y):"";
  locator.style.display=walking&&!root.classList.contains("clean")&&!root.classList.contains("paused")&&box.hidden?"block":"none";
  if(walking&&locator.style.display==="block"){
   // The way back to the truck you came in. The other rig only while it is close by and you are still beside yours.
   const far=(v:Unit)=>{const c=cabCenter(v);return Math.hypot(c.x-walker.x,c.y-walker.y)},other=rest.reduce((a,b)=>far(b)<far(a)?b:a),rig=far(u)<8&&far(other)<120?other:u;
   const cab=cabCenter(rig),dx=cab.x-walker.x,dy=cab.y-walker.y;
   const octant=Math.round((Math.atan2(dy,dx)-walker.heading)*4/Math.PI);
   const arrow=["↑","↖","←","↙","↓","↘","→","↗"][(octant%8+8)%8];
   locator.textContent=warning||target||label(rig)+"  "+Math.round(Math.hypot(dx,dy))+" m  "+arrow;
  }
  const me=walker??{x:u.c.pose.x/1000,y:u.c.pose.y/1000,heading:u.c.pose.h*Math.PI/180};
  const to=going.to;
  if(to&&run.line){run.select();reflect()}
  mark?.(run);
  const signal=run.line&&yard?.stations.find(s=>s.m.id===(run.line==="Bridge"?"T20":"T09"));
  const phase=signal?signal.m.phase?.(signal.now.t):undefined;
  const freightTip=walking?"":run.cue(me.x,me.y,phase);
  if(box.hidden){
   const message=warning||target||freightTip||(to?to.name+" · "+way(to,me.x,me.y,me.heading):trial);
   if(message||previous){cue(message);previous=message}
   return;
  }
  const here="E "+Math.round(me.x)+"  N "+Math.round(me.y);
  if(coords.textContent!==here)coords.textContent=here;
  const description=run.line?(run.finish?run.status+" · Tap to rearm":run.began<0?"Solo · Cross east at E 24, N −420 · Tap again to cancel":run.line+" · "+Math.round(run.distance)+" m · "+freightTip):"";
  const said=warning||target||description||(to?to.name+" · "+way(to,me.x,me.y,me.heading):me.y< -700?"Malahat is off the foot of this map. The ferry takes you back":"Choose a destination for directions");
  if(words.textContent!==said){words.textContent=said;press()}
  // Marks and lettering are drawn for the size on screen. Lettering that would come out too small is left off.
  const k=Math.max(1,600/(plan.clientWidth||600)),text=k<1.45,plain=k<1.16;
  drawAtlas(g);g.lineCap=g.lineJoin="round";
  g.font="600 "+Math.round(22*k)+"px system-ui";g.textAlign="left";
  g.fillStyle="#ffc652";g.fillRect(px(49),py(72),42,29);
  g.strokeStyle="#69eac3";g.lineWidth=4;g.beginPath();g.moveTo(px(73),py(10));g.lineTo(px(165),py(10));g.lineTo(px(165),py(58));g.lineTo(px(s.east),py(58));g.lineTo(px(s.east),py(s.north));g.stroke();
  g.fillStyle="#69eac3";g.fillRect(px(s.east-3),py(s.north+4),21,8);
  g.fillStyle="#ffd97a";g.beginPath();g.arc(px(winter.x),py(winter.y),13,0,Math.PI*2);g.strokeStyle=g.fillStyle;g.lineWidth=4;g.stroke();
  g.save();g.strokeStyle="#ffce65";g.lineWidth=4;g.setLineDash([7,6]);g.beginPath();
  g.moveTo(px(73),py(10));g.lineTo(px(150),py(10));g.lineTo(px(190),py(48));
  g.lineTo(px(307),py(48));g.arcTo(px(325),py(48),px(325),py(96),16);
  g.arcTo(px(325),py(96),px(268),py(96),16);g.lineTo(px(268),py(96));g.stroke();g.restore();
  g.fillStyle="#ffce65";g.fillRect(px(236),py(99),32,6);
  g.fillStyle="#ff9153";g.fillRect(px(freight.x)-5,py(freight.y+42),10,85);
  if(siteAddress){g.fillStyle="#ff9a3d";g.fillRect(px(gate.x)-4,py(gate.y+9),8,18);}
  g.save();g.lineWidth=4;g.strokeStyle="#b8a77a";
  if(shore.open){g.strokeStyle="#91cede";g.setLineDash([5,9]);g.beginPath();g.moveTo(px(500),py(-529));g.lineTo(px(500),py(-780));g.stroke();g.setLineDash([])}
  g.beginPath();g.ellipse(px(dome.x),py(dome.y),98,84,0,0,2*Math.PI);g.fillStyle="#143c39";g.fill();g.stroke();
  g.restore();
  if(!work&&document.getElementById("inspectRing")){g.save();g.textAlign="center";g.fillStyle="#81f7d4";g.font="bold 17px monospace";if(plain)g.fillText("RING · I",px(dome.x),py(dome.y)+32);g.restore();}
  if(work){
   g.save();g.strokeStyle="#83e3ff";g.lineWidth=5;g.beginPath();g.moveTo(px(dome.x),py(dome.y));g.lineTo(px(dome.x+96),py(dome.y-99));g.stroke();
   g.fillStyle="#83e3ff";g.font="bold 17px monospace";if(plain)g.fillText("HAUL",px(dome.x+96),py(dome.y-99)+18);g.restore();
   g.save();g.fillStyle="#ffc25e";g.fillRect(px(dome.x),py(dome.y)+16,112,5);
   g.beginPath();g.arc(px(dome.x+112),py(dome.y)+18,8,0,2*Math.PI);g.fill();
   g.font="bold 18px monospace";g.textAlign="center";if(plain)g.fillText("TIP",px(dome.x+112),py(dome.y)+47);g.restore();
  }
  if(work?.crawler){
   g.save();g.strokeStyle="#ffd477";g.setLineDash([5,5]);g.beginPath();
   g.ellipse(px(dome.x+3.3),py(dome.y+127),Math.abs(px(110)-px(0)),Math.abs(py(110)-py(0)),0,0,Math.PI*2);
   g.stroke();g.fillStyle="#ffdc7f";g.textAlign="center";g.font="bold 16px monospace";
   if(plain)g.fillText("NORTH BOWL",px(dome.x+3.3),py(dome.y+190));g.restore();
   const m=work.crawler,x=px(dome.x+m.x),y=py(dome.y+m.y);
   g.save();g.lineWidth=3;g.strokeStyle="#ffdc7f";g.fillStyle="#122226";
   g.beginPath();g.arc(x,y,9,0,Math.PI*2);g.fill();g.stroke();
   g.beginPath();g.moveTo(x,y);g.lineTo(x+40,y-40);g.lineTo(x+52,y-40);g.stroke();
   g.font="bold 17px monospace";g.textAlign="left";g.fillStyle="#ffdc7f";if(plain)g.fillText("EXCAVATOR",x+56,y-35);
   if(work.bite>=0){const p=centreOf(work.bite);g.fillStyle="#ff8968";g.fillRect(px(dome.x+p.x)-4,py(dome.y+p.y)-4,8,8)}
   g.restore();
  }
  g.font="bold "+Math.round(17*k)+"px system-ui";g.textAlign="center";
  for(const other of rest){
   const x=px(other.c.pose.x/1000),y=py(other.c.pose.y/1000);
   g.fillStyle="#f3efe3";g.strokeStyle="#071b26";g.lineWidth=3;g.beginPath();g.arc(x,y,9*k,0,Math.PI*2);g.fill();g.stroke();
   if(rest.length>1&&text){g.fillStyle="#071b26";g.fillText(String(number(other)),x,y+6*k)}
  }
  g.textAlign="left";
  g.save();g.strokeStyle="#ffb858";g.lineWidth=3*k;g.setLineDash([10,9]);
  g.beginPath();g.moveTo(px(60),py(-470));g.lineTo(px(60),py(-700));g.lineTo(px(465),py(-700));g.stroke();
  if(target){
   g.setLineDash([]);g.strokeStyle="#ff8de0";g.beginPath();
   for(const [a,b] of trail)g.lineTo(px(a),py(b));g.stroke();
   g.fillStyle="#ffe767";g.beginPath();g.arc(px(144),py(-614),9*k,0,Math.PI*2);g.fill();
  }
  g.restore();
  if(to){
   const path=course(to,me.x,me.y);
   g.save();g.beginPath();
   for(const p of path)g.lineTo(px(p.x),py(p.y));
   g.lineWidth=14*k;g.strokeStyle="#002f43b5";g.stroke();
   g.lineWidth=7*k;g.strokeStyle="#73ffdc";g.shadowColor="#45ffda";g.shadowBlur=12;g.stroke();
   g.restore();
  }
  if(run.line){
   const {path}=routes[run.line];
   g.save();g.beginPath();for(const p of path)g.lineTo(px(p.x),py(p.n));g.closePath();
   g.lineWidth=15*k;g.strokeStyle="#082637";g.stroke();g.lineWidth=7*k;g.strokeStyle="#ffcd69";g.stroke();
   g.beginPath();for(const p of path.slice(0,run.index+1))g.lineTo(px(p.x),py(p.n));g.strokeStyle="#64ffcd";g.stroke();
   for(const [x,n,a] of [[24,-420,0],[600,-260,Math.PI/2],[410,-90,Math.PI],[-345,-168,-Math.PI/2],[-175,-245,0]]){
    g.save();g.translate(px(x),py(n));g.rotate(-a);g.scale(k,k);g.fillStyle=x===24?"#85ffdc":"#ffda87";g.strokeStyle="#112b34";g.lineWidth=4;
    g.beginPath();g.moveTo(20,0);g.lineTo(-12,-13);g.lineTo(-6,0);g.lineTo(-12,13);g.closePath();g.stroke();g.fill();g.restore();
   }
   g.restore();
  }
  // Callout leaders end at the original, surveyed game marks.
  for(const p of places){
   const anchor=labels[p.name];if(!anchor)continue;
   const a=px(p.x),b=py(p.y),picked=to===p;
   g.save();g.lineWidth=2.7*k;g.strokeStyle=picked?"#afffe9":"#c4e9dfaf";
   g.beginPath();g.moveTo(a,b);g.lineTo(anchor[0]*1400,anchor[1]*1040);g.stroke();
   g.beginPath();g.arc(a,b,(picked?10:6)*k,0,Math.PI*2);g.fillStyle=picked?"#70ffdc":"#ffe2a1";g.fill();
   g.strokeStyle="#0c202c";g.stroke();g.restore();
  }
  const inset=(v:number,max:number)=>Math.max(29*k,Math.min(max-29*k,v));
  const {x,y,h}=u.c.pose;
  g.save();g.translate(inset(px(x/1000),1400),inset(py(y/1000),1040));g.rotate(-h*Math.PI/180);g.scale(k,k);
  g.beginPath();g.arc(0,0,31,0,2*Math.PI);g.fillStyle="#61f9de35";g.fill();g.strokeStyle="#8afff0aa";g.lineWidth=2;g.stroke();
  g.fillStyle="#79ffdd";g.strokeStyle="#021820";g.lineWidth=5;
  g.beginPath();g.moveTo(23,0);g.lineTo(-18,-16);g.lineTo(-10,0);g.lineTo(-18,16);g.closePath();g.stroke();g.fill();g.restore();
  if(walker){g.save();g.translate(inset(px(walker.x),1400),inset(py(walker.y),1040));g.rotate(-walker.heading);g.scale(k,k);g.fillStyle="#ff8de0";g.beginPath();g.arc(0,0,14,0,Math.PI*2);g.fill();g.fillStyle="#071b26";g.fillRect(0,-2,13,4);g.restore()}
 }
 return {draw,toggle,going,run,close:()=>{if(!box.hidden)toggle()}};
}
