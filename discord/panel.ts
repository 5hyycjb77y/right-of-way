import {assetUrl} from "../web/assets";
import type {Garage} from "./activity";
import {summary} from "./readings";

// Run the smallest shipped worker inside a short-lived Blob. Do not schedule
// work in the real game or attach console, network or SDK payload listeners.
async function probe(signal:AbortSignal){
 let blob="",worker:Worker|undefined;
 try{
  const path=assetUrl("worker/trap-entry.js");
  if(!path)return {worker:false,blob:false};
  const script=new URL(path,location.href);
  if(script.origin!==location.origin)return {worker:false,blob:false};
  const code="importScripts("+JSON.stringify(script.href)+");postMessage(typeof self.onmessage==='function')";
  blob=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
  worker=new Worker(blob);
  const ok=await new Promise<boolean>(resolve=>{
   const finish=(ok:boolean)=>{clearTimeout(timer);resolve(ok)};
   const timer=window.setTimeout(()=>finish(false),9000);
   signal.addEventListener("abort",()=>finish(false),{once:true});
   worker!.onmessage=e=>finish(e.data===true);
   worker!.onerror=()=>finish(false);
  });
  return {worker:ok,blob:true};
 }catch{return {worker:false,blob:!!blob}}
 finally{worker?.terminate();if(blob)URL.revokeObjectURL(blob)}
}

export function panel(garage:Garage){
 if(document.getElementById("yard-diag"))return;
 const activity=window.rowActivity!;
 const dialog=document.createElement("dialog"),end=new AbortController();
 dialog.id="yard-diag";dialog.setAttribute("aria-labelledby","yard-diag-title");
 dialog.innerHTML=`<style>
 #yard-diag{box-sizing:border-box;width:min(390px,95vw);max-height:94dvh;overflow:auto;padding:14px 18px;background:#0a1e2b;color:#fff8e9;border:1px solid #467079;border-top:4px solid #ffb451;border-radius:14px;box-shadow:0 18px 72px #0008}
 #yard-diag::backdrop{background:radial-gradient(ellipse at 50% 25%,#16364a,#06101a)}
 #yard-diag header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
 #yard-diag strong{font:900 italic 20px system-ui;letter-spacing:-.5px}
 #yard-diag button{min-height:38px;border-radius:8px;font:bold 14px system-ui;background:#173c4c;color:#afffee;padding:6px 12px}
 #yard-diag pre{user-select:text;-webkit-user-select:text;white-space:pre-wrap;overflow-wrap:anywhere;color:#e2f5f4;font:clamp(11px,3.4vw,13px)/1.5 Menlo,monospace;margin:8px 0 12px}
 #yard-diag #diag-copy{width:100%;color:#081827;background:#ffb451}
 </style><header><strong id="yard-diag-title">Yard check</strong><button>Close</button></header><pre></pre><button id="diag-copy">Copy summary</button>`;
 const pre=dialog.querySelector("pre")!,copy=dialog.querySelector<HTMLButtonElement>("#diag-copy")!;
 const measure=document.createElement("div");
 measure.style.cssText="position:fixed;visibility:hidden;padding:var(--safe)";
 dialog.append(measure);document.body.append(dialog);dialog.showModal();
 let audio:Awaited<ReturnType<Garage["getRadio"]>>|undefined,checks:{worker?:boolean,blob?:boolean}={};
 function render(){
  const s=getComputedStyle(measure);
  const insets=[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft].map(n=>Math.round(parseFloat(n)));
  const {ready,ticketStatus,negotiated,proxies,thermal,csp}=activity;
  const value=summary({ready,ticketStatus,negotiated,proxies,thermal,csp,...checks,audio:audio?.unlocked,frame:[innerWidth,innerHeight],insets});
  if(value!==pre.textContent){pre.textContent=value;copy.textContent="Copy summary"}
 }
 render();
 void probe(end.signal).then(result=>{checks=result;if(dialog.open)render()});
 void garage.getRadio().then(r=>{audio=r;if(dialog.open)render()}).catch(()=>{});
 const timer=window.setInterval(render,500);
 dialog.onclose=()=>{end.abort();clearInterval(timer);dialog.remove()};
 dialog.querySelector("button")!.onclick=()=>dialog.close();
 copy.onclick=async()=>{
  render();
  try{await navigator.clipboard.writeText(pre.textContent!);copy.textContent="Copied"}
  catch{
   const range=document.createRange();range.selectNodeContents(pre);
   const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
   copy.textContent="Selected · use Copy";
  }
 };
}
