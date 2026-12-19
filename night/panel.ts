import type {Lobby} from "../net/client";
import type {Play} from "../highlights/tape";
import {complete,editable,formats,kinds,titles,upcoming,type Standing,type Choice,type Format,type Kind} from "./playlist";
import {saveTapes} from "./tapes";

const byId=(id:string)=>document.getElementById(id)!;
const button=(id:string)=>byId(id) as HTMLButtonElement;
const pts=(n:number)=>Number(n.toFixed(2))+" pts";
const crew=(seat:number)=>"Crew "+(seat+1);
export function nightPanel(code:string,ticket:()=>string,send:(c:Choice)=>void,showPlay:(round:number,play:Play)=>void){
 const mode=byId("net-mode") as HTMLSelectElement;
 const start=button("net-start");
 const panel=document.createElement("section");
 panel.id="night-panel";panel.hidden=true;
 panel.innerHTML=`<style>
 #night-panel{margin:12px 0;font-size:14px}
 #night-panel select,#night-panel button{min-width:0;min-height:40px;padding:8px 12px;font-size:14px}
 #net-host + #net-invites{margin-top:12px}
 #night-panel label{display:flex;align-items:center;gap:10px}
 #night-panel select{flex:1;background:#102433}
 #night-panel ol{list-style:none;display:flex;flex-wrap:wrap;padding:0;gap:5px;margin:10px 0}
 #night-panel li{font-size:12px;padding:5px 8px;background:#203848;border-radius:4px;color:#dae7ed}
 #night-panel .next{background:#ffb35c;color:#081621}#night-panel .past{color:#80e8ce}
 #night-panel .skipped{text-decoration:line-through;color:#abbac4}
 #night-panel #night-edit{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:6px}
 #night-panel #night-edit label{min-width:0}#night-edit select{width:100%}
 #night-panel #night-board{background:#102839;border-radius:6px;padding:10px 14px;margin:8px 0}
 #night-panel .quick{margin:8px 0;background:#ffb35c;color:#081621;font-weight:800}
 #night-panel #night-board[open]{max-height:36vh;overflow:auto}
 #night-panel summary{color:#84efda;font:700 13px/1.5 monospace;text-transform:uppercase}
 #night-panel table{width:100%;border-collapse:collapse;font-size:14px}
 #night-panel td{padding:5px 0;border-bottom:1px solid #ffffff12}#night-panel td:first-child{width:32px}
 #night-panel td:last-child{font-weight:800;text-align:right;color:#84efda}
 #night-panel .left td{color:#9babb6}#night-panel .you{color:#ffbd79}
 #night-panel #night-crown{color:#ffb362;font-size:clamp(21px,3.7vw,27px);line-height:1.2}
 #night-panel #night-best{border-left:2px solid #79f6da;padding:2px 10px}
 #night-panel #night-notes{font-size:13px}#night-body + #night-picker{margin-top:12px}#night-panel nav{margin-top:8px}
 </style>
 <label id="night-picker"><strong>Playlist</strong><select id="night-kind" aria-label="Playlist"><option value="off">Single race</option></select></label>
 <button class="quick" id="night-quick">Dash + demolition · 3 rounds</button>
 <div id="night-body" hidden>
 <p id="night-crown" role="status"></p>
 <details id="night-board"><summary></summary><table aria-label="Night standings"><tbody></tbody></table></details>
 <p id="night-best"></p>
 <ol aria-label="Running order"></ol>
 <div id="night-edit"></div>
 <nav><button id="night-add">+ Round</button><button id="night-remove">Remove last</button>
 <button id="night-skip">Skip round</button><button id="night-repeat">Repeat last</button>
 <button id="night-save">Save tapes</button></nav>
 <p id="night-notes"></p>
 </div>`;
 byId("net-result").before(panel);
 button("night-quick").onclick=()=>send({action:"custom",formats:["dash","demo","demo"]});
 const select=byId("night-kind") as HTMLSelectElement;
 const change=new Option("Choose a new playlist…","");change.disabled=change.hidden=true;select.add(change);
 for(const [value,name] of Object.entries(kinds))select.add(new Option(name,value));
 select.onchange=()=>send(select.value==="custom"?{action:"custom",formats:["dash"]}:{action:select.value as Kind|"off"});
 button("night-skip").onclick=()=>send({action:"skip"});
 button("night-repeat").onclick=()=>send({action:"repeat"});
 const board=panel.querySelector("details")!,edit=byId("night-edit"),save=button("night-save");
 const custom=(formats:Format[])=>send({action:"custom",formats});
 let lastRound:number|undefined,timer:number|undefined,editorKey="";
 function hide(){
  clearTimeout(timer);board.open=false;panel.hidden=true;
 }
 function update({night:n,self,host}:Lobby){
  const owner=self.id===host;
  const picker=owner&&(!n||editable(n));
  byId("night-picker").hidden=!picker;select.value=n&&complete(n)?"":n?.kind??"off";
  byId("night-body").hidden=!n;mode.hidden=!!n;
  byId("night-quick").hidden=!!n;
  if(!n){hide();panel.hidden=!owner;return}
  panel.hidden=false;
  const final=complete(n),repeat=n.completed.includes(n.index),last=n.rounds.at(-1);
  if(final)panel.append(byId("night-picker"));
  else byId("night-body").before(byId("night-picker"));
  const heading=byId("net-title"),next=titles[upcoming(n)];
  heading.textContent=final?"Crew of the night":next;
  // Keep the host's actual button (and verified play) above the long roster.
  if(owner){
   if(final)byId("night-best").after(byId("net-host"));
   else byId("night-board").before(byId("net-host"));
  }
  byId("net-info").textContent=kinds[n.kind]+"  ·  "+(final?"Final standings":(repeat?"Replay ":"Round ")+(n.index+1)+" / "+n.formats.length)+
   (owner?"":self.seat<0?"  ·  Watching":"  ·  Waiting for host");
  if(!start.disabled)start.textContent=final?"Run it back":!last?"Start night":(repeat?"Replay ":"Start ")+next;
  const hints:Record<Format,string>={
   dash:"Hold W to drive. Phones drive automatically. Swipe to pick a line.",sprint:"Hold W or use auto drive on phones. Choose a line at each split.",
   demo:"Pull the stacks. Follow the prompt on your quay.",coop:"Pull together. Follow the prompt to clear the road.",
   prix:"Follow the gates. Space or the action button uses an order.",rolling:"Stay in the yard. Choose your next post before the roads close."
  };
  byId("net-help").textContent=final?"Run it back starts a fresh night with the same playlist.":
   hints[upcoming(n)]+" Races pay 8 to 1. Rivals pay 8 for a win, 4 for a draw. Co-op splits 8.";
  const order=panel.querySelector("ol")!;
  order.replaceChildren(...n.formats.map((f,i)=>{
   const row=document.createElement("li"),played=n.completed.includes(i);
   row.className=i===n.index?"next":i>=n.index?"":played?"past":"skipped";
   row.textContent=(i+1)+"  "+titles[f]+(played&&i!==n.index?" ✓":"");
   if(i===n.index)row.setAttribute("aria-current","step");
   return row;
  }));
  const editing=picker&&n.kind==="custom"&&!final;
  edit.hidden=!editing;
  const key=editing?n.formats.join(","):"";
  if(key!==editorKey){
   editorKey=key;edit.replaceChildren();
   if(editing)n.formats.forEach((f,i)=>{
    const label=document.createElement("label"),choice=document.createElement("select");
    choice.setAttribute("aria-label","Round "+(i+1));
    for(const v of formats)choice.add(new Option(titles[v],v));
    choice.value=f;choice.onchange=()=>{const list=n.formats.slice();list[i]=choice.value as Format;custom(list)};
    label.append(String(i+1),choice);edit.append(label);
   });
  }
  const add=button("night-add"),remove=button("night-remove");
  add.hidden=!editing||n.formats.length>=6;remove.hidden=!editing||n.formats.length<=1;
  add.onclick=()=>custom([...n.formats,"dash"]);remove.onclick=()=>custom(n.formats.slice(0,-1));
  const skip=button("night-skip");
  skip.hidden=!owner||final;skip.textContent=repeat?"Cancel repeat":"Skip round";
  button("night-repeat").hidden=!owner||repeat||!n.completed.includes(n.index-1);
  const lead=n.standings[0];
  const mine=n.standings.find(r=>r.id===self.id);
  byId("night-notes").textContent=last&&mine&&lead?mine.points===lead.points?(lead.points===n.standings[1]?.points?"Tied for first":"You lead")+" · "+pts(mine.points):pts(mine.points)+" · "+pts(lead.points-mine.points)+" behind the lead":"";
  if(repeat)byId("night-notes").textContent="Replay to replace your points. Drivers who left keep theirs. Both tapes stay available.";
  else if(final&&last&&lead.points===n.standings[1]?.points)byId("night-notes").textContent="Tied on points. The earlier arrival wins.";

  board.hidden=!last;
  const label=(s:Standing)=>crew(s.seat)+(n.standings.some(r=>r.seat===s.seat&&r.id!==s.id)?"  #"+s.id:"");
  board.querySelector("summary")!.textContent=final?"Final standings":"Night standings"+(lead?"  ·  "+label(lead)+"  /  "+pts(lead.points):"");
  const body=board.querySelector("tbody")!;
  body.replaceChildren();
  for(const [i,r] of n.standings.entries()){
   const row=body.insertRow();
   row.className=r.away?"left":r.id===self.id?"you":"";
   row.insertCell().textContent=String(i+1).padStart(2,"0");
   row.insertCell().textContent=label(r)+(r.away?" · Left":r.id===self.id?" · You":"");
   row.insertCell().textContent=pts(r.points);
  }
  // Membership and connection updates must not restart the eight-second reveal.
  if(last!==lastRound||final&&!board.open){
   clearTimeout(timer);lastRound=last;board.open=!!last;
   if(last&&!final)timer=window.setTimeout(()=>{board.open=false},8000);
  }
  byId("night-crown").textContent=!final?"":!last?"All rounds skipped":
   "★  "+label(lead)+"  ·  "+pts(lead.points)+(lead.away?"  ·  Left":"");
  const best=byId("night-best");
  best.textContent=final&&last?n.best?"Best moment  ·  Race "+n.best.round+"  /  "+n.best.play.caption:"No verified play this night.":"";
  if(final&&n.best)showPlay(n.best.round,n.best.play);
  save.hidden=!final||!last;
  save.onclick=async()=>{
   save.disabled=true;save.textContent="Packing tapes…";
   try{await saveTapes(code,ticket(),n.rounds);save.textContent="Save tapes"}
   catch{save.textContent="Retry saving tapes"}
   finally{save.disabled=false}
  };
 }
 return {update,hide};
}
