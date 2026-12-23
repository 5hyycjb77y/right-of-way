import {railDeck} from "./deck";
import {inspect} from "./answer";
import saved from "./slides.json";

export function workshop(view:Parameters<typeof railDeck>[0],root:HTMLElement,onPause:(paused:boolean)=>void){
 const deck=railDeck(view);let closeup=false;
 const q=document.createElement("dialog");
 q.id="workshop";
 document.body.append(q);
 q.innerHTML=`<style>
 #workshop{margin:auto;padding:0;width:min(520px,94vw);max-height:94dvh;background:#10232c;color:#f8f3e5;border:1px solid #506868;border-radius:18px;box-shadow:0 20px 75px #0007;font:15px/1.4 system-ui;text-align:left}
 #workshop::backdrop{background:#03121b88}
 #workshop article{width:100%;border:none;background:transparent;box-shadow:none;padding:clamp(14px,3vw,24px)}
 #workshop h2{font:bold 27px/1.1 system-ui;margin:6px 0 15px;letter-spacing:-.6px}
 #workshop small{font:bold 11px monospace;color:#7ae6c4;letter-spacing:1px}
 #workshop p{margin:9px 0;color:#ccdbdb;font-size:14px}
 #workshop button{font:600 14px system-ui;color:#ecf5ea;border:1px solid #526a70;border-radius:9px;padding:10px;background:#193640;min-height:42px;flex:1}
 #workshop button[aria-pressed=true],#workshop #applyRail{color:#10242e;background:#ffc36b;border-color:transparent}
 #workshop button:disabled{opacity:.4}
 #workshop .pair{display:flex;gap:7px;margin:8px 0}
 #workshop #returnTruck{float:right;padding:8px 12px}
 #workshop svg{display:block;background:#091a23;border-radius:12px;width:100%;margin-top:12px}
 #workshop input{width:100%;accent-color:#ffd07f;touch-action:pan-y;margin:5px 0;height:28px}
 #workshop label{font-size:13px;font-weight:600;display:block;margin-top:10px}
 #workshop output{color:#fbd69c;font:600 14px monospace}
 #workshop #verdict{font-weight:650;font-size:16px;padding-top:4px}
 #workshop [hidden]{display:none!important}
 #workshop #sync{font:12px monospace;color:#8dd3d4}
 #workshop.deck{margin:auto 14px auto auto;width:min(375px,41vw);background:#0d212bed}
 #workshop.deck::backdrop{background:transparent}
 #workshop.deck svg,#workshop.deck h2,#workshop.deck #context,#workshop.deck .pair:has(#chest),#workshop.deck #why{display:none}
 #workshop.deck #onDeck{margin-bottom:10px}
 #free.benchOn{visibility:hidden}
 #workshop #onDeck{font-size:13px;color:#8ef2db;margin-top:6px}
 @media(max-width:759px){#workshop.deck{width:96vw;margin:auto auto 10px;max-height:51dvh}#workshop.deck article{padding:10px}#workshop.deck small{display:none}}
 </style>
 <article><button id="returnTruck">Back to XL</button>
 <small>09　/　PRIVATE WORKSHOP</small><h2>Travel test</h2>
 <div class="pair"><button id="rail">Tideglass</button><button id="chest">519 Chester</button></div>
 <p id="context"></p>
 <svg viewBox="0 0 460 225" role="img" aria-label="Travel diagram in millimetres"></svg>
 <button id="onDeck">Inspect on the flatbed →</button>
 <label>Inspect position　<output id="pos"></output><input id="scrub" type="range" min="0" max="1000" value="500"></label>
 <div id="verdict" role="status"></div><p id="why"></p>
 <div id="live">
 <label>Move the rail sideways　<output id="shiftBy"></output><input id="offset" type="range" min="-40" max="0" value="0"></label>
 <div class="pair"><button id="missing">Remove post data</button><button id="resetBench">Reset rail</button></div>
 <div id="collab" hidden><div class="pair"><button id="reloadHead">Load latest</button><button id="applyRail">Save rail</button></div><span id="sync"></span></div>
 </div>
 <div id="archive" hidden>
 <div class="pair"><button id="book">Bookcase</button><button id="tv">TV panel</button></div>
 <div class="pair"><button id="plug">Plug</button><button id="recessed">Recessed</button></div>
 <small>V2B　/　SAVED TRAVEL ONLY</small>
 </div></article>`;
 const el=(id:string)=>q.querySelector<HTMLElement>("#"+id)!;
 const input=(id:string)=>el(id) as HTMLInputElement;
 let rail=true,leaf="book",power="plug",missing=false;
 let head={rev:-1,offset:0},base=-1,socket:WebSocket|undefined;
 const press=(id:string,on:boolean)=>el(id).setAttribute("aria-pressed",String(on));
 function render(){
  const offset=+input("offset").value;
  const v=inspect(offset,missing);
  const row=saved.rows[(leaf+"-"+power) as keyof typeof saved.rows];
  const len=rail?320:row.travelMm;
  const at=+input("scrub").value*len/1000;
  el("onDeck").hidden=!rail;
  if(rail)deck.update(offset,at,missing);
  if(closeup&&q.open)deck.draw();
  const state=rail?v.state:row.state;
  const lo=rail?v.start:row.contacts[0]?.enterMm,hi=rail?v.end:row.contacts[0]?.exitMm;
  const fmt=(n:number)=>Number(n.toFixed(3))+" mm";
  const mint="#7fedce",amber="#ffb951",red="#ff8f77",ink="#a6bebe";
  const fill=state==="clear"?mint:state==="blocked"?red:amber;
  press("rail",rail);press("chest",!rail);press("missing",missing);
  for(const id of ["book","tv","plug","recessed"])press(id,id===leaf||id===power);
  el("live").hidden=!rail;el("archive").hidden=rail;
  el("context").textContent=rail?"Arthur’s workshop  /  Slide the tray past the post. Both ends look clear. What happens in between?":"Arthur’s bookcase  /  Compare the two sliding panels and the outlet detail. The plot shows saved travel, not the room.";
  el("pos").textContent=fmt(at)+" of "+fmt(len);
  el("shiftBy").textContent=fmt(offset);
  el("missing").textContent=missing?"Restore post data":"Remove post data";
  const rect=(x:number,y:number,w:number,h:number,c:string)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/>`;
  const label=(x:number,y:number,t:string,c=ink)=>`<text x="${x}" y="${y}" fill="${c}" font-family="monospace" font-size="12">${t}</text>`;
  let art="";
  for(let i=0;i<23;i++)art+=rect(10+i*20,10,1,158,"#17303a");
  if(rail){
   // Uniform plan scale. Tray 100 × 140, post 40 × 40 centred at (160,78).
   const x=230+(at-160)*.68,y=83-offset*.68;
   art+=rect(87,79,286,7,"#42616b")+rect(87,105,286,7,"#42616b");
   art+=rect(x-34,y-47.6,68,95.2,"#40bdaf")+rect(x-30,y-43.6,60,87.2,"#194957");
   art+=label(x-17,y+5,"TRAY",mint);
   if(!missing)art+=rect(216.4,16.36,27.2,27.2,state==="blocked"&&at>=lo!&&at<=hi!?red:amber)+label(252,34,"POST",amber);
   else art+=label(193,32,"NO DATA",amber);
   art+=label(13,23,"PLAN")+label(363,158,"1 : 1 axes");
  }else{
   const x=leaf==="book"?285-at/len*240:45+at/len*240;
   art+=label(17,22,"SCHEMATIC   /   "+(leaf==="book"?"← BOOKCASE":"TV PANEL →"));
   art+=rect(25,144,410,4,ink)+rect(x,34,130,109,"#ae7042")+rect(x+5,39,120,99,"#402e2a");
   if(leaf==="book"){
    for(let j=0;j<3;j++){
     art+=rect(x+3,66+j*34,124,4,"#dfad70");
     for(let i=0;i<10;i++){const h=13+((i+j)*13)%12;art+=rect(x+9+i*11,66+j*34-h,8,h,[mint,amber,ink,red][(i+j)%4])}
    }
   }else art+=rect(x+10,48,110,68,"#101f31")+rect(x+42,125,46,4,ink);
  }
  const pos=(n:number)=>28+n*404/len;
  art+=rect(28,176,404,9,state==="clear"?mint:"#45616a");
  if(lo!=null&&hi!=null)art+=rect(pos(lo),176,pos(hi)-pos(lo),9,red);
  art+=rect(pos(at)-2,168,4,25,"#fff")+label(23,207,"0")+label(349,207,fmt(len));
  q.querySelector("svg")!.innerHTML=art;
  el("verdict").style.color=fill;
  el("verdict").textContent=state==="clear"?"Clear for the full stroke":state==="blocked"?"Blocked from "+fmt(lo!)+" to "+fmt(hi!):"Not proven · post data missing";
  el("why").textContent=rail?(missing?"An absent body cannot establish clearance.":state==="blocked"&&v.penetration===0?"The faces just touch. Contact still blocks the move.":state==="blocked"?"At "+fmt(v.witness!)+" the overlap is "+fmt(v.penetration!)+". Try moving the rail sideways.":"Mutiny checked the tray against the post over the full 320 mm."):"Saved Moves result for this panel and outlet only. Other equipment and installation are outside this check.";
  (el("applyRail") as HTMLButtonElement).disabled=missing||socket?.readyState!==1||base<0||base!==head.rev;
 }
 function latest(){base=head.rev;input("offset").value=String(head.offset);missing=false;el("sync").textContent="Shared rail · revision "+base;render()}
 if(location.hostname==="127.0.0.1"&&location.search.includes("benchRoom=1")){
  el("collab").hidden=false;
  socket=new WebSocket("ws://"+location.host+"/bench");
  socket.onmessage=e=>{
   const m=JSON.parse(e.data);
   if(m.type!=="head"&&m.type!=="stale")return;
   head=m;
   if(base<0||!q.open||+input("offset").value===head.offset&&!missing)latest();
   else{el("sync").textContent="New revision "+head.rev+" · load latest before saving";render()}
  };
  socket.onclose=()=>{el("sync").textContent="Offline · preview only";render()};
  el("reloadHead").onclick=latest;
  el("applyRail").onclick=()=>socket!.send(JSON.stringify({type:"edit",rev:base,offset:+input("offset").value}));
 }
 el("rail").onclick=()=>{rail=true;render()};el("chest").onclick=()=>{rail=false;render()};
 for(const id of ["book","tv"])el(id).onclick=()=>{leaf=id;render()};
 for(const id of ["plug","recessed"])el(id).onclick=()=>{power=id;render()};
 input("scrub").oninput=input("offset").oninput=render;
 el("missing").onclick=()=>{missing=!missing;render()};
 el("resetBench").onclick=()=>{missing=false;input("offset").value="0";input("scrub").value="500";render()};
 el("onDeck").onclick=()=>{
  closeup=!closeup;q.classList.toggle("deck",closeup);
  el("onDeck").textContent=closeup?"← Plan view":"Inspect on the flatbed →";
  render();
 };
 window.addEventListener("resize",()=>{if(q.open&&closeup)deck.draw()});
 el("returnTruck").onclick=()=>q.close();
 q.onclose=()=>{root.classList.remove("benchOn");deck.update(head.rev<0?+input("offset").value:head.offset,0,false);onPause(false)};
 const b=document.createElement("button");b.id="openBench";b.textContent="Workshop";
 b.onclick=()=>{onPause(true);root.classList.add("benchOn");q.showModal();render()};
 root.querySelector("nav")!.prepend(b);
 return {get active(){return q.open},near(x:number,y:number,available:boolean){b.hidden=Math.hypot(x-73,y-35)>45||!available}};
}
