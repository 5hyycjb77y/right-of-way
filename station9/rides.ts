// Where each ride waits on the big map, and how to get into one at once.
import {freeChoices,type FreeRig} from "../machines/free-fleet";
import {quick} from "../machines/boost";
import {handling} from "../shared-driving/pace";
import type {Unit} from "../machines/free";

/** Clear, level ground near each part of the map, off the roads and off every other start. Metres, and degrees from east. */
export const marks:Record<FreeRig,{x:number;y:number;h:number;at:string}>={
 pickup:{x:-161,y:-5.8,h:18,at:"North Road · west approach"},
 ambulance:{x:575,y:253,h:180,at:"the long straight"},
 pumper:{x:510,y:-440,h:90,at:"the ferry road"},
 hazmat:{x:-357,y:-134,h:0,at:"the Dome"},
 flatbed:{x:-176,y:22,h:0,at:"North Road"},
 tender:{x:-205,y:170,h:0,at:"the crane"},
 broom:{x:389,y:65,h:0,at:"the Winter Wheel"},
 reach:{x:161,y:50,h:0,at:"the freight yard"},
 telehandler:{x:165,y:108,h:0,at:"the old shed"},
 mixer:{x:190,y:-184,h:0,at:"the concrete plant"}
};
/** The two you picked, then everything else. */
export const wholeFleet=(picked:readonly FreeRig[]):FreeRig[]=>[...picked,...freeChoices.map(c=>c.type).filter(t=>!picked.includes(t))];
/** Everything past the first two goes to its own mark. */
export function park(units:readonly Unit[]){
 for(const u of units.slice(2)){const {x,y,h}=marks[u.t];Object.assign(u.c.pose,{x:x*1000,y:y*1000,h})}
}
export const kmh=(t:FreeRig)=>Math.round(quick[t].top*handling.speedScale*3.6/5)*5;

export function rides(root:HTMLElement,units:()=>readonly Unit[],now:()=>number,from:()=>{x:number;y:number},name:(i:number)=>string,go:(i:number)=>string|undefined){
 const open=document.createElement("button"),box=document.createElement("div");
 open.id="rides";open.type="button";open.textContent="Rides";open.setAttribute("aria-expanded","false");open.setAttribute("aria-controls","ridesBox");
 box.id="ridesBox";box.hidden=true;
 box.innerHTML=`<style>
 #free #rides{position:absolute;left:18px;top:74px;z-index:3;pointer-events:auto;min-width:74px;min-height:44px}
 #free #ridesBox{position:absolute;left:18px;top:126px;z-index:6;pointer-events:auto;width:min(340px,calc(100vw - 12px));max-height:calc(100vh - 140px);max-height:calc(100dvh - 140px);overflow:auto;box-sizing:border-box;padding:6px;border-radius:12px;background:#071b26f5}
 #free #ridesBox button{display:grid;grid-template-columns:22px 1fr auto;gap:0 8px;align-items:baseline;width:100%;min-height:44px;margin:0 0 4px;padding:6px 10px;text-align:left}
 #free #ridesBox b{font:700 14px system-ui;color:#ffcc70}#free #ridesBox i{font:500 12px system-ui;color:#c4d6de;grid-column:2}#free #ridesBox span{font:600 13px system-ui;color:#80f3d6;text-align:right}
 #free #ridesBox button[aria-current=true]{background:#80f3d6;color:#071821}#free #ridesBox [aria-current=true] :is(b,i,span,strong){color:#071821}
 @media(hover:hover) and (pointer:fine){#free #ridesBox button{min-height:38px;padding:3px 10px;margin-bottom:3px}}
 #free #ridesBox p{margin:4px 8px 6px;font:500 12px/16px system-ui;color:#c4d6de}
 #free.touchXL #rides{left:max(6px,env(safe-area-inset-left));top:calc(168px + env(safe-area-inset-top))}
 #free.touchXL #ridesBox{left:max(6px,env(safe-area-inset-left));top:calc(8px + env(safe-area-inset-top));max-height:calc(100dvh - 16px)}
 #free.touchXL.walking #rides{top:calc(60px + env(safe-area-inset-top))}
 #free.clean :is(#rides,#ridesBox),#free.clean>#rides,#free.clean>#ridesBox{display:none}
 @media(max-height:480px){#free.touchXL #rides{top:calc(60px + env(safe-area-inset-top))}#free.touchXL #ridesBox{width:min(640px,calc(100vw - 12px))}#free.touchXL #ridesBox div{display:grid;grid-template-columns:1fr 1fr;gap:0 6px}}
 </style><div></div><p role="status"></p>`;
 const list=box.querySelector("div")!,note=box.querySelector("p")!,hint=("ontouchstart" in window?"Press one to get in.":"Press one, or its number at any time. V goes to the next.");
 const rows=units().map((u,i)=>{
  const b=document.createElement("button");b.type="button";b.dataset.ride=String(i);
  b.innerHTML="<b></b><strong></strong><span></span><i></i><span></span>";
  b.children[0].textContent=String((i+1)%10);b.children[4].textContent=kmh(u.t)+" km/h";
  b.onclick=()=>{pick(i);b.blur()};list.append(b);return b;
 });
 const near=[...Object.values(marks)];
 function draw(){
  if(box.hidden)return;
  const me=from();
  rows.forEach((b,i)=>{
   const u=units()[i],x=u.c.pose.x/1000,y=u.c.pose.y/1000,at=near.reduce((a,m)=>Math.hypot(m.x-x,m.y-y)<Math.hypot(a.x-x,a.y-y)?m:a),d=Math.hypot(x-me.x,y-me.y);
   const say=[name(i),d<12?"here":d<995?Math.round(d/5)*5+" m":(d/1000).toFixed(1)+" km",Math.hypot(at.x-x,at.y-y)<70?"By "+at.at:"On the road"];
   [1,2,3].forEach((k,j)=>{if(b.children[k].textContent!==say[j])b.children[k].textContent=say[j]});
   b.setAttribute("aria-current",String(i===now()));
  });
 }
 function show(on:boolean){box.hidden=!on;open.setAttribute("aria-expanded",String(on));note.textContent=hint;draw()}
 /** Into this one, wherever it is. If something is in the way, it says what. */
 function pick(i:number){
  if(!units()[i])return;
  const no=go(i);
  if(no){show(true);note.textContent=no}else show(false);
 }
 open.onclick=()=>{show(!!box.hidden);open.blur()};
 root.append(open,box);
 return {draw,pick,close:()=>show(false),get open(){return !box.hidden}};
}
