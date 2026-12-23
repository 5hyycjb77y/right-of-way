import {salvageSite as s} from "./salvage-site";
import {winter} from "./winter";
import {road} from "./inlet";
import {freight} from "./impact";
import {xl,edges,segment} from "../works-xl/track";
import {districtPads} from "../works-xl/hud-plot";
import {cabCenter} from "./cabs";
import {freeNames} from "../machines/free-fleet";
import type {Unit} from "../machines/free";

export function freeMap(root:HTMLElement,label:(u:Unit)=>string=u=>freeNames[u.t]){
 const plan=document.createElement("canvas"),button=document.createElement("button"),locator=document.createElement("div");
 plan.width=1400;plan.height=1040;plan.hidden=true;
 plan.setAttribute("aria-label","Works XL road map with truck heading and Station 9");
 plan.style.cssText="position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:min(90vw,75vh);height:auto;border-radius:12px;border:1px solid #b6ffe844;pointer-events:auto";
 button.textContent="XL map　M";
 root.querySelector("nav")!.prepend(button);root.append(plan);
 locator.setAttribute("aria-live","polite");locator.style.cssText="position:absolute;right:12px;top:12px;z-index:4;padding:7px 10px;border:1px solid #79ffdd66;border-radius:8px;background:#071b26eF;color:#79ffdd;font:12px monospace;pointer-events:none;display:none";root.append(locator);
 function toggle(){plan.hidden=!plan.hidden;button.textContent=plan.hidden?"XL map　M":"Close map　M"}
 button.onclick=plan.onclick=toggle;
 const g=plan.getContext("2d")!,px=(x:number)=>700+x,py=(y:number)=>460-y*.86;
 function draw(u:Unit,other:Unit,walker?:{x:number;y:number;heading:number}){
  const walking=!!walker;
  locator.style.display=walking&&!root.classList.contains("clean")&&!root.classList.contains("paused")&&plan.hidden?"block":"none";
  if(walking&&locator.style.display==="block"){
   const cab=cabCenter(other),dx=cab.x-walker.x,dy=cab.y-walker.y;
   const octant=Math.round((Math.atan2(dy,dx)-walker.heading)*4/Math.PI);
   const arrow=["↑","↖","←","↙","↓","↘","→","↗"][(octant%8+8)%8];
   locator.textContent=label(other)+"  "+Math.round(Math.hypot(dx,dy))+" m  "+arrow;
  }
  if(plan.hidden)return;
  g.fillStyle="#071b26";g.fillRect(0,0,1400,1040);
  districtPads(g,xl.districts,px,py,1,"#204450");
  g.strokeStyle="#5b808a";g.lineCap="round";
  for(const id in edges){
   const p=segment(id,edges[id].a);
   g.lineWidth=Math.max(p.width,6);
   g.beginPath();g.moveTo(px(p.x),py(p.y));g.lineTo(px(p.x+p.len*p.dx),py(p.y+p.len*p.dy));g.stroke();
  }
  g.font="bold 31px monospace";g.fillStyle="#f5f3df";g.fillText("THE WORKS   /   XL",46,55);g.fillText("N ↑",1280,55);
  g.fillStyle="#ffc652";g.fillRect(px(49),py(72),42,29);g.fillText("09",px(53),py(87));
  g.strokeStyle="#69eac3";g.lineWidth=4;g.beginPath();g.moveTo(px(73),py(10));g.lineTo(px(165),py(10));g.lineTo(px(165),py(58));g.lineTo(px(s.east),py(58));g.lineTo(px(s.east),py(s.north));g.stroke();
  g.fillStyle="#69eac3";g.fillRect(px(s.east-3),py(s.north+4),21,8);
  g.fillStyle="#ffd97a";g.beginPath();g.arc(px(winter.x),py(winter.y),13,0,Math.PI*2);g.strokeStyle=g.fillStyle;g.lineWidth=4;g.stroke();
  g.fillText("Winter Wheel",px(401),py(142));
  g.save();g.strokeStyle="#ffce65";g.lineWidth=4;g.setLineDash([7,6]);g.beginPath();
  g.moveTo(px(73),py(10));g.lineTo(px(150),py(10));g.lineTo(px(190),py(48));
  g.lineTo(px(307),py(48));g.arcTo(px(325),py(48),px(325),py(96),16);
  g.arcTo(px(325),py(96),px(268),py(96),16);g.lineTo(px(268),py(96));g.stroke();g.restore();
  g.fillStyle="#ffce65";g.fillRect(px(236),py(99),32,6);
  g.fillStyle="#ff9153";g.fillRect(px(freight.x)-5,py(freight.y+42),10,85);
  function callout(name:string,x:number,y:number,l:number,b:number){
   g.strokeStyle=g.fillStyle;g.lineWidth=2;g.beginPath();g.moveTo(px(x),py(y));g.lineTo(px(l),py(b));g.stroke();
   g.fillText(name,px(l)-g.measureText(name).width/2,py(b)-9);
  }
  callout("Freight",175,112,70,168);
  g.fillStyle="#69eac3";callout("Salvage",222,102,202,235);
  g.fillStyle="#ffce65";callout("Ramp",259,101,319,165);
  g.strokeStyle="#57caff";g.lineWidth=6;g.beginPath();
  for(const [x,y] of road)g.lineTo(px(x),py(y));g.stroke();
  g.fillStyle="#57caff";g.beginPath();g.arc(px(500),py(-529),10,0,Math.PI*2);g.fill();
  g.fillText("Chester Inlet",px(500)-264,py(-529)+6);
  g.fillText(u.t==="flatbed"&&new URLSearchParams(location.search).get("berth")!=="off"?"Blue   /   Chester Inlet · Klitsa":"Blue   /   South to the water",42,917);
  g.fillStyle="#f3efe3";g.beginPath();g.arc(px(other.c.pose.x/1000),py(other.c.pose.y/1000),11,0,Math.PI*2);g.fill();
  g.fillText("●  "+label(other),560,1000);
  const {x,y,h}=u.c.pose;
  g.save();g.translate(px(x/1000),py(y/1000));g.rotate(-h*Math.PI/180);
  g.fillStyle="#79ffdd";g.strokeStyle="#021820";g.lineWidth=5;
  g.beginPath();g.moveTo(23,0);g.lineTo(-18,-16);g.lineTo(-10,0);g.lineTo(-18,16);g.closePath();g.stroke();g.fill();g.restore();
  g.fillStyle="#79ffdd";g.fillText("▲  "+label(u),38,1000);
  g.fillStyle="#ffc652";g.fillText("09  Station 9",1030,1000);
  if(walker){g.save();g.translate(px(walker.x),py(walker.y));g.rotate(-walker.heading);g.fillStyle="#ff8de0";g.beginPath();g.arc(0,0,14,0,Math.PI*2);g.fill();g.fillStyle="#071b26";g.fillRect(0,-2,13,4);g.restore();g.fillStyle="#ff8de0";g.fillText("●  You",402,1000)}
 }
 return {draw,toggle,close:()=>{if(!plan.hidden)toggle()}};
}
