// Every button on the Works XL drive has a place of its own. When it has nothing to do it goes grey there, and nothing slides under a thumb.
// The file that owns a button still only sets hidden. This reads that, and never touches the game.
// Rows that come and go stack away from the thumb: below the top row, above the bottom one. The ways out of the drive show in the middle, under "Paused".
const css=`
#free.steady button,#free.steady nav>:is(button,select){min-height:44px;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#free.steady button[inert]{display:block!important;opacity:.38;cursor:default}
#free.steady nav{display:grid;grid-template-columns:repeat(4,112px);gap:8px;max-width:none;pointer-events:none}
#free.steady:is(.walking,.clean)>nav{display:none}
#free.steady nav>*{min-width:0;padding:4px 5px}
#free.steady nav>:is(#saveFree,#openFree,input),#free.steady #directorFree[hidden]{display:none!important}
#free.steady #pickFamily{grid-area:1/1}#free.steady #mapXL{grid-area:1/2}#free.steady #directorFree{grid-area:1/3}#free.steady #pauseFree{grid-area:1/4}
#free.steady #openBench{grid-area:2/1}#free.steady #accessLaunch{grid-area:2/2}#free.steady #radioXL{grid-area:2/3}#free.steady #light{grid-area:2/4}
#free.steady>.paused{top:calc(40% + 32px);transform:translate(-50%,-100%);width:max-content;max-width:94vw}
#free.steady .elsewhere{position:absolute;top:calc(40% + 40px);left:50%;transform:translateX(-50%);width:min(96vw,560px);display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
/* A ninth way out starts a third row. The block moves up by one, clear of the truck's panel. */
@media(min-height:481px){#free.steady:has(.elsewhere>:nth-child(9))>.paused{top:calc(40% - 24px)}#free.steady .elsewhere:has(>:nth-child(9)){top:calc(40% - 16px)}}
@media(max-height:480px){#free.steady .elsewhere:has(>:nth-child(9)){grid-template-columns:repeat(5,1fr)}}
#free.steady .elsewhere button{padding:4px 5px}#free:is(.walking,.clean)>.elsewhere{display:none!important}
#free.steady nav:has(#accessLaunch[hidden])>:is(#openBench,#accessLaunch){display:none!important}
#free.steady footer section{display:flex;flex-direction:column}
#free.steady .cam-bar{order:9;display:grid;grid-template-columns:repeat(15,1fr);gap:8px;align-items:end}
#free.steady .cam-bar button{grid-column:span 3;min-width:0;padding:4px}
#free.steady .cam-bar :is(#goWalk,#digAct,.cam-reset,.cam-focus,#bucket){order:2;grid-column:6/span 5}
#free.steady .cam-bar #goWalk{grid-column:1/span 5}#free.steady .cam-bar :is(#follow,.cam-reset){grid-column:11/span 5}
#free.steady .cam-bar :is(#castKey,.track-key){order:-1}
#free.steady:not(.atDig) .cam-bar :is(#digAct[hidden],#afterHours,#civilPhases,#machineYard,#hollowRain,#loaderKey,#castKey,#pairDig,.track-key,[id^=drawingKey]),
#free.steady.atDig:not(.digging) .cam-bar :is(#castKey,#pairDig,.track-key,[id^=drawingKey]),
#free.steady.digging .cam-bar :is(#afterHours,#civilPhases,#machineYard){display:none!important}
#free.steady .walk-buttons{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#free.steady .walk-buttons button{min-width:0;padding:4px}
#free.steady #family{grid-area:1/1}#free.steady #sayHi{grid-area:1/2}#free.steady #eye{grid-area:1/3}#free.steady #walkMap{grid-area:1/4}
#free.steady #goDrive{grid-area:2/1/3/3}#free.steady #accessFoot{grid-area:2/3/3/4}#free.steady #hopFoot{grid-area:2/4}#free.steady .walk-buttons:has(#accessFoot[hidden]) #hopFoot{grid-area:2/3/3/5}#free.steady #accessFoot[hidden]{display:none!important}
#free.steady [data-walk]{grid-row:3;min-height:48px}
#free.steady [data-walk]:active{background:#80f3d6;color:#071821}
#free.steady #pedals{gap:8px}
#free.steady.paused:not(.walking,.clean) #pedals{display:flex}@media(min-height:481px){#free.steady.touchXL #apron{top:calc(112px + env(safe-area-inset-top))!important;right:max(6px,env(safe-area-inset-right))!important;width:120px;box-sizing:border-box;padding:8px 4px!important}#free.steady.touchXL #apron button{display:block;width:100%;margin:8px 0 0!important;padding:4px 0!important}}
#free.steady.paused :is(#pedals,#apron,#goWalk,#digAct){opacity:.45}#free.steady.paused :is(#pedals *,#apron *,#goWalk,#digAct){pointer-events:none}
#free.steady #apron button{margin:5px 4px 0!important}
#free.steady.touchXL nav{left:max(6px,env(safe-area-inset-left));right:max(6px,env(safe-area-inset-right));top:calc(8px + env(safe-area-inset-top));grid-template-columns:repeat(4,1fr)}
#free.steady.touchXL #rerack{left:max(6px,env(safe-area-inset-left));top:calc(116px + env(safe-area-inset-top))}
#free.steady.touchXL #planXL{margin:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
/* With a mouse and keys the panel is one row, so it does not stand in front of the person's legs. */
@media(hover:hover) and (pointer:fine) and (min-width:760px){
 #free.steady #walkUI{width:min(96vw,820px);bottom:10px;padding:7px 12px}
 #free.steady #walkUI [data-walk],#free.steady #progress{display:none!important}
 #free.steady .walk-buttons{grid-template-columns:repeat(8,1fr);margin-top:5px}
 #free.steady .walk-buttons button{min-height:34px}
 #free.steady #goDrive{grid-area:1/5/2/7}#free.steady #accessFoot{grid-area:1/7}#free.steady #hopFoot{grid-area:1/8}#free.steady .walk-buttons:has(#accessFoot[hidden]) #hopFoot{grid-area:1/7/2/9}
 #free.steady #walkUI .guide{margin-top:4px;font-size:11px}
}
@media(max-height:480px){
 #free.steady nav,#free.steady.touchXL nav{grid-template-columns:repeat(8,1fr);left:max(6px,env(safe-area-inset-left));right:max(6px,env(safe-area-inset-right));top:calc(8px + env(safe-area-inset-top))}
 #free.steady #pickFamily{grid-area:1/5}#free.steady #mapXL{grid-area:1/6}#free.steady #directorFree{grid-area:1/7}#free.steady #pauseFree{grid-area:1/8}
 #free.steady #openBench{grid-area:1/1}#free.steady #accessLaunch{grid-area:1/2}#free.steady #radioXL{grid-area:1/3}#free.steady #light{grid-area:1/4}
 #free.steady>.paused{top:182px}#free.steady>.paused button{display:inline-block;margin:0 0 0 12px;vertical-align:middle}#free.steady .elsewhere{top:190px;left:50%;right:max(6px,env(safe-area-inset-right));width:auto;transform:none}
 #free.steady.touchXL .prompt{display:block;margin-top:3px}#free.steady.touchXL .speedrow strong{font-size:15px}
 #free.steady .walk-buttons{grid-template-columns:repeat(8,1fr)}
 #free.steady #goDrive{grid-area:1/5/2/7}#free.steady #accessFoot{grid-area:1/7}#free.steady #hopFoot{grid-area:1/8}#free.steady .walk-buttons:has(#accessFoot[hidden]) #hopFoot{grid-area:1/7/2/9}#free.steady [data-walk]{grid-row:2;grid-column:span 2}
 #free.steady #walkUI{bottom:max(8px,env(safe-area-inset-bottom));padding:8px 12px}
 #free.steady.touchXL footer{left:max(8px,env(safe-area-inset-left))}
 #free.steady.touchXL #apron{right:max(10px,env(safe-area-inset-right))!important}
 #free.steady #apron{top:60px}
 #free.touchXL #digLevels{top:60px!important;left:auto!important;right:max(6px,env(safe-area-inset-right))}
 #free.steady.touchXL.digging footer{width:56%}
 /* Held sideways there is no room for both, and Left, Right, Brake and Gas steer the tracks too. */
 #free.steady.touchXL.digging .cam-bar .track-key{display:none!important}
 #free.steady.touchXL.digging .cam-bar{grid-template-columns:repeat(18,1fr);gap:6px}
 #free.steady.touchXL.digging .cam-bar :is(#goWalk,#digAct,#follow,.cam-reset){grid-column-end:span 6}
 #free.steady.touchXL.digging .cam-bar #digAct{grid-column-start:7}#free.steady.touchXL.digging .cam-bar :is(#follow,.cam-reset){grid-column-start:13}
}`;
export function steady(root:HTMLElement){
 root.classList.add("steady");
 const style=document.createElement("style");style.textContent=css;root.append(style);
 // The ways out of the drive only show when it is paused. Kept out of the top row, Resume is where Pause was.
 const elsewhere=document.createElement("div");elsewhere.className="elsewhere";
 elsewhere.append(...root.querySelectorAll("nav .shortcut"));root.append(elsewhere);
 let swapped=-1e4;
 const look=(b:Element)=>{if(b instanceof HTMLButtonElement&&b.closest("nav,.cam-bar,.walk-buttons")&&b.inert!==!!b.hidden)b.inert=!!b.hidden};
 root.querySelectorAll("button").forEach(look);
 new MutationObserver(list=>{for(const {target,attributeName} of list)if(attributeName==="hidden")look(target as Element);else if(target===root)swapped=performance.now()})
  .observe(root,{subtree:true,attributes:true,attributeFilter:["hidden","class"]});
 // A tap counts on the button it began on, and not in the moment after the panel under the finger was changed for another.
 const began=new Map<number,Element|null>(),button=(e:Event)=>(e.target as Element).closest("button");
 root.addEventListener("pointerdown",e=>{if(began.size>9)began.clear();began.set(e.pointerId,button(e))},true);
 root.addEventListener("click",e=>{
  const b=button(e),id=(e as PointerEvent).pointerId;
  if(b&&e.detail&&(began.has(id)&&began.get(id)!==b||performance.now()-swapped<350&&b.closest("nav,.cam-bar,.walk-buttons,.elsewhere"))){e.stopImmediatePropagation();e.preventDefault()}
 },true);
}
