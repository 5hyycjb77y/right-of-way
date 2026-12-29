// A label is a callout. Only the anchor dot is the world coordinate.
// Separate the close North Road stops without shifting their waypoints.
export const labels:Record<string,[number,number]>={
 "High Lift":[.155,.119],Headwaters:[.464,.11],Ternwater:[.323,.325],
 "Station 9":[.554,.605],"Build Day":[.759,.435],"Road toys":[.672,.213],
 Astrodome:[.166,.615],"519 Chester":[.493,.842],Ferry:[.85,.843]
};

export const chartStyle=`
#free #planXL{position:absolute;z-index:25;left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));width:min(630px,calc(100vw - 28px),calc((100dvh - 154px) * 1.346));max-height:calc(100% - 28px);box-sizing:border-box;overflow:auto;overscroll-behavior:contain;pointer-events:auto;
 background:linear-gradient(140deg,#1d2c34f7,#101921f7);font:500 14px/1.3 -apple-system,BlinkMacSystemFont,"Helvetica Neue",system-ui;color:#edf7f7;border:1px solid #d3edff35;border-radius:24px;box-shadow:inset 0 1px #ffffff0a,0 16px 54px #03111c55;backdrop-filter:blur(24px)}
#free #planXL .freightChoice{display:flex;align-items:center;gap:5px;margin:6px 9px 0;padding-left:9px;border-radius:14px;background:#091e2870}
#free #planXL .freightChoice strong{flex:1;color:#ffda87;font-weight:630;font-size:14px}
#free #planXL .freightChoice button{min-height:44px;min-width:68px;padding:0 12px;border:0;border-radius:13px;background:#ffffff0e;color:#ecf5f5;font-size:14px}
#free #planXL .freightChoice button[aria-pressed=true]{background:#ffda87;color:#0b2433}
#free #planXL header{display:flex;gap:11px;align-items:center;padding:7px 9px 7px 17px}
#free #planXL header svg{color:#8fe2d0}
#free #planXL header strong{font-size:17px;letter-spacing:-.025em;flex:1;font-weight:640}
#free #planXL header small{font:550 11px/1.35 ui-monospace,monospace;letter-spacing:-.03em;color:#c3d1d8;font-variant-numeric:tabular-nums}
#free #planXL header button{border-radius:50%;width:44px;height:44px;min-width:44px;font-size:23px;font-weight:400;padding:0;border:0;background:#ffffff10;color:white;display:grid;place-items:center}
#free #planXL canvas{display:block;width:100%;height:auto}
#free #planXL .sheet{margin:0 7px;border-radius:15px;isolation:isolate;overflow:hidden;position:relative;border:1px solid #ffffff12}
#free #planXL .sheet button{position:absolute;transform:translate(-50%,-50%);min-width:44px;min-height:44px;border:0;padding:0;background:none;color:#fffbef;white-space:nowrap;font:600 clamp(12px,1.1vw,15px)/1.25 -apple-system,BlinkMacSystemFont,system-ui;letter-spacing:-.015em;box-shadow:none;text-shadow:0 1px 4px #001317,0 0 8px #001317}
#free #planXL .sheet button span{padding:4px 7px;background:#0a2029d9;border-radius:10px;box-shadow:0 1px 3px #06142044}
#free #planXL .sheet button:is([aria-pressed=true],:hover,:focus-visible) span{color:#0b3436;background:#a0ecdd;text-shadow:none}
#free #planXL p{margin:0;padding:13px 18px 15px;color:#dce9ed;line-height:1.45;letter-spacing:-.01em;font-size:14px}
#free #planXL p:before{content:"";display:inline-block;margin-right:8px;width:8px;height:8px;background:#87ead7;border-radius:50%;box-shadow:0 0 0 3px #87ead71c}
#free.clean #planXL,#free.paused #planXL,#free #planXL[hidden]{display:none}
#free #roadCue{position:absolute;z-index:8;left:max(14px,env(safe-area-inset-left));top:22%;max-width:min(286px,72vw);display:flex;align-items:center;gap:10px;padding:8px 14px 8px 9px;background:#141f29e8;box-shadow:0 4px 16px #0002,inset 0 0 0 1px #ffffff24;color:white;backdrop-filter:blur(12px);border-radius:20px;font:550 13px/1.35 -apple-system,system-ui;letter-spacing:-.01em;pointer-events:none;opacity:0}
#free #roadCue b{font:600 20px/1 system-ui;color:#9aefdd;min-width:26px;text-align:center}
#free #roadCue[data-right]{left:auto;right:max(14px,env(safe-area-inset-right))}
#free:is(.paused,.clean,.servicing,.plantSurvey,.northWork,.ternOpen,[data-tray]) #roadCue,#free:has(#planXL:not([hidden])) #roadCue{display:none}
@media(max-height:500px){#free #planXL{width:min(415px,calc(100% - 92px),max(290px,calc((100dvh - 164px) * 1.346)));top:max(5px,env(safe-area-inset-top));max-height:calc(100dvh - 65px)}#free #planXL header{padding-block:0}#free #planXL p{padding:7px 14px;font-size:12px}}
@media(max-width:500px){#free #planXL{width:calc(100% - 20px);left:10px;top:calc(64px + env(safe-area-inset-top));max-height:calc(100dvh - 145px)}#free #planXL header{padding-left:12px;gap:7px}#free #planXL header strong{font-size:15px}#free #planXL .sheet button span{padding:3px 4px}}
@media(max-height:500px){#free #planXL:has(.freightChoice){width:min(390px,calc(100vw - 96px),max(260px,calc((100dvh - 208px) * 1.346)));max-height:calc(100dvh - 32px)}}
@media(prefers-reduced-motion:no-preference){#free #planXL:not([hidden]){animation:unfoldAtlas .22s cubic-bezier(.2,.7,.4,1)}@keyframes unfoldAtlas{from{opacity:0;translate:-12px 0}}}
`;

export function edgeCue(root:HTMLElement){
 const cue=document.createElement("div"),symbol=document.createElement("b"),line=document.createElement("span");
 cue.id="roadCue";cue.setAttribute("role","status");symbol.setAttribute("aria-hidden","true");
 cue.append(symbol,line);root.append(cue);
 let last="",shown=-Infinity;
 return (msg:string)=>{
  // Quantize only the reminder cadence. Distances still come from the road tree.
  const now=performance.now(),id=msg.replace(/[\d.]+/g,"#");
  if(!msg){last="";cue.getAnimations().forEach(a=>a.cancel());return}
  if(id===last)return;
  if(now-shown<2800&&!/Turn \d|Wait ·|Finish|opens|Restart at|New best/.test(msg))return;
  shown=now;last=id;
  const turn=msg.match(/left|right/i)?.[0].toLowerCase();
  const right=turn==="right",left=turn==="left";
  cue.toggleAttribute("data-right",right&&!left);
  symbol.textContent=/Bullseye|New best|Finish/i.test(msg)?"✓":/turn round/i.test(msg)?"↶":/here$/i.test(msg)&&!left&&!right?"✓":left?"↰":right?"↱":"↑";
  line.textContent=msg;
  const slide=matchMedia("(prefers-reduced-motion: reduce)").matches?"none":"translateX("+(right&&!left?8:-8)+"px)";
  cue.getAnimations().forEach(a=>a.cancel());
  cue.animate([{opacity:0,transform:slide},{opacity:1,transform:"none",offset:.09},{opacity:1,offset:.76},{opacity:0}],{duration:3900,easing:"ease-in-out"});
 };
}
