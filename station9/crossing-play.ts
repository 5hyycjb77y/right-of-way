import type * as T from "three";
import type {installCreek} from "./creek-play";
import {northJob,titles} from "./crossing";
import type {Weather} from "./job-weather";
import {crossingView} from "./crossing-view";
import {keepRepair} from "./crossing-save";
const clock=(s:number)=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
export function crossingPlay(scene:T.Scene,deck:T.Group,root:HTMLElement,stream:ReturnType<typeof installCreek>,now:number,operator:string,backToTrip:()=>void,forecast:()=>Weather){
 let seen=now,dead=false,kept:boolean|undefined;
 const w=northJob(stream.c,stream.s,true);
 const ui=document.createElement("div");ui.id="northRoad";
 ui.innerHTML=`<style>
 #free.northWork > :not(#northRoad){display:none!important}
 #free #northRoad{position:fixed;inset:0;z-index:50;pointer-events:none;color:#f5f5e9;text-align:left;font:15px/1.35 system-ui;--mint:#89eaca;--gold:#ffcf72}
 #northRoad *{box-sizing:border-box}
 #northRoad .board{pointer-events:auto;position:absolute;border-radius:14px;background:#0a212af2;border:1px solid #aecfc140;box-shadow:0 8px 26px #07171f40;padding:15px 17px}
 #northRoad .brief{left:16px;top:16px;width:min(335px,37vw)}
 #northRoad .gauges{top:16px;right:16px;width:235px}
 #northRoad .tiny{font-weight:720;font-size:11px;letter-spacing:1.35px;color:var(--mint);text-transform:uppercase}
 #northRoad .title{font:600 24px/1.09 system-ui;letter-spacing:-.5px;margin:7px 0 8px}
 #northRoad .sub{color:#c0d4d5;font-size:13px}
 #northRoad .steps{display:flex;gap:4px;margin:12px 0}
 #northRoad .steps i{flex:1;height:5px;background:#39505a;border-radius:4px}
 #northRoad .read{display:flex;gap:8px;justify-content:space-between;align-items:center;margin:5px 0;font-size:13px;font-variant-numeric:tabular-nums}
 #northRoad .read b{color:var(--gold)}
 #northRoad .timer{font-size:25px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.3px}
 #northRoad .line{height:6px;background:#37535a;border-radius:6px;overflow:hidden;margin:6px 0}
 #northRoad .line i{display:block;height:100%;background:var(--mint)}
 #northRoad .control{bottom:14px;left:50%;transform:translateX(-50%);width:min(680px,96vw);padding:12px 15px}
 #northRoad .row{display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap}
 #free #northRoad button{position:static;transform:none;display:inline-flex;align-items:center;justify-content:center;flex:none;margin:0;border-radius:8px;border:1px solid #587379;background:#244149;color:#fff;font:650 14px/1.15 system-ui;min-width:43px;min-height:43px;padding:9px 11px;cursor:pointer;touch-action:manipulation}
 #free #northRoad button[hidden],#northRoad [hidden]{display:none!important}
 #free #northRoad button:focus-visible{outline:3px solid white;outline-offset:2px}
 #free #northRoad button:disabled{opacity:.66;cursor:default}
 #free #northRoad button.primary{background:var(--gold);color:#182b30;border-color:transparent;min-width:138px}
 #free #northRoad button.good{background:var(--mint);color:#14272a}
 #northRoad .prompt{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 7px}
 #northRoad .prompt strong{font-size:17px}
 #northRoad .distance{color:var(--gold);font-weight:700;white-space:nowrap}
 #northRoad .help{color:#c8dfe3;text-align:center;font-size:13px;margin-top:7px}
 #northRoad .aux{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}
 #northRoad .alert{color:#ffb287;font-weight:700}
 @media(max-width:760px),(max-height:600px){
 #northRoad .board{padding:9px 10px;border-radius:9px}
 #northRoad .brief{left:6px;top:6px;width:49%}
 #northRoad .gauges{right:6px;top:6px;width:min(46%,215px)}
 #northRoad .title{font-size:17px;margin:4px 0}
 #northRoad .tiny{font-size:9px;letter-spacing:.6px}
 #northRoad .steps{margin:7px 0}
 #northRoad .sub,#northRoad .read,#northRoad .help{font-size:11px}
 #northRoad .timer{font-size:18px}
 #northRoad .control{bottom:5px;padding:9px}
 #free #northRoad button{min-height:38px;min-width:36px;font-size:12px;padding:7px 9px}
 #free #northRoad button.primary{min-width:106px}
 #northRoad .prompt strong{font-size:14px}
 #northRoad .aux{margin-top:5px;gap:4px}
 #northRoad .row{gap:4px}
 }
 @media(max-height:520px){#northRoad .brief{width:30%}#northRoad .gauges{width:28%}#northRoad .control{width:85%;padding:5px 8px}#northRoad .help,#northRoad .sub,#northRoad .steps{display:none}#northRoad .read{margin:1px 0}#northRoad .prompt{margin-bottom:3px}}
 </style>
 <div class="board brief"><div class="tiny" id="chapter"></div><div class="title" id="phase"></div>
 <div class="steps">${titles.map(()=>"<i></i>").join("")}</div>
 <div class="sub" id="operator"></div><div class="read">Pipe &amp; power <b id="supply"></b></div>
 <div class="read">Fish <b id="fish"></b></div>
 <div class="aux"><button id="angle">Side view</button><button id="rest">Pause</button></div></div>
 <div class="board gauges"><div class="tiny" id="forecast"></div><div class="timer" id="time"></div>
 <div class="read">Water rise <b id="depth"></b></div>
 <div class="line"><i id="water"></i></div><div class="sub" id="margin"></div>
 <div class="read">Pump <b id="rate"></b></div><div class="read">Side channel <b id="spillway"></b></div><div class="sub" id="meter"></div>
 <div class="aux"><button id="pump"></button><button id="count">Check reach</button></div></div>
 <div class="board control"><div class="prompt"><strong id="order" role="status"></strong><span class="distance" id="error"></span></div>
 <div class="row">
 <button data-dir="-1,0" aria-label="Move west">←</button><button data-dir="0,1" aria-label="Move north">↑</button>
 <button data-dir="0,-1" aria-label="Move south">↓</button><button data-dir="1,0" aria-label="Move east">→</button>
 <button id="align">Align</button><button id="use" class="primary">Start shift</button><button id="again">Retry</button>
 <button id="backTrip" hidden>Back to the trip</button>
 </div><div class="help" id="hint" aria-live="polite"></div></div>`;
 const el=(id:string)=>ui.querySelector<HTMLElement>("#"+id)!,button=(id:string)=>el(id) as HTMLButtonElement;
 const text=(id:string,v:string)=>{if(el(id).textContent!==v)el(id).textContent=v};
 const moves=Array.from(ui.querySelectorAll<HTMLButtonElement>("[data-dir]"));
 const pips=Array.from(ui.querySelectorAll<HTMLElement>(".steps i"));
 let side=false;
 function show(){
  const task=w.task(),end=w.done()||w.failed,ready=w.distance()<=.48,play=w.started&&!end&&!w.paused;
  const {raining:now,nextSeconds}=forecast(),soon=nextSeconds<=25,crest=w.dam.crest;
  const bad=w.isolated()&&w.stage>=crest*.62;
  text("chapter","North Road  /  "+task.stage+" of 7");
  text("phase",w.failed?"Dam overtopped":w.done()?"North Road open":w.paused?"Shift paused":titles[task.stage-1]);
  pips.forEach((p,i)=>p.style.background=i+1<task.stage||w.done()?"#89eaca":i+1===task.stage?"#ffcf72":"#39505a");
  text("operator",operator+"  ·  "+(task.rig==="Pump"?"Pumper":task.rig)+" controls");
  text("supply","Live · "+w.live);
  text("fish",w.done()?"4 home":w.has("collect")?"4 in bucket":w.count()+" / 4 in refuge");
  text("forecast",now?"Storm · clears in":"Next rain in");
  text("time",clock(nextSeconds));
  el("time").style.color=(now||soon)&&!w.done()?"#ffa073":"#fbf6e4";
  text("depth",w.stage.toFixed(2)+" m");el("water").style.width=Math.min(100,100*w.stage/crest)+"%";
  el("water").style.background=bad||w.failed?"#ff8359":"#89eaca";
  text("margin",w.failed?"Breach · flow released":w.isolated()?(bad?"Warning · ":"")+(crest-w.stage).toFixed(2)+" m to crest":w.done()?"Both dams removed":"Crest at 0.82 m");
  text("rate",Math.round(w.dam.rate*1000)+" L/s");
  text("spillway",Math.round((w.dam.gravity??0)*1000)+" L/s");
  text("meter",(w.dam.pumped/1e9).toFixed(1)+" m³ moved · "+(w.failed?"dam lost":Math.round(w.gate*100)+"% open"));
  button("pump").hidden=!w.has("prime")||w.has("open")||end;button("pump").disabled=!play;
  text("pump",w.boost?"High · use normal":"Pump · boost");
  button("count").hidden=task.stage!==2||!play;
  text("rest",w.paused?"Resume":"Pause");button("rest").hidden=!w.started||end;
  text("angle",side?"Plan view":"Side view");
  text("order",w.done()?(kept?"Four fish home. Both services live.":"Road open. This repair won’t be kept."):w.failed?"The creek overtopped the dam.":!w.started?"Rebuild between storms.":w.paused?"Take a breather.":task.name);
  text("error",!play?"":w.busy?Math.round(w.progress*100)+"%":ready?"On target":w.distance().toFixed(1)+" m");
  for(const b of moves)b.hidden=!play;
  button("align").hidden=!play;button("align").disabled=!!w.busy;
  text("align",w.auto?"Aligning…":"Align");
  button("use").disabled=!!w.busy||w.paused||w.auto;button("use").hidden=w.failed||w.paused;
  button("use").classList.toggle("good",ready||w.done());
  text("use",w.done()?"Explore the road":!w.started?"Start shift":w.busy?"Working…":task.rig==="Pump"?"Set valve":task.rig==="Excavator"?"Work bucket":task.id.startsWith("scoop")?"Scoop fish":task.id.startsWith("carry")?"Empty bucket":"Operate crane");
  button("again").hidden=!end&&!w.paused;
  button("backTrip").hidden=!end&&!w.paused;
  text("hint",w.failed?"Retry and reopen the channel before the water reaches the crest.":w.done()?"The new arch carries North Road. Walk or roll across it.":w.paused?"The work clock and water are paused.":w.notice||(!w.started?"Use the crane, rescue four fish, bypass the water and rebuild.":bad?(w.boost?"Both pumps running. Finish rewatering before the dam breaks.":"Water rising. Boost the pump or finish rewatering."):"Arrows steer the white ring. A aligns. Space operates. P pauses."));
  if(play&&task.id==="north"){
   const wait=now||nextSeconds<70||w.stage>=.75;
   text("hint",wait?"Wait for falling water below 0.75 m and 70 s of dry weather.":w.boost?"Close now. Keep the bypass running until the arch is open.":"Boost the pump before closing.");
  }
  el("hint").classList.toggle("alert",!!w.notice||bad);
 }
 let free=false;
 function dispose(){
  if(dead)return;dead=true;keys.clear();
  window.removeEventListener("keydown",key,true);window.removeEventListener("keyup",key,true);
  window.removeEventListener("blur",blur);document.removeEventListener("visibilitychange",visibility);
  ui.remove();root.classList.remove("northWork");view.dispose();
 }
 function step(t:number){
  if(dead)return;
  while(seen<t){w.tick();seen++}
  if(kept===undefined&&w.done())kept=keepRepair();
 }
 function afterWater(t:number){
  if(dead||t%3)return;
  view.draw(t/60);
  if(!free&&t%6===0)show();
 }
 if(!stream.take({shared:true,get paused(){return w.paused},get closed(){return w.closed},get raining(){return forecast().raining},tick:step,afterWater,dispose}))throw Error("Clear North Road before starting work");
 const view=crossingView(scene,deck,w);
 root.classList.add("northWork");root.append(ui);
 const keys=new Set<string>();
 const steer=()=>w.aim(+keys.has("ArrowRight")- +keys.has("ArrowLeft"),+keys.has("ArrowUp")- +keys.has("ArrowDown"));
 const blur=()=>{keys.clear();steer();if(!w.paused&&w.started&&!w.done()&&!w.failed){w.pause();show()}};
 const visibility=()=>{if(document.hidden)blur()};
 function act(){
  if(w.done()){
   free=true;view.clearSite();ui.hidden=true;root.classList.remove("northWork");return;
  }
  w.act();show();
 }
 function key(e:KeyboardEvent){
  if(free||e.metaKey||e.ctrlKey||e.altKey||e.code==="Tab")return;
  const down=e.type==="keydown";
  if(e.target instanceof HTMLButtonElement&&ui.contains(e.target)&&
   (e.code==="Enter"||e.code==="Space"&&e.target.classList.contains("missionDetails"))){
   e.stopImmediatePropagation();return;
  }
  e.stopImmediatePropagation();e.preventDefault();
  if(e.code.startsWith("Arrow")){if(down)keys.add(e.code);else keys.delete(e.code);steer();return}
  if(!down||e.repeat)return;
  if(e.code==="Space"||e.code==="Enter")act();
  if(e.code==="KeyA")w.align();
  if(e.code==="KeyP"||e.code==="Escape")w.pause();
  if(e.code==="KeyB")w.pump();
  if(e.code==="KeyV")button("angle").click();
  show();
 }
 window.addEventListener("keydown",key,true);window.addEventListener("keyup",key,true);
 window.addEventListener("blur",blur);document.addEventListener("visibilitychange",visibility);
 for(const b of moves){
  const [x,n]=b.dataset.dir!.split(",").map(Number);
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);w.aim(x,n)};
  b.onlostpointercapture=()=>w.aim(0,0);
 }
 for(const event of ["pointerdown","pointerup","click"])ui.addEventListener(event,e=>e.stopPropagation());
 button("again").onclick=()=>location.reload();
 button("backTrip").onclick=backToTrip;
 button("use").onclick=act;
 button("align").onclick=()=>{w.align();show()};
 button("rest").onclick=()=>{w.pause();show()};
 button("count").onclick=()=>{w.inspect();show()};
 button("pump").onclick=()=>{w.pump();show()};
 button("angle").onclick=()=>{view.angle();side=!side;show()};
 show();
 return {dispose};
}
