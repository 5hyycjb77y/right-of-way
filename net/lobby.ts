import {mountCalls,type Anchor} from "../hype/room";
import type {XLRoom} from "../works-xl/room";
import {mountHighlight} from "../highlights/player";
import {resultTape} from "../highlights/download";
import {nightPanel} from "../night/panel";
import {titles} from "../night/playlist";
import {assetUrl} from "../web/assets";
import {readCinePrefs} from "../cine/prefs";
import {roomVersion} from "./protocol";
import {connectionError,problem,authorize,createRoom,credentials,rememberTicket,resting,roomRequest} from "./invite";
import type {Grid} from "./race";
import type {Rolling} from "./rolling";
import type {YardRadio} from "../sound";
import type {Member} from "./protocol";
import {connectRoom} from "./client";
import {isTouchViewport} from "../web/viewport";
import type {QualityPreset} from "../render/quality";

const $=(id:string)=>document.getElementById(id)!;
const label=(m:Member)=>m.seat<0?"Spectator "+m.id:"Crew "+(m.seat+1);
const keys:Record<string,number>={KeyW:1,KeyS:2,KeyA:4,KeyD:8,Space:16,KeyH:64,KeyX:128,KeyO:256};
export async function online(query:URLSearchParams,tier:QualityPreset|"auto",getRadio:()=>Promise<YardRadio>,toysOn=true,reduceMotion=false){
 if(!/^https?:$/.test(location.protocol))return false;
 const code=query.get("room");
 if(code===null){
  const create=document.createElement("button");
  create.textContent="Online rooms ↗";create.className="link";create.id="net-create";
  create.onclick=()=>void createRoom(toysOn).catch(connectionError);
  $("guide").before(create);return false;
 }
 $("lobby").hidden=true;$("hud").hidden=true;
 const root=document.createElement("section");root.id="net";document.body.append(root);
 root.innerHTML=`<style>
 #net{position:fixed;inset:0;z-index:50;display:grid;place-items:center;overflow:auto;pointer-events:none;color:#fff9ed;font:600 15px/1.45 Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
 #net article{pointer-events:auto;background:#091925f7;border-top:6px solid #ffa158;width:min(96vw,680px);margin:auto;padding:clamp(15px,3vw,28px);border-radius:12px;box-shadow:0 20px 80px #0007}
 #net h2{font:italic 1000 clamp(26px,5vw,44px)/1 Helvetica;letter-spacing:-.05em;text-transform:uppercase;margin:12px 0}
 #net small,#net strong{color:#79f6da;font:700 12px/1.5 Menlo,monospace;letter-spacing:.05em;text-transform:uppercase}
 #net p{color:#cedce4}#net a{color:#79f6da}#net input{color:white;background:#172e40;border:0;padding:10px;min-width:0;flex:1}
 #net nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#net button{touch-action:none;user-select:none;-webkit-user-select:none}
 #net .go{color:#081621;background:#ffac50}#net-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:16px 0}
 #net-grid div,#net-status{padding:10px;background:#091925e8}
 #net-status{position:absolute;top:3%;left:3%;white-space:pre-line}
 #net-next{position:absolute;bottom:3%;pointer-events:auto}
 #net-plan{position:absolute;width:min(88vw,78vh,480px);background:#091925ef;border-radius:12px}
 #net:has(#net-card:not([hidden])){pointer-events:auto;background:radial-gradient(ellipse at 20% 10%,#284559,#08131e 73%);padding:12px 0}
 #net #net-flight{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;filter:brightness(.8)}
 #net article{position:relative}
 #net:has(#net-flight) article{margin-left:clamp(18px,4vw,80px);width:min(92vw,620px);background:#091925ed}
 @media(max-width:760px){#net:has(#net-flight) article{margin:clamp(40px,14vh,130px) auto 0;width:95vw}}
 #net [hidden]{display:none!important}#net p{margin:9px 0}#net p:empty{display:none}
 #net #net-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:12px 0}
 #net-grid>div{position:relative;border-radius:6px;background:#142b3a;padding:9px 11px;font-size:14px}
 #net-grid .driver{display:block;background:#1c3949}#net-grid .me{box-shadow:inset 3px 0 #79f6da}
 #net-grid span{display:block;font-size:12px;color:#c5d4df;font-weight:500}
 #net-grid b{float:right;color:#79f6da;font-size:11px}#net-grid b.busy{color:#ffb96c}
 #net-grid button{padding:3px 5px;font-size:11px;position:absolute;right:9px;bottom:6px}#net-grid .bot{color:#a4b8c6}
 #net-host select{flex:1;min-width:0}#net-host button{flex:1;font-size:18px;font-weight:800}
 #net details{padding:8px 0}#net summary{cursor:pointer;color:#bcd1dd}
 #net-extras{display:flex;gap:18px;flex-wrap:wrap}#net-extras details[open]{width:100%}
 #net-extras nav{margin-top:8px}#net-help{font-size:13px;background:#102433;padding:10px;border-radius:6px}
 #net-copy{min-width:140px}#net-people{font-size:13px}#net-info{font-size:14px}
 @media(max-width:540px){#net-grid b{float:none;display:block}#net-grid button{position:static;display:block;margin-top:4px}#net-grid>div{padding:7px}#net-host button,#net-host select{padding:12px 6px;font-size:15px}#net-extras{gap:8px}}
 </style><article id="net-card"><small>The Works　 /　 Online room</small><h2 id="net-title">Lining up</h2>
 <p id="net-handoff" role="status" hidden>You’re the host now</p><p id="net-result" hidden></p><p id="net-info">Preparing the track…</p>
 <div id="net-join" hidden><nav id="net-invites"><input id="net-link" aria-label="Room link" readonly hidden><button class="go" id="net-copy">Copy link</button><button id="net-fresh">New link</button></nav>
 <p id="net-people"></p><div id="net-grid"></div>
 <nav id="net-host"><select id="net-mode" aria-label="Race mode">
 <option value="prix">Grand Prix</option><option value="rolling">Last Crew Rolling</option>
 <option value="xl">Seven Yards · Works XL</option>
 <option value="sprint">30 s Sprint</option><option value="dash">12 s Dock Dash</option></select>
 <button class="go" id="net-start" disabled>Start</button></nav>
 <p id="net-help"></p>
 <div id="net-extras"><details id="net-connection"><summary>Connection</summary></details>
 <details id="net-agent" hidden><summary>Agents</summary><nav><button id="net-pass">Invite agent</button>
 <input id="net-token" aria-label="Private agent pass" readonly hidden><button id="net-pass-copy" hidden>Copy pass</button></nav>
 <p id="net-agent-info" aria-live="polite"></p></details></div></div>
 <p><a href="/">Garage</a>　<a id="net-save" hidden>Save tape</a></p></article>
 <div id="net-status" hidden></div><button id="net-next" hidden>Next crew ↗</button><canvas id="net-plan" width="446" height="365" hidden></canvas>`;
 if(!/^[0-9a-f]{32}$/.test(code)){problem("link");return true}
 // This decoration never participates in the ready handshake or the race clock.
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 let film:HTMLVideoElement|undefined,shown=false;
 function stopFilm(){
  if(!film)return;
  film.pause();film.removeAttribute("src");film.load();film.remove();film=undefined;
 }
 function flyover(){
  const src=assetUrl("yard-flight.mp4");
  if(shown||!src||reduceMotion||motion.matches||query.get("intro")==="0"||readCinePrefs().disabled)return;
  shown=true;
  const video=film=document.createElement("video");
  video.id="net-flight";video.muted=true;video.playsInline=true;video.setAttribute("aria-hidden","true");
  video.src=src;root.prepend(video);
  void video.play().catch(stopFilm);
 }
 motion.addEventListener("change",()=>{if(motion.matches)stopFilm()});
 window.addEventListener("pagehide",stopFilm);
 let radio:YardRadio,fm:ReturnType<YardRadio["settings"]>;
 let track:typeof import("./track");
 let quay:typeof import("../night/demo"),demo:ReturnType<typeof quay.mountDemo>|undefined;
 let demolition:InstanceType<typeof quay.DemoGame>|undefined;
 async function prepare(){
  [track,radio,quay]=await Promise.all([import("./track"),getRadio(),import("../night/demo")]);
  await Promise.all([track.ensureWorksSite(),track.ensureYardRigs(),track.loadMatchKit()]);
  if(globalThis.ROW_HOSTED&&!root.isConnected)return;
  fm=radio.settings();
  if(fm){
   const panel=document.createElement("details");
   panel.id="roomRadio";
   panel.innerHTML="<summary>Radio settings</summary>";
   panel.append($("fm"));$("net-extras").append(panel);
   panel.addEventListener("toggle",()=>{if(panel.open)clear()});
  }
 }
 const link=$("net-link") as HTMLInputElement;
 const auth=globalThis.ROW_HOSTED&&window.rowActivity?.session?new URLSearchParams({ticket:window.rowActivity.session.ticket}):
  await credentials(code).catch(()=>{connectionError();return new URLSearchParams()});
 let ticket=auth.get("ticket")??"";
 if(!ticket){problem("link");return true}
 const invite=(seat:string)=>{link.value=location.origin+"/?room="+code+"#ticket="+seat+"&crew=1"};
 if(auth.has("invite"))invite(auth.get("invite")!);
 $("net-fresh").onclick=async()=>{
  const fresh=$("net-fresh") as HTMLButtonElement;fresh.disabled=true;
  try{
   const response=await roomRequest("/api/rooms/"+code+"/invite",{method:"POST",headers:authorize(ticket)});
   if(!response.ok){$("net-info").textContent="Could not issue an invite.";return}
   auth.set("invite",(await response.json()).crew);rememberTicket(code,auth);
   invite(auth.get("invite")!);$("net-copy").textContent="Copy link";
  }catch{connectionError()}finally{fresh.disabled=false}
 };
 $("net-copy").onclick=async()=>{
  try{await navigator.clipboard.writeText(link.value);$("net-copy").textContent="Copied"}
  catch{link.hidden=false;link.select();$("net-copy").textContent="Select & copy"}
 };
 const sponsored=new Set<number>();
 if(globalThis.ROW_HOSTED&&window.rowActivity?.session){
  const session=window.rowActivity.session;
  ($("net-mode") as HTMLSelectElement).add(new Option("Demolition Day · Rival quays","demo"));
  session.ticket="";
  $("net-fresh").hidden=true;$("net-copy").textContent="Invite";$("net-copy").onclick=session.invite;
  const back=root.querySelector<HTMLAnchorElement>('a[href="/"]')!;
  back.href="#";back.onclick=e=>{e.preventDefault();session.leave()};
  session.signal.addEventListener("abort",()=>{
   removePlay?.();stopFilm();live=false;closeView();
   window.removeEventListener("blur",clear);document.removeEventListener("visibilitychange",clear);
   window.removeEventListener("gamepadconnected",help);window.removeEventListener("gamepaddisconnected",help);
   window.removeEventListener("pagehide",stopFilm);
   const fm=$("fm");if(fm&&root.contains(fm))$("gearSheet").querySelector(".sheet-card")?.append(fm);
  },{once:true});
 }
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

 let xl:XLRoom|undefined,xlView:ReturnType<typeof import("../works-xl/room-view").mountRoom>|undefined;
 let xlMount=0;
 let race:Grid|Rolling,follow=0,paint=false,live=false,watching=false,map=false,tap=0,held=0;
 let render:(seat:number,map:boolean,watching:boolean)=>void=()=>{};
 let project:Anchor|undefined;
 let disposeView:(()=>void)|undefined;
 function closeView(){
  xlMount++;xlView?.close();xlView=undefined;xl=undefined;
  demo?.close();demo=demolition=undefined;
  project=undefined;disposeView?.();disposeView=undefined;
  pad?.dispose();pad=undefined;clear();
 }
 const canvas=$("net-plan") as HTMLCanvasElement;
 let drawPlan:typeof import("../prix/screen").plan|undefined;
 let pad:ReturnType<typeof track.mountTouchControls>|undefined,line=0;
 function draw(){
  paint=false;if(!live||demo)return;
  if(xl){xlView?.draw();return}
  render(follow,map,watching);
  if(!pad?.touch)return;
  if(race instanceof track.Rolling){
   const m=race.match,c=m.crews[follow],p=track.position(c,m.frame/60);
   pad.status({place:c.ko?"OUT":"#"+(m.live.sort(track.rank).indexOf(c)+1),progress:"Wave "+(m.wave+1)+" · "+c.score+" pt",
    speed:c.trip?track.R.speeds[c.rig]*m.throttle[c.i]*3.6:0,turn:c.trip?track.bearing({...p,h:m.headings[c.i]},track.nodes[c.trip.b]):undefined});
  }else{
   const r=race.runners[follow],gate=race.fit.gates[r.gate];
   if(map)drawPlan?.(canvas.getContext("2d")!,race,follow,r.reveal>race.tick);
   pad.status({place:"P"+(race.standings().indexOf(r)+1),progress:r.finish?"Flag":"Gate "+(r.gate+1)+"/"+race.fit.gates.length,
    speed:r.speed*.0036,turn:gate?track.bearing(race.pose(r),gate.routes[Math.max(0,r.route)].end):undefined});
  }
 }
 async function mount(game:Grid|Rolling){
  if(game instanceof track.Rolling){
   await track.launchDriven(tier,"watch","","",false,radio,{
    match:game.match,ready:(fn,dispose,anchor)=>{
     if(!live||game!==race){dispose();return}
     project=anchor;
     disposeView=()=>{render=()=>{};dispose()};render=fn;draw();
    }
   });
  }else{
   // Let begin() send the initial input window before mounting WebGL.
   await Promise.resolve();
   if(!live||disposeView)return;
   const m=track.prixScene(game);
   const view=track.createView($("scene") as HTMLCanvasElement,tier,m);
   project=view.crewAnchor;
   render=i=>{m.tick=game.tick;view.draw(m,[game.runners[i].c.id],false,false)};
   disposeView=()=>{render=()=>{};view.dispose()};
   draw();
  }
 }
 function press(k:number){held|=k;tap|=k}
 function clear(){line=tap=held=0}
 const currentAction=()=>race instanceof track.Rolling?track.rollingAction(race.match,follow,track.R.driven.stockWindow):track.raceAction(race,follow,true);
 function act(code:string){tap|=bindings[code]}
 function toggleMap(){
  map=!map;
  if(race instanceof track.Grid){
   canvas.hidden=!map;
   if(map&&!drawPlan)void import("../prix/screen").then(module=>{drawPlan=module.plan});
  }
 }
 function next(){
  for(let n=0;n<8;n++){
   follow=(follow+1)%8;
   if(!(race instanceof track.Rolling)||!race.match.crews[follow].ko)break;
  }
 }
 let bindings=keys,heard=0;
 const calls=mountCalls({
  before:$("net-help"),reduceMotion,listener:()=>follow,
  anchor:i=>map?undefined:project?.(i),
  machine:i=>{
   // Only a live GP or Rolling round owns `race`; Seven Yards, Demo Day and the Activity quays leave it unset or stale.
   if(!live||xl||demo||!race)return;
   if(race instanceof track.Rolling){
    const m=race.match,c=m.crews[i],p=track.position(c,m.frame/60);
    return {rig:track.R.roles[c.rig],x:p.x,y:p.y};
   }
   const {def,pose}=race.runners[i].c;
   return {rig:def.name,x:pose.x/1000,y:pose.y/1000,z:pose.z/1000};
  },
  wake:()=>{if(radio&&!radio.unlocked)radio.wake()},
  tone:(...args)=>radio?.introTone(...args)
 });
 window.addEventListener("blur",clear);
 document.addEventListener("visibilitychange",clear);
 window.addEventListener("keydown",e=>{
  if(xl)return;
  if(!live||demo||e.ctrlKey||e.metaKey||e.altKey||(e.target as Element)?.closest?.("#roomRadio[open]"))return;
  if(track.isActionKey(e.code)||bindings[e.code]||["Escape","Tab","KeyV"].includes(e.code)){e.preventDefault();e.stopImmediatePropagation()}
  if(e.repeat)return;
  if(!watching&&track.isActionKey(e.code)){act(currentAction().code);return}
  if(race instanceof track.Rolling&&e.code==="Tab")toggleMap();
  if(e.code==="KeyV"&&(watching||race instanceof track.Rolling&&race.match.crews[follow].ko))next();
  if(bindings[e.code]&&!watching)press(bindings[e.code]);
 },true);
 window.addEventListener("keyup",e=>{held&=~bindings[e.code]});
 function mountPad(rolling:boolean){
  pad?.dispose();pad=undefined;map=false;canvas.hidden=true;
  $("net-next").hidden=!watching;$("net-next").onclick=next;
  if(watching)return;
  pad=track.mountTouchControls({blocked:()=>!live,action:currentAction,press:act,map:toggleMap,
   swipe:side=>{
    const k=side<0?4:8;
    if(rolling)tap|=k;else line=k;
   }
  });
 }
 const mode=$("net-mode") as HTMLSelectElement,start=$("net-start") as HTMLButtonElement;
 for(const f of ["demo","coop"] as const){
  if([...mode.options].some(o=>o.value===f))continue;
  const option=new Option(titles[f],f);option.hidden=true;mode.add(option);
 }
 let removePlay:(()=>void)|undefined;
 const plays=document.createElement("nav");plays.style.display="contents";$("net-host").after(plays);
 let shownRound=0;
 function showPlay(round:number,play:import("../highlights/tape").Play){
  if(shownRound===round)return;
  removePlay?.();shownRound=round;
  // Decide before the first await: the Activity's quay view stops right after the result.
  const activityQuays=globalThis.ROW_HOSTED&&window.rowActivity?.session?.quays.live?window.rowActivity.session.quays:undefined;
  removePlay=mountHighlight(plays,async signal=>{
   const tape=await resultTape(code!,ticket,round,signal);
   if(activityQuays)return activityQuays.highlight(tape,play,signal);
   if(tape.plan.version==="row-demo/1")return (await import("../night/demo")).demoHighlight(tape,play,tier,signal);
   return (await import("../highlights/online")).onlineHighlight(tape,play,tier,signal);
  },start);
 }
 const night=nightPanel(code,()=>ticket,choice=>{start.disabled=true;client.night(choice)},showPlay);
 function help(){
  if(mode.value==="xl"){
   $("net-help").textContent="Seven Yards · 2–8 drivers · "+(isTouchViewport()?"Hold Gas to drive · Tap Tag · Yard map":
    "W/S drive and brake · A/D steer · Space to tag · M for map · V to switch when watching");
   return;
  }
  let pad=false;try{pad=Array.from(navigator.getGamepads?.()??[]).some(Boolean)}catch{}
  if(globalThis.ROW_HOSTED&&mode.value==="demo"){
   $("net-help").textContent="Hold ↑ or W to tip the stacks · E / X cut the shed · R recovers loads. Crews swap quays each round.";
   return;
  }
  $("net-help").textContent=isTouchViewport()?"Auto drive · Hold left to brake · Swipe to steer · Tap A for the action":
   pad?"Gamepad A for the shown action · Drive with W/S and steer with A/D":
   "W drive · S brake · A/D "+(mode.value==="rolling"?"pick a post · Tab map":"choose a line")+" · Space for the action";
 }
 window.addEventListener("gamepadconnected",help);window.addEventListener("gamepaddisconnected",help);
 const client=connectRoom(code,ticket,()=>{
  if(globalThis.ROW_HOSTED&&window.rowActivity?.session?.quays.live)return window.rowActivity.session.quays.input();
  if(watching)return 0;
  if(xl)return xlView?.input()??0;
  if(demo)return demo.input();
  const key=(pad?.drive(held&race.heldMask)??0)|tap|line;
  if(line&&race instanceof track.Grid){
   const r=race.runners[follow];
   if(r.route<0&&race.fit.gates[r.gate]?.routes.length===2)line=0;
  }
  tap=0;return key;
 },{
  prepare,calls,
  promoted:(value,crew)=>{
   ticket=value;auth.set("ticket",value);
   if(globalThis.ROW_HOSTED&&window.rowActivity){$("net-handoff").hidden=false;return}
   if(crew){
    auth.set("invite",crew);invite(crew);
    $("net-handoff").hidden=false;
   }
   rememberTicket(code,auth);
  },
  radio:msg=>fm?.follow(msg),
  lobby(info){
   const {self,host,members,counters,machines,loading,format,rematch}=info;
   if(loading.length&&!rematch)flyover();
   if(info.night)$("net-join").prepend($("net-host"));
   else $("net-grid").after($("net-host"));
   if(rematch){
    if(host===self.id)start.after(plays);
    else $("net-host").after(plays);
   }
   mode.value=format;help();
   start.disabled=loading.length>0;
   start.textContent=loading.length?"Waiting for "+loading.length:rematch?"Run it back":"Start race";
   if(format==="xl"&&!loading.length&&members.filter(m=>m.seat>=0).length<2){
    start.disabled=true;start.textContent="Need 2 drivers";
   }
   $("net-connection").hidden=!counters;
   showStats(counters);
   $("net-invites").hidden=host!==self.id;
   $("net-agent").hidden=self.seat<0;
   $("net-join").hidden=false;$("net-host").hidden=host!==self.id;
   $("net-title").textContent=rematch?"Flag down · "+mode.selectedOptions[0].text:mode.selectedOptions[0].text;
   $("net-info").textContent=host===self.id?"Paste this in your Discord. Anyone can join until the seats fill.":self.seat<0?"Room's full. You're watching, and you're in for the next race if a seat opens.":"Waiting for the host to start.";
   if(globalThis.ROW_HOSTED&&window.rowActivity){
    $("net-invites").hidden=false;
    if(host!==self.id)$("net-handoff").hidden=true;
    if(host===self.id)$("net-info").textContent="You’re hosting. Pick a race and send it!";
   }
   const grid=$("net-grid");grid.replaceChildren();
   for(let i=0;i<8;i++){
    const peer=members.find(p=>p.seat===i),row=document.createElement("div");
    row.className=peer?"driver":"bot";
    const name=info.night?"Crew "+(i+1):(i<4?"Amber ":"Teal ")+(i%4+1);
    if(peer){
     const chip=document.createElement("b"),busy=loading.includes(peer.id);
     chip.textContent=busy?"Loading…":"Ready";chip.className=busy?"busy":"";
     row.append(chip);
    }
    if(format==="xl"&&!(globalThis.ROW_HOSTED&&peer&&window.rowActivity?.session?.names[peer.id])){
     row.append("Crew "+(i+1)+(peer?(peer.id===self.id?" · You":"")+(peer.id===host?" · Host":""):" · Bot"));
    }else
    if(globalThis.ROW_HOSTED&&peer&&window.rowActivity?.session?.names[peer.id]){
     const driver=document.createElement("bdi");driver.textContent=window.rowActivity.session.names[peer.id];
     row.append(driver,(peer.id===self.id?" · You":"")+(peer.id===host?" · Host":""));
    }else row.append(name+(peer?(peer.id===self.id?" · You":"")+(peer.id===host?" · Host":""):" · Bot"));
    if(globalThis.ROW_HOSTED&&format==="demo"&&!peer)row.replaceChildren("Yard bot "+(i+1));
    const machine=document.createElement("span");machine.textContent=machines[i];row.append(machine);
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
    if(peer&&!peer.agent&&peer.id!==host&&self.id===host){
     const kick=document.createElement("button");kick.textContent="Remove";
     kick.setAttribute("aria-label","Remove "+name);
     kick.onclick=()=>void agentAction("kick?id="+peer.id).catch(connectionError);row.append(kick);
    }
    if(peer?.id===self.id)row.classList.add("me");
    grid.append(row);
   }
   $("net-people").textContent=members.filter(p=>p.seat>=0).length+" / 8 drivers　·　"+members.filter(p=>p.seat<0).length+" watching　·　Bots fill open seats";
   night.update(info);
  },
  start(me,game){
   removePlay?.();removePlay=undefined;shownRound=0;stopFilm();night.hide();
   if("heat" in game){
    closeView();xl=game;live=true;watching=me.seat<0;
    const mountId=xlMount;
    fm?.join(()=>game.tick,me.seat===game.plan.seats[0]?client.radio:undefined);
    root.classList.remove("rolling");
    $("net-handoff").hidden=$("net-result").hidden=$("net-card").hidden=$("net-next").hidden=canvas.hidden=true;
    $("net-status").hidden=false;$("net-status").textContent="Seven Yards · Lining up…";
    void import("../works-xl/room-view").then(({mountRoom})=>{
     if(mountId!==xlMount||!live)return;
     xlView=mountRoom(game,me.seat,tier);$("net-status").hidden=true;draw();
    }).catch(()=>{if(mountId===xlMount)$("net-status").textContent="Seven Yards view unavailable"});
    return;
   }
   if(globalThis.ROW_HOSTED&&game instanceof quay.DemoGame&&game.pair&&window.rowActivity?.session?.quays.start(me,game)){
    $("net-card").hidden=$("net-status").hidden=$("net-result").hidden=true;
    return;
   }
   if(game instanceof quay.DemoGame){
    closeView();live=true;watching=me.seat<0;demolition=game;
    $("net-card").hidden=$("net-next").hidden=$("net-status").hidden=canvas.hidden=true;
    $("net-handoff").hidden=$("net-result").hidden=true;
    demo=quay.mountDemo(root,game,me.seat,tier==="low"||innerWidth<820);return;
   }
   const first=race!==game,rolling=game instanceof track.Rolling;
   $("net-handoff").hidden=$("net-result").hidden=true;map=false;
   race=game;live=true;watching=me.seat<0;follow=watching?race.plan.seats[0]:me.seat;
   heard=rolling?game.match.log.length:game.events.length;
   fm?.join(()=>race.tick,me.seat===game.plan.seats[0]?client.radio:undefined);
   bindings=rolling?track.rollingKeys:keys;clear();mountPad(rolling);
   root.classList.toggle("rolling",rolling);
   $("net-card").hidden=true;$("net-status").hidden=rolling||!!pad?.touch;
   $("net-status").textContent=label(me)+"　 /　 Get ready";
   if(first||!rolling&&!disposeView)mount(game).catch(e=>{$("net-status").hidden=false;$("net-status").textContent="View unavailable · "+String(e)});
  },
  frame(seat,idle){
   if(globalThis.ROW_HOSTED&&window.rowActivity?.session?.quays.live)return;
   if(demo){demo.frame();return}
   if(!paint){paint=true;requestAnimationFrame(draw)}
   if(xl){xlView?.late(idle);return}
   if(race instanceof track.Rolling){
    fm?.mode(race.match.crews[follow].rig<2);
    const log=race.match.log;
    for(;heard<log.length;heard++)if(log[heard]?.action==="knockout")radio.safety();
    return;
   }
   const r=race.runners[follow],pos=race.standings().indexOf(r)+1;
   fm?.mode(r.c.def.type==="walker"||r.c.def.type==="chair");
   for(;heard<race.events.length;heard++){
    const event=race.events[heard];
    if(event?.i===follow&&(event.kind==="scatter"||event.kind==="reroute"))pad?.toast(event.text,true);
    if(event?.kind==="warning")radio.signal({kind:"alarm",source:"Game rule",label:event.text});
   }
   $("net-status").textContent=(seat<0?"Watching ":"")+"Crew "+(follow+1)+"　 /　 P"+pos+"　 /　 "+Math.ceil((race.plan.limit-race.tick)/60)+" s\n"+
    (r.finish?"Finished":race.fit.gates[r.gate].name)+"　 ·　 "+Math.round(r.speed*.0036)+" km/h\n"+
    (idle?"Late packet":r.item>=0?"Order · "+track.orders[r.item]:"Gate "+r.verified+" / 11");
  },
  end({reason,split,assisted,awayTicks,counters,round,play}){
   if(reason==="finish"&&!split&&round&&play)showPlay(round,play);
   const finishedXL=xl;
   const quayResult=demolition&&quay.demoResult(demolition);
   stopFilm();showStats(counters);
   live=false;$("net-card").hidden=false;$("net-join").hidden=true;$("net-next").hidden=$("net-status").hidden=canvas.hidden=true;
   closeView();
   if(globalThis.ROW_HOSTED&&reason!=="finish"&&window.rowActivity?.session?.quays.live)window.rowActivity.session.quays.stop();
   if(reason==="assets"){problem("assets");return}
   if(reason==="room_expired"){problem("ended");return}
   if(reason==="offline_fallback"){resting();return}
   if(reason==="Seat removed"){problem("removed");return}
   if(reason==="disconnected"){
    void agentAction("status?v="+roomVersion).then(r=>problem(r.status===409?"full":
     r.status===401||r.status===403?"link":"network")).catch(connectionError);
    return;
   }
   $("net-title").textContent=split?"Split at tick "+split.tick:reason==="finish"?"Flag down":"Race stopped";
   $("net-info").textContent=split?split.groups.map(g=>[...(g.referee?["Room"]:[]),...g.clients.map(m=>label(m)+" ("+m.engine+")")].join(", ")).join(" vs "):
    reason==="finish"&&finishedXL?finishedXL.heat.order().map((c,i)=>(c.finish?"P"+(i+1):"DNF")+" Crew "+(c.i+1)).join("  ·  "):
    reason==="finish"&&quayResult?quayResult:reason==="finish"&&race instanceof track.Rolling?
     (race.match.winner<0?"Draw":"Crew "+(race.match.winner+1)+" wins")+" · "+
     race.match.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||track.rank(a,b))
      .map(c=>"Crew "+(c.i+1)+" "+(c.ko?c.ko+" out":c.score+" pts")).join(" · "):
    reason==="finish"&&race instanceof track.Grid?race.standings().map((r,i)=>"P"+(i+1)+" Crew "+(r.i+1)+(race instanceof track.Grid&&race.props?.clean(r)?" · ✓ Clean line":"")).join("  ·  "):reason;
   if(globalThis.ROW_HOSTED&&window.rowActivity?.session?.quays.live){
    const summary=window.rowActivity.session.quays.stop();
    if(reason==="finish"&&!split)$("net-info").textContent=summary;
   }
   if(assisted){
    $("net-title").textContent+=" · Assisted";
    $("net-info").textContent+=" — Unranked. Time away · "+Object.entries(awayTicks!).map(([s,t])=>
     "Crew "+(+s+1)+" "+(t/60).toFixed(2)+" s").join(" · ");
   }
   $("net-result").textContent=$("net-info").textContent;
   $("net-result").hidden=reason!=="finish";
   const save=$("net-save") as HTMLAnchorElement;save.href="#";save.hidden=false;
   save.textContent="Save race "+round;
   save.onclick=async e=>{
    e.preventDefault();
    const response=await roomRequest("/room/"+code+"/tape?race="+round,{headers:authorize(ticket)});
    if(!response.ok){save.textContent="Tape unavailable";return}
    const a=document.createElement("a");a.href=URL.createObjectURL(await response.blob());
    a.download="Right-of-Way-"+round+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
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
  $("net-connection").append(table);
 }
 const bots=query.get("bots")==="steady"?"steady":"fast";
 mode.onchange=()=>{start.disabled=true;client.format(mode.value)};
 start.onclick=()=>{
  start.disabled=true;
  if(globalThis.ROW_HOSTED&&mode.value==="demo"){client.start("demo","steady",false);return}
  client.start(mode.value as Parameters<typeof client.start>[0],bots,toysOn);
 };
 // Require a fresh A press when the result card opens.
 let heldA=true;
 function confirm(){
  if(globalThis.ROW_HOSTED&&!root.isConnected)return;
  const down=Array.from(navigator.getGamepads?.()??[]).some(p=>p?.buttons[0]?.pressed);
  if(down&&!heldA&&!live&&start.offsetParent&&!start.disabled&&!root.querySelector("#net-extras details[open]"))start.click();
  heldA=down;
  requestAnimationFrame(confirm);
 }
 if(globalThis.ROW_HOSTED&&window.rowActivity){
  try{if(Array.from(navigator.getGamepads?.()??[]).some(Boolean))confirm();
   else window.addEventListener("gamepadconnected",confirm,{once:true,signal:window.rowActivity.session?.signal})}catch{}
 }else if(Array.from(navigator.getGamepads?.()??[]).some(Boolean))confirm();
 else window.addEventListener("gamepadconnected",confirm,{once:true});
 window.addEventListener("pagehide",()=>{live=false;closeView()});
 if(query.has("test"))Object.assign(window,{netStats:client.stats});
 return true;
}
