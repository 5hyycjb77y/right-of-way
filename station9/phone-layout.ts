// The common control deck stays in the same place when an optional card opens.
// Reuse the original elements: their pointer capture, key bindings and current
// selection belong to their own controllers.
export function phoneLayout(root:HTMLElement){
 const creek=root.querySelector<HTMLDetailsElement>("#creek");
 if(creek){
  const body=document.createElement("div");body.id="creekBody";
  body.append(...Array.from(creek.children).filter(n=>!n.matches("style,summary")));
  creek.append(body);
 }
 const style=document.createElement("style");
 const base="#free.xl.steady.single.touchXL";
 style.textContent=`
 @media (max-width:480px) and (min-height:481px), (min-width:700px) and (max-height:480px) {
  @root button,@root input[type=range],@root select {box-sizing:border-box;min-height:44px;min-width:44px}
  @root nav button {min-height:44px}
  @root #xlPanels {gap:4px;align-content:start}
  @root #xlPanels #driveMore {display:block}
  @root #xlPanels #xlEast #creek[open]{padding:0 7px 5px!important;font:12px/1.25 system-ui!important}
  @root #xlPanels #creek summary {box-sizing:border-box;min-height:44px}
  @root #xlPanels #creekBody{display:grid;grid-template-columns:1fr 1fr;gap:3px;color:#dbf6fa;text-align:center}
  @root #creekBody>:is(div,small,label){grid-column:1/-1}
  @root #creekBody label {display:flex;align-items:center;gap:4px;white-space:nowrap}
  @root #creekBody input {flex:1;min-width:50px;margin:0;accent-color:#ffbe63}
  @root #creekBody button {margin:0;padding:3px 5px;line-height:14px;font-weight:700;min-height:44px}
  @root #creekBody button:disabled {opacity:.65}
  @root #creekBody small {font-size:11px}
  @root #creekBody [role=status]{font-weight:600;color:#ffce80}
  @root #xlPanels:has(#creek[open]) #xlEast>:not(#creek){display:none!important}
  @root #xlPanels #xlSound input {height:44px}
  @root #xlPanels #xlSound input[type=checkbox]{width:44px}
  @root footer section {width:100%;padding:6px;max-height:none;overflow:visible}
  @root footer .speedrow {gap:4px;align-items:center}
  @root footer .speedrow strong {white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:700 13px system-ui}
  @root footer .speedrow .readout {flex-shrink:0;font:700 12px monospace;letter-spacing:0;max-width:65%}
  @root footer .prompt{margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px}
  @root footer section :is(.tools,.cam-bar){display:flex;gap:4px;flex-wrap:nowrap;padding-top:4px}
  @root footer section :is(button,select){padding:2px 4px;font-size:12px;line-height:14px}
  @root footer .tools select{min-width:0;flex:1}
  @root footer .cam-bar button{flex:1;min-width:44px}
  @root footer .cam-bar button[hidden],@root #walkUI button[hidden]{display:none!important}
  @root footer .gates:not([hidden]){position:absolute;bottom:100%;max-height:120px;overflow:auto;background:#0a2231;padding:4px;border-radius:6px}
  @root #walkUI{max-height:none;padding:6px;width:min(96vw,460px)}
  @root .walk-buttons{gap:4px}
  @root #progress{margin:4px 0}
  @root #walkUI button{min-width:44px;min-height:44px;padding:3px}
  @root #walkUI:has(:is(#climbUp,#glide):not([hidden])) #sayHi{display:none}
  @root #walkUI :is(#climbUp,#glide){grid-area:1/2}
  @root #pedals {gap:5px}
  @root #pedals button {padding:3px;white-space:nowrap;font-size:14px}
 }
 @media(max-width:480px) and (min-height:481px){
  @root #xlPanels #xlWest>#driveMore {flex:0 1 58px}
  @root #xlPanels #xlWest>#rides {flex:0 1 58px}
  @root #xlPanels #xlEast>#creek:not([open]) {flex:1 1 120px;padding:0 4px!important;font-size:12px!important}
  @root #xlPanels #creek:not([open]) summary{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
  @root.walking #xlPanels #radioFoot{flex:0 1 44px;min-width:44px}
  @root.slim.walking #xlPanels :is(#apron,#xlSound){display:none!important}
  @root.slim.walking #xlPanels #radioFoot{display:none!important}
  @root:has(#creek[open])>nav,@root #xlPanels:has(#creek[open]) #xlWest>*{display:none!important}
  @root:has(#creek[open]):not(.clean,.paused) #xlPanels{top:var(--head)!important;max-height:calc(100% - 242px - var(--head) - env(safe-area-inset-bottom))}
  @root footer{left:6px;right:6px;width:auto}
  @root:not(.slim) #xlPanels #cabForecast{display:none}
  @root #xlPanels #xlWest #cabForecast{padding:6px 8px}
  @root #xlPanels #xlWest #cabForecast b{display:none}
 }
 @media(max-width:480px) and (min-height:481px) and (max-height:660px){
  @root #creekBody small{display:none}
  /* On a 568px screen move the soak control beside the disclosure.
     A single row of actions leaves the road ahead of the cab visible. */
  @root #xlPanels #xlEast #creek[open]{position:relative!important;overflow:visible!important}
  @root #xlPanels #creek[open] summary{width:40%;padding:4px 0;line-height:16px;display:flex;align-items:center;font-size:11px}
  @root #xlPanels #creek[open] summary::before{content:"▾";margin-right:4px}
  @root #xlPanels #creekBody{font-size:11px;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
  @root #xlPanels #creekBody label{position:absolute;top:0;right:7px;width:54%;display:block;font-size:10px;line-height:15px;pointer-events:auto}
  @root #xlPanels #creekBody input{display:block;margin:-15px 0 0;width:100%;padding-top:12px}
  @root #xlPanels #creekBody div:nth-of-type(2){grid-row:2}
  @root #xlPanels #creekBody button{line-height:12px;padding:3px 1px;font-size:11px;overflow-wrap:anywhere}
  @root footer section :is(select,button){font-size:11px}
 }
 @media(min-width:700px) and (max-height:480px){
  @root footer{width:32vw;left:8px;right:auto}
  @root #xlPanels #driveMore{display:none}
  @root #xlPanels #xlWest{max-height:calc(100% - var(--head) - 275px);width:32vw}
  @root #xlPanels #xlEast{width:32vw}
  @root #xlPanels #creekBody small{display:none}
  @root #xlPanels #creekBody{font-size:11px}
  @root #xlPanels #creekBody label{font-size:11px}
  @root #xlPanels #xlWest #cabForecast{padding:4px 6px;font-size:12px}
  @root #xlPanels #xlWest #cabForecast :is(b,small){display:none}
  @root #walkUI{width:94vw;max-width:740px}
  @root footer section :is(select,button){font-size:11px}
  @root.walking #xlPanels #xlEast:has(#creek[open]){max-height:calc(100% - var(--head) - 144px)}
 }`.replaceAll("@root",base);
 root.append(style);
}
