// A label is a callout. Only the anchor dot is the world coordinate.
// Separate the close North Road stops without shifting their waypoints.
export const labels:Record<string,[number,number]>={
 "High Lift":[.155,.119],Headwaters:[.464,.11],Ternwater:[.323,.325],
 "Station 9":[.554,.605],"Build Day":[.759,.435],"Road toys":[.672,.213],
 Astrodome:[.166,.615],"519 Chester":[.493,.842],Ferry:[.85,.843]
};

export const chartStyle=`
/* One inset per edge. The phone shell also gives the old map a safe-area margin. */
#free :is(#planXL,#roadCue){
 --edge:16px;--l:max(var(--edge),env(safe-area-inset-left,0px),var(--sl,0px));--r:max(var(--edge),env(safe-area-inset-right,0px),var(--sr,0px));
 --t:max(var(--edge),env(safe-area-inset-top,0px),var(--st,0px));--b:max(var(--edge),env(safe-area-inset-bottom,0px),var(--sb,0px));
 --room:calc(100vw - var(--l) - var(--r));--rise:calc(100dvh - var(--t) - var(--b));
 --pine:linear-gradient(155deg,#364747e8,#13292bf5);--ink:#fffdf5;--muted:#d5e2df;--mint:#aaf4da;--hair:#ffffff29;--rim:#ffffff42;
 --chip:#0e292dee;--accent:#ffdb96;--type:-apple-system,BlinkMacSystemFont,"Helvetica Neue",system-ui,sans-serif;
 box-sizing:border-box;color-scheme:dark;color:var(--ink);background:var(--pine);border:1px solid var(--rim);
 box-shadow:0 5px 24px #08202538,inset 0 1px #fff1;
 -webkit-backdrop-filter:blur(14px) saturate(135%);backdrop-filter:blur(14px) saturate(135%);
}
#free #planXL{
 --size:15px;--title:18px;--coord:12px;--tag:clamp(13px,2.8cqw,15px);--pad:8px;
 position:absolute;z-index:35;inset:auto var(--r) var(--b) auto;margin:0!important;pointer-events:auto;
 width:min(var(--room),clamp(480px,40vw,596px),max(300px,calc((var(--rise) - 180px)*1.34615 + 18px)));
 max-height:var(--rise);padding:var(--pad);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;
 scroll-padding:8px;border-radius:25px;font:500 var(--size)/1.36 var(--type);letter-spacing:-.012em;
}
#free #planXL *{box-sizing:border-box}
#free #planXL button{
 display:flex;justify-content:center;align-items:center;min-width:46px;min-height:46px;padding:0 10px;border:0;
 border-radius:14px;font:550 var(--size)/1.2 var(--type);letter-spacing:-.015em;color:inherit;background:transparent;
 cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;
}
#free #planXL button:focus-visible{outline:3px solid #fff2ab;outline-offset:-4px}
#free #planXL header{display:flex;align-items:center;gap:9px;padding:0 0 6px 8px}
#free #planXL header svg{width:22px;height:22px;flex:none;color:var(--mint)}
#free #planXL header strong{flex:1;font-size:var(--title);font-weight:630;line-height:1.12;letter-spacing:-.026em}
#free #planXL header small{font:550 var(--coord)/1.28 ui-monospace,monospace;letter-spacing:-.035em;color:var(--muted);font-variant-numeric:tabular-nums}
#free #planXL header button{flex:none;border-radius:50%;background:#ffffff12;color:var(--ink);font-size:25px;font-weight:350;padding:0}
#free #planXL .sheet{position:relative;isolation:isolate;container-type:inline-size;overflow:hidden;border-radius:16px;background:#193d38}
#free #planXL .sheet:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--hair);pointer-events:none}
#free #planXL canvas{display:block;width:100%;height:auto;aspect-ratio:1400/1040}
#free #planXL .sheet button{
 position:absolute;transform:translate(-50%,-50%);height:46px;padding:0;background:transparent;box-shadow:none;
 font-size:var(--tag);font-weight:620;letter-spacing:-.018em;line-height:1.16;white-space:nowrap;border-radius:13px;
}
#free #planXL .sheet button span{
 flex:none;display:block;background:var(--chip);color:var(--ink);border-radius:10px;padding:4px 7px;
 box-shadow:inset 0 0 0 1px var(--hair),0 1px 4px #041f2455;
}
#free #planXL .sheet button[aria-pressed=true] span{background:var(--mint);color:#0c3331;box-shadow:0 0 0 2px #153732,0 2px 6px #061e1e88}
#free #planXL .sheet button:focus-visible{outline:none;z-index:2}
#free #planXL .sheet button:focus-visible span{outline:3px solid #fff2ab;outline-offset:2px}
#free #planXL .freightChoice{display:flex;align-items:center;gap:4px;margin-top:7px;padding:3px;background:#061e214d;border:1px solid var(--hair);border-radius:16px}
#free #planXL .freightChoice strong{flex:1;margin-inline:8px 2px;font-size:var(--size);font-weight:600;color:var(--accent)}
#free #planXL .freightChoice button{min-width:66px;background:#ffffff0d;border-radius:12px}
#free #planXL .freightChoice button[aria-pressed=true]{background:var(--accent);color:#22312c;box-shadow:inset 0 1px #fffc}
#free #planXL p{display:flex;align-items:baseline;gap:9px;min-height:3.85em;margin:0;padding:11px 10px 5px;color:var(--muted);font-size:var(--size);line-height:1.38;overflow-wrap:anywhere}
#free #planXL p:before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--mint);box-shadow:0 0 0 3px #aaf4da1f}
#free #planXL:has([data-line][aria-pressed=true]) p:before{background:var(--accent)}
#free.clean #planXL,#free.paused #planXL,#free #planXL[hidden]{display:none}
#free #roadCue{
 position:absolute;z-index:8;inset:var(--t) auto auto var(--l);max-width:min(350px,var(--room));display:flex;align-items:center;
 gap:9px;padding:10px 16px 10px 12px;pointer-events:none;border-radius:23px;font:550 14px/1.35 var(--type);letter-spacing:-.01em;opacity:0;
}
#free #roadCue b{font:600 21px/1 system-ui;color:var(--mint);min-width:25px;text-align:center}
#free #roadCue span{overflow-wrap:anywhere}
#free #roadCue[data-right]{left:auto;right:var(--r)}
#free:is(.paused,.clean,.servicing,.plantSurvey,.northWork,.ternOpen,[data-tray]) #roadCue,#free:has(#planXL:not([hidden])) #roadCue{display:none}
#free.glassLarge #planXL{--size:18px;--title:21px;--coord:14px;--tag:clamp(15px,3.35cqw,18px)}
#free.glassLarge #roadCue{font-size:18px;max-width:min(406px,var(--room))}
#free.glassContrast :is(#planXL,#roadCue){
 --pine:#07191d;--ink:#fff;--muted:#fff;--hair:#ffffff90;--rim:#fff;--chip:#07191d;
 backdrop-filter:none;-webkit-backdrop-filter:none;
}
#free.glassStill #roadCue{transform:none!important}
@media(hover:hover){
 #free #planXL :is(header,.freightChoice) button:not([aria-pressed=true]):hover{background:#ffffff25}
 #free #planXL .sheet button:not([aria-pressed=true]):hover span{background:#275753;box-shadow:inset 0 0 0 1px var(--mint)}
}
#free #planXL button:active{filter:brightness(1.18)}
/* Keep the press zone clear of an adjacent label's centre. The visible name is also a live part of the button. */
@container (max-width:430px){
 #free #planXL .sheet button{width:max(46px,16cqw)}
 #free #planXL .sheet button span{padding:3px 4px;border-radius:8px}
}
@container (max-width:350px){
 #free #planXL .sheet button:nth-of-type(5) span{translate:-4px -4px}
 #free #planXL .sheet button span{padding-inline:3px}
 #free.glassLarge #planXL .sheet button{font-size:min(15px,5.15cqw)}
}
@media(max-width:500px),(max-height:500px){
 #free :is(#planXL,#roadCue){--edge:9px}
 #free #planXL{--pad:6px;border-radius:21px}
 #free #planXL header{padding:0 0 4px 5px;gap:6px}
 #free #planXL header svg{width:19px;height:19px}
}
@media(max-width:380px){
 #free #planXL header{display:grid;grid-template-columns:auto 1fr 46px;gap:0 8px}
 #free #planXL header :is(svg,button){grid-row:1/3}
 #free #planXL header button{grid-column:3}
 #free #planXL header strong{align-self:end}
 #free #planXL header small{grid-column:2;align-self:start}
 #free #planXL .freightChoice button{min-width:60px;padding:0 8px}
}
/* The atlas keeps its true aspect ratio. In landscape, controls sit beside it instead of shrinking it. */
@media(max-height:500px) and (min-width:501px){
 #free #planXL{
  --rail:clamp(152px,25vw,194px);display:grid;grid-template-columns:minmax(0,1fr) var(--rail);
  grid-template-rows:auto auto 1fr;gap:5px 8px;align-items:start;
  width:min(var(--room),796px,calc((var(--rise) - 16px)*1.34615 + var(--rail) + 22px));
 }
 #free #planXL .sheet{grid-row:1/4;grid-column:1;align-self:center}
 #free #planXL header{grid-column:2;grid-row:1;display:grid;grid-template-columns:1fr 46px;gap:2px;padding:0 0 4px 4px}
 #free #planXL header svg{display:none}
 #free #planXL header button{grid-column:2;grid-row:1/3}
 #free #planXL header small{grid-column:1;overflow-wrap:anywhere}
 #free #planXL .freightChoice{grid-column:2;grid-row:2;margin:0;display:grid;grid-template-columns:repeat(2,1fr);gap:4px}
 #free #planXL .freightChoice strong{grid-column:1/-1;margin:3px 4px 1px}
 #free #planXL .freightChoice button{min-width:46px;padding:0 4px}
 #free #planXL p{grid-column:2;grid-row:3;padding:6px 4px;gap:6px;min-height:0;line-height:1.3}
}
@media(prefers-reduced-motion:no-preference){
 #free:not(.glassStill) #planXL:not([hidden]){animation:unfoldAtlas .135s ease-out}
 @keyframes unfoldAtlas{from{opacity:.45;translate:0 5px}}
}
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
  const still=root.classList.contains("glassStill")||matchMedia("(prefers-reduced-motion: reduce)").matches;
  const slide="translateX("+(right&&!left?8:-8)+"px)";
  cue.getAnimations().forEach(a=>a.cancel());
  cue.animate(still?[{opacity:1},{opacity:1}]:[{opacity:0,transform:slide},{opacity:1,transform:"none",offset:.09},{opacity:1,offset:.76},{opacity:0}],{duration:3900,easing:"ease-in-out"});
 };
}
