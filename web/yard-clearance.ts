import {survey,rigs,type Survey} from "../prix/course";

const cache:Partial<Record<"works"|"bell",Survey>>={};
function getSurvey(bell:boolean):Survey{
 const key=bell?"bell":"works";
 return cache[key]??=survey(bell);
}

export function renderYardClearance(container:HTMLElement,initialBell=false){
 let bell=initialBell;
 function draw(){
  const fit=getSurvey(bell);
  const cols=bell?["Low bay","Hatch","Rail"]:["Low bay","Needle","Rack"];
  const rows=rigs.slice(0,5).map(d=>{
   const cells=fit.cuts.map(i=>{
    const state=fit.table[d.type][i][0].state;
    const cls=state==="clear"?"c-fit":state==="blocked"?"c-block":"c-hold";
    const label=state==="clear"?"Fits":state==="blocked"?"Blocked":"Hold";
    return `<td class="${cls}">${label}</td>`;
   }).join("");
   return `<tr><td>${d.name}</td>${cells}</tr>`;
  }).join("");
  container.innerHTML=
   `<div class="sheet-row" style="margin-bottom:8px">`+
   `<button type="button" data-c-track="works" aria-pressed="${!bell}" style="${!bell?"border-color:var(--amber);color:#fff5e6":""}">Works circuit</button>`+
   `<button type="button" data-c-track="bell" aria-pressed="${bell}" style="${bell?"border-color:var(--amber);color:#fff5e6":""}">First Bell</button>`+
   `</div>`+
   `<table><thead><tr><th>Rig at grid</th><th>${cols[0]}</th><th>${cols[1]}</th><th>${cols[2]}</th></tr></thead><tbody>${rows}</tbody></table>`+
   `<p class="small" style="margin:8px 0 0;color:#9eb5c4">Swept-path clearance from The Works yard model. Fits clears with 60 mm margin; Hold has tight headroom.</p>`;
  for(const btn of container.querySelectorAll<HTMLButtonElement>("[data-c-track]")){
   btn.onclick=()=>{
    const next=btn.dataset.cTrack==="bell";
    if(next!==bell){bell=next;draw()}
   };
  }
 }
 draw();
}
