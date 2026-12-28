import * as T from "three";
import {capacity,restartLitres,circuit,atPanel,type Crew,type Well} from "./ternwater";
import {bores} from "./ternwater-hydraulics";
import {reliefView,spillPanel} from "./ternwater-spill-view";
import {fieldGuide} from "./ternwater-field";

const style=`
#free.ternOpen{visibility:hidden}
#free #twOpen{display:block;grid-column:1/-1;text-align:center;color:#102b32;background:#82e5d4;border-radius:6px;font:700 14px/1.2 system-ui;padding:11px 8px;margin:4px 0;text-decoration:none;pointer-events:auto}
#ternwater{position:fixed;inset:0;border:0;padding:0;margin:0;background:transparent;color:#eef9f7;max-width:none;max-height:none;width:100%;height:100%;font:14px/1.35 system-ui;text-align:left;overflow:hidden;color-scheme:dark}
#ternwater::backdrop{background:linear-gradient(90deg,#041c2780,transparent 68%)}
#ternwater *{box-sizing:border-box;font-variant-numeric:tabular-nums}
#ternwater [hidden]{display:none!important}
#ternwater .twbox{position:absolute;left:max(18px,env(safe-area-inset-left));top:50%;transform:translateY(-50%);width:min(375px,46vw);max-height:94%;overflow:auto;overscroll-behavior:contain;padding:18px;background:#09242df7;border:1px solid #bcf7ed47;border-radius:16px;box-shadow:0 12px 44px #00141c44;touch-action:pan-y}
#ternwater .twrow{display:flex;align-items:center;justify-content:space-between;gap:8px}
#ternwater .twtag{color:#83dfd5;font:700 11px/1.4 system-ui;letter-spacing:1.4px;text-transform:uppercase}
#ternwater h2{font:750 27px/1.08 system-ui;letter-spacing:-.7px;margin:0}
#ternwater :is(button,select){position:static;display:block;min-height:44px;font:650 14px/1.2 system-ui;border:1px solid #92c3c650;background:#1a4049;color:#f7fbfa;cursor:pointer;border-radius:9px;padding:8px 10px;width:auto;pointer-events:auto;touch-action:manipulation;transform:none;text-transform:none;letter-spacing:normal}
#ternwater :focus-visible,#free #twOpen:focus-visible{outline:3px solid #ffd18b;outline-offset:2px}
#ternwater #twSend{width:100%;background:#83e5d5;color:#11292d;font-size:16px;margin-top:8px}
#ternwater #twSend:disabled{color:#c7d4d5;background:#24404a}
#ternwater #twAction{width:100%;background:#ffc66b;color:#11292d;font-size:16px;margin:12px 0 0}
#ternwater #twAction:disabled{background:#204850;color:#b6dddc;cursor:default}
#ternwater #twAction:not(:disabled):hover{background:#ffe6b5}
#ternwater #twSetup{margin:12px 0 0}
#ternwater label{flex:1;min-width:0;color:#aed3d4;font-size:12px;font-weight:600}
#ternwater select{width:100%;margin-top:4px;min-width:0}
#ternwater #twSetup label:last-child{flex:.84}
#ternwater #twSetup select{padding-inline:5px;font-size:13px}
#ternwater #twGauge{display:flex;align-items:center;gap:12px;padding:7px 9px;border-radius:8px;margin:7px 0;background:#061e27}
#ternwater #twGauge svg{width:30%;flex:none}
#ternwater #twGauge b{display:block;color:#9feee0;font-size:14px}
#ternwater #twGauge span{display:block;color:#c1dcdc;font-size:12px}
#ternwater #twMemory{background:#103b42;border-left:3px solid #7ce7cb;border-radius:4px;margin-top:8px;padding:6px 9px;font-size:12px;color:#caf1ed}
#ternwater #twMemory b{display:block;color:#94f6d9}
#ternwater #twMemory[data-full=yes]{border-color:#ffae76}
#ternwater #twReport{padding:10px 0 0;color:#bde4e1;font-size:13px}
#ternwater .twflow{margin:14px 0 0;padding:12px 0;border-block:1px solid #90d4d32b}
#ternwater .twlevel{overflow:hidden;height:12px;border-radius:4px;background:repeating-linear-gradient(90deg,#32565e 0 calc(10% - 2px),#0c2d36 calc(10% - 2px) 10%);margin:8px 0}
#twFill{height:100%;background:#61e3de;width:0}
#ternwater #twLitres{font:700 22px/1.2 system-ui;letter-spacing:-.5px}
#ternwater .twmeta{font-size:12px;color:#bbd9d9}
#ternwater .twtiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0}
#ternwater .twmotor{padding:9px 7px;background:#153943;border-radius:8px;border-top:3px solid #71878e;line-height:1.4}
#ternwater .twmotor b{display:block;font-size:13px}
#ternwater .twmotor span{display:block;font-weight:700;font-size:14px;color:#a5c3cb}
#ternwater .twmotor small{color:#bfdbdf;font-size:11px}
#ternwater [data-state=Running]{border-color:#73ecd1}
#ternwater [data-state=Running] span{color:#73ecd1}
#ternwater [data-state=Offline],#ternwater [data-state=Unknown]{border-color:#ff9879}
#ternwater [data-state=Offline] span,#ternwater [data-state=Unknown] span{color:#ffad90}
#ternwater #twCall{font-size:17px;font-weight:750;line-height:1.2}
#ternwater #twAdvice{font-size:13px;color:#cbe1e1;margin-top:4px;min-height:2.6em}
#ternwater #twSave{min-height:36px;font-size:12px;padding:6px 9px}
#ternwater .twfoot{margin-top:10px}
#ternwater .twfoot small{font-size:11px;color:#aacdcf}
@media(max-width:675px) and (orientation:portrait){
 #ternwater .twbox{transform:none;left:8px;bottom:max(8px,env(safe-area-inset-bottom));width:calc(100% - 16px);max-height:72%;top:auto;padding:13px}
 #ternwater::backdrop{background:linear-gradient(0deg,#06172070,transparent)}
 #ternwater .twtiles{margin:9px 0}#ternwater .twflow{margin-top:9px;padding:9px 0}
 #ternwater .twmotor{padding:6px}#ternwater #twSetup{margin-top:8px}
 #ternwater h2{font-size:24px}
}
@media(max-height:560px){
 #ternwater .twbox{padding:11px}#ternwater .twflow{padding:5px 0;margin-top:6px}
 #ternwater .twtiles{margin:5px 0}#ternwater .twmotor{padding:3px 6px}
 #ternwater .twfoot,#ternwater #twSetup,#ternwater #twAction{margin-top:5px}
 #ternwater h2{font-size:20px}#ternwater #twAdvice{min-height:0}
}
`;
const feed=(id?:string)=>id==="PA"?"West":id==="PB"?"East":id==="MS"?"Main":"No cable";
const titles:Record<string,string>={west:"West feeder",east:"East feeder",main:"Main board"};
const labels:Record<string,string>={east:"Spare east",west:"Spare west",direct:"Direct feed",absent:"No cable",swapped:"Swap A / B"};
const format=new Intl.NumberFormat("en-CA",{maximumFractionDigits:0});
export function ternwaterDesk(scene:T.Scene,renderer:T.WebGLRenderer,root:HTMLElement,well:Well,
 actions:{saveTrip?:()=>string},canOpen:()=>boolean,release:()=>void,crew?:()=>Crew,face?:(x:number,y:number)=>void){
 const dialog=document.createElement("dialog");dialog.id="ternwater";
 dialog.setAttribute("aria-labelledby","twName");
 dialog.innerHTML=`<style>${style}</style><div class="twbox">
 <div class="twrow"><div><div class="twtag">01 &nbsp; / &nbsp; Screen house</div><h2 id="twName">Ternwater</h2></div><button id="twBack">Back to trip</button></div>
 <div class="twrow" id="twSetup"><label>Trip on rain<select id="twFault">${Object.entries(titles).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
 <label>Wiring<select id="twDesign">${Object.entries(labels).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
 <label>Force main<select id="twBore">${bores.map(b=>`<option value="${b}">${b} mm</option>`).join("")}</select></label></div>
 <div id="twReport"></div>
 <div id="twMemory" hidden><b id="twHistory"></b><span id="twLedger"></span></div>
 <div class="twflow"><div class="twrow"><span class="twtag">Wet well</span><div><b id="twLitres"></b> <span class="twmeta">/ 60,000 L</span></div></div>
 <div class="twlevel" role="meter" aria-label="Wet well litres" aria-valuemin="0" aria-valuemax="60000"><div id="twFill"></div></div>
 <div id="twGauge" hidden>
 <svg aria-hidden="true" viewBox="0 0 104 62" fill="none">
  <path id="twWater" fill="#32b5bd" stroke="#8cfff2" stroke-width="1.5"/>
  <path d="M3 3L13 58H80L90 3M4 15h8M7 29h8M10 43h8" stroke="#8dabb5" stroke-width="2"/>
  <path d="M32 48V9H102M63 48V9" stroke="#496773" stroke-width="5"/>
  <path id="twPipe" stroke="#76f7cf" stroke-width="2"/>
  <g fill="#143946" stroke="#b9e8e5" stroke-width="2"><circle cx="32" cy="47" r="7"/><circle cx="63" cy="47" r="7"/></g>
  <path d="M29 50l3-6 3 6M60 50l3-6 3 6" stroke="#caefea" stroke-width="2"/>
 </svg>
 <div><b id="twDepth"></b><span id="twHead"></span><span id="twNet"></span></div></div>
 <div class="twrow twmeta"><span id="twIn"></span><span id="twOut"></span><span id="twRain"></span></div></div>
 <div class="twtiles">${["Pump A","Pump B","Spare S"].map(x=>`<div class="twmotor"><b>${x}</b><small></small><span></span></div>`).join("")}</div>
 <div role="status"><div id="twCall"></div><div id="twAdvice"></div></div>
 <button id="twTrace" hidden>Trace overflow ↗</button>
 <button id="twSend" hidden>Drive to site</button>
 <button id="twAction"></button>
 <div class="twrow twfoot"><small><span id="twSource"></span><br><span id="twNote"></span></small><button id="twSave">Save trip</button></div>
 </div>`;
 document.body.append(dialog);
 const el=(key:string)=>dialog.querySelector<HTMLElement>("#tw"+key)!;
 const bore=el("Bore") as HTMLSelectElement;
 const fault=el("Fault") as HTMLSelectElement,design=el("Design") as HTMLSelectElement;
 const action=el("Action") as HTMLButtonElement,box=dialog.querySelector<HTMLElement>(".twbox")!;
 const overlay=reliefView(scene,well),survey=spillPanel(dialog,well);
 function trace(on:boolean){
  box.hidden=on;survey.panel.hidden=!on;
  dialog.setAttribute("aria-label",on?"Ternwater overflow survey":"Ternwater");
  if(on){survey.update();el("Return").focus()}else if(dialog.open)el("Trace").focus();
 }
 el("Trace").onclick=()=>trace(true);el("Return").onclick=()=>trace(false);el("Trip").onclick=()=>close();
 const tiles=Array.from(dialog.querySelectorAll<HTMLElement>(".twmotor"));
 const link=document.createElement("a");link.id="twOpen";link.href="#ternwater";link.textContent="Ternwater · Pump call";
 const creek=root.querySelector<HTMLDetailsElement>("#creek")!;
 const body=creek.querySelector("#creekBody");
 if(body)body.prepend(link);else creek.querySelector("summary")!.after(link);
 const camera=new T.PerspectiveCamera(44,1,.3,570);
 // A, B and S from left to right on the south parapet of the screen house.
 const fixtures=new T.Group();fixtures.name="Ternwater / pump indicators";scene.add(fixtures);
 const base=new T.CylinderGeometry(.26,.28,.28,12),housing=new T.MeshStandardMaterial({color:0x273e42});
 const lens=new T.CylinderGeometry(.19,.19,.38,12);
 const lights=[-51,-48,-45].map(x=>{
  const socket=new T.Mesh(base,housing),lamp=new T.Mesh(lens,new T.MeshBasicMaterial());
  socket.position.set(x,7.03,-25.8);lamp.position.set(x,7.36,-25.8);
  fixtures.add(socket,lamp);return lamp;
 });
 const send=el("Send") as HTMLButtonElement;
 const guide=crew?fieldGuide(root,scene,well,crew,open,()=>actions.saveTrip?.(),face):undefined;
 let setup=!well.run&&!well.field,last="",saved="";
 const text=(id:string,v:string)=>{const e=el(id);if(e.textContent!==v)e.textContent=v};
 const lamps=(state:string,i:number)=>lights[i].material.color.setHex(state==="Running"?0x4fffc3:state==="Offline"?0xff4620:state==="Unknown"?0xffb735:0x50646c);
 function update(){
  if(setup&&well.run&&well.run.finished<0)setup=false;
  const r=setup?undefined:well.run,now=well.now,live=!!r&&now>=r.trip,done=!!r&&r.finished>=0;
  const pending=well.field&&!well.run;
  const row=r||pending?well.row:circuit(design.value,fault.value);
  const key=[now,setup,well.field,bore.value,design.value,fault.value,r?.pressed,saved,well.blocked].join("/");
  if(key===last)return;last=key;
  const traceButton=el("Trace");
  traceButton.hidden=well.blocked||!(well.surface.flow||well.surface.prior||r?.fault==="main");
  if(!traceButton.hidden)text("Trace",well.surface.flow?"Trace overflow · "+format.format(well.surface.flow.report().received/1000)+" L ↗":"View overflow survey ↗");
  const connected=row?.status[2]==="connected",wet=well.raining;
  const active=live&&!done,d=r?well.reading():undefined,water=well.water;
  const rest=!!water?.storms&&!active;
  el("Memory").hidden=!water?.storms;
  if(water?.storms){
   const carried=active?" · Started with "+format.format(water.opening)+" L":
    water.litres===capacity?" · Full":water.lead?" · Lead running":" · Between storms";
   text("History","Storm "+water.storms+carried);
   text("Ledger","Trip · "+format.format(water.pumped)+" L pumped · "+format.format(water.spill)+" L spilled");
   el("Memory").dataset.full=water.litres===capacity?"yes":"no";
  }
  let count=0;
  tiles.forEach((tile,i)=>{
   const source=row?.routes[i]?.[1];
   const state=well.blocked||!source?"Unknown":(live||rest&&r)&&row?.status[i]!=="connected"?"Offline":
     rest&&r?water?.lead&&i<2?"Running":"Standby":!live||i===2&&!well.running?"Standby":"Running";
   if(state==="Running")count++;
   if(tile.dataset.state!==state){tile.dataset.state=state;tile.querySelector("span")!.textContent=state}
   const label=feed(source);
   if(tile.querySelector("small")!.textContent!==label)tile.querySelector("small")!.textContent=label;
   lamps(state,i);
  });
  const litres=water?.litres??0,pct=litres*100/capacity;
  el("Setup").hidden=!setup||well.blocked;el("Report").hidden=!r;
  text("Report",r?titles[r.fault]+" · "+labels[r.name]+(r.bore?" · "+r.bore+" mm":" · Legacy")+" · Peak "+format.format(r.peak)+" L":"");
  text("Source",r?.version===1?"Legacy call · Fixed flow":"Mutiny · Modelled water duty");
  el("Gauge").hidden=!d;
  el("Fill").parentElement!.hidden=!!d;
  if(d){
   const h=55*d.level/3,y=58-h,x=10*h/55;
   el("Water").setAttribute("d",h>0?`M13 58L${13-x} ${y}H${80+x}L80 58Z`:"");
   el("Pipe").setAttribute("d",count?"M32 47V9H102"+(count===2?"M63 47V9":""):"");
   text("Depth",d.level.toFixed(2)+" m · "+(d.net>0?"Rising":d.net<0?"Falling":"Holding"));
   text("Head",d.overflow?"Overflow "+d.overflow.toFixed(1)+" L/s":!count&&r?.fault!=="main"?"Lead starts at "+format.format(restartLitres)+" L":count?"Head "+d.head.toFixed(2)+" m · Loss "+(d.branchLoss+d.mainLoss).toFixed(2)+" m":"No power · No discharge");
   text("Net","Net "+(d.net>0?"+":"")+d.net.toFixed(1)+" L/s · "+count+(count===1?" pump":" pumps"));
  }
  text("Litres",format.format(litres));el("Fill").style.width=pct+"%";
  el("Fill").style.background=pct>=85?"#ff9b68":"#61e3de";
  el("Fill").parentElement!.setAttribute("aria-valuenow",String(litres));
  text("In",active||d?"In "+(d?.inlet??(wet?100:20))+" L/s":"Storage");
  text("Out",d?"Out "+d.out.toFixed(1)+" L/s":active?"Capacity "+count*60+" L/s":"Spill "+format.format(r?.spill??0)+" L");
  text("Rain",wet?"Raining":"Dry");
  let title="",advice="",cta="";
  action.disabled=false;
  const c=crew?.();
  send.hidden=!crew||!setup||well.blocked;
  send.disabled=!c?.driving||!c.flatbed||!c.stopped;
  send.textContent=send.disabled?"Park the dump truck to dispatch":"Drive to site";
  if(well.blocked){
   title="Saved call held";advice="The model or saved figures changed. The original call is kept. No pumps were started.";cta="Unavailable";action.disabled=true;
   for(const [i,t] of tiles.entries()){t.dataset.state="Unknown";t.querySelector("span")!.textContent="Unknown";lamps("Unknown",i)}
  }else if(pending){
   title="Field call · Screen house 01";
   advice="Park in the amber lane. Walk to the cabinet under the 01 sign to start your watch.";
   cta="Cancel dispatch";
  }else if(!r){
   title="Cover a storm shift";advice="When the rain trips the supply, check the pump lights and start the spare before the well fills.";
   if(crew)advice="Drive the dump truck to 01 and start S on foot, or take the pump call here at the desk.";
   if(bore.value==="200")advice="A narrower main adds friction. Start S and watch the level while it rains.";
   cta="Take pump call";
  }else if(done){
   title=r.fault==="main"?(d?.overflow?"Main board out · Overflow":"Main board out · Filling"):water?.lead?"Automatic drawdown":"Between storms · Filling";
   if(!d)title="Shift ended";
   advice=r.fault==="main"?"Trace the spill from 01 or change the outage to bring a duty pump back.":
    "Last shift pumped "+format.format(r.pumped)+" L. The next storm starts with the water here. Start S again when it hits.";
   cta="Change next call";
  }else if(!live){
   title="Watching North Road";advice="Both duty pumps are available. The "+titles[r.fault].toLowerCase()+" will trip when the next shower arrives.";
   if(rest)advice="The well stays in service. The next storm uses the water already here.";
   cta="Storm in "+Math.ceil((r.trip-now)/60)+" s";action.disabled=true;
  }else{
   const rising=d&&d.net>0;
   title=well.running?(rising?"Spare running · Still rising":litres?"Spare running · Drawing down":"Spare running · Level held"):titles[r.fault]+" tripped";
   advice=well.running?(rising?"Both pumps share the main. Even together they cannot keep up with the rain.":"Pump S has power. Keep it running through the rain."):
    r.pressed<0?(wet?"Check the supply to S. Watch the outflow when it starts.":"Rain stopped. Start the spare to drain the well faster."):
    row?.status[2]==="unknown"?"No supply cable to S. Start refused. Its power is unknown.":
    r.fault==="main"?"The main board feeds every connected pump. No supply remains.":"The spare is on the failed feeder. Start refused.";
   cta=r.pressed<0?"Start spare pump":well.running?"S online · Automatic stop":"Start refused · No supply";
   action.disabled=r.pressed>=0;
  }
  if(well.field&&r&&!done&&r.pressed<0&&!atPanel(c)){
   action.disabled=true;cta="Local control only";advice="Return on foot to the cabinet under the 01 sign with the truck parked in the bay.";
  }
  text("Call",title);text("Advice",advice);text("Action",cta);
  el("Save").hidden=!actions.saveTrip;text("Note",saved||(actions.saveTrip?"Same trip · North Road":"Practice · No trip save"));
 }
 function open(){
  if(dialog.open)return;
  if(!canOpen()){link.textContent="Park first · Ternwater";return}
  trace(false);release();creek.open=false;
  setup=!well.run&&!well.field;saved="";last="";
  if(well.row){design.value=well.row.name;fault.value=well.row.fault;bore.value=String(well.run?.bore??250)}
  root.classList.add("ternOpen");dialog.showModal();update();box.scrollTop=0;
 }
 function close(){dialog.close();root.classList.remove("ternOpen");release()}
 link.onclick=e=>{e.preventDefault();open()};
 el("Back").onclick=close;
 dialog.oncancel=e=>{e.preventDefault();close()};
 const key=(e:KeyboardEvent)=>{if(dialog.open)e.stopImmediatePropagation()};
 window.addEventListener("keydown",key,true);
 el("Save").onclick=()=>{saved=actions.saveTrip?.()??"";last="";update()};
 bore.onchange=design.onchange=fault.onchange=update;
 send.onclick=()=>{
  if(!setup||!crew||!well.send(design.value,fault.value,crew(),Number(bore.value)))return;
  setup=false;last="";actions.saveTrip?.();close();guide?.draw();
 };
 action.onclick=()=>{
  if(well.field&&!well.run){well.cancel();setup=true;actions.saveTrip?.()}
  else if(setup){if(well.arm(design.value,fault.value,Number(bore.value)))setup=false}
  else if(well.run&&well.run.finished>=0)setup=true;
  else well.request(crew?.());
  saved="";last="";update();
 };
 let lastMark="initial";
 function draw(){
  guide?.draw();overlay.draw(dialog.open&&!survey.panel.hidden);
  const mark=well.mark();
  if(mark!==lastMark||dialog.open){
   lastMark=mark;
   if(!dialog.open)setup=!well.run&&!well.field;
   if(dialog.open||well.run)update();
   const r=well.run;
   link.textContent=well.blocked?"Ternwater · Call held":well.field&&!r?"Ternwater · Dispatched":!r?"Ternwater · Pump call":r.finished>=0?"Ternwater · "+format.format(well.water!.litres)+" L":
    well.now<r.trip?"Ternwater · On call":well.running?"Ternwater · S online":"Ternwater · Supply tripped";
  }
  if(!dialog.open)return false;
  const w=innerWidth,h=innerHeight,portrait=w<=675&&h>=w;
  if(!survey.panel.hidden){
   survey.update();survey.camera(camera,w,h,portrait);
  }else{
  camera.aspect=w/h;camera.fov=portrait?68:43;
  camera.position.set(-38,15,-9);camera.lookAt(-48,4,-31);
  const rect=box.getBoundingClientRect();
  camera.setViewOffset(w,h,portrait?0:-rect.right*.48,portrait?(h-rect.top)*.49:0,w,h);
  camera.updateProjectionMatrix();
  }
  if(renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  renderer.setViewport(0,0,w,h);renderer.shadowMap.needsUpdate=true;
  scene.getObjectByName("Sky")?.position.copy(camera.position);
  // Portrait framing raises the survey camera above the usual fog range.
  const mist=scene.fog instanceof T.FogExp2?scene.fog:undefined,density=mist?.density;
  if(mist&&!survey.panel.hidden)mist.density=Math.min(mist.density,.22/camera.position.y);
  try{renderer.render(scene,camera)}finally{if(mist)mist.density=density!}
  return true;
 }
 return {draw,open,get active(){return dialog.open},dispose(){
  if(dialog.open)close();window.removeEventListener("keydown",key,true);dialog.remove();link.remove();
  overlay.dispose();guide?.dispose();fixtures.removeFromParent();base.dispose();housing.dispose();lens.dispose();lights.forEach(l=>l.material.dispose());
 }};
}
