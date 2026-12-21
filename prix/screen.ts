import {Grid} from "../net/race";
import {roomPlan} from "../net/protocol";
import {mountHighlight} from "../highlights/player";
import {prixHighlight} from "../highlights/prix";
import {gpPressure} from "./score-timeline";
import type {BotPace} from "../bot-pace";
import {isToyboxRule,type ToyboxRule} from "../toybox/rules";
import {rules} from "../items/rules";
import {itemHud} from "../items/visual";
import {itemSound} from "../items/calls";
import {bindings,accessHTML} from "../items/access";
import {alternatives,best,type Change} from "./decision";
import {caption} from "./score";
import {paddock,panel as panelRead,tools,routeNames,toggle,duration,verdict} from "./pit";
import {Race,Key,points,elapsed,leg,soloEnd,type Config} from "./race";
import {survey,point,rigs} from "./course";
import {orders,keys} from "./orders";
import {createView} from "../view";
import {digest} from "../spine/history";
import {prixScene} from "./scene";
import {cup,cupLabel,cupStorage} from "./cup";
import type {YardRadio} from "../sound";
import type {QualityPreset} from "../render/quality";
import {mountTouchControls,touchHelp} from "../web/touch";
import {bearing,isActionKey,raceAction,raceKeys,RaceAssist} from "../web/actions";
export {cupLabel};

const shortRig:Record<string,string>={telehandler:"TELE",forklift:"FORK",spreader:"SPREAD",bulldozer:"DOZER",excavator:"DIG",flatbed:"FLATBED",wheelchair:"CHAIR",reachstacker:"REACH",firetruck:"PUMPER",ambulance:"MEDIC"};
const storage=cupStorage;
const names=["Ash","Kit","Sol","June","Lou","Rae","Mac","Drew"];
const clock=(ticks:number)=>Math.floor(ticks/3600)+":"+((ticks%3600)/60).toFixed(2).padStart(5,"0");
const $=(id:string)=>document.getElementById(id)!;
const palette=["#ffb252","#81f2db","#fbd0d8","#eff46e","#8cbeff","#dde8ef","#cc9fff","#79dff7"];
const bellTitles=["Batch → Forge","Crossdock 8","Ring → Dig"];
const keymap:Record<string,number>={...raceKeys,ArrowUp:Key.Gas,ArrowDown:Key.Brake};
const paper="#0b1722",mint="#77f1d3",gold="#ffb247",white="#fff9eb";
function findLast<T>(arr:readonly T[],pred:(x:T)=>boolean,maxBack=arr.length):T|undefined{
 const lo=Math.max(0,arr.length-maxBack);
 for(let j=arr.length-1;j>=lo;j--){const x=arr[j]!;if(pred(x))return x}
 return undefined;
}
const planCache=new WeakMap<HTMLCanvasElement,{key:string;bg:HTMLCanvasElement}>();
export function plan(ctx:CanvasRenderingContext2D,race:Race,follow:number,all:boolean){
 const {gates}=race.fit;
 const {width:w,height:h}=ctx.canvas;
 const activeGate=race.runners[follow].gate;
 const key=`${race.fit.id}:${w}x${h}:${activeGate}`;
 let cached=planCache.get(ctx.canvas);
 if(!cached||cached.key!==key){
  const bg=cached?.bg??document.createElement("canvas");
  bg.width=w;bg.height=h;
  const g=bg.getContext("2d")!;
  g.clearRect(0,0,w,h);g.save();g.translate(w*.458,h*.5);g.scale(w/446,-h/365);
  g.lineJoin="round";g.lineCap="round";
  g.strokeStyle="#243b4c";g.lineWidth=.65;g.beginPath();
  for(let i=-200;i<=200;i+=25){g.moveTo(i,-180);g.lineTo(i,180);g.moveTo(-210,i);g.lineTo(210,i)}g.stroke();
  g.fillStyle="#193e52";g.fillRect(-16,-94,20,163);
  for(const [i,gate] of gates.entries())for(const [j,path] of gate.routes.entries()){
   g.strokeStyle=i===activeGate?white:i&&j?"#faac48":"#60cbb9";g.lineWidth=j?2.6:4;
   g.beginPath();for(let n=0;n<=60;n++){const p=point(path,path.length*n/60);g.lineTo(p.x/1000,p.y/1000)}g.stroke();
   g.fillStyle=white;g.fillRect(path.end.x/1000-3,path.end.y/1000-3,6,6);
  }
  g.scale(1,-1);g.font="bold 14px Menlo,monospace";g.fillStyle="#bbe4ea";
  for(const [label,x,y] of [["DOCK 8",-196,-26],["FORGE",139,-29],["BATCH",146,135],["DIG",161,-126],["BRIDGE",-34,-20],["PERMANENT",-48,90]] as const)g.fillText(label,x,y);
  g.restore();
  cached={key,bg};planCache.set(ctx.canvas,cached);
 }
 ctx.clearRect(0,0,w,h);
 ctx.drawImage(cached.bg,0,0);
 ctx.save();ctx.translate(w*.458,h*.5);ctx.scale(w/446,h/365);
 for(const r of race.runners){
  if(!all&&r.i!==follow)continue;
  const p=race.pose(r);ctx.fillStyle=palette[r.i];ctx.strokeStyle=paper;ctx.lineWidth=2.5;
  ctx.beginPath();ctx.arc(p.x/1000,-p.y/1000,r.i===follow?9:6,0,7);ctx.fill();ctx.stroke();
 }
 ctx.restore();
}
export interface PrixLaunchOptions{
 readonly skipBriefing?:boolean;
 readonly enterGrid?:(warm:()=>Promise<void>)=>Promise<void>;
 readonly items?:boolean;
 readonly bell?:boolean;
 readonly cup?:boolean;
 readonly chief?:boolean;
 readonly bots?:BotPace;
 readonly toys?:ToyboxRule;
 readonly onGarage?:()=>void;
 readonly onNext?:(next:{bell?:boolean;cup?:boolean;chief?:boolean;items?:boolean;pick?:string;bots?:BotPace;toys?:ToyboxRule})=>void;
}
// The immutable course survey keys the referee's own paddock cache. Prepare
// both while the plan is stationary, then consume once on the matching grid.
let prepared:ReturnType<typeof survey>|undefined;
export function preparePrixSurvey(bell:boolean){
 const fit=survey(bell);
 paddock(fit);
 prepared=fit;
}
export async function launchPrix(tier:QualityPreset|"auto",watch:boolean,pick:string,test:boolean,radio:YardRadio,options?:PrixLaunchOptions,loadStandard?:()=>{fit:ReturnType<typeof survey>,shop:ReturnType<typeof paddock>}){
 const controls=bindings(),params=new URLSearchParams(location.search);
 const botsPreference:BotPace=options?.bots??(params.get("bots")==="steady"?"steady":"fast");
 const toysParam=params.get("toys");
 const toysPreference:ToyboxRule|undefined=options?.toys??(isToyboxRule(toysParam)?toysParam:undefined);
 const saved=cup(),round=watch||saved.round===3?1:saved.round+1;
 const cupMode=!test&&!watch&&(options?.cup??params.get("cup")==="1");
 const bellMode=test?round===2:(cupMode?round===2:(options?.bell??params.get("bell")==="1"));
 // Reuse the checked Works tables for a cold web intro. Keep First Bell,
 // tests and replay on their separate live survey paths.
 const ready=options?.enterGrid&&!test&&prepared?.bell===bellMode?prepared:undefined;
 const baked=!ready&&options?.enterGrid&&!test&&!bellMode?loadStandard?.():undefined;
 let fit=ready??baked?.fit??survey(bellMode);
 prepared=undefined;
 const grid=watch?0:saved.grid??0;
 const demo=test&&new URLSearchParams(location.search).has("pitclip");
 if(demo){watch=false;pick="telehandler"}
 const chiefMode=!test&&!watch&&(options?.chief??params.get("chief")==="1");
 const itemsMode=test?false:(cupMode?false:(options?.items??params.get("items")!=="0"));
 const manual=!test;
 const initial={...(manual?{wheel:true,stagger:true}:{}),...(!test&&!watch?{soloEnd}:{}),seed:watch?5323:5307+round,human:!watch,pick,round,grid:manual&&!cupMode?0:grid,bell:fit.bell,chief:chiefMode,bots:test?options?.bots:botsPreference,...(toysPreference&&!test?{toys:toysPreference,props:toysPreference==="toybox-1"?"props-1" as const:undefined}:{})};
 const itemTest=test&&params.has("items");
 if(itemTest){initial.seed=Number(params.get("seed"))||640;fit=survey(params.get("bell")==="1");initial.bell=fit.bell}
 const duo=manual&&!watch&&!cupMode&&params.get("mode")==="split"?
  new Grid(roomPlan(false,{seed:405,seats:[0,1],limit:36000},"fast"),fit,baked?.shop):undefined;
 let p2=0;
 const arrows:Record<string,number>={ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8};
 let race:Race=duo??new Race(itemTest?{...initial,items:true}:test?initial:{...initial,items:itemsMode,cup:cupMode},fit,"","last-gate",[],baked?.shop);
 let m:ReturnType<typeof prixScene>;
 let view:ReturnType<typeof createView>;
 function scene(current=race){
  view?.dispose();
  m=prixScene(current,m?.model);
  view=createView($("scene") as HTMLCanvasElement,tier,m);
 }
 scene();
 $("lobby").hidden=true;$("hud").hidden=true;
 const root=document.createElement("section");root.id="gp";document.body.append(root);
 if(race.toybox)root.dataset.toys=Object.keys(race.toybox.uses).join(" ");
 const style=document.createElement("style");style.textContent=`
 #gp{position:fixed;inset:0;z-index:13;pointer-events:none;color:#fffaee;font-family:Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
 #gp canvas{display:block;width:100%}#gp button,#gp input,#gp label{pointer-events:auto}
 #gp .sheet{position:absolute;inset:0;overflow:auto;display:grid;place-items:center;background:linear-gradient(105deg,#07121df7,#08151c99);padding:4vh 4vw;pointer-events:auto}
 #gp .board{width:min(980px,94vw);padding:28px 34px;background:#0b1924f7;border:1px solid #405563;box-shadow:0 24px 80px #0007;border-top:6px solid #ffae47}
 #gp h2{font:italic 1000 clamp(34px,5vw,68px)/1 Helvetica;letter-spacing:-.055em;text-transform:uppercase;margin:10px 0 16px}
 #gp .cols{display:grid;grid-template-columns:1.1fr 1fr;gap:30px;align-items:center}
 #gp p{font-size:14px;line-height:1.45;margin:12px 0 17px;max-width:700px;color:#d4e1e7}
 #gp .k{font:750 12px/1.5 Menlo,monospace;letter-spacing:.09em;text-transform:uppercase;color:#77f1d3}
 #gp table{border-collapse:collapse;width:100%;font-size:14px}#gp td,#gp th{padding:8px 5px;text-align:right;border-bottom:1px solid #ffffff24}#gp td:first-child,#gp th:first-child{text-align:left}
 #gp th{font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#a5c4d3}
 #gp .actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:16px}#gp button{font-size:13px;padding:12px 16px}
 #gp .go{background:#ffb247;color:#08141e;font-weight:850}#gp .strip{position:absolute;right:22px;top:22px;display:flex;gap:6px}
 #gp .strip button{padding:9px 13px;font-weight:700;background:#0a1726ee}
 #gp.thumb .strip{display:none}
 #gp.thumb .sheet:has(.touchHelp){padding:12px}
 #gp.thumb .board:has(.touchHelp){width:min(510px,calc(100vw - 24px));padding:18px}
 #gp.thumb .board:has(.touchHelp) h2{font-size:36px}
 #gp.thumb .board:has(.touchHelp) button{min-height:44px}
 @media(max-width:740px){#gp .cols{grid-template-columns:1fr}#gp .mapbox{display:none}#gp .board{padding:18px}}
 `;document.head.append(style);
 root.innerHTML='<canvas width="1280" height="800" style="height:100%" id="dash"></canvas><div class="strip"><button id="audio">Sound</button><button id="hold">Ⅱ Esc</button></div><div class="sheet" id="stage"></div>';
 const ctx=($("dash") as HTMLCanvasElement).getContext("2d")!;
 const stage=$("stage");stage.hidden=true;
 let active=test,follow=watch?3:0,recorded=false,mark=0,pressed=0,tap=0,review:any=null,prev=0,debt=0,seen=0,autocut=watch;
 const inputs:number[]=[],trace:string[]=[];
 let busy=false,clip:Blob|undefined,decision:Change|undefined,finishTask:Promise<void>|undefined;
 const score=radio.score,lighting=new URLSearchParams(location.search).get("lighting");
 const mobilePlan=document.createElement("canvas");
 mobilePlan.width=446;mobilePlan.height=365;mobilePlan.hidden=true;
 mobilePlan.style.cssText="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:min(88vw,78vh,480px);background:#091925ee;border:1px solid #8cf7e0;border-radius:12px";
 root.append(mobilePlan);
 let assist=new RaceAssist(),gate=-1;
 const currentAction=():ReturnType<typeof raceAction>=>raceAction(race,follow,false,!!(pressed&Key.Brake)||!!pad?.brake);
 function act(code:string){
  if(code==="KeyF"){assist.drill=race.runners[follow].gate;pad?.toast("Miss drill armed");return}
  tap|=code==="KeyQ"?rules.keys.laser:keymap[code];
 }
 const pad=test||watch||duo?undefined:mountTouchControls({
  blocked:()=>!active||!!review||race.done,action:currentAction,press:act,
  swipe:race.wheel?undefined:side=>{assist.swipe(side);pad?.toast(side<0?"Next fork · Inside":"Next fork · Bypass")},
  map:()=>{mobilePlan.hidden=!mobilePlan.hidden},pause,
  soundOn:()=>radio.enabled,sound:()=>{radio.setEnabled(!radio.enabled);return radio.enabled}
 });
 const compact=!!pad?.touch;
 if(compact)root.classList.add("thumb");
 function driverInput(){
  if(race.wheel)return (pad?.drive(pressed)??pressed)|tap;
  return assist.sample(race,follow,pad?.drive(pressed)??pressed,tap,compact);
 }
 const downloadBlob=(blob:Blob,name:string)=>{
  const a=document.createElement("a"),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
 };
 function share(){
  if(clip)downloadBlob(clip,"Finish.webm");
  downloadBlob(new Blob([save()],{type:"application/json"}),"Finish.json");
 }
 let clipSound=false;
 async function showFinish(){
  active=false;busy=true;radio.quiet();score?.stop();
  pressed=tap=0;
  const all:Change[]=[];
  const choices=race.events.filter(e=>e.use).length;
  for(const change of alternatives(race,inputs)){
   all.push(change);
   if(all.length%3===1){
    tile(354,290,572,150);text(390,341,"FINISH   /   CHECKING CHOICES",17,mint);
    text(390,399,all.length+" of "+choices+" rerun",35,white,"left",true);
    await new Promise(r=>setTimeout(r,0));
   }
  }
  decision=best(all);
  if(decision){
   let host:Race|undefined;
   const render=(sim:Race,i:number)=>{
    if(host!==sim){host=sim;scene(sim)}
    m.tick=sim.tick;sim.sync();
    const p=sim.runners[i],q=sim.pose(p),dir=q.h===180?-1:1,x=q.x/1000,y=q.y/1000;
    if(p.service||p.gate<=1&&p.mm<12000&&!sim.fit.bell)view.focus([x+10*dir,y-12*dir,6],[x+1*dir,y,1.7]);
    else view.focus();
    view.draw(m,[p.c.id],false,false);
    return $("scene") as HTMLCanvasElement;
   };
   document.querySelector<HTMLElement>("#gp .strip")!.hidden=true;
   mobilePlan.hidden=true;
   const {film}=await import("./film");
   const reel=await film(race,inputs,decision,names,render,ctx.canvas,radio,watch||decision.winner===0,itemTest?Number(params.get("part")):0);
   clip=reel?.blob;clipSound=!!reel?.sound;
  }
 }
 function finish(){
  if(duo){
   active=false;score.stop();radio.quiet();
   const rows=duo.standings().map((r,i)=>"<p>"+(i+1)+"　"+(r.i<2?"P"+(r.i+1):names[r.i])+"　"+r.c.def.name+"　"+(r.finish?clock(elapsed(r)):"DNF")+"</p>").join("");
   panel("Finish","Two drivers",rows,[["Race again",()=>location.reload()],["Garage",garage]]);return;
  }
  if(finishTask)return;
  if(race.config.soloEnd&&race.runners.some(r=>!r.finish)){
   active=false;score?.stop();radio.quiet();result();return;
  }
  finishTask=showFinish().catch(err=>{console.warn("Replay unavailable",String(err))}).finally(()=>{busy=false;result()});
 }
 function save(){return JSON.stringify({format:"row/works-pit-1",config:race.config,...(race.config.items?{itemRules:race.itemPolicy==="archive-items1"?1:2}:{}),course:fit.id,inputs,decision,events:race.events,final:race.fingerprint()})}
 function download(){
  const a=document.createElement("a"),url=URL.createObjectURL(new Blob([save()],{type:"application/json"}));
  a.href=url;a.download="Works-Cup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }
 let disposed=false,rafId=0,removePlay:(()=>void)|undefined;
 function cleanup(){
  if(disposed)return;disposed=true;removePlay?.();
  active=false;if(rafId)cancelAnimationFrame(rafId);
  if(globalThis.ROW_HOSTED&&window.rowActivity)delete window.rowActivity.exitSolo;
  window.removeEventListener("keydown",onKeyDown,true);
  window.removeEventListener("keyup",onKeyUp,true);
  window.removeEventListener("blur",onBlur);
  window.removeEventListener("pagehide",cleanup);
  pad?.dispose();score?.stop();radio.quiet();view.dispose();
  root.remove();style.remove();
 }
 function garage(){
  if(options?.onGarage){cleanup();options.onGarage();return}
  location.search="?map=works&shift=prix&pick="+encodeURIComponent(pick)+"&tier="+tier;
 }
 function launchNext(next:{bell?:boolean;cup?:boolean;chief?:boolean;items?:boolean}){
  if(options?.onNext){cleanup();options.onNext({...next,pick,bots:botsPreference,...(toysPreference?{toys:toysPreference}:{})});return}
  const q=new URLSearchParams({map:"works",shift:"prix",mode:watch?"watch":"solo",tier,pick,bots:botsPreference});
  if(toysPreference)q.set("toys",toysPreference);
  if(next.bell)q.set("bell","1");
  if(next.cup)q.set("cup","1");
  if(next.chief)q.set("chief","1");
  if(next.items===false)q.set("items","0");
  location.search="?"+q.toString();
 }
 let stageBack:()=>void=garage;
 function panel(title:string,heading:string,content:string,buttons:[string,()=>void][],back:()=>void=garage){
  stageBack=back;
  active=false;radio.quiet();radio.voice?.hush();pressed=tap=0;stage.hidden=false;
  stage.innerHTML='<div class="board"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px"><div class="k">▰▰▰ &nbsp; '+heading+'</div><button type="button" id="prixBack">Back</button></div><h2>'+title+'</h2>'+content+'<div class="actions" id="actions"></div></div>';
  $("prixBack").onclick=stageBack;
  controls.panel(stage);
  if(globalThis.ROW_HOSTED&&window.rowActivity)buttons=buttons.filter(window.rowActivity.inFrame);
  buttons.forEach(([text,fn],i)=>{const b=document.createElement("button");b.textContent=text;b.onclick=fn;if(!i)b.className="go";$("actions").append(b)});
 }
 let postStartScheduled=false;
 function schedulePostStart(){
  if(postStartScheduled||test)return;
  postStartScheduled=true;
  // Wait until after the initial grid frames paint before starting post-start upgrades
  // (LOD0 rig swap and crew avatars) so nothing steals bandwidth from frame 1.
  setTimeout(()=>{
   if(disposed)return;
   void import("../web/yard-assets").then(({upgradeYardRigsLod0,GP_YARD_KINDS})=>upgradeYardRigsLod0(GP_YARD_KINDS));
  },520);
  setTimeout(()=>{
   if(disposed)return;
   void import("../crew-assets").then(({loadMatchKit})=>loadMatchKit()).then(kit=>{
    if(!disposed)view.attachCrewKit?.(kit);
   }).catch(()=>{});
  },950);
 }
 function start(){
  const fresh=!race.tick;
  radio.wake();
  if(!fresh)score.resume();
  root.classList.toggle("thumb",compact&&!review);
  stage.scrollTop=0;
  stage.hidden=true;active=true;debt=0;prev=performance.now();
  if(fresh&&!test){
   // Music after the first painted frames (MENU-1); a Restart replays the countdown at once.
   const first=!postStartScheduled;
   schedulePostStart();
   setTimeout(()=>{if(!disposed&&active)score.play("cue.countdown")},first?300:0);
  }
  if(compact&&fresh&&!review)pad?.toast(race.runners[0].pit?"Tap A to board":"Auto drive · Hold left to brake");
 }
 function pause(){
  if(!active||race.done)return;
  pressed=tap=p2=0;score.pause();mobilePlan.hidden=true;
  if(duo){panel("On hold","Grand Prix","<p>P1 drives with WASD. P2 drives with the arrow keys.</p>",[["Resume",start],["Restart",()=>location.reload()],["Garage",garage]],start);return}
  if(compact&&!review){
   const help=touchHelp("Follow the arrow through each gate. Swipe left for the inside or right for the bypass. Tap the map to check your route. Use an order, signal a crossing or swap at the Forge with A. To practise a miss, brake and tap DRILL. Auto drive backs up to reset the gate.");
   panel("On hold","The Works  /  "+clock(race.tick),help,[["Resume",start],["Restart",()=>{
    score.stop();race=new Race(race.config,fit);inputs.length=seen=0;gate=-1;assist=new RaceAssist();scene();start();
   }],["Garage",garage]],start);return;
  }
  panel("On hold","The Works  /  "+clock(race.tick),race.wheel?"<p>W accelerates. S brakes and reverses. Steer with A and D. Follow the mint line or drive the bypass. Press R to recover.</p>":guide,[["Resume",start],["Save replay",download],["Garage",garage]],start);
 }
 function result(){
  if(recorded)return;recorded=true;
  const ranked=race.standings(),totals=round===1?Array(8).fill(0):saved.totals.slice();
  if(!test)score.streamScene("results");
  if(!clip)score.fire(watch||ranked[0].i===0?"match.end.win":"match.end.lose","game-rule");
  const scored=(r:typeof ranked[number],n:number)=>r.finish?points[n]:0;
  ranked.forEach((r,n)=>totals[r.i]+=scored(r,n));
  let msg=watch||!race.config.cup?"Casual race · no cup points stored":"Cup race "+round+" of 3";
  if(review)msg=race.fingerprint()===review.final&&digest(review.events)===digest(race.events)?"Replay matched · local simulation":"Replay differs";
  else if(!watch&&!test&&race.config.cup){
   try{localStorage.setItem(storage,JSON.stringify({round,totals,grid:(grid+3)%8}))}catch{msg+=" · local storage unavailable"}
   if(round===3)msg+=" · Champion "+names[totals.indexOf(Math.max(...totals))];
  }
  if(!review&&!watch&&!race.runners[0].finish)msg=(race.tick>=36000?"Time limit":"Parked after the field finished")+" · DNF · "+msg;
  const rows=ranked.map((r,n)=>'<tr style="color:'+palette[r.i]+'"><td>'+String(n+1).padStart(2,"0")+'　'+names[r.i]+(r.finish&&race.props?.clean(r)?' <strong style="color:#75ffd1;border:1px solid;padding:2px 5px;border-radius:4px">Clean line</strong>':"")+'</td><td>'+r.c.def.name+'</td><td>+'+r.penalty/60+' s</td><td>'+(r.finish?clock(elapsed(r)):"DNF")+'</td><td>'+scored(r,n)+'</td><td>'+(watch||review||!race.config.cup?"—":totals[r.i])+'</td></tr>').join("");
  const nextCup=cup(),nextRound=nextCup.round===3?1:nextCup.round+1;
  const nextButtons:[string,()=>void][]=[
   ...(clip?[["Share · WebM + JSON"+(clipSound?" · sound":" · silent"),share] as [string,()=>void],["WebM only"+(clipSound?"":" · silent"),()=>downloadBlob(clip!,"Finish.webm")] as [string,()=>void]]:[]),
   ["Next: Race again",()=>launchNext({bell:fit.bell,items:!race.config.cup,cup:false})],
   ...(!watch?[["Yard Cup · "+nextRound+"/3",()=>launchNext({cup:true,items:false})] as [string,()=>void],["Switch to "+(fit.bell?"Works circuit":"First Bell"),()=>launchNext({bell:!fit.bell,items:true,cup:false})] as [string,()=>void],["Driver + chief",()=>launchNext({chief:true,bell:fit.bell,items:true,cup:false})] as [string,()=>void],["Works XL",()=>{cleanup();location.search="?map=works-xl"}] as [string,()=>void]]:[]),
   ["Save JSON",download],
   ["Garage",garage],
  ];
  panel(ranked[0].finish?names[ranked[0].i]+" wins":"Time limit",msg,'<table><tr><th>Place / Crew</th><th>Machine</th><th>Penalty</th><th>Time</th><th>Points</th><th>Cup</th></tr>'+rows+'</table><p>Game rules · Adjusted time includes three seconds per named certified contact. Points follow adjusted time.</p>',nextButtons);
  if(!review)removePlay=mountHighlight($("actions"),signal=>prixHighlight(race,inputs,tier,signal));
 }
 const guide='<p style="color:#89f6d7" data-item-guide>'+controls.guide()+'</p><p>Drive over battery or canister pads to reload. P5–8 at the last gate refill. A red dot gives half a second of warning. Brush crews clear foam. Foot and chair crews carry the laser only.</p>'+accessHTML+'<p><b>W</b> drives the line. <b>S</b> brakes or backs up after a miss. Hold <b>A</b> for inside or <b>D</b> for bypass. Auto takes a clear line. <b>F</b> drills a missed gate.</p><p><b>Space</b> uses your order. Pick up cards at the start and gates 2, 5 and 7. Rank and gap favour crews behind. Stop or reverse and you get a Ping. <b>H / X / O</b> signal bridge, train or bay.</p><p><b>E</b> boards at the start. Press <b>E</b> during the Forge stop to exit, then again to board the swap. Named contact adds 3 s. An unproven line holds without penalty.</p>';
 async function load(){
  const input=document.createElement("input");input.type="file";input.accept=".json";
  input.onchange=async()=>{
   try{
    const f=input.files?.[0];if(!f||f.size>4e6)throw Error();
    const rec=JSON.parse(await f.text());
    const other=survey(!!rec.config.bell);
    if(rec.format!=="row/works-pit-1"||rec.course!==other.id||!Array.isArray(rec.inputs)||!rec.inputs.length||rec.inputs.length>108000||!rec.inputs.every((n:number)=>Number.isInteger(n)&&n>=0&&n<=(rec.config.items?262143:32767))||!Number.isSafeInteger(rec.config.seed)||typeof rec.config.human!=="boolean")throw Error();
    if(rec.itemRules!==undefined&&rec.itemRules!==1&&rec.itemRules!==2)throw Error();
    fit=other;race=new Race(rec.config,fit,"",rec.itemRules===2?"last-gate":"archive-items1");review=rec;follow=0;autocut=false;scene();start();
   }catch{$("importMsg").textContent="This race file does not match the Works course."}
  };input.click();
 }
 function briefing(){
  score?.play("cue.boot");
  const rows=rigs.slice(0,5).map(d=>'<tr><td>'+d.name+'</td>'+fit.cuts.map(i=>{
   const proof=race.shop[d.type].base.table[i][0];return '<td style="color:'+(proof.state==="clear"?mint:gold)+'">'+(proof.state==="clear"?"Fits":proof.state==="blocked"?"Blocked":"Hold")+'</td>';
  }).join("")+'</tr>').join("");
  const launch=(cupRace=false,chief=false)=>{
   const items=!cupRace&&($("itemsSwitch") as HTMLInputElement).checked;
   if(cupRace&&fit.bell!==(round===2))fit=survey(round===2);
   race=new Race({...initial,chief,bell:fit.bell,items,cup:cupRace},fit);scene();start();
  };
  const setup='<div id="raceSetup" style="display:flex;gap:22px;align-items:center;flex-wrap:wrap;margin:10px 0;color:#96ffdf;font-weight:bold"><label><input id="itemsSwitch" type="checkbox" checked> Casual items</label><button id="otherTrack">Switch to '+(fit.bell?"Works circuit":"First Bell")+'</button><a style="color:#96ffdf" href="?map=works-xl">Works XL ↗</a><span style="color:#ffbd60">Yard Cup · items off</span></div>';
  panel(fit.bell?"First Bell":"Works Grand Prix",(watch?"Watch bots · Exhibition":cupLabel())+"　/　Grid "+race.runners[0].slot,setup+'<div class="cols"><div><div class="k">The Works　/　Starting clearance</div><table><tr><th>Rig at grid</th><th>Low bay</th><th>'+(fit.bell?'Hatch</th><th>Rail':'Needle</th><th>Rack')+'</th></tr>'+rows+'</table>'+guide+'</div><div class="mapbox"><canvas width="450" height="350" id="routeMap"></canvas><p><b>'+(fit.bell?'Batch → Forge → Crossdock 8 → Dig':'Dock → Forge → North ring → Forge')+'</b><br>Rotating priority · 0.9 s between entries. Mint takes the inside, amber goes around.<br><br><b>P</b> requests the pit before the fork. <b>1–3</b> adjust, <b>Enter</b> releases. In two-player mode the driver takes W/S/A/D, E and P. The chief takes tools, release, H/X/O and Space.</p></div></div><span id="importMsg"></span>',[[watch?"Watch race ↗":"Casual race ↗",()=>launch()],...(!watch?[["Driver + chief",()=>launch(false,true)] as [string,()=>void],["Yard Cup · "+round+"/3",()=>launch(true)] as [string,()=>void]]:[]),["Open race replay",load],["Garage",garage]]);
  $("raceSetup").after($("actions"));
  $("otherTrack").onclick=()=>{
   const on=($("itemsSwitch") as HTMLInputElement).checked;
   fit=survey(!fit.bell);race=new Race({...initial,bell:fit.bell},fit);briefing();($("itemsSwitch") as HTMLInputElement).checked=on;
  };
  plan(($("routeMap") as HTMLCanvasElement).getContext("2d")!,race,0,true);
 }
 const mini=document.createElement("canvas");mini.width=394;mini.height=350;
 function tile(x:number,y:number,w:number,h:number,color="#091824ed"){
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,6);ctx.fill();
 }
 function text(x:number,y:number,what:string,size=14,color=white,align:CanvasTextAlign="left",heavy=false){
  ctx.textAlign=align;ctx.font=heavy?"italic 900 "+size+"px Helvetica":"bold "+size+"px Menlo,monospace";ctx.fillStyle=color;ctx.fillText(what,x,y);
 }
 let lastWarning=0;
 function draw(){
  const {gates,bell}=fit,titles=bell?bellTitles:["Dock → Forge","North ring","Rail → Forge"];
  if(autocut)follow=race.tick<1000?2:(race.standings().find(r=>!r.finish)??race.standings()[0]).i;
  m.tick=race.tick;race.sync();
  const driver=race.runners[follow],t=race.tick,ranking=race.standings(),rank=ranking.indexOf(driver);
  if(driver.service){const q=race.pose(driver),x=q.x/1000,y=q.y/1000,dir=q.h===180?-1:1;view.focus([x+9*dir,y-11*dir,6],[x+1*dir,y,2])}
  else if(autocut&&race.held(0)&&t>=race.signals[0].due-55&&t<race.signals[0].due+145)view.focus([23,-24,19],[-6,10,5]);else view.focus();
  view.draw(m,duo?race.runners.slice(0,2).map(r=>r.c.id):[driver.c.id],false,false);ctx.clearRect(0,0,1280,800);
  if(duo){
   ctx.fillStyle="#071722";ctx.fillRect(638,0,4,800);
   for(const r of duo.runners.slice(0,2)){
    const left=r.i*640+22;
    tile(left,24,370,68);text(left+16,51,"P"+(r.i+1)+"   "+r.c.def.name.toUpperCase()+"    #"+(ranking.indexOf(r)+1),17,r.i?gold:mint,"left",true);
    text(left+16,76,r.finish?"FLAG   "+clock(elapsed(r)):"GATE "+(r.gate+1)+"/"+gates.length+"    "+(r.i?"ARROWS":"WASD"),15);
    tile(left,710,596,54);
    text(left+18,744,r.finish?"Finished":t<r.start?"Grid release   "+((r.start-t)/60).toFixed(1)+" s":duo.wheels.get(r.i)?.cue||"Drive through the gates",17,white);
   }
   if(duo.done)finish();
   return;
  }
  if(compact&&!review&&!busy){
   const next=gates[driver.gate],route=next?.routes[driver.route>=0?driver.route:driver.gate?0:driver.startLane];
   const pose=race.pose(driver);
   pad!.status({place:"P"+(rank+1),progress:driver.finish?"FLAG":"Gate "+(driver.gate+1)+"/"+gates.length,
    speed:driver.speed*.0036,turn:route?bearing(pose,route.end):undefined});
   if(!mobilePlan.hidden)plan(mobilePlan.getContext("2d")!,race,follow,watch||driver.reveal>t);
   if(gate!==driver.gate){
    if(gate!==-1)pad!.toast(driver.finish?"Flag · "+clock(elapsed(driver)):next.name,true);
    gate=driver.gate;
   }
   const event=findLast(race.events,e=>e.i===follow&&["scatter","reroute","toy","contact","hold","cab","warning","miss","return","outside","shortcut","ping","swap","service","empty","tag","reload"].includes(e.kind),race.events.length-seen);
   if(event){
    const msg=event.kind==="swap"?"Forge · A to swap":event.kind==="miss"?"Gate missed · Reversing":event.text;
    pad!.toast(msg,["toy","contact","miss","swap","service"].includes(event.kind));
   }
  }else{
  tile(22,22,278,82);text(39,47,"▰▰▰  THE WORKS  /  GRAND PRIX",13,mint);
  text(38,84,"0"+leg(driver.gate,bell)+"   "+titles[leg(driver.gate,bell)-1],24,white,"left",true);
  tile(460,22,360,76);text(480,48,"GATE  "+Math.min(11,driver.gate+1)+" / 11",14,gold);
  text(481,80,gates[driver.gate]?.name??"Finished",23,white,"left",true);text(797,68,clock(t),24,white,"right");
  tile(22,120,206,236);
  ranking.forEach((r,i)=>{const y=149+27*i;if(r===driver)tile(30,y-19,190,24,"#385368");text(42,y,(i+1)+"  "+names[r.i],14,palette[r.i]);text(208,y,r.finish?"FLAG":shortRig[r.c.def.type]??r.c.def.type.toUpperCase(),12,white,"right")});
  race.signals.forEach((s,i)=>{
   const closed=race.shut(i),warning=race.held(i)&&!closed;
   const status=warning?(s.due-t<=1&&race.reserved(i)?"CLEARING":"● "+(Math.ceil((s.due-t)/6)/10).toFixed(1)+"s"):closed?"SHUT "+Math.ceil((s.until-t)/60):s.ready>t?"↻ "+Math.ceil((s.ready-t)/60):"READY";
   tile(1030,86+40*i,228,35,warning?"#a44d13":closed?"#983630":"#0b1926e6");
   text(1043,109+40*i,keys[i]+"  "+["BRIDGE","TRAIN","BAY"][i],14);text(1244,109+40*i,status,14,warning||closed?white:mint,"right");
  });
  const item=driver.item,held=race.pit.boarding[driver.c.id];
  tile(22,651,321,127);text(40,680,(watch?"WATCH   /   ":"P"+(rank+1)+"   /   ")+names[follow].toUpperCase()+"   ·   "+driver.c.def.type.toUpperCase(),15,palette[follow]);
  text(39,727,Math.round(driver.speed*.0036)+" km/h",39,white,"left",true);
  text(40,759,item<0?"ORDER  /  NEXT DEPOT":"SPACE   "+orders[item].toUpperCase(),15,gold);
  if(held){ctx.strokeStyle=gold;ctx.lineWidth=6;ctx.beginPath();ctx.arc(296,716,24,-Math.PI/2,(1-(held.end-t)/60)*2*Math.PI-Math.PI/2);ctx.stroke()}
  tile(1017,545,241,233);plan(mini.getContext("2d")!,race,follow,watch||driver.reveal>t);
  ctx.drawImage(mini,1024,550,228,202);text(1138,763,driver.reveal>t?"SPOTTER · "+Math.ceil((driver.reveal-t)/60)+" s":"WORKS   /   "+(watch?"V · NEXT CREW":"LIVE PLAN"),12,mint,"center");
  if(driver.reveal>t){
   tile(1017,222,241,313);
   text(1031,248,"SPOTTER  /  LAST FORK",13,gold);
   for(const [i,p] of ranking.entries()){
    const e=findLast(race.events,v=>v.i===p.i&&(v.kind==="outside"||v.kind==="shortcut"));
    const route=e?(e.gate===fit.fork?(e.kind==="outside"?"Causeway":"Bridge"):gates[e.gate].name.split(" ")[0]+(e.kind==="outside"?" out":" in")):"Approach";
    text(1031,278+i*27,names[p.i],13,palette[p.i]);text(1241,278+i*27,route,13,white,"right");
   }
   const j=fit.switches.map((gate,j)=>({gate,j})).sort((a,b)=>a.gate-b.gate).find(x=>x.gate>=driver.gate)?.j;
   if(j!==undefined){const s=race.signals[j];text(1031,515,["BRIDGE","TRAIN","BAY"][j]+"  "+(race.held(j)?(t<s.due?"HOLD ":"REOPEN ")+Math.ceil(((t<s.due?s.due:s.until)-t)/6)/10+"s":"OPEN"),14,mint)}
  }
  if(driver.item===0&&race.held(0)){tile(22,608,321,36);text(40,632,"BRIDGE  /  CONTROL BUSY",14,gold)}
  if(driver.dust>t){tile(505,108,270,35,"#854423eb");text(640,131,"DUST  /  SLOW  "+Math.ceil((driver.dust-t)/60)+" s",15,white,"center")}
  const news=findLast(race.events,e=>e.i===follow&&t-e.tick<160&&(e.kind==="scatter"||e.kind==="contact"||e.kind==="hold"),20)??findLast(race.events,e=>t-e.tick<170&&((e.i===follow&&["reroute","return","contact","hold","shortcut","cab","pour","dust","ping"].includes(e.kind))||e.kind==="warning"||e.kind==="finish"),30);
  const next=gates[driver.gate],path=next?.routes[driver.route>=0?driver.route:driver.gate?0:driver.startLane];
  const msg=driver.service?(driver.job?"Service in progress · drive interlocked":race.config.chief?"CHIEF   /   1–3 tools · Enter releases":"SPOTTER   /   "+(findLast(race.events,e=>e.i===follow&&e.kind==="flip")?.text??"Machine seated")):driver.miss?"Go back: gate "+(driver.gate+1)+"  ·  Hold S":driver.pit?(held?"Boarding · platform lift":"E  /  Board the waiting cab"):driver.held>t&&driver.gate===3?"Forge swap   ·   E to leave":news?names[news.i]+"   /   "+news.text:driver.finish?"Across the line · "+clock(elapsed(driver)):path?Math.ceil((path.length-driver.mm)/1000)+" m   /   "+next.name+"   ·   "+(driver.gate&&driver.route===1?"Bypass":"Racing line"):"";
  tile(363,698,634,51);text(680,731,race.wheel&&!driver.service&&!driver.pit&&!driver.finish&&driver.held<=t&&race.wheel.cue||msg,19,news||driver.miss?gold:white,"center",true);
  text(680,771,watch?"EXHIBITION   /   NON-CONTACT CREWS":race.wheel?"W / S  DRIVE + REVERSE     A / D  STEER     R  RECOVER     SPACE  ACTION":"W RUN   S BRAKE   A INSIDE   D BYPASS   SPACE ORDER",12,paper,"center");
  if(race.held(0)){
   tile(917,216,341,39);text(934,242,race.reserved(0)?"ENTRY HOLD · CREW ON DECK":race.shut(0)?"ENTRY HOLD · DECK LIFT":"ENTRY HOLD · WAITING TO LIFT",14,gold);
  }
  if(driver.service){
   const kind=driver.c.def.type,job=driver.job;
   tile(22,115,363,512,"#071623fa");
   text(44,148,race.config.chief?"CREW CHIEF  /  LOCKED":"PIT 01   /   DRIVE LOCKED",15,gold);
   text(42,191,driver.c.def.name,29,white,"left",true);
   const choices=tools[kind]??[];
   choices.forEach((id,i)=>{
    const target=toggle(kind,driver.parts,i)[id],busy=job?.index===i;
    tile(40,209+i*36,322,31,busy?"#996221":"#203644");
    text(52,230+i*36,(i+1)+"   "+id.toUpperCase()+"  →  "+target.toUpperCase(),14,busy?white:mint);
   });
   if(!race.shop[kind].changes)text(44,337,"No verdict changes · D causeway",14,gold);
   const checked=panelRead(fit,driver.receipts);
   text(44,366,job?"LAST RECEIPT  /  ADJUSTING":"SWEPT FIT   /   "+driver.receipt.slice(0,8),13,job?gold:mint);
   routeNames(fit).forEach((name,i)=>{
    const p=checked[i];text(44,398+i*28,name,16);text(360,398+i*28,verdict(p),16,p.state==="clear"?mint:p.state==="blocked"?"#ff9478":gold,"right");
   });
   if(job){tile(44,539,310,7,"#284250");tile(44,539,310*(1-(job.end-t)/duration),7,gold)}
   const call=findLast(race.events,e=>e.i===follow&&e.kind==="flip"&&t-e.tick<380);
   text(44,578,job?"Tool cycle · "+Math.max(0,job.end-t)+" ticks":call?.text??"Choose a tool or release",14,gold);
   text(44,605,job?"Recheck on completion":"ENTER   /   RELEASE MACHINE",14,mint);
  }else if(driver.gate<(fit.bell?3:1)){
   tile(408,117,465,40);text(640,143,driver.queued?"PIT REQUESTED   /   AUTO STOP":"P   /   REQUEST PIT AT NEXT SERVICE PAD",15,gold,"center");
  }
  if(t<75){tile(507,303,266,103);text(640,377,"GO!",76,gold,"center",true)}
  if(race.items&&!driver.service)itemHud(ctx,race,follow,controls.labels,names);
  }
  const recent=race.events.slice(seen);seen=race.events.length;
  if(recent.some(e=>e.kind==="adjust"&&e.i===follow))radio.wrench();
  for(const e of recent){
   if(race.items)itemSound(radio,e,follow,names);
   if(e.kind==="warning")radio.signal({kind:"alarm",label:e.text,source:"Game rule"});
   if(e.i!==follow)continue;
   if(e.kind==="contact"||e.kind==="scatter")radio.introTone(156,38,.21,.19);
   if(e.kind==="gate"&&e.gate===0&&e.proof?.state==="clear")score?.play("cue.drive-out");
   // Adaptive L3 replaces the old final-leg music bed; never stack them.
   if(e.kind==="miss")radio.safety();  // ducks the score and the radio
   if(["flip","hold","contact","gate","shortcut","outside"].includes(e.kind)){
    const call=caption(e);
    if(call){score?.fire(call.event,call.basis);if(call.event==="travel.blocked"||call.event==="travel.not-proven")radio.safety()}
   }
  }
  if(active&&!test&&!race.done&&t>=660)score.streamScene(lighting==="night"?"night":"works",{
   ...gpPressure(t,recent.filter(e=>e.i===follow)),
   finalLeg:driver.gate>=(bell?4:6),
   contested:race.runners.some(r=>r.i!==follow&&!r.finish&&r.gate===driver.gate&&r.route===driver.route&&Math.abs(r.mm-driver.mm)<5000)
  });
  if(!compact||review){
  const verdictEvent=findLast(race.events,e=>e.i===follow&&t-e.tick<120&&["flip","contact","hold","gate","shortcut","outside"].includes(e.kind));
  const line=verdictEvent&&caption(verdictEvent);
  if(line){tile(355,582,565,49);text(637,613,(line.basis==="certified"?"CERTIFIED":"HOLD")+"   /   "+line.text,15,mint,"center")}
  const signal=findLast(race.events,e=>e.kind==="warning"&&t-e.tick<140);
  if(signal){tile(363,524,535,40);text(630,550,"SIGNAL   /   "+signal.text,15,gold,"center")}
  }
  const closing=race.soloCountdown;
  if(closing&&!review){
   const label=(closing.hard?"TIME LIMIT":"PARKED · DRIVE TO CONTINUE")+"   /   "+closing.seconds+" s";
   if(compact){if(closing.seconds!==lastWarning)pad!.toast(label,true)}
   else{tile(390,201,500,52);text(640,235,label,21,gold,"center",true)}
   lastWarning=closing.seconds;
  }else lastWarning=0;
  radio.update(driver.speed,0,[],[],driver.c.def.type);
  if(race.done&&!test)finish();
 }
 function step(key:number){
  if(duo){duo.driveLocal([key&15,p2]);return}
  inputs.push(key);race.step(key);race.sync();
  radio.voice?.prix(race,watch||review?-1:0,names);
 }
 function frame(now:number){
  if(disposed)return;
  if(active){
   debt=Math.min(10,debt+Math.max(0,now-prev)*.06);
   while(debt>=1&&!race.done){
    if(review&&race.tick>=review.inputs.length){panel(race.fingerprint()===review.final?"Replay matched":"Replay differs","Recorded section","",[["Garage",garage]]);break}
    step(review?review.inputs[race.tick]:driverInput());tap=0;debt--;
   }
   draw();
  }
  prev=now;rafId=requestAnimationFrame(frame);
 }
 $("hold").onclick=pause;$("audio").onclick=()=>{radio.setEnabled(!radio.enabled);$("audio").textContent=radio.enabled?"Sound on":"Muted"};
 const onKeyDown=(e:KeyboardEvent)=>{
  e.stopImmediatePropagation();
  if(busy||e.repeat||e.metaKey||e.ctrlKey)return;
  if(!active){if(e.code==="Escape"&&!stage.hidden){e.preventDefault();stageBack()}return}
  e.preventDefault();if(e.code==="Escape"){pause();return}
  if(duo&&arrows[e.code]){p2|=arrows[e.code];return}
  if(e.code==="KeyV"&&watch){autocut=false;follow=(follow+1)%8}
  if(!watch&&!review&&isActionKey(e.code)){act(currentAction().code);return}
  if(race.wheel&&e.code==="KeyR"){tap|=Key.Miss;return}
  const k=keymap[e.code]??(race.items?controls.lookup(e.code):0);if(k<=8)pressed|=k;else if(k)tap|=k;
 };
 const onKeyUp=(e:KeyboardEvent)=>{e.stopImmediatePropagation();if(duo&&arrows[e.code])p2&=~arrows[e.code];else pressed&=~(keymap[e.code]??0)};
 const onBlur=()=>{if(!test&&active)pause()};
 if(options?.enterGrid)await options.enterGrid(async()=>{draw();await view.warmGrid()});
 window.addEventListener("keydown",onKeyDown,true);
 window.addEventListener("keyup",onKeyUp,true);
 window.addEventListener("blur",onBlur);
 window.addEventListener("pagehide",cleanup);
 const skipWall=options?.skipBriefing??(!params.has("wall"));
 if(globalThis.ROW_HOSTED&&window.rowActivity)window.rowActivity.exitSolo=garage;
 if(!test){
  if(skipWall){start();draw();rafId=requestAnimationFrame(frame);return}
  draw();briefing();rafId=requestAnimationFrame(frame);return;
 }
 const control=(t:number)=>demo?Key.Gas|(t===0?Key.Box:t===760?Key.One:t===1110?Key.Leave:0):0;
 const reel=new Race(race.config,fit);while(!reel.done&&reel.tick<36000)reel.step(control(reel.tick));
 (window as any).row={ready:true,stats:()=>({tick:race.tick}),trace,tape:save,finish:()=>{finish();return finishTask},sound:(on:boolean)=>{radio.setEnabled(on);score?.play("cue.boot")},status:()=>({decision,bytes:clip?.size,played:score?.played,failed:score?.failed}),
  complete:()=>{while(!race.done&&race.tick<36000)step(control(race.tick));draw();return race.tick},
  cuts:()=>[[0,1470,5],[1470,1950,5],[reel.tick-350,reel.tick+140,5]],
  endTick:()=>reel.tick,prix:(until:number)=>{
   const costs=[];while(!race.done&&race.tick<until){const start=performance.now();step(control(race.tick));costs.push(performance.now()-start);trace.push(race.fingerprint())}
   draw();return costs;
  }};
}
