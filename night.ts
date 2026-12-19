// Read-only lobby rehearsal. No match, motion command or referee imports.
import light from "./results/night/light.json";
import noise from "./results/night/noise.json";
export function setupNight(button:HTMLElement){
 const dialog=document.createElement("dialog");dialog.id="nightPanel";
 dialog.setAttribute("aria-labelledby","nightTitle");
 // Night is opened on demand; keep its CSS out of the initial menu response.
 dialog.innerHTML=`<div class="nightHead"><div><div class="eyebrow">THE WORKS · NIGHT SHIFT</div><h2 id="nightTitle">Night setup</h2></div><button id="nightClose">Back</button></div>
 <p>Try both changes. They won’t open a crossing or change the referee’s call.</p>
 <div class="nightGrid">
 <section aria-labelledby="nightLightTitle">
 <h3 id="nightLightTitle">Light the coupling area</h3>
 <p>Keep the beam off the crew.</p>
 <label>Light tower<select id="nightTower"><option>Leave it at the rail spur</option><option>Aim it from the rail spur</option><option>Move it closer and aim it</option><option>Move it closer, facing the crew</option></select></label>
 <p id="nightAim" class="nightHint"></p>
 <div class="nightResult" aria-live="polite" aria-atomic="true">
 <small>Game rule</small><output id="nightLux" for="nightTower" aria-live="off"></output><div class="nightBar" aria-hidden="true"><span></span></div>
 <p id="nightLightResult"></p></div>
 </section>
 <section aria-labelledby="nightBellTitle">
 <h3 id="nightBellTitle">Make the bell easier to hear</h3>
 <p>Yard noise competes with the west bell.</p>
 <label>Crossing bell<select id="nightBell"><option>Leave it 20 m away</option><option>Move it to 8 m away</option><option>8 m away, with a louder crusher</option></select></label>
 <p id="nightBellHint" class="nightHint"></p>
 <div class="nightResult" aria-live="polite" aria-atomic="true">
 <small>Game rule</small><output id="nightDb" for="nightBell" aria-live="off"></output><div class="nightBar" aria-hidden="true"><span></span></div>
 <p id="nightCaption"></p></div>
 </section></div>
 <details><summary>All 18 lighting tasks and 10 noise routes</summary><p>Lighting uses the lower estimate for allocated towers. Missing allocations stay unassessed. Route levels are model upper bounds. All thresholds are game rules.</p><div id="nightRows"></div></details>
 <p class="small">Scenario estimates only. No occupational exposure, glare or site compliance assessment.</p>`;
 const styles=document.createElement("style");styles.textContent=`
#nightPanel{width:min(750px,94vw);max-height:91vh;overflow:auto;color:#f4f1e8;background:#0c1822;border:1px solid #587080;border-radius:9px;padding:clamp(18px,3vw,34px);font-size:calc(15px * var(--access-text,1))}
#nightPanel::backdrop{background:#030d16ca}
#nightPanel h2{margin:8px 0 0;font-size:2.25em;letter-spacing:-.04em}
#nightPanel p,#nightPanel small{color:#c6d1d9;font-size:.95em;line-height:1.45;max-width:none}
.nightHead{display:flex;justify-content:space-between;gap:10px;align-items:center}
#nightPanel>.nightHead+p{margin:8px 0 14px}
.nightGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr));gap:12px}
.nightGrid section{display:grid;align-content:start;gap:8px;min-width:0;padding:clamp(12px,2.5vw,17px);background:#1a2a39;border:1px solid #8294a242;border-radius:6px}
.nightGrid h3{font-size:1.16em;margin:0}.nightGrid section p{margin:0}
.nightGrid label{display:block;font-weight:700}.nightGrid select{display:block;width:100%;min-height:44px;margin-top:6px;padding:8px;font-size:1em}
#nightPanel .nightHint{color:#e5edf3}
.nightResult{display:grid;gap:6px;padding:10px;background:#101e29;border-radius:4px}
.nightResult small{font:700 .75em/1.35 ui-monospace,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase}
.nightGrid output{display:block;color:#ffc081;font-weight:bold;font-variant-numeric:tabular-nums}
.nightGrid output[data-ready=true]{color:#96ebda}
.nightBar{background:#485966;height:6px;position:relative;margin:2px 0 4px;border-radius:3px}.nightBar:after{content:"";position:absolute;top:-3px;bottom:-3px;left:50%;border-left:2px solid white}
.nightBar span{background:#ffac6a;height:100%;display:block;border-radius:3px}.nightGrid output[data-ready=true]+.nightBar span{background:#66ceba}
#nightPanel summary{padding:16px 0;cursor:pointer}#nightRows>div{display:flex;justify-content:space-between;gap:6px;padding:8px 0;border-top:1px solid #354958;font-size:.9em}#nightRows span{text-align:right}
`;dialog.prepend(styles);
 document.body.append(dialog);
 const item=(id:string)=>dialog.querySelector("#"+id)! as HTMLElement;
 const tower=item("nightTower") as HTMLSelectElement,bell=item("nightBell") as HTMLSelectElement;
 function text(id:string,value:string){
  const el=item(id);
  if(el.textContent!==value)el.textContent=value;
 }
 function meter(id:string,n:number,target:number,pass:boolean,unit:"lux"|"dB"){
  const out=item(id),signed=(value:number)=>unit==="dB"&&value>0?"+"+value:value;
  text(id,`Needs ${signed(target)} ${unit} · You have ${unit==="dB"&&n>0?"+":""}${n.toFixed(1)} ${unit}`);
  out.dataset.ready=String(pass);
  (out.nextElementSibling!.firstElementChild as HTMLElement).style.width=Math.max(1,Math.min(100,n/(target*2)*100))+"%";
 }
 function update(){
  const l=[light.event.before,light.event.headingOnly,light.event.after,light.glareControl][tower.selectedIndex]!;
  const b=[noise.event.before,noise.event.after,noise.event.alternateReferenceSensitivity.after][bell.selectedIndex]!;
  const lit=l.gameGate==="pass",heard=b.gameGate==="pass";
  meter("nightLux",l.idealTowerLowerLuxDerived!,l.targetLuxGameRule,lit,"lux");
  meter("nightDb",b.deltaDbADerived,b.gameTargetDb,heard,"dB");
  text("nightAim",["Try moving the tower closer and aiming it at the work area.","Move the tower closer. Aiming from here isn’t enough.","The tower is closer and aimed at 35°.","Aim the tower away from the crew."][tower.selectedIndex]!);
  text("nightLightResult",lit?"Light target met.":l.glareHeadsJudgement.length?"Bright enough, but glare faces the crew.":"Not enough light.");
  text("nightBellHint",["Try moving the bell closer.","The bell is now 8 m away.","Compare this with the quieter crusher setup."][bell.selectedIndex]!);
  text("nightCaption",heard?"Bell target met. Wait for the crossing arms to open.":"Yard noise masks the bell. Wait or take the south road.");
  button.textContent=lit&&heard?"◆ Night readiness · two targets met":"△ Night readiness · review";
 }
 tower.onchange=bell.onchange=update;
 function row(title:string,reading:string){
  const line=document.createElement("div"),value=document.createElement("span");
  line.append(title);value.textContent=reading;line.append(value);item("nightRows").append(line);
 }
 for(const z of light.zones)row(z.label,z.gameGate==="not-assessed"?"— Not assessed":(z.gameGate==="pass"?"◆ Met":"△ Review")+" · "+z.idealTowerLowerLuxDerived?.toFixed(1)+" / "+z.targetLuxGameRule+" lx");
 for(const r of noise.routes)row(r.label,(r.gameGate==="above-screen"?"△ Review":"◆ Within target")+" · "+r.modelUpperDbADerived.toFixed(1)+" / "+r.screenDbAGameRule+" dBA");
 button.onclick=()=>{dialog.showModal();item("nightClose").focus()};
 item("nightClose").onclick=()=>dialog.close();
 dialog.addEventListener("close",()=>button.focus());update();
 return dialog;
}
