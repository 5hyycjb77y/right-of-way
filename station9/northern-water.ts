import bands from "./rain-bands.json";
import terrain from "./northern-routing.json";
import {runoff,type RunoffState} from "./runoff";
import {sha256Text} from "./flood-engine/hash.mjs";
import type {Plan} from "./ternwater";

// checks/northern-terrain.mjs derives the routing bins from the actual hill.
// The routing digest also binds the inlet, speeds and detention assumption.
const model=sha256Text(JSON.stringify(terrain));
export const northernWater=(start=0,split=false)=>runoff(model,terrain.areaM2,terrain.detentionS,terrain.travelSecondsAndAreaM2,start,split?bands:[]);

// Integrate the same piecewise clock as waterSlice, including partial dry
// stretches on both sides of the rain. No replay of historical storms.
export function elapsed(tick:number,plan:Plan){
 const cycle=Math.floor(tick/7200),local=tick%7200,{start,duration}=plan(cycle);
 const wet=Math.max(0,Math.min(local-start,duration));
 return cycle*2400+Math.floor(wet*(600/duration)+1e-8)+Math.floor((local-wet)*(1800/(7200-duration))+1e-8);
}
export function seal(h:RunoffState,seed:number,tick:number){
 return sha256Text(JSON.stringify([seed,tick,h]));
}

export function hillGauge(panel:HTMLDetailsElement,actions:{saveTrip?:()=>string}){
 const box=panel.ownerDocument.createElement("details");
 box.id="hillGauge";
 box.innerHTML=`<style>
 #creek:has(>#hillGauge[open])>:not(summary,style,#hillGauge),#creekBody:has(>#hillGauge[open])>:not(#hillGauge){display:none!important}
 #free #xlPanels #hillGauge summary{width:100%!important}
 #hillGauge{grid-column:1/-1;margin-top:5px;border:1px solid #436c79;border-radius:8px;background:#102d38;padding:0 8px;color:#e6faf9;font-variant-numeric:tabular-nums}
 #hillGauge summary{cursor:pointer;color:#8cf2dd;font-weight:650;min-height:22px}
 #free #hillGauge section{display:grid;grid-template-columns:1fr auto;gap:5px;font-size:13px;text-align:left}
 #hillGauge b{text-align:right}
 #hillGauge .hillStrip{display:flex;height:7px;border-radius:5px;overflow:hidden;margin:9px 0;background:#294553}
 #hillGauge .hillStrip i{height:100%}
 #hillGauge .hillNote{font:12px/1.35 system-ui;text-align:left;color:#bdd5dc}
 #free #hillGauge button{display:block;position:static;width:100%;min-height:44px;margin:8px 0 0;color:#102b32;background:#82e5d4;border-radius:6px;font-weight:bold}
 #hillGauge output{display:block;text-align:center;font-size:12px;color:#ffdb91}
 </style><summary>Headwaters · <span></span></summary>
 <div class="hillNote">Northern hills · 26.62 ha<br>At the fence · E −114, N 470</div>
 <div class="hillStrip" aria-hidden="true"><i style="background:#acbbcf"></i><i style="background:#ffcc82"></i><i style="background:#8cf2dd"></i></div>
 <section>Rain on hills<b></b><span style="color:#acbbcf">Soaked in</span><b></b>
 <span style="color:#ffcc82">On the way</span><b></b><span style="color:#8cf2dd">Reached creek</span><b></b></section>
 <p class="hillNote">Trip totals. Rain waits 30 seconds before travelling downhill. The spring flows separately.</p>
 <button type="button">Save trip</button><output></output>`;
 panel.append(box);
 const rate=box.querySelector("summary span")!,rows=box.querySelectorAll("b"),strip=box.querySelectorAll("i");
 const keep=box.querySelector("button")!,receipt=box.querySelector("output")!;
 // Save is attached after the drive has restored the water, possibly before
 // another tick runs. Refresh on opening even when the clock is stopped.
 box.ontoggle=()=>{keep.hidden=!actions.saveTrip;receipt.textContent=""};
 keep.onclick=()=>{receipt.textContent=actions.saveTrip?.()??""};
 const volume=new Intl.NumberFormat("en-CA",{maximumFractionDigits:0});
 return (hill:ReturnType<typeof northernWater>)=>{
  const {rate:q,rain,loss,detained,moving,sent}=hill.books();
  rate.textContent=(q>0&&q<100000?"<0.1":(q/1e6).toFixed(1))+" L/s";
  const parts=[rain,loss,detained+moving,sent];
  parts.forEach((v,i)=>{
   rows[i].textContent=(v&&v<1e6?"<1":volume.format(v/1e6))+" L";
   if(i)strip[i-1].style.width=(rain?100*v/rain:0)+"%";
  });
 };
}
