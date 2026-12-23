import {exhibit} from "../web/station9-src";

// Practice owns its own clock and soil. Never send a proposal to the XL ledger.
export function afterHours(ready:()=>boolean,hold:(on:boolean)=>void){
  let current:HTMLDialogElement|undefined;
  function open(plan:boolean|"yard"=false){
    if(current||!ready())return false;
    const machines=plan==="yard";
    const d=document.createElement("dialog"), frame=document.createElement("iframe");
    d.setAttribute("aria-label",machines?"Machine yard":plan?"Southern ground phases":"After Hours at the Dome");
    d.style.cssText="padding:0;border:0;width:100%;height:100%;max-width:none;max-height:none;background:#0b161f;color:#e2f4f6;margin:0;display:flex;flex-direction:column";
    const bar=document.createElement("div"),back=document.createElement("button");
    bar.style.cssText="display:flex;align-items:center;gap:12px;padding:5px 12px;font:500 13px/1.3 system-ui";
    back.textContent="← Back to XL";
    back.style.cssText="font:bold 14px system-ui;background:#a4f3d7;color:#102637;border:none;border-radius:6px;white-space:nowrap;padding:10px;cursor:pointer";
    bar.append(back,plan?"XL paused · South half · 1962 design study · Compare phases and sections.":"Practice · XL paused. After a miss, hold Z until “Let go here”, release, then P to retry beside your ghost. N restores.");
    if(machines)bar.replaceChildren(back,"Machine yard · Practice only · XL paused");
    frame.title=machines?"Machine yard":plan?"Civil phases":"Rain shift";
    frame.style.cssText="border:0;width:100%;min-height:0;flex:1";
    frame.sandbox.add("allow-scripts");
    frame.onload=()=>{if(current===d){frame.dataset.ready="true";frame.contentWindow?.focus()}};
    d.append(bar);
    back.onclick=()=>d.close();
    d.onclose=()=>{d.remove();current=undefined;hold(false)};
    current=d;
    hold(true);
    exhibit(machines?"yard":plan?"civil":"replay",html=>{if(current===d){frame.srcdoc=html;d.append(frame)}});
    document.body.append(d);
    d.showModal();
    return true;
  }
  return {open,ready,get active(){return !!current}};
}
