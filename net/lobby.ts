import {authorize,createRoom,credentials,resting,roomRequest} from "./invite";
import {prixScene} from "../prix/scene";
import {loadMatchKit} from "../crew-assets";
import {createView} from "../view";
import {Grid} from "./race";
import {Rolling} from "./rolling";
import {launchDriven} from "../royale/cockpit";
import {rank} from "../royale/match";
import {YardRadio} from "../sound";
import {type Member} from "./protocol";
import {connectRoom} from "./client";
import {orders} from "../prix/orders";
import {mountTouchControls,isTouchViewport} from "../web/touch";
import {bearing,isActionKey,raceAction,rollingAction,rollingKeys} from "../web/actions";
import {R} from "../royale/rules";
import {nodes} from "../royale/roads";
import {position} from "../royale/match";
import type {QualityPreset} from "../render/quality";

const $=(id:string)=>document.getElementById(id)!;
const label=(m:Member)=>m.seat<0?"Spectator "+m.id:"Crew "+(m.seat+1);
const keys:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,Space:16,KeyH:64,KeyX:128,KeyO:256};
export async function online(query:URLSearchParams,tier:QualityPreset|"auto",radio:YardRadio,toysOn=true){
 if(!/^https?:$/.test(location.protocol))return false;
 const code=query.get("room");
 if(code===null){
  const create=document.createElement("button");
  create.textContent="Online rooms ↗";create.className="link";create.id="net-create";
  create.onclick=()=>void createRoom(toysOn).catch(resting);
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
 #net-grid div,#net-status{padding:10px;background:#091925e8}
 #net-status{position:absolute;top:3%;left:3%;white-space:pre-line}
 #net-next{position:absolute;bottom:3%;pointer-events:auto}
 #net-plan{position:absolute;width:min(88vw,78vh,480px);background:#091925ef;border-radius:12px}
 </style><article id="net-card"><small>The Works　 /　 Online rooms</small><h2 id="net-title">Lining up</h2>
 <p id="net-info">Preparing the track…</p>
 <div id="net-join" hidden><nav id="net-invites"><input id="net-link" aria-label="Room link" readonly><button id="net-copy">Copy link</button><button id="net-fresh">New link</button></nav>
 <nav id="net-agent" hidden><button id="net-pass">Invite agent</button>
 <input id="net-token" aria-label="Private agent pass" readonly hidden><button id="net-pass-copy" hidden>Copy pass</button></nav>
 <p id="net-agent-info" aria-live="polite"></p><div id="net-grid"></div><p id="net-people"></p>
 ${isTouchViewport()?"<p>Auto drive · Hold left to brake. Swipe to choose a line or post. Tap A for the action shown.</p>":` <p>W to drive · S to brake. Empty seats play as bots.</p>
 <p><strong>Last Crew Rolling</strong><br>A/D choose a post · E service · F refuge · Tab dispatch map</p>
 <p><strong>Grand Prix</strong><br>A inside · D bypass · Space for an order</p>`}
 <nav id="net-host"><button class="go" id="net-rolling">Last Crew Rolling</button><button id="net-start">Start Grand Prix</button><button id="net-short">30 s sprint</button><button id="net-dash">12 s Dock Dash</button></nav></div>
 <p><a href="/">Garage</a>　<a id="net-save" hidden>Save tape</a></p></article>
 <div id="net-status" hidden></div><button id="net-next" hidden>Next crew ↗</button><canvas id="net-plan" width="446" height="365" hidden></canvas>`;
 if(!/^[0-9a-f]{32}$/.test(code)){$("net-info").textContent="Invalid room link";return true}
 const fm=radio.settings();
 if(fm){
  const panel=document.createElement("details");
  panel.id="roomRadio";
  panel.style.cssText="position:fixed;top:calc(64px + env(safe-area-inset-top));right:12px;z-index:66;color:white;background:#091925f7;padding:12px;border-radius:10px;max-width:min(340px,94vw);max-height:70dvh;overflow:auto";
  panel.innerHTML="<summary>Radio settings</summary>";
  panel.append($("fm"));document.body.append(panel);
  panel.addEventListener("toggle",()=>{if(panel.open)clear()});
 }
 const link=$("net-link") as HTMLInputElement;
 const auth=credentials(code),ticket=auth.get("ticket")??"";
 if(!ticket){$("net-info").textContent="Ask the host for a new invite link.";return true}
 const invite=(seat:string)=>{link.value=location.origin+"/?room="+code+"#ticket="+seat};
 if(auth.has("invite"))invite(auth.get("invite")!);
 $("net-fresh").onclick=async()=>{
  const response=await roomRequest("/api/rooms/"+code+"/invite",{method:"POST",headers:authorize(ticket)});
  if(!response.ok){$("net-info").textContent="Could not issue an invite.";return}
  invite((await response.json()).seat);$("net-copy").textContent="Copy link";
 };
 $("net-copy").onclick=async()=>{
  try{await navigator.clipboard.writeText(link.value);$("net-copy").textContent="Copied"}
  catch{link.select();$("net-copy").textContent="Select & copy"}
 };
 const sponsored=new Set<number>();
 const agentAction=(path:string)=>roomRequest("/api/rooms/"+code+"/"+path,{method:"POST",headers:authorize(ticket)});
 const token=$("net-token") as HTMLInputElement;
 $("net-pass").onclick=async()=>{
  const note=$("net-agent-info");
  try{
   const response=await agentAction("agent-pass");
   if(!response.ok){note.textContent=response.status===429?"Please wait before inviting another agent.":"No agent seat available.";return}
   const {pass,seat}=await response.json();sponsored.add(seat);
   token.value=pass;token.hidden=$("net-pass-copy").hidden=false;
   note.textContent="Crew "+(seat+1)+" reserved. Give this private pass only to your agent. Connect within 30 minutes.";
  }catch{note.textContent="Could not reserve a seat."}
 };
 $("net-pass-copy").onclick=async()=>{
  try{await navigator.clipboard.writeText(token.value);$("net-pass-copy").textContent="Copied"}
  catch{token.select()}
 };
 await loadMatchKit();
 let race:Grid|Rolling,follow=0,paint=false,live=false,watching=false,map=false,tap=0,held=0;
 let render:(seat:number,map:boolean,watching:boolean)=>void=()=>{};
 let disposePrix:(()=>void)|undefined;
 function closeView(){
  disposePrix?.();disposePrix=undefined;
  pad?.dispose();pad=undefined;clear();
 }
 const canvas=$("net-plan") as HTMLCanvasElement;
 let drawPlan:typeof import("../prix/screen").plan|undefined;
 let pad:ReturnType<typeof mountTouchControls>|undefined,line=0;
 function draw(){
  paint=false;if(!live)return;
  render(follow,map,watching);
  if(!pad?.touch)return;
  if(race instanceof Rolling){
   const m=race.match,c=m.crews[follow],p=position(c,m.frame/60);
   pad.status({place:c.ko?"OUT":"#"+(m.live.sort(rank).indexOf(c)+1),progress:"Wave "+(m.wave+1)+" · "+c.score+" pt",
    speed:c.trip?R.speeds[c.rig]*m.throttle[c.i]*3.6:0,turn:c.trip?bearing({...p,h:m.headings[c.i]},nodes[c.trip.b]):undefined});
  }else{
   const r=race.runners[follow],gate=race.fit.gates[r.gate];
   if(map)drawPlan?.(canvas.getContext("2d")!,race,follow,r.reveal>race.tick);
   pad.status({place:"P"+(race.standings().indexOf(r)+1),progress:r.finish?"Flag":"Gate "+(r.gate+1)+"/"+race.fit.gates.length,
    speed:r.speed*.0036,turn:gate?bearing(race.pose(r),gate.routes[Math.max(0,r.route)].end):undefined});
  }
 }
 async function mount(game:Grid|Rolling){
  if(game instanceof Rolling){
   await launchDriven(tier,"watch","","",false,radio,{
    match:game.match,ready:fn=>{render=fn;draw()}
   });
  }else{
   // Let begin() send the initial input window before mounting WebGL.
   await Promise.resolve();
   if(!live||disposePrix)return;
   const m=prixScene(game);
   const view=createView($("scene") as HTMLCanvasElement,tier,m);
   render=i=>{m.tick=game.tick;view.draw(m,[game.runners[i].c.id],false,false)};
   disposePrix=()=>{render=()=>{};view.dispose()};
   draw();
  }
 }
 function press(k:number){held|=k;tap|=k}
 function clear(){line=tap=held=0}
 const currentAction=()=>race instanceof Rolling?rollingAction(race.match,follow,R.driven.stockWindow):raceAction(race,follow,true);
 function act(code:string){tap|=bindings[code]}
 function toggleMap(){
  map=!map;
  if(race instanceof Grid){
   canvas.hidden=!map;
   if(map&&!drawPlan)void import("../prix/screen").then(module=>{drawPlan=module.plan});
  }
 }
 function next(){
  for(let n=0;n<8;n++){
   follow=(follow+1)%8;
   if(!(race instanceof Rolling)||!race.match.crews[follow].ko)break;
  }
 }
 let bindings=keys,heard=0;
 window.addEventListener("blur",clear);
 document.addEventListener("visibilitychange",clear);
 window.addEventListener("keydown",e=>{
  if(!live||e.ctrlKey||e.metaKey||e.altKey||(e.target as Element)?.closest?.("#roomRadio[open]"))return;
  if(isActionKey(e.code)||bindings[e.code]||["Escape","Tab","KeyV"].includes(e.code)){e.preventDefault();e.stopImmediatePropagation()}
  if(e.repeat)return;
  if(!watching&&isActionKey(e.code)){act(currentAction().code);return}
  if(race instanceof Rolling&&e.code==="Tab")toggleMap();
  if(e.code==="KeyV"&&(watching||race instanceof Rolling&&race.match.crews[follow].ko))next();
  if(bindings[e.code]&&!watching)press(bindings[e.code]);
 },true);
 window.addEventListener("keyup",e=>{held&=~bindings[e.code]});
 function mountPad(rolling:boolean){
  pad?.dispose();pad=undefined;map=false;canvas.hidden=true;
  $("net-next").hidden=!watching;$("net-next").onclick=next;
  if(watching)return;
  pad=mountTouchControls({blocked:()=>!live,action:currentAction,press:act,map:toggleMap,
   swipe:side=>{
    const k=side<0?4:8;
    if(rolling)tap|=k;else line=k;
   }
  });
 }
 const client=connectRoom(code,ticket,()=>{
  if(watching)return 0;
  const key=(pad?.drive(held&race.heldMask)??0)|tap|line;
  if(line&&race instanceof Grid){
   const r=race.runners[follow];
   if(r.route<0&&race.fit.gates[r.gate]?.routes.length===2)line=0;
  }
  tap=0;return key;
 },{
  radio:msg=>fm?.follow(msg),
  lobby({self,host,members,counters}){
   showStats(counters);
   $("net-invites").hidden=host!==self.id;
   $("net-agent").hidden=self.seat<0;
   $("net-join").hidden=false;$("net-host").hidden=host!==self.id;
   $("net-title").textContent=label(self);
   $("net-info").textContent=host===self.id?"Share one link per driver. Choose New link for the next invite.":"Waiting for the host to start.";
   const grid=$("net-grid");grid.replaceChildren();
   for(let i=0;i<8;i++){
    const peer=members.find(p=>p.seat===i),row=document.createElement("div");
    row.textContent=(i+1)+"　"+(peer?peer.engine+(peer.id===host?" · Host":""):"Bot");
    if(peer?.agent){
     row.append(" · Agent");
     if(self.id===host||sponsored.has(i)){
      const remove=document.createElement("button");remove.textContent="Remove agent";
      remove.onclick=async()=>{
       if((await agentAction("kick-agent?seat="+i)).ok){
        sponsored.delete(i);token.value="";token.hidden=$("net-pass-copy").hidden=true;
        $("net-agent-info").textContent="Agent removed.";
       }
      };
      row.append(remove);
     }
    }
    if(peer?.id===self.id)row.style.color="#79f6da";
    grid.append(row);
   }
   $("net-people").textContent=members.filter(p=>p.seat<0).length+" watching";
  },
  start(me,game){
   const first=!race,rolling=game instanceof Rolling;
   race=game;live=true;watching=me.seat<0;follow=watching?race.plan.seats[0]:me.seat;
   heard=rolling?game.match.log.length:game.events.length;
   fm?.join(()=>race.tick,me.seat===game.plan.seats[0]?client.radio:undefined);
   bindings=rolling?rollingKeys:keys;clear();mountPad(rolling);
   root.classList.toggle("rolling",rolling);
   $("net-card").hidden=true;$("net-status").hidden=rolling||!!pad?.touch;
   $("net-status").textContent=label(me)+"　 /　 Get ready";
   if(first||!rolling&&!disposePrix)mount(game).catch(e=>{$("net-status").hidden=false;$("net-status").textContent="View unavailable · "+String(e)});
  },
  frame(seat,idle){
   if(!paint){paint=true;requestAnimationFrame(draw)}
   if(race instanceof Rolling){
    fm?.mode(race.match.crews[follow].rig<2);
    const log=race.match.log;
    for(;heard<log.length;heard++)if(log[heard]?.action==="knockout")radio.safety();
    return;
   }
   const r=race.runners[follow],pos=race.standings().indexOf(r)+1;
   fm?.mode(r.c.def.type==="walker"||r.c.def.type==="chair");
   for(;heard<race.events.length;heard++){
    const event=race.events[heard];
    if(event?.kind==="warning")radio.signal({kind:"alarm",source:"Game rule",label:event.text});
   }
   $("net-status").textContent=(seat<0?"Watching ":"")+"Crew "+(follow+1)+"　 /　 P"+pos+"　 /　 "+Math.ceil((race.plan.limit-race.tick)/60)+" s\n"+
    (r.finish?"Finished":race.fit.gates[r.gate].name)+"　 ·　 "+Math.round(r.speed*.0036)+" km/h\n"+
    (idle?"Late packet · idle":r.item>=0?"Order · "+orders[r.item]:"Gate "+r.verified+" / 11");
  },
  end({reason,split,assisted,awayTicks,counters}){
   showStats(counters);
   live=false;$("net-card").hidden=false;$("net-join").hidden=true;$("net-next").hidden=$("net-status").hidden=canvas.hidden=true;
   closeView();
   if(reason==="room_expired"||reason==="offline_fallback"){resting();return}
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
   const save=$("net-save") as HTMLAnchorElement;save.href="#";save.hidden=false;
   save.onclick=async e=>{
    e.preventDefault();
    const response=await roomRequest("/room/"+code+"/tape",{headers:authorize(ticket)});
    if(!response.ok){save.textContent="Tape unavailable";return}
    const a=document.createElement("a");a.href=URL.createObjectURL(await response.blob());
    a.download="Right-of-Way.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   };
  }
 });
 function showStats(rows?:import("./protocol").Counters){
  $("net-stats")?.remove();
  if(!rows)return;
  const table=document.createElement("table");table.id="net-stats";
  table.style.cssText="width:100%;text-align:right;font:12px/1.65 monospace";
  const header=table.createTHead().insertRow();
  for(const name of ["Crew","Late","Bot in","Back","Idle","RTT ms"]){
   const cell=document.createElement("th");cell.textContent=name;header.append(cell);
  }
  const body=table.createTBody();
  for(const [seat,s] of Object.entries(rows)){
   const tr=body.insertRow();
   for(const v of [+seat+1,s.late,s.takeovers,s.handbacks,s.idles,s.rttMs??"—"])tr.insertCell().textContent=String(v);
  }
  $("net-info").after(table);
 }
 const bots=query.get("bots")==="steady"?"steady":"fast";
 const start=(format:"prix"|"sprint"|"dash"|"rolling")=>client.start(format,bots,toysOn);
 $("net-rolling").onclick=()=>start("rolling");
 $("net-start").onclick=()=>start("prix");$("net-short").onclick=()=>start("sprint");
 $("net-dash").onclick=()=>start("dash");
 window.addEventListener("pagehide",()=>{live=false;closeView()});
 if(query.has("test"))Object.assign(window,{netStats:client.stats});
 return true;
}
