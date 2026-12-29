// Mount after the XL overlays. Leave each controller in charge of its own
// visibility, button state, key bindings and live messages.
export function missionView(root:HTMLElement){
 if(!root.matches("#free.roam")||root.querySelector("style[data-mission-view]"))return;
 const style=document.createElement("style");
 style.dataset.missionView="";
 function details(panel:Element|null,slot:string,label:string){
  const bar=panel?.querySelector(slot);
  if(!panel||!bar)return;
  const button=document.createElement("button");
  button.type="button";button.className="missionDetails";
  const set=(open:boolean)=>{
   panel.toggleAttribute("data-mission-open",open);
   button.setAttribute("aria-expanded",String(open));
   button.textContent=open?"Less":"Details";
   button.setAttribute("aria-label",button.textContent+" · "+label);
  };
  set(false);
  button.onclick=()=>set(!panel.hasAttribute("data-mission-open"));
  bar.append(button);
 }
 details(root.querySelector("#northRoad"),".prompt","North Road");
 details(root.querySelector("#plantReview"),".prfoot","Plant");
 // The pump desk is a body-level modal. Its field guide is inside #free.
 details(root.ownerDocument.querySelector("body > dialog#ternwater"),".twbox > .twrow:first-child","Ternwater");
 const desk="body:has(#free.roam.ternOpen) > dialog#ternwater[open]";
 style.textContent=`
 #free.roam #xlPanels #xlWest > #firstShift{gap:0 5px;padding:1px 3px 1px 8px;font-size:13px;line-height:1.16;text-align:left}
 #free.roam #firstShift b{font-size:10px;letter-spacing:.035em}
 #free.roam #firstShift span{align-self:start}
 #free.roam #twGuide{padding:4px 8px;gap:6px;font-size:13px;border-radius:9px}
 #free.roam #twGuide .twArrow{width:29px;height:29px}
 #free.roam #twGuide > div{min-width:0}
 #free.roam #twGuide small{letter-spacing:.6px;line-height:1.2}
 /* The live lift note can be a warning, a distance, or an unsaved result. */
 #free.roam #highLift .liftNote{max-width:min(320px,calc(100% - 122px));padding:5px 9px;border-radius:4px 8px 8px 4px;font:500 13px/1.23 system-ui}
 #free.roam #highLift .liftNote b{font-size:10px;letter-spacing:.8px}
 #free.roam #highLift .liftNote strong{font-size:15px;line-height:1.16;margin:1px 0}
 #free.roam #highLift .swRemote{margin-top:2px;font-size:11px}
 #free.roam.servicing #highLift .row{gap:4px;width:min(96%,445px)}
 #free.roam.servicing #highLift .row button{padding:4px 2px;font-size:13px}
 #free.roam #highLift #shiftLedger{padding:0 12px 10px;font-size:13px}
 #free.roam #shiftLedger article{padding:6px 0}
 #free.roam #shiftLedger header{padding:6px 0}
 /* The two telemetry cards scroll independently of the command strip. */
 #free.roam.northWork #northRoad:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr) auto;gap:5px;padding:max(5px,env(safe-area-inset-top)) max(5px,env(safe-area-inset-right)) max(5px,env(safe-area-inset-bottom)) max(5px,env(safe-area-inset-left));box-sizing:border-box}
 #free.roam #northRoad .board{position:static;transform:none;width:min(100%,244px);padding:6px 8px;border-radius:9px;align-self:start;max-height:100%;min-height:0;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
 #free.roam #northRoad .gauges{justify-self:end}
 #free.roam #northRoad .control{grid-column:1/-1;justify-self:center;width:min(100%,590px);max-height:52dvh;padding:3px 7px 6px}
 #free.roam #northRoad .prompt{margin:0 0 3px;gap:5px}
 #free.roam #northRoad .prompt strong{font-size:14px;line-height:1.18;margin-right:auto}
 #free.roam #northRoad .title{font-size:16px;margin:2px 0}
 #free.roam #northRoad .timer{font-size:18px}
 #free.roam #northRoad .read,#free.roam #northRoad .line{margin:2px 0}
 #free.roam #northRoad .aux,#free.roam #northRoad .help{margin-top:4px}
 #free.roam #northRoad .aux,#free.roam #northRoad .row{gap:4px}
 #free.roam #northRoad button{min-width:44px;min-height:44px;padding:4px 7px;font-size:13px}
 #free.roam #northRoad button[data-dir]{touch-action:none}
 #free.roam #northRoad :is(.sub,.help){display:block}
 #free.roam #northRoad .steps{display:flex;margin:4px 0}
 #free.roam #northRoad:not([data-mission-open]) :is(.steps,#operator,#meter,.read:has(#supply,#rate,#spillway)),
 #free.roam #northRoad:not([data-mission-open]):has(#count[hidden]) .read:has(#fish){display:none}
 /* Keep all map tabs, pins, stage selectors, Walk site and Pump call. */
 #free.roam #plantReview :is(.prbar,.prfoot){padding:4px;gap:4px;border-radius:9px}
 #free.roam #plantReview .prname b{font-size:16px}
 #free.roam #plantReview .prbar{width:fit-content;max-width:calc(100% - 16px);margin-inline:auto;flex-wrap:wrap}
 #free.roam #plantReview .prfoot{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;max-height:48dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
 #free.roam #plantReview .prsteps{grid-area:1/1;min-width:0;flex-wrap:wrap}
 #free.roam #plantReview .prcopy{grid-column:1/-1;font-size:13px;padding:3px 5px}
 #free.roam #plantReview .missionDetails{grid-area:1/2}
 #free.roam #plantReview:not([data-mission-open]) .prcopy{display:none}
 #free.roam #plantReview :is(.prbar,.prfoot) button{min-width:44px;min-height:44px;padding:4px 6px;font-size:12px;white-space:normal;overflow-wrap:anywhere}
 /* Preserve litres, overflow, trend, each motor, advice and all actions. */
 ${desk} .twbox{padding:10px;max-height:92dvh;border-radius:11px}
 ${desk} .twbox h2{font-size:19px}
 ${desk} .twbox > .twrow:first-child{flex-wrap:wrap;gap:4px}
 ${desk} .twbox > .twrow:first-child > div{margin-right:auto}
 ${desk} .twbox button{padding:5px 8px;min-height:44px;font-size:13px}
 ${desk} :is(#twSetup,#twAction,.twfoot,.twflow,.twtiles){margin:6px 0 0}
 ${desk} .twflow{padding:5px 0}
 ${desk} .twtiles{gap:4px;margin-bottom:6px}
 ${desk} .twmotor{padding:4px 6px}
 ${desk} #twGauge{margin:3px 0;padding:4px 6px}
 ${desk} #twAdvice{min-height:0}
 ${desk}:not([data-mission-open]) :is(#twReport,#twGauge svg,#twLedger,.twbox>.twrow:first-child .twtag){display:none}
 @media(max-width:675px) and (orientation:portrait){${desk} .twbox{max-height:72dvh}}
 @media(max-width:560px){
  #free.roam #northRoad .board{padding:4px 5px}
  #free.roam #northRoad button{font-size:12px;padding-inline:5px}
  #free.roam #plantReview .prsteps button{padding-inline:2px;font-size:11px}
  #free.roam #plantReview .prname{margin:0 2px}
 }
 `;
 root.append(style);
}
