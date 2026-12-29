// Pine material stays opaque enough for bright sky. No full-screen blur pass.
export const glassStyle=`
#free.roam{
 --gInk:#f9faf4;--gSoft:#d6e6df;--gMint:#aaf1d6;--gRule:#ecfff822;
 --gFace:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",system-ui,sans-serif;
 --gPane:linear-gradient(145deg,#304340f7,#142d31fa 92%);
 --gEdge:inset 0 0 0 1px #e5fff735,inset 0 1px #fff1,0 5px 24px #00141439;
 --gBase:calc(var(--safeB) + var(--pad));--gSize:15px;
 --safeR:max(14px,env(safe-area-inset-left),env(safe-area-inset-right));
}
#free.roam.glassLarge{--gSize:18px}
#free.roam.glassContrast{--gPane:#0b1b1d;--gEdge:inset 0 0 0 1.5px #ecfff8;--gSoft:white;--gRule:#ddefea55}
#free.roam #xlBar,#free.roam #glassSheet,#free.roam :is(#glassSeat,#glassNotice,#glassError,#clearCulvert){
 font-family:var(--gFace);color:var(--gInk);font-variant-numeric:tabular-nums;letter-spacing:-.016em;
 text-shadow:none;-webkit-tap-highlight-color:transparent;box-sizing:border-box
}
#free.roam #xlBar button,#free.roam :is(#glassSeat,#clearCulvert,#glassError button){
 font:550 var(--gSize)/1.25 var(--gFace);letter-spacing:-.018em;min-height:46px;min-width:46px;
 touch-action:manipulation;box-sizing:border-box;border:0;text-shadow:none
}
#free.roam #xlBar :is(button,svg,span,kbd){flex-shrink:0}
#free.roam #xlBar svg{color:var(--gMint)}
#free.roam #xlBar button[aria-pressed=true] svg{color:inherit}
#free.roam #xlBar #xlMenu,#free.roam #glassSheet,#free.roam :is(#glassSeat,#clearCulvert,#glassNotice,#glassError){
 background:var(--gPane);box-shadow:var(--gEdge);color:var(--gInk);backdrop-filter:none;-webkit-backdrop-filter:none
}
#free.roam #xlBar #xlMenu{border-radius:50%;width:50px;height:50px}
#free.roam #xlBar #xlMenu svg{width:22px;height:22px;color:var(--gInk)}
#free.roam:not([data-tray]) #xlBar,#free.roam:is([data-tray=home],[data-tray=view]) #xlBar{
 position:absolute;top:auto;bottom:var(--gBase);right:var(--safeR);width:50px;height:50px;
 padding:0;border:none;background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;
 overflow:visible;animation:none
}
#free.roam #xlBar #glassBack{display:none}
#free.roam #glassSheet{
 position:absolute;bottom:61px;right:0;display:flex;flex-direction:column;gap:0;
 width:min(322px,calc(100vw - 2 * var(--safeR)));max-height:calc(100dvh - var(--safeT) - var(--gBase) - 62px);
 padding:9px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-radius:23px;
 pointer-events:auto;touch-action:pan-y
}
#free.roam:not([data-tray]) #glassSheet,#free.roam:not([data-tray=view]) #glassPrefs,
#free.roam[data-tray=view] #glassSheet>:not(#glassPrefs),
#free.roam #xlBar #glassSheet [hidden],#free.roam :is(#glassSeat,#glassError,#glassNotice)[hidden]{display:none!important}
#free.roam #glassTitle{padding:6px 10px 12px;margin:0 0 3px;border-bottom:1px solid var(--gRule)}
#free.roam :is(#glassTitle b,#glassPrefs h2){font:650 calc(var(--gSize) + 5px)/1.15 var(--gFace);letter-spacing:-.04em;color:var(--gInk)}
#free.roam #glassPrefs h2{margin:8px 9px 12px;padding-right:38px}
#free.roam #glassPills{display:flex;gap:6px;margin-top:10px;align-items:center}
#free.roam #glassPills span{
 display:inline-flex;align-items:center;gap:5px;background:#f0fff317;color:var(--gSoft);
 font-size:calc(var(--gSize) - 2px);font-weight:590;border-radius:18px;padding:5px 9px;min-width:0;line-height:1.2
}
#free.roam #glassPills svg{width:15px;height:15px}
#free.roam:is([data-tray=home],[data-tray=view]) #glassSheet button{
 width:100%;flex:none;gap:13px;position:relative;justify-content:flex-start;padding:7px 12px;border-radius:12px;
 color:var(--gInk);font-weight:550;background:none;box-shadow:none;text-align:left
}
#free.roam:is([data-tray=home],[data-tray=view]) #glassSheet button span{font:inherit;letter-spacing:inherit;flex-shrink:1}
#free.roam #glassSheet kbd,#free.roam :is(#glassSeat,#clearCulvert) kbd{
 font:600 12px/1.2 var(--gFace);padding:3px 6px;color:var(--gSoft);background:#e4f6fd16;border-radius:6px;margin-left:auto
}
#free.roam.touchXL :is(#glassSheet,#glassSeat,#clearCulvert) kbd{display:none}
#free.roam #glassPrefs button[aria-pressed]::after{content:"Off";margin-left:auto;font:600 13px var(--gFace);color:var(--gSoft)}
#free.roam #glassPrefs button[aria-pressed=true]::after{content:"On";color:var(--gMint)}
#free.roam #glassPrefs p{margin:7px 10px 10px;color:var(--gSoft);font:480 var(--gSize)/1.35 var(--gFace)}
#free.roam[data-tray=home] #glassSheet :is(#glassSave,#glassView:first-child){border-top:1px solid var(--gRule);border-radius:0}
#free.roam[data-tray=home] #glassSheet [data-xl-tab]::after{content:"›";margin-left:auto;color:var(--gSoft);font-size:20px;font-weight:400}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) #glassSheet{display:contents}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) #glassSheet>:not([data-xl-tab]){display:none!important}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) #xlBar{height:56px;padding:5px;gap:2px;border-radius:20px 20px 0 0;background:var(--gPane)}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more],[data-tray=view]) #xlBar #glassBack{display:inline-flex}
#free.roam[data-tray=view] #xlBar #glassBack{position:absolute;right:58px;bottom:2px;background:var(--gPane);box-shadow:var(--gEdge);border-radius:50%}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) #xlBar #xlMenu{
 width:46px;height:46px;background:#ffffff12;box-shadow:none
}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) #xlBar [data-xl-tab]{flex:1 1 0;gap:4px}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) #xlBar [data-xl-tab][aria-pressed=true]{background:var(--gMint);color:#102f2e}
#free.roam:is([data-tray=drive],[data-tray=town],[data-tray=more]) :is(#xlBar,#xlPanels,#walkUI,nav,footer section){
 --xl-glass:#182f31;--xl-tide:var(--gMint);backdrop-filter:none;-webkit-backdrop-filter:none;
}
#free.roam.glassLarge[data-tray] :is(#xlPanels,#walkUI,nav,footer,#xlBar) :is(button,select,summary,[data-xl-tab] span){font-size:16px}
#free.roam #glassSeat,#free.roam #clearCulvert{
 z-index:9;display:inline-flex;position:absolute;bottom:calc(var(--gBase) + 2px);right:calc(var(--safeR) + 61px);
 max-width:calc(100% - 2 * var(--safeR) - 63px);padding:8px 16px;gap:9px;border-radius:26px;
 align-items:center;justify-content:center;pointer-events:auto
}
#free.roam #clearCulvert{color:#ffedbe}
#free.roam #glassNotice,#free.roam #glassError{
 display:flex;align-items:center;pointer-events:auto;position:absolute;max-width:min(320px,calc(100vw - 2 * var(--safeR)));
 top:var(--safeT);left:var(--safeR);border-radius:19px;font-size:var(--gSize);padding:11px 16px;z-index:41
}
#free.roam #glassNotice{pointer-events:none}
#free.roam #glassError{gap:6px;color:#ffedbe;padding:5px 6px 5px 14px}
#free.roam #glassError button{background:none;color:inherit;font-size:22px}
#free.roam:is([data-tray],.clean,.paused,.plantSurvey,.northWork,.ternOpen,.bay-open,.servicing) #glassSeat,
#free.roam:has(#planXL:not([hidden])) :is(#xlBar,#glassSeat,#pedals,#walkUI,#clearCulvert),
#free.roam[data-tray] #pedals,#free.roam[data-tray]:not([data-tray=drive]) #walkUI,
#free.roam.clean #walkUI,#free.roam.clean #xlPanels,#free.roam.clean #pedals{display:none!important}
#free.roam.touchXL :is(#pedals,#walkUI) button:is([data-walk],[data-drive]){backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:#162e31dc!important;color:var(--gInk)!important}
#free.roam.touchXL :is(#pedals,#walkUI) button:is([data-walk],[data-drive]):active{background:var(--gMint)!important;color:#193638!important}
#free.roam :is(#xlBar,#glassSeat,#clearCulvert,#planXL,#glassError) :focus-visible,#free.roam :is(#glassSeat,#clearCulvert):focus-visible{outline:3px solid #ffe394;outline-offset:-3px}
@media(hover:hover){#free.roam #xlBar #glassSheet button:hover,#free.roam :is(#glassSeat,#clearCulvert):hover{background-color:#45605a}}
@media(max-width:410px){#free.roam:not([data-tray=home]) #xlBar [data-xl-tab] svg{display:none}}
@media(max-width:350px),(max-height:560px){
 #free.roam[data-tray=home] #glassSheet{width:min(271px,calc(100vw - 2 * var(--safeR)))}
 #free.roam #glassPills{display:none}
 #free.roam #xlBar #glassSheet [data-xl-tab] svg{display:block}
 #free.roam:not([data-tray=home]) #xlBar #glassSheet [data-xl-tab] svg{display:none}
}
@media(max-height:520px){#free.roam[data-tray] {--pad:0px}}
@media(prefers-reduced-motion:no-preference){
 #free.roam:not(.glassStill):is([data-tray=home],[data-tray=view]) #glassSheet{animation:glassUp .16s ease-out}
 @keyframes glassUp{from{opacity:.2;translate:0 7px}}
}
#free.roam.glassStill :is(#xlBar,#xlBar *,#planXL,#clearCulvert,#roadCue){animation:none!important;transition:none!important}
@media(prefers-reduced-transparency:reduce),(prefers-contrast:more){#free.roam{--gPane:#0b1b1d;--gSoft:white;--gRule:#ddefea55}}
`;
