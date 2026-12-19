import {newMatch} from "../spine/match";
import {loadMatchKit} from "../crew-assets";
import {createView} from "../view";
import {Grid,prepareGrid} from "./race";
import {Rolling} from "./rolling";
import {launchDriven} from "../royale/cockpit";
import {rank} from "../royale/match";
import {YardRadio} from "../sound";
import {type Member} from "./protocol";
import {connectRoom} from "./client";
import {orders} from "../prix/orders";
import type {QualityPreset} from "../render/quality";

const $=(id:string)=>document.getElementById(id)!;
const label=(m:Member)=>m.seat<0?"Spectator "+m.id:"Crew "+(m.seat+1);
const rollingKeys:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,KeyE:16,KeyF:32};
const keys:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,Space:16,KeyH:64,KeyX:128,KeyO:256};
export async function online(query:URLSearchParams,tier:QualityPreset|"auto"){
 if(!/^https?:$/.test(location.protocol))return false;
 const code=query.get("room");
 if(code===null){
  const create=document.createElement("button");
  create.textContent="Online rooms ↗";create.className="link";create.id="net-create";
  create.onclick=()=>{location.href="/?room="+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("")};
  $("guide").before(create);return false;
 }
 $("lobby").hidden=true;$("hud").hidden=true;
 const root=document.createElement("section");root.id="net";document.body.append(root);
 root.innerHTML=`<style>
 #net{position:fixed;inset:0;z-index:50;display:grid;place-items:center;overflow:auto;pointer-events:none;color:#fff9ed;font:600 15px/1.45 Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
 #net article{pointer-events:auto;background:#091925f7;border-top:6px solid #ffa158;width:min(92vw,580px);margin:auto;padding:clamp(16px,4vw,36px);box-shadow:0 20px 80px #0007}
 #net h2{font:italic 1000 clamp(32px,6vw,60px)/1 Helvetica;letter-spacing:-.05em;text-transform:uppercase;margin:12px 0}
 #net small,#net strong{color:#79f6da;font:700 12px/1.5 Menlo,monospace;letter-spacing:.05em;text-transform:uppercase}
 #net p{color:#cedce4}#net a{color:#79f6da}#net input{color:white;background:#172e40;border:0;padding:10px;min-width:0;flex:1}
 #net nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#net button{touch-action:none;user-select:none;-webkit-user-select:none}
 #net .go{color:#081621;background:#ffac50}#net-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:16px 0}
 #net-grid div,#net-status,#net-pad{padding:10px;background:#091925e8}
 #net-status{position:absolute;top:3%;left:3%;white-space:pre-line}
 #net-pad{position:absolute;bottom:3%;pointer-events:auto;justify-content:center;max-width:96vw}
 #net.rolling #net-pad{bottom:1%;padding:4px}
 #net.rolling #net-pad button{padding:7px}
 @media(pointer:fine){#net.rolling #net-pad{display:none}}
 #net-pad button{padding:12px}#net-pad button:active{color:#081621;background:#79f6da}
 </style><article id="net-card"><small>The Works　 /　 Online rooms</small><h2 id="net-title">Lining up</h2>
 <p id="net-info">Preparing the track…</p>
 <div id="net-join" hidden><nav><input id="net-link" aria-label="Room link" readonly><button id="net-copy">Copy link</button></nav>
 <div id="net-grid"></div><p id="net-people"></p>
 <p>W to drive · S to brake. Empty seats play as bots.</p>
 <p><strong>Last Crew Rolling</strong><br>A/D choose a post · E service · F refuge · Tab dispatch map</p>
 <p><strong>Grand Prix</strong><br>A inside · D bypass · Space for an order</p>
 <nav id="net-host"><button class="go" id="net-rolling">Last Crew Rolling</button><button id="net-start">Start Grand Prix</button><button id="net-short">30 s sprint</button><button id="net-dash">12 s Dock Dash</button></nav></div>
 <p><a href="/">Garage</a>　<a id="net-save" hidden>Save tape</a></p></article>
 <div id="net-status" hidden></div><nav id="net-pad" hidden></nav>`;
 if(!/^[0-9a-f]{32}$/.test(code)){$("net-info").textContent="Invalid room link";return true}
 const link=$("net-link") as HTMLInputElement;
 link.value=location.origin+"/?room="+code;
 $("net-copy").onclick=async()=>{
  try{await navigator.clipboard.writeText(link.value);$("net-copy").textContent="Copied"}
  catch{link.select();$("net-copy").textContent="Select & copy"}
 };
 const kit=loadMatchKit();
 prepareGrid();await kit;
 let race:Grid|Rolling,follow=0,paint=false,live=false,watching=false,map=false,tap=0,held=0;
 let render:(seat:number,map:boolean,watching:boolean)=>void=()=>{};
 function draw(){paint=false;if(live)render(follow,map,watching)}
 async function mount(game:Grid|Rolling){
  if(game instanceof Rolling){
   await launchDriven(tier,"watch","","",false,new YardRadio(),{
    match:game.match,ready:fn=>{render=fn;draw()}
   });
  }else{
   const world=await newMatch(game.plan.seed,undefined,undefined,undefined,{map:"works",mode:"yard-tag"});
   const m=world.m;
   m.crews.splice(0,m.crews.length,...game.runners.map(r=>r.c));m.state.prix=game;m.state.fleet=game.pit;
   const view=createView($("scene") as HTMLCanvasElement,tier,m);
   render=i=>{m.tick=game.tick;view.draw(m,[game.runners[i].c.id],false,false)};
   window.addEventListener("pagehide",()=>{view.dispose();world.close()});draw();
  }
 }
 function press(k:number){held|=k;tap|=k}
 function clear(){tap=held=0}
 function next(){
  for(let n=0;n<8;n++){
   follow=(follow+1)%8;
   if(!(race instanceof Rolling)||!race.match.crews[follow].ko)break;
  }
 }
 let bindings=keys;
 window.addEventListener("blur",clear);
 document.addEventListener("visibilitychange",clear);
 window.addEventListener("keydown",e=>{
  if(!live||e.ctrlKey||e.metaKey||e.altKey)return;
  if(bindings[e.code]||["Escape","Tab","KeyV"].includes(e.code)){e.preventDefault();e.stopImmediatePropagation()}
  if(e.repeat)return;
  if(race instanceof Rolling&&e.code==="Tab")map=!map;
  if(e.code==="KeyV"&&(watching||race instanceof Rolling&&race.match.crews[follow].ko))next();
  if(bindings[e.code]&&!watching)press(bindings[e.code]);
 },true);
 window.addEventListener("keyup",e=>{held&=~bindings[e.code]});
 function pad(rolling:boolean){
  const node=$("net-pad");node.replaceChildren();
  const labels=watching?["Next crew ↗"]:rolling?["Left","Brake","Drive","Right","Cab","Refuge"]:["Inside","Brake","Drive","Bypass","Order"];
  labels.forEach((title,i)=>{
   const b=document.createElement("button");b.textContent=title;
   const k=[4,2,1,8,16,32][i];
   if(watching)b.onclick=next;
   else{
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(k)};
    b.onlostpointercapture=()=>{held&=~k};
   }
   node.append(b);
  });
  node.hidden=false;
 }
 const client=connectRoom(code,()=>{const key=held&race.heldMask|tap;tap=0;return key},{
  lobby({self,host,members}){
   $("net-join").hidden=false;$("net-host").hidden=host!==self.id;
   $("net-title").textContent=label(self);
   $("net-info").textContent=host===self.id?"You host. Share the link, then start when everyone’s ready.":"Waiting for the host to start.";
   const grid=$("net-grid");grid.replaceChildren();
   for(let i=0;i<8;i++){
    const peer=members.find(p=>p.seat===i),row=document.createElement("div");
    row.textContent=(i+1)+"　"+(peer?peer.engine+(peer.id===host?" · Host":""):"Bot");
    if(peer?.id===self.id)row.style.color="#79f6da";
    grid.append(row);
   }
   $("net-people").textContent=members.filter(p=>p.seat<0).length+" watching";
  },
  start(me,game){
   const first=!race,rolling=game instanceof Rolling;
   race=game;live=true;watching=me.seat<0;follow=watching?race.plan.seats[0]:me.seat;
   bindings=rolling?rollingKeys:keys;clear();pad(rolling);
   root.classList.toggle("rolling",rolling);
   $("net-card").hidden=true;$("net-status").hidden=rolling;
   $("net-status").textContent=label(me)+"　 /　 Get ready";
   if(first)mount(game).catch(e=>{$("net-status").hidden=false;$("net-status").textContent="View unavailable · "+String(e)});
  },
  frame(seat,idle){
   if(!paint){paint=true;requestAnimationFrame(draw)}
   if(race instanceof Rolling)return;
   const r=race.runners[follow],pos=race.standings().indexOf(r)+1;
   $("net-status").textContent=(seat<0?"Watching ":"")+"Crew "+(follow+1)+"　 /　 P"+pos+"　 /　 "+Math.ceil((race.plan.limit-race.tick)/60)+" s\n"+
    (r.finish?"Finished":race.fit.gates[r.gate].name)+"　 ·　 "+Math.round(r.speed*.0036)+" km/h\n"+
    (idle?"Late packet · idle":r.item>=0?"Order · "+orders[r.item]:"Gate "+r.verified+" / 11");
  },
  end({reason,split,assisted,awayTicks}){
   live=false;$("net-card").hidden=false;$("net-join").hidden=true;$("net-pad").hidden=$("net-status").hidden=true;
   $("net-title").textContent=split?"Split at tick "+split.tick:reason==="finish"?"Flag down":"Race stopped";
   $("net-info").textContent=split?split.groups.map(g=>[...(g.referee?["Room"]:[]),...g.clients.map(m=>label(m)+" ("+m.engine+")")].join(", ")).join(" vs "):
    reason==="finish"&&race instanceof Rolling?
     (race.match.winner<0?"Draw":"Crew "+(race.match.winner+1)+" wins")+" · "+
     race.match.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b))
      .map(c=>"Crew "+(c.i+1)+" "+(c.ko?c.ko+" out":c.score+" pts")).join(" · "):
    reason==="finish"&&race instanceof Grid?race.standings().map((r,i)=>"P"+(i+1)+" Crew "+(r.i+1)).join("  ·  "):reason;
   if(assisted){
    $("net-title").textContent+=" · Assisted";
    $("net-info").textContent+=" — Unranked. Time away · "+Object.entries(awayTicks!).map(([s,t])=>
     "Crew "+(+s+1)+" "+(t/60).toFixed(2)+" s").join(" · ");
   }
   const save=$("net-save") as HTMLAnchorElement;save.href="/room/"+code+"/tape";save.hidden=false;
  }
 });
 $("net-rolling").onclick=()=>client.start("rolling");
 $("net-start").onclick=()=>client.start("prix");$("net-short").onclick=()=>client.start("sprint");
 $("net-dash").onclick=()=>client.start("dash");
 if(query.has("test"))Object.assign(window,{netStats:client.stats});
 return true;
}
