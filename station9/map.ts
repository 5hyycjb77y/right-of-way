import {edge,onFoot,trail} from "./trail-guide";
import {salvageSite as s} from "./salvage-site";
import {winter} from "./winter";
import {road,chesterRoad} from "./inlet";
import {shore} from "./far-shore";
import {dome,domeRoute} from "./dome";
import {centreOf} from "./crawler";
import {work} from "./bowl";
import {freight} from "./impact";
import {gate} from "./build-day-gate";
import {siteAddress} from "../web/site-pass";
import {xl,edges,segment} from "../works-xl/track";
import {districtPads} from "../works-xl/hud-plot";
import {cabCenter} from "./cabs";
import {guide,places,way} from "./way";
import {freeNames} from "../machines/free-fleet";
import type {Unit} from "../machines/free";

// The place belongs to the trip, like the rest of its save. Any other start= has its own words for where to go.
// Storage can be blocked or full. Then the place is only forgotten when the page closes.
const KEY="row.xl.way.1",trip=()=>{const q=new URLSearchParams(location.search);return q.get("start")==="dig-west"&&q.get("resume")!=="off"},kept={read(){try{return trip()?localStorage.getItem(KEY):null}catch{return null}},write(name:string){if(trip())try{name?localStorage.setItem(KEY,name):localStorage.removeItem(KEY)}catch{}}};
export function freeMap(root:HTMLElement,label:(u:Unit)=>string=u=>freeNames[u.t],number:(u:Unit)=>number=()=>2){
 const box=document.createElement("div"),plan=document.createElement("canvas"),button=document.createElement("button"),locator=document.createElement("div");
 plan.width=1400;plan.height=1040;box.id="planXL";box.hidden=true;
 plan.setAttribute("aria-label","Works XL road map with truck heading and Station 9");
 // It stays in a corner, clear of the truck and the road ahead. The names are real buttons, so they are the same size on any screen.
 box.innerHTML=`<style>
 #free #planXL{position:absolute;right:18px;bottom:18px;z-index:4;width:clamp(250px,calc(50vw - 296px),420px);border-radius:12px;border:1px solid #b6ffe844;background:#071b26f2;pointer-events:auto;overflow:hidden}
 #free #planXL canvas{display:block;width:100%;height:auto}
 #free #planXL button{position:absolute;min-width:44px;min-height:44px;padding:0 6px;border:0;background:none;color:#fff;font:700 14px system-ui;white-space:nowrap;text-shadow:0 0 3px #071b26,0 0 3px #071b26,0 0 5px #071b26,0 0 5px #071b26}
 #free #planXL button[aria-pressed=true]{color:#ffce65}
 #free #planXL p{margin:0;padding:2px 10px 9px;min-height:47px;color:#fff;font:600 14px/18px system-ui}
 #free.walking #planXL{bottom:166px}
 @media(max-width:1100px){#free.walking #planXL{bottom:215px}}
 #free.touchXL #planXL{left:6px;right:auto;top:112px;bottom:auto;width:250px}#free.touchXL #planXL p{min-height:65px;font-size:13px}
 @media(max-height:480px){#free.touchXL #planXL{left:auto;right:6px;top:60px;width:240px}}
 #free.clean #planXL{display:none}
 </style>`;
 const words=document.createElement("p");words.setAttribute("role","status");
 const frame=document.createElement("div");frame.style.position="relative";frame.append(plan);box.append(frame,words);
 // Pressing a place says which way to go. Press again to stop.
 const going=guide(kept);
 const press=()=>names.forEach((n,i)=>n.setAttribute("aria-pressed",String(places[i]===going.to)));
 const names=places.map(p=>{
  const b=document.createElement("button");b.type="button";b.textContent=p.name;
  b.style.cssText=`left:${(700+p.x)/14}%;top:${(431-p.y*.74)/10.4}%;transform:translate(${p.side})`;
  b.onclick=()=>{going.pick(going.to===p?undefined:p);press();b.blur()};
  frame.append(b);return b;
 });
 press();
 button.id="mapXL";button.textContent="XL map　M";
 root.querySelector("nav")!.prepend(button);root.append(box);
 locator.style.cssText="position:absolute;right:12px;top:72px;z-index:4;padding:7px 10px;border:1px solid #79ffdd66;border-radius:8px;background:#071b26eF;color:#79ffdd;font:12px monospace;pointer-events:none;display:none";root.append(locator);
 function toggle(){box.hidden=!box.hidden;button.textContent=box.hidden?"XL map　M":"Close map　M"}
 button.onclick=toggle;
 const g=plan.getContext("2d")!,px=(x:number)=>700+x,py=(y:number)=>431-y*.74;
 function draw(u:Unit,rest:readonly Unit[],walker?:{x:number;y:number;heading:number}){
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
  if(box.hidden)return;
  const me=walker??{x:u.c.pose.x/1000,y:u.c.pose.y/1000,heading:u.c.pose.h*Math.PI/180};
  const to=going.to,said=warning||target||(to?to.name+" · "+way(to,me.x,me.y,me.heading):me.y< -700?"Malahat is off the foot of this map. The ferry takes you back":"Press a place for the way there. The ferry goes to Malahat");
  if(words.textContent!==said){words.textContent=said;press()}
  // Marks and lettering are drawn for the size on screen. Lettering that would come out too small is left off.
  const k=Math.max(1,675/(plan.clientWidth||675)),text=k<1.8,plain=k<1.2;
  g.fillStyle="#071b26";g.fillRect(0,0,1400,1040);
  districtPads(g,xl.districts,px,py,1,"#204450");
  g.strokeStyle="#5b808a";g.lineCap="round";
  for(const id in edges){
   const p=segment(id,edges[id].a);
   g.lineWidth=Math.max(p.width,6);
   g.beginPath();g.moveTo(px(p.x),py(p.y));g.lineTo(px(p.x+p.len*p.dx),py(p.y+p.len*p.dy));g.stroke();
  }
  g.font="bold "+Math.round(26*k)+"px system-ui";g.fillStyle="#f5f3df";g.textAlign="right";g.fillText("N ↑",1360,30+24*k);g.textAlign="left";
  g.fillStyle="#ffc652";g.fillRect(px(49),py(72),42,29);
  g.strokeStyle="#69eac3";g.lineWidth=4;g.beginPath();g.moveTo(px(73),py(10));g.lineTo(px(165),py(10));g.lineTo(px(165),py(58));g.lineTo(px(s.east),py(58));g.lineTo(px(s.east),py(s.north));g.stroke();
  g.fillStyle="#69eac3";g.fillRect(px(s.east-3),py(s.north+4),21,8);
  g.fillStyle="#ffd97a";g.beginPath();g.arc(px(winter.x),py(winter.y),13,0,Math.PI*2);g.strokeStyle=g.fillStyle;g.lineWidth=4;g.stroke();
  if(text){g.textAlign="right";g.fillText("Winter Wheel",1370,py(150));g.textAlign="left"}
  g.save();g.strokeStyle="#ffce65";g.lineWidth=4;g.setLineDash([7,6]);g.beginPath();
  g.moveTo(px(73),py(10));g.lineTo(px(150),py(10));g.lineTo(px(190),py(48));
  g.lineTo(px(307),py(48));g.arcTo(px(325),py(48),px(325),py(96),16);
  g.arcTo(px(325),py(96),px(268),py(96),16);g.lineTo(px(268),py(96));g.stroke();g.restore();
  g.fillStyle="#ffce65";g.fillRect(px(236),py(99),32,6);
  g.fillStyle="#ff9153";g.fillRect(px(freight.x)-5,py(freight.y+42),10,85);
  function callout(name:string,x:number,y:number,l:number,b:number){
   if(!text)return;
   g.strokeStyle=g.fillStyle;g.lineWidth=2;g.beginPath();g.moveTo(px(x),py(y));g.lineTo(px(l),py(b));g.stroke();
   g.fillText(name,px(l)-g.measureText(name).width/2,py(b)-9);
  }
  callout("Freight",175,112,70,168);
  if(siteAddress){g.fillStyle="#ff9a3d";g.fillRect(px(gate.x)-4,py(gate.y+9),8,18);}
  g.fillStyle="#69eac3";callout("Salvage",222,102,202,235);
  g.fillStyle="#ffce65";callout("Ramp",259,101,319,165);
  g.strokeStyle="#57caff";g.lineWidth=6;g.beginPath();
  for(const [x,y] of road)g.lineTo(px(x),py(y));g.stroke();
  // Malahat is off the sheet, straight down the water.
  if(shore.open){g.save();g.lineWidth=4;g.setLineDash([3,9]);g.beginPath();g.moveTo(px(500),py(-529)+16);g.lineTo(px(500),py(-529)+44);g.stroke();if(text){g.fillStyle="#57caff";g.textAlign="center";g.fillText("Malahat ↓",px(500),py(-529)+72)}g.restore()}

  g.strokeStyle="#ffbc65";g.beginPath();
  for(const [x,y] of chesterRoad)g.lineTo(px(x),py(y));g.stroke();
  g.save();g.strokeStyle="#ffb450";g.lineWidth=4;g.beginPath();
  domeRoute.forEach(([x,y],i)=>i?g.lineTo(px(x),py(y)):g.moveTo(px(x),py(y)));g.stroke();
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
  const inset=(v:number,max:number)=>Math.max(29*k,Math.min(max-29*k,v));
  const {x,y,h}=u.c.pose;
  g.save();g.translate(inset(px(x/1000),1400),inset(py(y/1000),1040));g.rotate(-h*Math.PI/180);g.scale(k,k);
  g.fillStyle="#79ffdd";g.strokeStyle="#021820";g.lineWidth=5;
  g.beginPath();g.moveTo(23,0);g.lineTo(-18,-16);g.lineTo(-10,0);g.lineTo(-18,16);g.closePath();g.stroke();g.fill();g.restore();
  if(walker){g.save();g.translate(inset(px(walker.x),1400),inset(py(walker.y),1040));g.rotate(-walker.heading);g.scale(k,k);g.fillStyle="#ff8de0";g.beginPath();g.arc(0,0,14,0,Math.PI*2);g.fill();g.fillStyle="#071b26";g.fillRect(0,-2,13,4);g.restore()}
 }
 return {draw,toggle,going,close:()=>{if(!box.hidden)toggle()}};
}
