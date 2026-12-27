import {phoneLayout} from "./phone-layout";
// Lay out the existing XL controls together. Retain their own visibility,
// input handlers and state, including the radio's separate on-foot button.
export function stormLayout(root:HTMLElement){
 const tray=document.createElement("div"),style=document.createElement("style");
 tray.id="xlPanels";
 // The North Road bank card is the only unlabelled status + action pair.
 const bank=root.querySelector<HTMLElement>(":scope>div:not([id]):has(>span:first-child+button:last-child)");
 if(bank)bank.id="bankAction";
 for(const [id,items] of [
  ["xlWest",["rides","radioFoot","rerack","ridesBox","cabForecast","xlCaption","bankAction"]],
  ["xlEast",["radioBox","xlSound","creek","apron","bayDoor"]]
 ] as const){
  const group=document.createElement("div");group.id=id;
  for(const key of items){
   const el=root.querySelector<HTMLElement>("#"+key);
   if(el)group.append(el);
  }
  tray.append(group);
 }
 // An upright phone starts with the road in view. More brings the other controls back.
 if(root.classList.contains("touchXL")){
  const more=document.createElement("button");more.id="driveMore";
  const set=(slim:boolean)=>{root.classList.toggle("slim",slim);more.textContent=slim?"More":"Less";more.setAttribute("aria-expanded",String(!slim))};
  more.onclick=()=>set(!root.classList.contains("slim"));set(true);
  tray.querySelector("#rides")?.after(more);
 }
 style.textContent=`
 #free #driveMore{display:none}
 #free:is(.clean,.paused) #xlPanels{display:none!important}
 #free #xlPanels{--edge:max(8px,env(safe-area-inset-left));--far:max(8px,env(safe-area-inset-right));--head:calc(8px + env(safe-area-inset-top));--foot:calc(12px + env(safe-area-inset-bottom))}
 #free #xlPanels :is(#xlWest,#xlEast){position:absolute;display:flex;flex-wrap:wrap;align-content:flex-start;align-items:flex-start;gap:6px;z-index:5;max-width:100%;overflow:auto;overscroll-behavior:contain;pointer-events:auto}
 #free #xlPanels #xlWest{top:18px;left:18px;width:330px;max-height:calc(100% - 46vh - 32px)}
 #free #xlPanels #xlEast{top:124px;right:18px;width:248px;max-height:calc(100% - 124px - var(--foot))}
 #free.walking #xlPanels #xlEast{top:18px;max-height:calc(100% - 210px)}
 #free #xlPanels :is(#xlWest,#xlEast)>*{position:static!important;box-sizing:border-box;width:100%!important;max-width:100%!important;max-height:none!important;min-width:0;flex-shrink:0}
 #free #xlPanels :is(#xlWest,#xlEast)>:is(button,details:not([open])){width:auto!important;flex:1 0 auto}
 #free #xlPanels :is(#xlWest,#xlEast)>button{min-height:44px;padding:5px 8px}
 #free #xlPanels :is(#xlSound,#creek){padding:0 10px!important;font:600 14px/1.4 system-ui!important}
 #free #xlPanels summary{cursor:pointer;line-height:44px;white-space:nowrap;text-align:center;user-select:none}
 #free #xlPanels details[open]{padding-bottom:10px!important}
 #free #xlPanels #xlSound label{display:flex;align-items:center;gap:6px}
 #free #xlPanels #xlSound input[type=range]{flex:1;min-width:0}
 #free #xlPanels #apron button{display:inline-block;width:auto;margin:5px 3px 0!important;padding:5px 7px!important}
 #free #xlPanels #ridesBox>div{display:block}
 #free #xlPanels #ridesBox button{min-width:0;overflow-wrap:anywhere}
 #free #xlPanels #cabForecast{order:3}
 #free #xlPanels #radioBox{order:1}
 #free #xlPanels :is(#xlCaption,#bankAction){transform:none!important;font-size:13px!important}
 #free #xlPanels #xlCaption{order:1}
 #free #xlPanels #bankAction{order:2}
 #free #xlPanels #creek summary{white-space:normal;line-height:20px;padding-block:12px}
 #free #xlPanels #creek:not([open]){max-width:100%!important}
 #free #xlPanels :is(#apron,#bayDoor){order:2}
 #free #xlPanels #ridesBox{order:1}
 #free #xlPanels :is(#xlWest,#xlEast):has(#radioBox:not([hidden]),#ridesBox:not([hidden]),details[open]){scrollbar-color:#76c8bd #071b26}
 #free:not(.touchXL) footer section{max-height:44vh;overflow:auto;overscroll-behavior:contain;box-sizing:border-box}
 @media(max-width:940px),(max-height:540px),(pointer:coarse){
  #free.steady.single>nav{left:max(6px,env(safe-area-inset-left));right:max(6px,env(safe-area-inset-right));top:calc(6px + env(safe-area-inset-top));grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;max-height:none;max-width:none;overflow:auto}
  #free.steady.single>nav>:is(button,select){overflow-wrap:anywhere;font-size:12px;padding:4px;line-height:15px}
  #free.single #xlPanels{position:absolute;z-index:5;left:var(--edge);right:var(--far);top:calc(var(--head) + 104px);max-height:calc(100% - var(--head) - var(--foot) - 104px - 38vh);display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;overflow:auto;overscroll-behavior:contain;pointer-events:auto}
  #free.single #xlPanels :is(#xlWest,#xlEast){display:contents}
  #free.single #xlPanels #cabForecast{max-width:100%!important}
  #free.single #xlPanels :is(#xlWest,#xlEast)>button{min-width:58px}
  #free.single.touchXL #xlPanels{--foot:calc(72px + env(safe-area-inset-bottom))}
  #free.single.walking #xlPanels{top:var(--head);--foot:calc(32px + env(safe-area-inset-bottom));max-height:calc(100% - var(--head) - var(--foot) - 38vh)}
  #free.steady.single footer section,#free.steady.single #walkUI{box-sizing:border-box;max-height:38vh;overflow:auto;overscroll-behavior:contain;pointer-events:auto}
  #free.steady.single footer .tools{flex-wrap:wrap}
  #free.steady.single #walkUI{bottom:max(8px,env(safe-area-inset-bottom))}
 }
 @media(max-height:480px){
  #free.steady.single>nav{grid-template-columns:repeat(8,minmax(84px,1fr));max-height:46px;justify-content:start;pointer-events:auto}
  #free.steady.single>nav>*{height:44px}
  #free.steady.single>nav{max-width:none}
  #free.steady.single #xlPanels :is(#xlWest,#xlEast)>button{padding-inline:4px}
  #free.steady.single #xlPanels :is(#xlSound,#creek){font-size:12px!important;padding-inline:7px!important}
  #free.steady.single #xlPanels #apron{padding:4px!important;font-size:12px!important}
  #free.steady.single #xlPanels #apron button{margin:2px!important;font-size:12px!important}
  #free.steady.single #xlPanels #cabForecast{order:2}
  #free.steady.single #xlPanels :is(#apron,#cabForecast){flex:1 0 220px}
  #free.steady.single #xlPanels #cabForecast small{display:block}
  #free.steady.single #xlPanels{top:calc(var(--head) + 48px);max-height:calc(100% - var(--head) - var(--foot) - 48px - 31vh)}
  #free.steady.single.walking #xlPanels{top:var(--head);max-height:calc(100% - var(--head) - var(--foot) - 38vh)}
  #free.steady.single footer section{max-height:31vh}
  #free.steady.single footer{left:max(6px,env(safe-area-inset-left));width:min(420px,96%);bottom:max(6px,env(safe-area-inset-bottom))}
  #free.steady.single.touchXL footer{bottom:calc(64px + env(safe-area-inset-bottom))}
 }
 @media(min-width:460px) and (max-height:480px){
  #free.steady.single #xlPanels{display:contents}
  #free.steady.single #xlPanels :is(#xlWest,#xlEast){display:flex;top:calc(var(--head) + 48px);width:min(47%,clamp(226px,32vw,300px));max-height:calc(100% - var(--head) - var(--foot) - 48px - 31vh)}
  #free.steady.single #xlPanels #xlWest{left:var(--edge)}
  #free.steady.single #xlPanels #xlEast{right:var(--far);max-height:calc(100% - var(--head) - var(--foot) - 48px)}
  #free.steady.single.walking #xlPanels :is(#xlWest,#xlEast){top:var(--head);max-height:calc(100% - var(--head) - var(--foot) - 38vh)}
 }
 @media(min-width:460px) and (max-width:699px) and (max-height:480px){
  #free.steady.single footer{width:48%}
  #free.steady.single footer section{width:100%}
  #free.steady.single #xlPanels :is(#xlWest,#xlEast){width:calc(50% - 12px)}
  #free.steady.single #xlPanels #xlWest>#rides{flex:0 0 60px}
  #free.steady.single #xlPanels #xlWest>#cabForecast{flex:1 0 140px;padding:5px;font-size:11px}
  #free.steady.single #xlPanels #xlWest>#cabForecast b{font-size:9px}
  #free.steady.single #xlPanels #xlWest>#cabForecast small{font-size:10px}
  #free.steady.single #xlPanels #xlEast>#apron{flex-basis:100%}
 }
 @media(max-width:380px),(max-width:699px) and (max-height:480px){
  #free.steady.single #xlPanels #xlEast>#creek:not([open]){flex:1 1 108px;min-width:100px}
  #free.steady.single #xlPanels #creek:not([open]) summary{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 }
 @media(max-width:480px) and (min-height:481px){
  #free.single.touchXL:not(.walking,.digging) #xlPanels #driveMore{display:block}
  #free.steady.single.touchXL.slim:not(.paused,.walking,.digging)>nav>:is(#openBench,#accessLaunch,#radioXL,#light){display:none}
  #free.steady.single.touchXL.slim:not(.paused,.walking,.digging) #xlPanels{top:calc(var(--head) + 52px)}
  #free.steady.single.touchXL.slim:not(.paused,.walking,.digging) #xlPanels :is(#apron,#xlSound){display:none!important}
  #free.steady.single.touchXL.slim:not(.paused,.walking,.digging) footer .cam-focus{display:none!important}
 }
 `;
 root.append(style,tray);
 if(root.classList.contains("touchXL"))phoneLayout(root);
}
