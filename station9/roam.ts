import {menuSkin} from "./menu-skin";
import {missionView} from "./mission-view";
import {glass,type GlassHost} from "./glass";
import {glassStyle} from "./glass-style";

// Keep the original panels and native control nodes, including their event handlers.
export function roam(root:HTMLElement,canvas:HTMLElement,host:GlassHost){
 const get=(id:string)=>root.querySelector<HTMLElement>("#"+id);
 const tray=get("xlPanels")!,style=document.createElement("style");
 const near=document.createElement("div");near.id="xlNearby";tray.prepend(near);
 for(const id of ["wheelCall","tidetable","visitXL","inspectRing","viewPlant","brassMoon"]){
  const el=get(id);if(el)near.append(id==="brassMoon"?el.parentElement!:el);
 }
 root.classList.remove("slim");root.classList.add("roam");
 style.textContent=menuSkin+layout+glassStyle;root.append(style);missionView(root);
 return glass(root,canvas,host);
}
const layout=`
#free.roam{background:none;--safeT:max(12px,env(safe-area-inset-top));--safeR:max(12px,env(safe-area-inset-right));--safeB:max(10px,env(safe-area-inset-bottom));--shelf:min(350px,calc(100% - 2 * var(--safeR)));--pad:0px}
#free.roam.touchXL{--pad:58px}
#free.roam #xlBar{position:absolute;z-index:33;right:var(--safeR);top:var(--safeT);pointer-events:auto;display:flex;align-items:center;box-sizing:border-box;gap:3px}
#free.roam[data-tray] #xlBar{padding:5px;width:var(--shelf)}
#free.roam #xlBar button{min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0;touch-action:manipulation}
#free.roam #xlMenu{width:44px;height:44px;position:relative}
#free.roam #xlBar [data-xl-tab]{flex:1}
#free.roam:not([data-tray]) #xlBar [data-xl-tab],#free.roam:is(.paused,.clean,.bay-open,.servicing,.northWork,.plantSurvey,.ternOpen) #xlBar{display:none!important}
#free.roam #xlPanels #driveMore,#free.roam:not([data-tray]) #digLevels{display:none!important}
#free.roam:not([data-tray]):has(#xlNearby :is(#wheelCall,#tidetable,#visitXL,#inspectRing,#brassMoon):not([hidden])) #xlMenu:after{content:"";position:absolute;right:2px;top:2px;width:8px;height:8px;background:#ffcc73;border:2px solid #283339;border-radius:50%}
#free.roam:not(.paused):not([data-tray=more])>nav,#free.roam:not([data-tray=drive])>footer,#free.roam:not([data-tray=town]) #xlPanels,
#free.roam:not([data-tray=drive]):not(.touchXL) #walkUI,#free.roam:not([data-tray])>#planXL+div{display:none!important}
#free.roam.xl.single:not(.paused)[data-tray=more]>nav,
#free.roam.xl.single:not(.paused)[data-tray=drive]:not(.walking)>footer,
#free.roam.xl.single:not(.paused)[data-tray=drive].walking #walkUI,
#free.roam.xl.single:not(.paused)[data-tray=town] #xlPanels{
 position:absolute!important;inset:calc(var(--safeT) + 54px) var(--safeR) auto auto!important;z-index:32!important;transform:none!important;
 box-sizing:border-box;width:var(--shelf)!important;max-width:var(--shelf)!important;max-height:calc(100% - var(--safeT) - var(--safeB) - var(--pad) - 54px)!important;
 overflow:auto!important;overscroll-behavior:contain;pointer-events:auto;padding:10px;gap:6px;scrollbar-width:thin;align-items:stretch;align-content:start
}
#free.roam.xl.single[data-tray=more]:not(.paused)>nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#free.roam.xl.single[data-tray=more]>nav>*{grid-area:auto!important}
#free.roam.xl.single[data-tray=drive]>footer{display:block}
#free.roam.xl.single[data-tray=drive].walking>footer,#free.roam.xl.single[data-tray=drive]:not(.walking) #walkUI{display:none!important}
#free.roam[data-tray=drive]>footer section{width:100%!important;max-height:none!important;padding:2px;overflow:visible;box-sizing:border-box}
#free.roam[data-tray=drive] :is(.cam-bar,.walk-buttons,.tools,.gates:not([hidden])){position:static!important;display:flex!important;flex-wrap:wrap!important;gap:5px!important;max-height:none!important;overflow:visible!important}
#free.roam[data-tray=drive] :is(.cam-bar,.walk-buttons,.tools,.gates) button{flex:1 1 76px;min-height:44px;min-width:44px;padding:5px}
#free.roam[data-tray=drive] :is(.cam-bar,.walk-buttons) button[hidden]{display:none!important}
#free.roam[data-tray=drive] .tools select{flex:1 1 100px;min-width:60px}
#free.roam[data-tray=town] #xlPanels{display:flex!important;flex-flow:column nowrap!important}
#free.roam[data-tray=town] #xlPanels :is(#xlWest,#xlEast),#free.roam[data-tray=town] #xlNearby{position:static!important;width:100%!important;max-height:none!important;overflow:visible!important;flex:none;display:flex;flex-wrap:wrap;gap:6px}
#free.roam[data-tray=town] #xlPanels :is(#xlWest,#xlEast)>*{max-height:none!important;flex-shrink:0}
#free.roam[data-tray=town]:not(.walking:has(#viewPlant:not([hidden]))) #xlNearby:not(:has(:is(#wheelCall,#tidetable,#visitXL,#inspectRing,#brassMoon):not([hidden]))){display:none}
#free.roam #xlNearby>*{position:static!important;transform:none!important;width:100%!important;max-width:100%!important;box-sizing:border-box;white-space:normal!important}
#free.roam #xlNearby [hidden]{display:none!important}
#free.roam #xlNearby button{min-height:44px;min-width:44px;white-space:normal}
#free.roam #xlNearby #tidetable button{padding:4px 7px}
#free.roam #xlNearby #wheelCall select{max-width:100%;min-height:44px}
#free.roam #xlPanels #xlWest>#stormwatch{min-width:0}
#free.roam #xlPanels #xlEast #creek[open]{width:100%!important;flex-basis:100%!important}
#free.roam.touchXL:not([data-tray=drive]).walking #walkUI{position:absolute;inset:auto var(--safeR) var(--safeB) auto;width:calc(100% - 2 * var(--safeR));max-width:430px;transform:none;pointer-events:none;background:none;padding:0;border:none}
#free.roam.touchXL:not([data-tray=drive]).walking #walkUI>:not(.walk-buttons),#free.roam.touchXL:not([data-tray=drive]).walking #walkUI .walk-buttons button:not([data-walk]){display:none!important}
#free.roam.touchXL:not([data-tray=drive]).walking #walkUI .walk-buttons{display:flex;gap:8px}
#free.roam.touchXL #pedals,#free.roam.touchXL .walk-buttons{justify-content:space-between}
#free.roam.touchXL #pedals button,#free.roam.touchXL:not([data-tray=drive]).walking #walkUI [data-walk]{pointer-events:auto;min-width:44px;flex:0 1 64px;height:48px;border:1px solid #ffffff45;border-radius:24px;color:white;background:#17202b9e;font:600 14px -apple-system,system-ui;backdrop-filter:blur(12px);box-shadow:0 2px 8px #0002}
#free.roam.touchXL #pedals button:active,#free.roam.touchXL #walkUI [data-walk]:active{background:#aff1dc;color:#19312d}
#free.roam.touchXL #pedals button:nth-child(2),#free.roam.touchXL .walk-buttons [data-walk="w"]{margin-right:auto}
#free.roam.touchXL #pedals button{padding:0;white-space:normal}
#free.roam.touchXL #pedals button:nth-child(3){flex-basis:81px}
#free.roam.xl.single[data-tray=drive]>footer section .tools select{min-width:116px;flex:1 1 116px}
#free.roam.xl.single[data-tray=drive]>footer section .tools button{flex:1 1 70px}
#free.roam.xl.single[data-tray=drive]>footer section .gates{background:none;padding:0}
#free.roam.xl.single[data-tray=drive]>footer section .guide{color:#b9c9cf;line-height:1.4}
#free.roam[data-tray] #xlBar{border-radius:20px 20px 0 0}
#free.roam[data-tray] :is(#xlPanels,nav,#walkUI,footer section){border-radius:0 0 20px 20px}
#free.roam.xl.single[data-tray=drive]>footer{padding:0}
#free.roam.xl.single[data-tray=drive]>footer section{padding:12px}
#free.roam.xl.single #xlPanels #xlNearby #tidetable:not(.active){padding:0}
#free.roam.xl.single #xlPanels #xlNearby #tidetable:not(.active) button{width:100%}
#free.roam.xl.single #xlPanels #xlNearby #wheelCall{margin:0;padding:6px}
#free.roam #xlPanels #xlNearby #wheelCall :is(button,select){font-size:13px}
#free.roam #xlPanels #xlNearby #wheelCall button{padding-inline:6px}
#free.roam #xlPanels #xlNearby button[hidden]{display:none!important}
#free.roam #xlPanels #xlNearby #tidetable.active{overflow:auto}
#free.roam #xlPanels #xlNearby #tidetable.active .guide{display:none}
#free.roam #xlBar svg{pointer-events:none}
#free.roam #xlBar span{pointer-events:none}
#free.roam.touchXL #pedals button:last-child{color:#b7ffe4}
@media(max-width:350px){#free.roam #xlBar [data-xl-tab] svg{display:none}}
@media(prefers-reduced-motion:no-preference){#free.roam[data-tray] #xlBar{animation:xlSlide .15s ease-out}@keyframes xlSlide{from{opacity:.3;translate:10px 0}}}
`;
