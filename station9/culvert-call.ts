import type {installCreek} from "./creek-play";
import {culvertWork} from "./culvert-view";
import {X} from "./creek-grade";

type Foot={x:number;y:number;climb:string;lift:number;seated:number};
type Stream=ReturnType<typeof installCreek>;

// Anyone who reaches the hand winch can use it. No mission mode or vehicle selection.
export function atWinch(p:Foot|undefined){
 return !!p&&p.climb==="ground"&&!p.lift&&!p.seated&&
  Math.hypot(p.x-culvertWork.x,p.y-culvertWork.y)<=culvertWork.r;
}
export function culvertCall(root:HTMLElement,stream:Stream,foot:()=>Foot|undefined,face:(x:number,y:number)=>void){
 const button=root.ownerDocument.createElement("button");
 button.id="clearCulvert";button.type="button";button.hidden=true;
 button.setAttribute("aria-keyshortcuts","C");
 button.innerHTML="<kbd>C</kbd> Clear branches";
 const style=root.ownerDocument.createElement("style");
 style.textContent=`
 #free #clearCulvert{position:absolute;z-index:6;right:max(15px,env(safe-area-inset-right));bottom:clamp(82px,23%,190px);
   display:inline-flex;align-items:center;gap:7px;border-radius:24px;min-height:44px;padding:8px 15px;
   color:#fff4db;background:#112323eb;border:1px solid #ffe5a866;box-shadow:0 3px 12px #05171c40;
   font:600 14px/1.25 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;touch-action:manipulation}
 #free #clearCulvert kbd{font:inherit;border-radius:6px;padding:2px 5px;background:#ffce78;color:#182826}
 #free #clearCulvert:active{background:#36544b}
 #free #clearCulvert[hidden],#free.touchXL #clearCulvert kbd,#free:not(.walking) #clearCulvert,
 #free:is([data-tray],.paused,.clean,.servicing,.plantSurvey,.northWork,.ternOpen,.bay-open) #clearCulvert{display:none!important}
 @media(prefers-reduced-motion:no-preference){
  #free #clearCulvert{animation:winch-in .24s ease-out}
  @keyframes winch-in{from{opacity:0;transform:translateX(10px)}}
 }`;
 root.append(style,button);
 const map=root.querySelector<HTMLElement>("#planXL");
 const available=()=>stream.canClear()&&atWinch(foot())&&(!map||map.hidden)&&
  !root.matches("[data-tray],.paused,.clean,.servicing,.plantSurvey,.northWork,.ternOpen,.bay-open");
 function draw(){
  const on=available();
  if(button.hidden===on)button.hidden=!on;
 }
 function pull(){
  // Recheck at activation. A stale tap after walking away must do nothing.
  if(!available()||!stream.clearCulvert())return false;
  button.hidden=true;
  face(X,13.4);
  stream.actions.saveTrip?.();
  return true;
 }
 button.onclick=pull;
 return {draw,pull,report:()=>({blocked:stream.s.blocked,done:stream.serviced,available:available(),
  upstream:stream.c.depth[3],downstream:stream.c.depth[4],flow:stream.c.flow[3],large:stream.s.large})};
}
