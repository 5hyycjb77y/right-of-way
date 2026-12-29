// SPDX-License-Identifier: Apache-2.0
import type {mountDitch} from "./ditch-view";
import {X,roads,radius} from "./creek-grade";
import type {Unit} from "../machines/free";
import {stages,twoBasins} from "./two-basins";
import type {Retention} from "./ditch-retention";
export type ReadDitch=ReturnType<typeof mountDitch>["inspect"];

// Clip each linear triangle at zero water head. All its positive corners
// must have the same label. The full precision mask precedes optical grain.
function footprint(ctx:CanvasRenderingContext2D,r:ReturnType<ReadDitch>,label:number){
 const {points,faces,values,kind}=r;
 const px=(x:number)=>295+8.25*(x-X),py=(n:number)=>278-12*n;
 ctx.beginPath();
 for(const {a,b,c} of faces){
  if((kind[a]||kind[b]||kind[c])!==label)continue;
  let first=true;
  function plot(x:number,n:number){
   if(first)ctx.moveTo(px(x),py(n));else ctx.lineTo(px(x),py(n));
   first=false;
  }
  function edge(i:number,j:number){
   const p=points[i],q=points[j],h=values[i],k=values[j];
   if(h>0)plot(p.easting,p.northing);
   if((h>0)!==(k>0)){
    const t=h/(h-k);
    plot(p.easting+(q.easting-p.easting)*t,p.northing+(q.northing-p.northing)*t);
   }
  }
  edge(a,b);edge(b,c);edge(c,a);ctx.closePath();
 }
 ctx.fillStyle=label===1?"#59e4da":"#ffbf62";
 ctx.fill();
 // Keep the last slivers visible at phone width. The outlines are
 // symbolic, never used to calculate the counts.
 ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=1.6;ctx.stroke();
}

function section(ctx:CanvasRenderingContext2D,s:ReturnType<typeof twoBasins>){
 const y=(h:number)=>270-h,ground=[200,0,s.crest,0,200];
 function profile(){
  ctx.beginPath();
  ground.forEach((h,i)=>ctx.lineTo(15+140*i,y(h)));
 }
 ctx.fillStyle="#102932";ctx.fillRect(0,0,590,316);
 profile();ctx.lineTo(575,315);ctx.lineTo(15,315);ctx.closePath();
 ctx.fillStyle="#765d42";ctx.fill();ctx.strokeStyle="#c8af78";ctx.lineWidth=5;ctx.stroke();
 ctx.save();profile();ctx.lineTo(575,0);ctx.lineTo(15,0);ctx.closePath();ctx.clip();
 for(const [i,h] of [s.left,s.right].entries()){
  if(!h)continue;
  const x=15+280*i;
  ctx.fillStyle=s.linked||i===Number(s.rain)?"#3fccc4":"#ffbf62";
  ctx.fillRect(x,y(h),280,h);
  ctx.fillStyle="#d1fff6";ctx.fillRect(x,y(h),280,4);
 }
 ctx.restore();
 ctx.textAlign="center";ctx.font="bold 26px system-ui";ctx.fillStyle="#fff0c9";
 ctx.fillText("Ridge "+s.crest+" mm",295,34);
 ctx.setLineDash([6,6]);ctx.strokeStyle="#f9dca0";ctx.lineWidth=2;
 ctx.beginPath();ctx.moveTo(295,44);ctx.lineTo(295,y(s.crest));ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle="#eff8fa";ctx.fillText("A · "+s.left+" mm",142,118);ctx.fillText("B · "+s.right+" mm",448,118);
 ctx.font="600 22px system-ui";ctx.fillText("Section · height exaggerated",295,303);
}

// A field shortcut to the same portable pump. The truck delivers it and
// can leave. The retained-water ledger still owns all transfers and stops.
function pumperAt(units:readonly Unit[]){
 const u=units.find(u=>u.t==="pumper");
 if(!u)return;
 const x=u.c.pose.x/1000-X,y=u.c.pose.y/1000-roads[3];
 // Game staging area on the approaches. Stay clear of the crossing itself.
 if(!(Math.abs(x)>=12&&Math.abs(x)<=32&&Math.abs(y)<=radius(roads[3])))return;
 const side=(y>=0?"N":"S")+(x<0?"W":"E");
 const hint=u.c.v!==0?"Stop the Pumper":u.q.shutterTail!==1||u.targets.shutterTail!==undefined?
  "Pumper · Pit stop → Roll-up Tail":"";
 return {side,hint};
}
export function ditchSurvey(panel:HTMLDetailsElement,read:ReadDitch[],pools?:Retention,actions:{saveTrip?:()=>string}={},units:()=>readonly Unit[]=()=>[]){
 const el=panel.ownerDocument.createElement("details");
 el.id="ditchSurvey";
 el.innerHTML=`<style>
 #creek:has(>#ditchSurvey[open])>:not(summary,style,#ditchSurvey),#creekBody:has(>#ditchSurvey[open])>:not(#ditchSurvey){display:none!important}
 #creek:has(#ditchSurvey[open]){width:min(290px,82vw)}
 #ditchSurvey{grid-column:1/-1;min-width:0;margin:5px 0;padding:6px 9px;background:#102932;border:1px solid #42656a;border-radius:8px}
 #ditchSurvey summary{font-weight:650;color:#fff1ca;cursor:pointer}
 #ditchSurvey canvas{display:block;width:100%;margin:6px 0;border-radius:5px}
 #ditchSurvey select{box-sizing:border-box;width:100%;font:inherit;font-size:16px;background:#1e4049;color:white;border:1px solid #59787c;border-radius:6px;padding:6px;margin-top:5px}
 #ditchSurvey small{display:block;line-height:1.35;color:#c1d5d8}
 #ditchSurvey strong{display:inline-block;font-size:14px;font-variant-numeric:tabular-nums;margin-bottom:4px}
 #ditchSurvey #basinControls[hidden]{display:none}
 #free #creek #ditchSurvey #ridge{position:static;display:block;box-sizing:border-box;width:100%;padding:0;margin:0;min-height:34px;accent-color:#ffbf62;touch-action:pan-y}
 #ditchSurvey #basinControls{color:#ffe6ac;font:600 13px/1.35 system-ui;text-align:center}
 #ditchSurvey #basinStage{margin:5px 0}
 #ditchSurvey #pondOps[hidden],#creek #pondOps button[hidden]{display:none!important}
 #ditchSurvey #pondOps{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:4px}
 #pondOps select,#pondOps output{grid-column:1/-1}
 #ditchSurvey #pondOps select{margin:0;font-size:14px}
 #creek #pondOps button{position:static;display:block;margin:0;font:600 13px system-ui;min-height:36px;padding:5px;border-radius:5px}
 #creek #pumpDitch{background:#ffca79}
 #creek #pumpDitch:disabled{opacity:.56}
 #creek #pondOps #deployDitch{grid-column:1/-1;background:#aaf4df;min-height:44px}
 #ditchSurvey #ditchCall{display:block;font:600 13px/1.4 system-ui;color:#ffda94}
 #ditchSurvey #ditchCall:empty{display:none}
 #pondOps output{font:600 13px system-ui;color:#abf7de}
 #pondOps output:empty{display:none}
 #free #creek #ditchSurvey small:first-of-type{display:block}
 #creekBody #ditchSurvey summary{display:flex;align-items:center;justify-content:center;font-size:14px}
 #creekBody #ditchSurvey summary:before{content:"▸";margin-right:6px}
 #creekBody #ditchSurvey[open] summary:before{content:"▾"}
 </style>
 <summary>North Road · Ditch survey</summary>
 <select aria-label="Survey view">
 <option value="live">Live rain &amp; drainage</option>
 <option value="basins">Two basins</option>
 ${[0,1,3,6,12,40,90].map(mm=>'<option value="'+mm+'">Try '+mm+' mm</option>').join("")}</select>
 <div id="basinControls" hidden>
 <select id="basinStage" aria-label="Water history">${stages.map((label,i)=>'<option value="'+i+'">'+label+'</option>').join("")}</select>
 <span>Move the ridge · 70–130 mm</span>
 <input id="ridge" type="range" min="70" max="130" step="1" value="100" aria-label="Ridge height in millimetres">
 </div>
 <canvas width="590" height="316" role="img" aria-label="Plan of four ditches, north up"></canvas>
 <strong style="color:#59e4da"></strong> · <strong style="color:#ffbf62"></strong>
 <small></small><small style="margin-top:5px">A link reaches the creek lip. Rain can fill a pocket behind a ridge. Trial depths only change this diagram.</small>
 <span id="ditchCall"></span>
 <div id="pondOps" hidden><select aria-label="Portable pump intake"></select>
 <button id="pumpDitch">Pump to creek</button><button id="keepDitch">Save trip</button>
 <button id="deployDitch" type="button" hidden></button>
 <output aria-live="polite"></output></div>`;
 panel.querySelector("summary")!.after(el);
 const pick=el.querySelector("select")!,canvas=el.querySelector("canvas")!,note=el.querySelector("small")!;
 const [connected,alone]=Array.from(el.querySelectorAll("strong"));
 const controls=el.querySelector<HTMLElement>("#basinControls")!,step=el.querySelector<HTMLSelectElement>("#basinStage")!,ridge=el.querySelector<HTMLInputElement>("#ridge")!;
 const help=el.querySelectorAll("small")[1],initialHelp=help.textContent;
 const ops=el.querySelector<HTMLElement>("#pondOps")!,intake=ops.querySelector("select")!;
 const [pump,keep]=Array.from(ops.querySelectorAll("button")),receipt=ops.querySelector("output")!;
 const deploy=ops.querySelector<HTMLButtonElement>("#deployDitch")!,call=el.querySelector<HTMLElement>("#ditchCall")!;
 deploy.onclick=()=>{
  if(!pools||pools.pump>=0||deploy.hidden||ops.hidden||panel.hidden||!panel.open||!el.open||pick.value!=="live")return;
  const truck=pumperAt(units());
  if(!truck||truck.hint||truck.side!==deploy.dataset.side||read.some(fn=>fn().level>.0001)){render();return}
  const i=pools.banks.findIndex(b=>b.side===truck.side&&b.total()>0);
  if(i<0){render();return}
  pools.select(i);
  receipt.textContent=truck.side+" · Portable pump deployed";
  render();
 };
 for(const b of pools?.banks??[])intake.append(panel.ownerDocument.createElement("option"));
 const litres=(v:number)=>(v/1e6).toFixed(2)+" L";
 pump.onclick=()=>{
  if(!pools)return;
  pools.select(pools.pump<0?intake.selectedIndex:-1);
  receipt.textContent="";render();
 };
 keep.onclick=()=>{receipt.textContent=actions.saveTrip?.()??""};
 intake.onchange=render;
 let last="";
 function render(){
  if(!panel.open||!el.open||panel.hidden)return;
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  controls.hidden=pick.value!=="basins";
  ops.hidden=true;deploy.hidden=true;call.textContent="";
  if(!controls.hidden){
   const s=twoBasins(Number(ridge.value),Number(step.value));
   section(ctx,s);
   connected.textContent="A "+s.a.toFixed(2)+" L";alone.textContent="B "+s.b.toFixed(2)+" L";
   connected.style.color=s.rain&&!s.linked?"#ffbf62":"#59e4da";
   alone.style.color=s.linked||s.rain?"#59e4da":"#ffbf62";
   note.textContent=s.linked?"Water crosses the ridge.":s.retained?"B holds water after A falls.":s.rain?"Local rain fills B alone.":s.left===s.crest?"Water just touches the ridge.":"No water crossed the ridge.";
   help.textContent="Trial only. Draining starts after filling A to 101 mm. Volumes use the settled surface.";
   canvas.setAttribute("aria-label","Ridge "+s.crest+" mm. A "+s.left+" mm. B "+s.right+" mm. "+note.textContent);
   return;
  }
  help.textContent=initialHelp;connected.style.color="#59e4da";alone.style.color="#ffbf62";
  const trial=pick.value==="live"?undefined:Number(pick.value)/1000;
  ctx.fillStyle="#203c3f";ctx.fillRect(0,0,590,316);
  ctx.fillStyle="#345249";
  for(const y of [26,218])for(const x of [0,361])ctx.fillRect(x,y,229,72);
  ctx.fillStyle="#174f63";ctx.fillRect(232,0,126,316);
  ctx.fillStyle="#44515b";ctx.fillRect(0,106,590,104);
  ctx.strokeStyle="#a7b1ad";ctx.lineWidth=2;
  for(const y of [113,203]){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(590,y);ctx.stroke()}
  ctx.fillStyle="#e3efed";ctx.font="bold 24px system-ui";ctx.textAlign="center";
  ctx.fillText("NORTH ROAD",295,167);ctx.fillText("W",28,167);ctx.fillText("E",562,167);
  ctx.fillStyle="#9bd0dc";ctx.font="600 21px system-ui";ctx.fillText("CREEK",295,69);
  let joined=0,isolated=0;
  const levels:number[]=[];
  for(const fn of read){
   const r=fn(trial);
   levels.push(r.level);joined+=r.joined;isolated+=r.isolated;
   if(r.joined)footprint(ctx,r,1);
   if(r.isolated)footprint(ctx,r,2);
  }
  connected.textContent=joined+" linked";
  alone.textContent=isolated+" isolated";
  const range=Array.from(new Set(levels.map(n=>(1000*n).toFixed(1)))).sort((a,b)=>Number(a)-Number(b));
  const dry=levels.every(v=>v<=.0001);
  const truck=trial===undefined&&pools?.pump===-1?pumperAt(units()):undefined;
  if(truck&&pools){
   const bank=pools.banks.find(b=>b.side===truck.side);
   if(bank){
    call.textContent=truck.hint||(!dry?"Wait for runoff to drain":!bank.total()?truck.side+" ditch · No water held":"");
    if(!call.textContent){
     deploy.dataset.side=bank.side;deploy.hidden=false;
     deploy.textContent="Deploy from Pumper · "+bank.side+" · "+litres(bank.total());
    }
   }
  }
  note.textContent=(trial===undefined?"Live":"Trial")+" · "+range.join("–")+" mm · Mutiny Civil grade";
  if(trial===undefined&&pools&&(pools.total()||pools.pumped)){
   note.textContent=litres(pools.total())+" held · "+litres(pools.pumped)+" pumped";
   help.textContent=dry?"Portable pump · 0.05 L/s to creek":"Runoff · "+range.join("–")+" mm · Mutiny Civil grade";
   ops.hidden=!dry&&pools.pump<0;
   if(!ops.hidden){
    pools.banks.forEach((b,i)=>{intake.options[i].text=b.side+" ditch · "+litres(b.total())});
    if(pools.pump>=0)intake.selectedIndex=pools.pump;
    intake.disabled=pools.pump>=0;
    pump.textContent=intake.disabled?"Stop pump":"Pump to creek";
    pump.disabled=!intake.disabled&&!pools.banks[intake.selectedIndex]?.total();
    keep.hidden=!actions.saveTrip;
   }else receipt.textContent="";
  }
  canvas.setAttribute("aria-label","Four North Road ditches, north up. "+joined+" wet areas linked to the creek lip, "+isolated+" isolated.");
 }
 pick.onchange=render;
 step.onchange=ridge.oninput=render;
 el.ontoggle=render;
 panel.addEventListener("toggle",render);
 return (a:number,b:number)=>{
  if(!panel.open||!el.open||pick.value!=="live")return;
  const truck=pumperAt(units());
  const key=a+"/"+b+"/"+pools?.total()+"/"+pools?.pump+"/"+pools?.pumped+"/"+truck?.side+"/"+truck?.hint;
  if(key!==last){last=key;render()}
 };
}
