import {calls,captions,reactions,hornDelay,type Cue} from "./model";

const icons={
 calls:"M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8l-6 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 10h.1m4.9 0h.1m4.9 0h.1",
 horn:"M3 9h6l8-5v16l-8-5H3Zm2 6 1 5h4l-1-5m12-6q2 3 0 6",
 settings:"M3 7h5m4 0h9m-18 10h10m4 0h4M8 4v6m4-6v6m1 4v6m4-6v6"
};
const svg=(name:keyof typeof icons)=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const words:Partial<Record<Cue,string>>={
 nice:"Nice!",go:"Go!",wait:"Wait",again:"Again?",ooh:"Ooh!",clean:"Clean!",gg:"GG",thumbs:"👍",cheer:"Cheer",gasp:"Gasp",applause:"Clap"
};

export function controls(bar:HTMLElement,layer:HTMLElement,send:(id:Cue)=>void,wake:()=>void,signal:AbortSignal){
 bar.innerHTML=`<button type="button" aria-expanded="false">${svg("calls")}<span>Calls</span><kbd>Q</kbd></button>
 <button type="button" aria-label="Horn (B)" title="Horn (B)">${svg("horn")}<span>Horn</span><kbd>B</kbd></button>
 <button type="button" class="settings" aria-expanded="false" title="Call settings" aria-label="Call settings">${svg("settings")}</button>
 <div class="last"></div>`;
 const [toggle,honk,settings]=bar.querySelectorAll("button");
 const wheel=layer.querySelector<HTMLElement>(".wheel")!,panel=layer.querySelector<HTMLElement>(".options")!;
 let ids:readonly Cue[]=[],choices:HTMLButtonElement[]=[],held=false,index=-1,enabled=false;
 let nextHorn=0,timeout=0;
 function close(focus=false){
  if(focus&&layer.contains(document.activeElement))(panel.hidden?toggle:settings).focus();
  wheel.hidden=panel.hidden=true;held=false;index=-1;
  toggle.setAttribute("aria-expanded","false");settings.setAttribute("aria-expanded","false");
 }
 function choose(id:Cue,focus=false){
  if(id==="horn"){
   if(honk.hidden||performance.now()<nextHorn)return;
   nextHorn=performance.now()+hornDelay;
   honk.disabled=true;
   timeout=window.setTimeout(()=>{honk.disabled=false},hornDelay);
  }
  send(id);close(focus);
 }
 function open(){
  close();wheel.hidden=false;
  toggle.setAttribute("aria-expanded","true");
  choices.forEach(b=>b.classList.remove("chosen"));
 }
 function role(watching:boolean){
  enabled=true;
  const list=watching?reactions:calls;
  if(list===ids)return;
  close();ids=list;
  const title=watching?"Reactions":"Calls";
  honk.hidden=watching;
  toggle.querySelector("span")!.textContent=title;
  toggle.title=title+" · Hold Q or press 1–"+list.length;
  toggle.setAttribute("aria-label",toggle.title);
  wheel.setAttribute("aria-label",title);
  wheel.replaceChildren();
  choices=ids.map((id,i)=>{
   const btn=document.createElement("button"),angle=i*2*Math.PI/ids.length;
   btn.type="button";btn.dataset.cue=id;
   btn.setAttribute("aria-label",(i+1)+" · "+captions[id]);btn.title=captions[id];
   btn.style.left=50+36*Math.sin(angle)+"%";btn.style.top=50-36*Math.cos(angle)+"%";
   const num=document.createElement("b");num.textContent=String(i+1);
   btn.append(num,words[id]!);
   btn.onclick=e=>choose(id,e.detail===0);wheel.append(btn);return btn;
  });
  const cancel=document.createElement("button");
  cancel.type="button";cancel.className="center";cancel.textContent="Close";
  cancel.onclick=e=>close(e.detail===0);wheel.append(cancel);
 }
 toggle.onclick=e=>{
  if(e.detail)toggle.blur();
  if(wheel.hidden){open();if(!e.detail)choices[0].focus()}else close();
 };
 honk.onclick=()=>choose("horn");
 settings.onclick=()=>{
  const show=panel.hidden;close();
  if(show){panel.hidden=false;settings.setAttribute("aria-expanded","true");panel.querySelector("button")!.focus()}
 };
 panel.querySelector("button")!.onclick=e=>close(e.detail===0);
 const opts={signal,capture:true};
 window.addEventListener("pointerdown",e=>{
  wake();
  if(!(e.target instanceof Node)||!layer.contains(e.target)&&!bar.contains(e.target))close();
 },opts);
 window.addEventListener("pointermove",e=>{
  if(!held||e.pointerType==="touch")return;
  const rect=wheel.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
  // A dead zone at the hub lets a player cancel the selection on release.
  index=Math.hypot(x,y)<30?-1:Math.round(Math.atan2(x,-y)*ids.length/(2*Math.PI)+ids.length)%ids.length;
  choices.forEach((b,i)=>b.classList.toggle("chosen",i===index));
 },opts);
 window.addEventListener("keydown",e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||!enabled||document.querySelector("dialog[open]"))return;
  const target=e.target as HTMLElement;
  if(target.closest?.("input,textarea,select,[contenteditable=true]")&&!panel.contains(target))return;
  if(!e.repeat)wake();
  if(e.code==="Escape"&&(!wheel.hidden||!panel.hidden)){e.preventDefault();e.stopImmediatePropagation();close(true);return}
  // A key event dispatched on window has no Node target.
  if(target instanceof Node&&(layer.contains(target)||bar.contains(target))&&["Tab","Space","Enter"].includes(e.code)){
   e.stopImmediatePropagation();return;
  }
  if(!panel.hidden)return;
  const n=/^Digit[1-8]$/.test(e.code)?Number(e.code.slice(-1))-1:-1;
  if(e.code!=="KeyQ"&&e.code!=="KeyB"&&!ids[n])return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.repeat)return;
  if(e.code==="KeyQ"){open();held=true}
  else choose(e.code==="KeyB"?"horn":ids[n]);
 },opts);
 window.addEventListener("keyup",e=>{
  if(e.code!=="KeyQ"||!held)return;
  if(index<0)close();else choose(ids[index]);
 },opts);
 window.addEventListener("blur",()=>close(),{signal});
 document.addEventListener("visibilitychange",()=>close(),{signal});
 signal.addEventListener("abort",()=>clearTimeout(timeout),{once:true});
 return {role,close,stop(){enabled=false;close()}};
}
