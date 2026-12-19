import {driveBits,type Action} from "./actions";

export function isTouchViewport(): boolean {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(location.search);
  if (q.get("touch") === "1") return true;
  if (q.get("touch") === "0") return false;
  return Boolean(window.matchMedia?.("(pointer: coarse)").matches || (navigator.maxTouchPoints ?? 0) > 0);
}

export type Hud = {place:string; progress:string; speed:number; turn?:number};
type Options = {
  blocked:()=>boolean;
  action:()=>Action;
  press:(code:string)=>void;
  swipe?:(side:number)=>void;
  map?:()=>void;
  pause?:()=>void;
  sound?:()=>boolean;
  dispatch?:boolean;
  soundOn?:()=>boolean;
};

const icons={
  map:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  on:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  off:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  arrow:'<path fill="currentColor" stroke="none" d="M12 1l10 21-10-5-10 5z"/>'
};
const icon=(key:keyof typeof icons)=>`<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">${icons[key]}</svg>`;

function installStyle(){
  if(document.getElementById("padStyle"))return;
  const style=document.createElement("style");style.id="padStyle";
  style.textContent=`
  #touchPad{--top:max(12px,env(safe-area-inset-top));--left:max(12px,env(safe-area-inset-left));--right:max(12px,env(safe-area-inset-right));--bottom:max(16px,env(safe-area-inset-bottom));position:fixed;inset:0;z-index:65;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;color:#fffbed;font:700 13px/1.1 "Helvetica Neue",Helvetica,sans-serif;font-variant-numeric:tabular-nums}
  #touchPad.dispatch .road,#touchPad.dispatch .meter{display:none}
  #touchPad.dispatch .action{width:76px;height:76px;bottom:auto;top:calc(var(--top) + 3px)}
  #touchPad [hidden],#touchPad[hidden]{display:none!important}
  #touchPad .road{position:absolute;inset:0;pointer-events:auto;touch-action:none}
  #touchPad button,#touchPad .meter,#touchPad .note{padding:0;min-width:0;min-height:0;box-shadow:0 2px 8px #00122230;background:#081826ed;border:1px solid #cee7e839;color:inherit}
  #touchPad button{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
  #touchPad .tools{position:absolute;top:var(--top);right:var(--right);display:flex;gap:5px}
  #touchPad .meter{position:absolute;left:var(--left);top:var(--top);height:49px;display:flex;gap:9px;align-items:center;padding:0 12px;border-radius:11px;white-space:nowrap}
  #touchPad .meter svg{color:#75f5d5;width:18px}
  #touchPad .meter b{font:italic 900 23px/1 Helvetica,Arial,sans-serif;color:#ffb550;letter-spacing:-.04em}
  #touchPad .meter small{display:block;font:750 10px/1.3 Menlo,monospace;color:#aadee5;text-transform:uppercase;letter-spacing:.03em}
  #touchPad .meter strong{font-size:15px;line-height:1.2}
  #touchPad .action{position:absolute;bottom:calc(var(--bottom) + 7px);right:calc(var(--right) + 9px);width:88px;height:88px;display:flex;flex-direction:column;justify-content:center;gap:1px;color:#101f28;border:3px solid #fff4cf;background:linear-gradient(#ffcd68,#ff983f);box-shadow:0 0 0 5px #0b1c2bcb,inset 0 -4px #df732d,0 5px 15px #0005;font:900 11px/1.2 "Helvetica Neue",Helvetica,sans-serif;letter-spacing:.04em}
  #touchPad .action b{font:italic 1000 39px/.95 Helvetica,Arial,sans-serif}
  #touchPad .action.down{transform:scale(.94);background:#81f2db}
  #touchPad .note{position:absolute;top:calc(var(--top) + 60px);left:50%;transform:translateX(-50%);padding:9px 15px;border-radius:6px;max-width:88%;text-align:center;color:#89ffe1;line-height:1.25}
  #touchPad .note.big{background:#ffb44f;color:#081724;font:italic 900 19px/1.1 Helvetica,sans-serif;text-transform:uppercase}
  #touchPad .braking{position:absolute;left:var(--left);bottom:var(--bottom);background:#081826e0;border-left:3px solid #ffb44f;padding:10px 14px}
  @media(max-width:355px){#touchPad .meter{gap:4px;padding:0 6px}#touchPad .tools{gap:1px}}
  .touchHelp{line-height:1.5;color:#e1eff2;font:500 15px/1.5 Helvetica,sans-serif;pointer-events:auto}
  .touchHelp summary{padding:12px 0;cursor:pointer;color:#81f2db;font-weight:700}
  `;
  document.head.append(style);
}

export const touchHelp=(rules:string)=>`<div class="touchHelp">Auto drive is on. Hold the left half to brake. Swipe left or right to steer. Tap <b>A</b> or press gamepad <b>A</b> for the action shown.<details><summary>How to play</summary>${rules}</details></div>`;

// The DOM is optional. A standard gamepad also works on a keyboard-only screen.
export function mountTouchControls(options:Options){
  const touch=isTouchViewport();
  let brake=false,side=0,gamepadDown=false,frame=0,timer=0;
  let gesture:{id:number;x:number;left:boolean}|undefined;
  const root=document.createElement("div");
  root.id="touchPad";root.hidden=true;
  root.innerHTML=`<div class="road"></div>
    <div class="meter" data-ink>${icon("arrow")}<b></b><div><small></small><strong></strong> km/h</div></div>
    <div class="tools"></div><div class="note" data-ink role="status" hidden></div>
    <div class="braking" data-ink hidden></div>
    <button class="action" type="button"><b>A</b><span></span></button>`;
  const road=root.querySelector<HTMLElement>(".road")!,meter=root.querySelector<HTMLElement>(".meter")!;
  const arrow=meter.querySelector("svg")!,place=meter.querySelector("b")!,progress=meter.querySelector("small")!,speed=meter.querySelector("strong")!;
  const button=root.querySelector("button")!,label=button.querySelector("span")!;
  const note=root.querySelector<HTMLElement>(".note")!,feedback=root.querySelector<HTMLElement>(".braking")!;
  function tool(cls:string,title:string,glyph:keyof typeof icons,run:()=>void){
    const b=document.createElement("button");b.type="button";b.className=cls;
    b.setAttribute("aria-label",title);b.innerHTML=icon(glyph);b.onclick=()=>{run();b.blur()};
    root.querySelector(".tools")!.append(b);return b;
  }
  const blocked=()=>options.blocked() || !!document.querySelector("dialog[open]") || document.hidden;
  const fire=()=>{if(!blocked())options.press(options.action().code)};
  const reset=()=>{
    gesture=undefined;brake=false;side=0;feedback.hidden=true;button.classList.remove("down");
  };
  if(touch){
    installStyle();root.classList.toggle("dispatch",!!options.dispatch);document.body.append(root);
    if(options.map)tool("mapKey","Plan","map",options.map);
    if(options.sound){
      const audio=tool("soundKey","Sound",options.soundOn?.()===false?"off":"on",()=>{
        const on=options.sound!();audio.innerHTML=icon(on?"on":"off");audio.setAttribute("aria-pressed",String(on));
      });
      audio.setAttribute("aria-pressed",String(options.soundOn?.()!==false));
    }
    if(options.pause)tool("pauseKey","Pause","pause",options.pause);
    button.onpointerdown=e=>{
      e.preventDefault();button.setPointerCapture(e.pointerId);button.classList.add("down");fire();
    };
    button.onlostpointercapture=()=>button.classList.remove("down");
    button.onclick=e=>{if(e.detail===0)fire()};
    road.onpointerdown=e=>{
      if(gesture||blocked())return;
      e.preventDefault();road.setPointerCapture(e.pointerId);
      gesture={id:e.pointerId,x:e.clientX,left:e.clientX<innerWidth/2};
      brake=gesture.left;feedback.hidden=!brake;feedback.textContent="BRAKE";
    };
    road.onpointermove=e=>{
      if(gesture?.id!==e.pointerId)return;
      const dx=e.clientX-gesture.x;
      if(Math.abs(dx)<26||side)return;
      brake=false;side=Math.sign(dx);feedback.hidden=false;
      feedback.textContent=side<0?"◀ LEFT":"RIGHT ▶";options.swipe?.(side);
    };
    road.onpointerup=road.onpointercancel=road.onlostpointercapture=e=>{if(gesture?.id===e.pointerId)reset()};
    window.addEventListener("blur",reset);document.addEventListener("visibilitychange",reset);
  }
  function poll(){
    const off=blocked();
    if(touch){
      if(off&&!root.hidden)reset();
      root.hidden=off;
      if(!off){
        const next=options.action().label;
        if(label.textContent!==next){label.textContent=next;button.setAttribute("aria-label","A · "+next)}
      }
    }
    let down=false;
    // Embedding pages may disallow gamepads. Keep the touch controls live.
    try{down=Array.from(navigator.getGamepads?.()??[]).some(p=>p?.buttons[0]?.pressed)}catch{}
    if(down && !gamepadDown && !off)fire();
    gamepadDown=down;
    frame=requestAnimationFrame(poll);
  }
  frame=requestAnimationFrame(poll);
  return {
    touch, get brake(){return brake},
    drive(held=0){return driveBits(touch&&!document.hidden,brake,options.swipe?0:side,held)},
    status(value:Hud){
      if(!touch)return;
      const kmh=String(Math.round(Math.abs(value.speed)));
      if(place.textContent!==value.place)place.textContent=value.place;
      if(progress.textContent!==value.progress)progress.textContent=value.progress;
      if(speed.textContent!==kmh)speed.textContent=kmh;
      arrow.style.display=value.turn===undefined?"none":"";
      arrow.style.transform="rotate("+(value.turn??0)+"deg)";
    },
    toast(message:string,big=false){
      if(!touch||(!note.hidden&&note.classList.contains("big")&&!big))return;
      clearTimeout(timer);note.textContent=message;note.classList.toggle("big",big);note.hidden=false;
      timer=window.setTimeout(()=>note.hidden=true,1500);
    },
    dispose(){
      cancelAnimationFrame(frame);clearTimeout(timer);reset();root.remove();
      window.removeEventListener("blur",reset);document.removeEventListener("visibilitychange",reset);
    }
  };
}
