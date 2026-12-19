import type {Moment} from "./pick";

export type Player={draw:(tick:number)=>void|Promise<void>;close:()=>void};
export type Highlight={moment:Moment;open:(canvas:HTMLCanvasElement,signal:AbortSignal)=>Promise<Player>};

export async function yieldFrame(signal:AbortSignal){
 signal.throwIfAborted();
 await new Promise(resolve=>setTimeout(resolve,0));
 signal.throwIfAborted();
}

// A result owns the pending verification and every viewing of its clip. Replacing
// the result cancels both immediately, even during a seek or a hidden tab.
export function mountHighlight(container:HTMLElement,load:(signal:AbortSignal)=>Promise<Highlight|undefined>,again?:HTMLButtonElement){
 const result=new AbortController();
 const watch=document.createElement("button");
 watch.type="button";watch.className="watch-play";watch.textContent="Watch the play of the match";
 let stop:(()=>void)|undefined;
 function dispose(){
  result.abort();stop?.();watch.remove();
  window.removeEventListener("pagehide",dispose);
 }
 window.addEventListener("pagehide",dispose);
 void load(result.signal).then(clip=>{
  if(!clip||result.signal.aborted||!container.isConnected)return;
  watch.onclick=()=>{if(!stop)void play(clip)};
  container.append(watch);
 }).catch(()=>{/* Missing or divergent evidence leaves the ordinary results intact. */});
 return dispose;

 async function play(clip:Highlight){
  const {moment:{caption,startTick,endTick},open}=clip,session=new AbortController();
  const dialog=document.createElement("dialog");
  dialog.className="play-replay";dialog.setAttribute("aria-label","Play of the match");
  dialog.innerHTML=`<style>
  dialog.play-replay{position:fixed;inset:0;width:100%;max-width:none;height:100dvh;max-height:none;margin:0;border:0;padding:0;background:#091925;color:#fff9ed;overflow:hidden;font:600 16px/1.35 system-ui}
  .play-replay canvas{display:block;width:100%;height:100%}
  .play-replay .caption{position:absolute;left:50%;bottom:max(4%,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(92%,660px);background:#091925f5;border-radius:8px;padding:14px 18px;box-shadow:0 5px 25px #0005}
  .play-replay .caption span{display:block;font:700 12px/1.6 monospace;letter-spacing:.12em;color:#77f1d3;text-transform:uppercase}
  .play-replay .caption i{position:absolute;bottom:0;left:0;width:100%;height:3px;background:#ffb247;transform-origin:left;transform:scaleX(0)}
  .play-replay .buttons{display:flex;gap:8px;position:absolute;top:max(3%,env(safe-area-inset-top));right:4%}
  .play-replay button{background:#091925ef;color:#fff9ed;padding:12px 15px;min-height:44px;border-radius:6px}
  .play-replay button.go{background:#ffb247;color:#091925}
  </style><canvas aria-hidden="true"></canvas><div class="caption" role="status"><span>Preparing replay…</span><div></div><i></i></div>
  <div class="buttons"><button type="button" autofocus>Back to results</button></div>`;
  const back=dialog.querySelector("button")!,label=dialog.querySelector("span")!,bar=dialog.querySelector("i")!;
  dialog.querySelector(".caption div")!.textContent=caption;
  let player:Player|undefined,raf=0;
  const close=()=>{
   if(session.signal.aborted)return;
   session.abort();cancelAnimationFrame(raf);
   dialog.close();dialog.remove();stop=undefined;
   if(!result.signal.aborted&&watch.isConnected)watch.focus();
   try{player?.close()}catch{/* Cleanup must never stop the next start. */}
  };
  stop=close;back.onclick=close;dialog.oncancel=close;
  if(again&&again.offsetParent){
   const run=document.createElement("button");run.className="go";run.textContent="Run it back";
   run.onclick=()=>{close();again.click()};
   back.after(run);
  }
  try{
   document.body.append(dialog);dialog.showModal();
   const ready=await open(dialog.querySelector("canvas")!,session.signal);
   if(session.signal.aborted){ready.close();return}
   player=ready;
   // The first WebGL draw can compile shaders. Start the clock only after
   // the opening frame is painted so loading never consumes the play.
   await ready.draw(startTick);
   if(session.signal.aborted)return;
   bar.style.transform="scaleX(0)";
   label.textContent="Replay  /  Play of the match";
   let start:number|undefined,drawn=startTick;
   const frame=async(now:number)=>{
    start??=now;
    const tick=Math.min(endTick,startTick+Math.floor((now-start)*.06));
    if(tick!==drawn){
     await ready.draw(tick);
     drawn=tick;bar.style.transform="scaleX("+((tick-startTick)/(endTick-startTick))+")";
    }
    if(!session.signal.aborted)raf=requestAnimationFrame(tick===endTick?close:next);
   };
   function next(now:number){void frame(now).catch(close)}
   raf=requestAnimationFrame(next);
  }catch{close()}
 }
}
