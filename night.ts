// Read-only lobby rehearsal. No match, motion command or referee imports.
import light from "./results/night/light.json";
import noise from "./results/night/noise.json";
export function setupNight(button:HTMLElement){
 const dialog=document.createElement("dialog");dialog.id="nightPanel";
 dialog.setAttribute("aria-labelledby","nightTitle");
 dialog.innerHTML=`<div class="nightHead"><div><div class="eyebrow">THE WORKS · NIGHT SHIFT</div><h2 id="nightTitle">Night readiness</h2></div><button id="nightClose">Done</button></div>
 <p>Rehearse two changes at the rail spur. All targets are game rules. These estimates never open a crossing or change the referee’s decision.</p>
 <div class="nightGrid">
 <section><h3>Borrow a Pool of Light</h3><small>Coupling pocket · 30 lx game rule</small>
 <output id="nightLux"></output><div class="nightBar"><span></span></div>
 <label>Tower placement<select id="nightTower"><option>Parked at the rail spur</option><option>Re-aim only</option><option>Move and re-aim</option><option>Move with glare</option></select></label>
 <p id="nightAim"></p></section>
 <section><h3>The Bell You Can’t Hear</h3><small>Crossing · +5 dB game rule</small>
 <output id="nightDb"></output><div class="nightBar"><span></span></div>
 <label>Warning setup<select id="nightBell"><option>20 m away</option><option>Bring bell to 8 m</option><option>8 m · louder crusher</option></select></label>
 <p id="nightCaption" role="status" aria-live="polite"></p></section></div>
 <details><summary>All 18 lighting tasks and 10 noise routes</summary><p>Lighting uses the lower estimate for allocated towers. Missing allocations stay unassessed. Route levels are model upper bounds. All thresholds are game rules.</p><div id="nightRows"></div></details>
 <p class="small">Scenario estimates only. No occupational exposure, glare or site compliance assessment.</p>`;
 document.body.append(dialog);
 const item=(id:string)=>dialog.querySelector("#"+id)! as HTMLElement;
 const tower=item("nightTower") as HTMLSelectElement,bell=item("nightBell") as HTMLSelectElement;
 function meter(id:string,n:number,target:number,pass:boolean,unit:string){
  const out=item(id);
  out.textContent=(pass?"◆ Target met":"△ Review")+"   ·   "+(unit==="dB"&&n>0?"+":"")+n.toFixed(1)+" "+unit;
  out.dataset.ready=String(pass);
  (out.nextElementSibling!.firstElementChild as HTMLElement).style.width=Math.max(1,Math.min(100,n/(target*2)*100))+"%";
 }
 function update(){
  const l=[light.event.before,light.event.headingOnly,light.event.after,light.glareControl][tower.selectedIndex]!;
  const b=[noise.event.before,noise.event.after,noise.event.alternateReferenceSensitivity.after][bell.selectedIndex]!;
  const lit=l.gameGate==="pass",heard=b.gameGate==="pass";
  meter("nightLux",l.idealTowerLowerLuxDerived!,l.targetLuxGameRule,lit,"lx");
  meter("nightDb",b.deltaDbADerived,b.gameTargetDb,heard,"dB");
  item("nightAim").textContent=["Move the tower closer to the coupling pocket.","Aiming alone leaves the pocket too dim.","Tower moved to the pocket and aimed at 35°.","The light reaches the pocket but glare faces the crew."][tower.selectedIndex]!;
  item("nightCaption").textContent="← West · Crossing bell "+(heard?"audible. Wait for the arms to open.":"masked. Wait or reroute via the south road.");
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
