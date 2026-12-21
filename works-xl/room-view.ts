import type {QualityPreset} from "../render/quality";
import {isTouchViewport} from "../web/viewport";
import {chartSites,touchPad,yardGuide} from "./hud";
import {districtPads} from "./hud-plot";
import {colors,scene} from "./scene";
import {edges,points,xl,Key} from "./track";
import type {XLRoom} from "./room";

const bindings:Record<string,number>={KeyW:Key.Gas,KeyS:Key.Brake,KeyA:Key.Left,KeyD:Key.Right,Space:Key.Fire,
 ArrowUp:Key.Gas,ArrowDown:Key.Brake,ArrowLeft:Key.Left,ArrowRight:Key.Right};
const style=`
#xl.xlRoom{position:fixed;inset:0;z-index:120;overflow:hidden;background:#081b29;color:#fff7df;font:600 16px/1.35 Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums;
 --t:max(10px,var(--xl-t,env(safe-area-inset-top)));--r:max(10px,var(--xl-r,env(safe-area-inset-right)));
 --b:max(10px,var(--xl-b,env(safe-area-inset-bottom)));--l:max(10px,var(--xl-l,env(safe-area-inset-left)));--pad:0px}
#xl.xlRoom.touch{--pad:64px}
#xl.xlRoom *{box-sizing:border-box}
#xl.xlRoom [hidden]{display:none!important}
#xl.xlRoom .road{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#xl.xlRoom header,#xl.xlRoom .deck{display:flex;align-items:center;gap:8px}
#xl.xlRoom button,#xl.xlRoom select{color:#fff7df;background:#10293af5;border:1px solid #56717d;border-radius:6px;font:700 15px/1.1 Helvetica,Arial;padding:10px 14px;cursor:pointer;touch-action:manipulation}
#xl.xlRoom button:hover,#xl.xlRoom button:focus-visible{border-color:#fff7df}
#xl.xlRoom .deck{position:absolute;inset:var(--t) var(--r) auto var(--l);align-items:stretch;filter:drop-shadow(0 3px 5px #07172438)}
#xl.xlRoom .rank,#xl.xlRoom .leg,#xl.xlRoom .readout{background:#081c2bf2;border-radius:6px;padding:9px 14px}
#xl.xlRoom .rank{background:#ffb54d;color:#091c29;display:grid;align-content:center;font:italic 900 29px/1 Helvetica,Arial;letter-spacing:-.05em}
#xl.xlRoom .rank span{font:700 13px monospace;letter-spacing:0}
#xl.xlRoom small,#xl.xlRoom .kicker{display:block;color:#75edce;text-transform:uppercase;font:700 12px/1.35 monospace;letter-spacing:.06em}
#xl.xlRoom .leg{min-width:220px;max-width:60%;margin-right:auto;display:flex;flex-direction:column;justify-content:center}
#xl.xlRoom .leg strong{font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#xl.xlRoom .bar{height:4px;background:#39515c;border-radius:2px;margin-top:5px;overflow:hidden}
#xl.xlRoom .bar i{display:block;height:100%;background:#75edce;transform-origin:left}
#xl.xlRoom #xlMap{color:#75edce;min-height:44px}
#xl.xlRoom .readout{position:absolute;left:var(--l);bottom:calc(var(--b) + var(--pad));display:flex;gap:15px;align-items:baseline}
#xl.xlRoom .readout strong{color:#ffbd57;font:italic 900 24px/1 Helvetica,Arial}
#xl.xlRoom .readout span{font:700 14px monospace}
#xl.xlRoom .alert{position:absolute;top:calc(var(--t) + 84px);left:50%;transform:translateX(-50%);width:max-content;max-width:90%;padding:7px 14px;background:#081c2bf5;border-left:4px solid #ffb54d;border-radius:4px;text-align:center}
#xl.xlRoom .order{display:none}
@media(min-width:880px) and (min-height:550px){
 #xl.xlRoom .order{display:grid;gap:3px;position:absolute;right:var(--r);top:50%;transform:translateY(-50%)}
 #xl.xlRoom .order div{display:grid;grid-template-columns:25px 68px 46px;align-items:center;border-radius:4px;background:#091c2bec;padding:7px 10px;border-left:4px solid var(--paint);font-size:14px}
 #xl.xlRoom .order b{color:#aac1cc}
 #xl.xlRoom .order small{text-align:right;font-size:11px}
 #xl.xlRoom .order .focus{background:#fff7df;color:#081c2b}
 #xl.xlRoom .order .focus *{color:inherit}
}
#xl.xlRoom .alert:empty,#xl.xlRoom .nearby:empty{display:none}
#xl.xlRoom .nearby{font-size:12px;color:#b6e9e0}
#xl.xlRoom .readout{flex-wrap:wrap;max-width:calc(100% - var(--l) - var(--r));row-gap:4px}
#xl.xlRoom #xlPad{position:absolute;bottom:var(--b);left:var(--l);right:var(--r);display:grid;gap:6px;grid-template-columns:repeat(5,minmax(0,1fr))}
#xl.xlRoom #xlPad button{min-height:56px;padding:0;user-select:none;-webkit-user-select:none;touch-action:none}
#xl.xlRoom #xlPad button:last-child{background:#ffb54d;color:#081b29;border-color:#ffb54d}
#xl.xlRoom #xlPad button:active{background:#75edce;color:#081b29}
#xl.xlRoom #xlGuide h2{font-style:italic;letter-spacing:-.04em;text-transform:uppercase}
#xl.xlRoom #xlGuide em{color:#ffb54d}
@media(max-width:760px),(max-height:500px){
 #xl.xlRoom .deck{gap:5px}
 #xl.xlRoom .leg,#xl.xlRoom .rank,#xl.xlRoom .readout{padding:7px 9px}
 #xl.xlRoom .leg{min-width:0;flex:1;max-width:260px}
 #xl.xlRoom .rank{font-size:24px}
 #xl.xlRoom .kicker{font-size:11px;letter-spacing:0}
 #xl.xlRoom .leg strong{font-size:16px}
 #xl.xlRoom .deck button{font-size:14px;padding:6px 9px}
 #xl.xlRoom .readout{gap:10px}
 #xl.xlRoom .readout strong{font-size:18px}
 #xl.xlRoom .readout span{font-size:12px}
 #xl.xlRoom .alert{top:calc(var(--t) + 65px);font-size:14px;padding:5px 8px}
}
@media(max-height:480px) and (orientation:landscape){
 #xl.xlRoom.touch{--pad:0px}
 #xl.xlRoom #xlPad{grid-template-columns:repeat(2,minmax(54px,11vw)) 1fr repeat(3,minmax(54px,11vw));pointer-events:none}
 #xl.xlRoom #xlPad button{pointer-events:auto;font-size:14px}
 #xl.xlRoom #xlPad button:nth-child(3){grid-column:4}
 #xl.xlRoom.touch .readout{bottom:calc(var(--b) + 61px)}
}
@media(max-width:435px){#xl.xlRoom .extra{display:none}#xl.xlRoom .deck button{padding-inline:7px}#xl.xlRoom .leg strong{font-size:15px}}
`;

export function mountRoom(game:XLRoom,seat:number,tier:QualityPreset|"auto"){
 const heat=game.heat,watch=seat<0,touch=isTouchViewport(),low=tier==="low"||tier==="auto"&&(touch||matchMedia("(max-width:780px)").matches);
 const root=document.createElement("section");
 root.id="xl";root.className="xlRoom"+(touch&&!watch?" touch":"");root.dataset.tier=low?"low":"high";
 root.innerHTML=`<style>${style}</style><canvas class="road" aria-label="Seven Yards race"></canvas>
 <div class="deck"><div class="rank"><div><b></b><span>/8</span></div></div>
 <div class="leg"><div class="kicker"><span class="extra">Seven Yards · </span><span class="crew"></span></div>
 <strong></strong><div class="bar"><i></i></div></div>
 <button id="xlFollow" aria-label="Watch next crew">Next<span class="extra"> crew · V</span></button>
 <button id="xlMap" aria-label="Open yard map and guide">Map<span class="extra"> · M</span></button></div>
 <div class="order" aria-label="Running order"></div>
 <div class="alert" role="status"></div><div class="readout"><strong></strong><span></span><small class="nearby"></small></div>`;
 const $=(q:string)=>root.querySelector<HTMLElement>(q)!;
 const render=scene(root.querySelector("canvas")!,low);
 const sites=chartSites(heat.yard.sites),guide=yardGuide(root,sites,plot);
 const pad=touch&&!watch?touchPad(root):undefined;
 let follow=watch?game.plan.seats[0]:seat,held=0,tap=0,lateUntil=0,lastMap=-1;
 const life=new AbortController(),signal=life.signal;
 pad?.mount(false,false);
 document.body.append(root);
 const slots=heat.drivers.map(c=>{
  const row=document.createElement("div");
  row.innerHTML="<b></b><span>Crew "+(c.i+1)+"</span><small></small>";
  row.style.setProperty("--paint","#"+colors[c.i].toString(16).padStart(6,"0"));
  $(".order").append(row);
  return row;
 });
 const clear=()=>{held=tap=0;pad?.clear()};
 const toggle=()=>{
  clear();
  if(guide.dialog.open)guide.dialog.close();
  else guide.open(id=>heat.yard.phase(id));
 };
 const next=()=>{follow=(follow+1)%8;draw()};
 $("#xlMap").onclick=toggle;$("#xlFollow").hidden=!watch;$("#xlFollow").onclick=next;
 window.addEventListener("blur",clear,{signal});
 document.addEventListener("visibilitychange",clear,{signal});
 window.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==="KeyM"&&!e.repeat){e.preventDefault();toggle();return}
  if(guide.dialog.open)return;
  if(watch&&e.code==="KeyV"&&!e.repeat){next();return}
  const key=bindings[e.code];
  if(key&&!watch){
   e.preventDefault();e.stopImmediatePropagation();
   if(!e.repeat){held|=key;tap|=key}
  }
 },{signal,capture:true});
 window.addEventListener("keyup",e=>{held&=~bindings[e.code]},{signal});
 function plot(g:CanvasRenderingContext2D){
  const w=g.canvas.width,h=g.canvas.height,s=Math.min(w/1330,h/1020),X=(x:number)=>w/2+x*s,Y=(y:number)=>h/2-y*s;
  g.fillStyle="#071a27";g.fillRect(0,0,w,h);
  districtPads(g,xl.districts,X,Y,s,"#203d4c");
  function road(id:string,color:string,width:number){
   const {a,b}=edges[id],[x,y]=points[a],[u,v]=points[b];
   g.strokeStyle=color;g.lineWidth=width;g.lineCap="round";g.beginPath();g.moveTo(X(x),Y(y));g.lineTo(X(u),Y(v));g.stroke();
  }
  for(const id in edges)road(id,"#47616f",6);
  for(const p of heat.track.path)road(p.id,"#67e3c8",10);
  for(const c of [...heat.drivers.filter(c=>c.i!==follow),heat.drivers[follow]]){
   const p=heat.pos(c);
   g.fillStyle=c.i===follow?"#ffb54d":"white";g.strokeStyle="#091b26";g.lineWidth=5;
   g.beginPath();g.arc(X(p.x),Y(p.y),c.i===follow?21:11,0,Math.PI*2);g.fill();g.stroke();
  }
  g.fillStyle="#ffbd57";g.font="bold 32px monospace";g.fillText("LIVE  /  CREW "+(follow+1),24,50);
 }
 function draw(){
  if(guide.dialog.open){
   if(game.tick-lastMap>=15){guide.refresh();lastMap=game.tick}
   return;
  }
  const c=heat.drivers[follow],road=heat.track.path[c.index],left=Math.max(0,Math.ceil((heat.cutoff-game.tick)/60));
  const cue=heat.yard.cue(c),wait=heat.slot(follow)*54-game.tick;
  const name=cue&&sites.find(s=>s.id===cue.id)?.title;
  const order=heat.order();
  $(".rank b").textContent="P"+(order.indexOf(c)+1);
  for(const [rank,d] of order.entries()){
   const row=slots[d.i];
   row.style.order=String(rank);row.classList.toggle("focus",d.i===follow);
   const place=String(rank+1),tag=d.finish?"Flag":d.i===seat?"You":!game.plan.seats.includes(d.i)?"Bot":"Live";
   if(row.firstChild!.textContent!==place)row.firstChild!.textContent=place;
   if(row.lastChild!.textContent!==tag)row.lastChild!.textContent=tag;
  }
  $(".crew").textContent=(watch?"Watching ":"")+"Crew "+(follow+1);
  $(".leg strong").textContent=c.finish?"Finished":road.name;
  $(".bar i").style.transform="scaleX("+c.s/heat.track.total+")";
  $(".readout strong").textContent=Math.round(3.6*c.v)+" km/h";
  $(".readout span").textContent="Tag ×"+c.ammo+"  ·  "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0");
  $(".alert").textContent=c.finish?"Flag down · Waiting for crews":wait>0?"Grid release in "+Math.ceil(wait/60)+" s":
   lateUntil>game.tick?"Late packet":cue?(name??cue.id)+" · "+cue.phase.toUpperCase()+" · "+Math.ceil(cue.distance)+" m":
   !watch&&game.tick<heat.slot(follow)*54+180&&!c.v?(touch?"Hold Gas to drive":"Hold W to drive"):"";
  render.resize();render(heat,follow);
  const nearby=render.nearbyRivals();
  const message=nearby.length?(nearby.length===1?"Crew ":"Crews ")+nearby.map(i=>i+1).join(", ")+" nearby":"";
  const cueLabel=$(".nearby");
  if(cueLabel.textContent!==message)cueLabel.textContent=message;
 }
 return {draw,late(idle:boolean){if(idle)lateUntil=game.tick+30},
  input(){if(watch||guide.dialog.open)return 0;const bits=held|tap|(pad?.sample()??0);tap=0;return bits},
  close(){life.abort();guide.dialog.close();root.remove();render.dispose()}};
}
