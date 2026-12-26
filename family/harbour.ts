import {firstHero,isHero,looks,wardrobe} from "./hero";
import * as T from "three";
import {makeActor,twin,calm,cast,type Actor} from "./actor";
import type {CrewActor} from "./crew";
import type {CrewKit} from "../avatar/runtime";

export async function harbour(renderer:T.WebGLRenderer,choose:(i:number)=>void){
 const [family,worker]=await Promise.all([Promise.all(cast.map((_,i)=>makeActor(i))),wardrobe(new URLSearchParams(globalThis.location?.search).get("tier")==="low")]);
 const workers=looks.map((_,k)=>worker(k));
 // Separate bones and animation clocks. Both sets share paint and geometry.
 const world=family.map(twin);
 const stage=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.05,100);
 const picker=document.createElement("dialog");picker.id="castHarbour";
 picker.innerHTML=`<style>
 #castHarbour{inset:0;margin:0;border:0;padding:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:transparent;overflow:hidden;color:#fff2cf;font-family:system-ui;text-align:center}
 #castHarbour::backdrop{background:transparent}
 #castHarbour .mast{position:absolute;inset:5.8% 0 auto;pointer-events:none}
 #castHarbour small{font:600 11px ui-monospace,monospace;letter-spacing:2px;color:#ffc578}
 #castHarbour h1{text-transform:none;font:normal clamp(36px,5vw,60px)/1.06 Georgia,serif;margin:8px 0;letter-spacing:-.045em;text-shadow:0 2px 18px #07213a}
 #castHarbour .choose{position:absolute;bottom:max(4%,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(94vw,610px)}
 #castHarbour .names{display:flex;gap:6px;justify-content:center}
 #castHarbour button{border:1px solid #e2d6ac55;padding:10px 16px;background:#092337e6;border-radius:12px;min-height:44px;color:#fff6dc;font:600 16px system-ui;cursor:pointer}
 #castHarbour .names button{flex:1}
 #castHarbour .names.crew{flex-wrap:wrap}#castHarbour .names.crew button{padding:8px 6px}
 #castHarbour .sets{display:flex;gap:6px;justify-content:center;align-items:center;flex-wrap:wrap}#castHarbour .sets button:not(#playCast){min-height:44px;padding:6px 12px;font-size:14px;border-radius:22px}
 #castHarbour #fitCrew{background:#ffd26422;border-color:#ffd264}
 #castHarbour button[aria-pressed=true]{background:#ffd995;color:#182b36;border-color:#ffebbe}
 #castHarbour .story{font:italic 18px/1.25 Georgia,serif;min-height:26px;margin:12px auto;color:#fff6d9}
 #castHarbour #playCast{background:#bcebdc;color:#10293b;min-width:240px}
 #castHarbour #cancelCast{position:absolute;right:3%;top:3%;font-size:22px;border-radius:50%;width:46px;padding:0}
 #castHarbour .arrow{position:absolute;top:45%;padding:0;width:46px;height:46px;border-radius:50%;font-size:26px}
 #castHarbour #prior{left:4%}#castHarbour #after{right:4%}
 #castHarbour button:focus-visible{outline:3px solid #fff;outline-offset:3px}
 #free.choosing{visibility:hidden}
 @media(max-width:600px){#castHarbour button{padding:8px;font-size:14px}#castHarbour .names.crew button{flex:1 1 21%}#castHarbour #playCast{order:-1;flex:1 1 100%}#castHarbour .story{min-height:42px;font-size:17px;max-width:330px}}
 @media(max-height:560px){#castHarbour .mast{top:3%}#castHarbour h1{font-size:30px;margin:0}#castHarbour .story{display:none}#castHarbour .choose{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:min(95vw,660px)}#castHarbour .names{flex:1}#castHarbour .names.crew{flex:1 1 100%;flex-wrap:nowrap}#castHarbour button{font-size:13px;padding:4px 9px}#castHarbour #playCast{min-width:0}}
 </style>
 <div class="mast"><small>✦　TIDEGLASS　/　RIGHT OF WAY　✦</small><h1>Chester Sound</h1></div>
 <button id="cancelCast" aria-label="Close">×</button>
 <button id="prior" class="arrow" aria-label="Previous character">‹</button><button id="after" class="arrow" aria-label="Next character">›</button>
 <div class="choose"><div class="names"></div><div class="story" aria-live="polite"></div><div class="sets"><button aria-pressed="true">Workers</button><button aria-pressed="false">The family</button><button id="siteCrew" aria-pressed="false">Site crew</button><button id="playCast"></button><button id="fitCrew" hidden>Change the kit</button></div></div>`;
 document.body.append(picker);
 const btn=(sel:string)=>picker.querySelector<HTMLButtonElement>(sel)!;
 const set=(sel:string,fn:()=>void)=>btn(sel).onclick=fn;
 // Painted dusk and distant islands surround the lit, three-dimensional cast.
 const plate=document.createElement("canvas");plate.width=1800;plate.height=1200;
 const g=plate.getContext("2d")!;
 let seed=9345;function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const grad=g.createLinearGradient(0,0,0,1200);
 for(const [d,c] of [[0,"#04132b"],[.25,"#125273"],[.455,"#f9ad75"],[.49,"#246f7b"],[.8,"#081e34"],[1,"#040e20"]] as const)grad.addColorStop(d,c);
 g.fillStyle=grad;g.fillRect(0,0,1800,1200);
 for(let i=0;i<230;i++){
  const x=rand()*1800,y=rand()*395,r=.4+rand()*1.5;
  g.fillStyle="rgba(250,236,195,"+(.28+rand()*.65)+")";g.beginPath();g.arc(x,y,r,0,7);g.fill();
  if(i%17===0){g.fillRect(x-5,y-.6,10,1.2);g.fillRect(x-.6,y-7,1.2,14)}
 }
 function glow(x:number,y:number,r:number,c:string){const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,c);f.addColorStop(1,"#ffb25100");g.fillStyle=f;g.fillRect(x-r,y-r,2*r,2*r)}
 glow(1460,321,158,"#ffca7380");g.fillStyle="#fff5c9";g.beginPath();g.arc(1460,321,45,0,7);g.fill();
 for(let j=0;j<4;j++){
  g.fillStyle=["#63758b","#385776","#1b3f59","#0a293e"][j];g.beginPath();g.moveTo(0,570);
  for(let x=0;x<=1810;x+=10){const y=443+32*j-86*Math.pow(Math.abs(x-900)/900,1.5)+Math.sin(x/145+j)*33+Math.sin(x/41+j)*13+rand()*12;g.lineTo(x,y)}
  g.lineTo(1800,570);g.fill();
 }
 for(let i=0;i<130;i++){
  const x=rand()*1800,y=534+rand()*32;
  if(x>560&&x<1220)continue;
  if(i%4===0)glow(x,y,30,"#ffaa5366");
  g.fillStyle=i%3?"#ffc46c":"#ffedbe";g.fillRect(x,y,3+rand()*6,3+rand()*4);
 }
 g.fillStyle="#ffe3ac";g.beginPath();g.moveTo(224,541);g.lineTo(239,356);g.lineTo(272,356);g.lineTo(290,541);g.fill();
 g.fillStyle="#a23b32";g.fillRect(233,403,44,30);g.fillRect(231,349,49,14);
 g.fillStyle="#ffcd68";g.fillRect(238,323,34,27);
 g.fillStyle="#082941";g.beginPath();g.moveTo(222,323);g.lineTo(255,299);g.lineTo(287,323);g.fill();
 g.fillStyle="#ffe2ac32";g.beginPath();g.moveTo(255,336);g.lineTo(757,285);g.lineTo(757,371);g.fill();
 glow(254,335,94,"#ffe998");
 for(let i=0;i<1250;i++){
  const x=rand()*1800,y=573+rand()*330,d=Math.min(Math.abs(x-252),Math.abs(x-1460));
  g.fillStyle=d<rand()*130?"#ffce8580":"#8bc8be38";g.fillRect(x,y,rand()*36+1,rand()*2+.5);
 }
 const sky=new T.CanvasTexture(plate);sky.colorSpace=T.SRGBColorSpace;stage.background=sky;
 const sun=new T.DirectionalLight(0xffe1b4,2.8);sun.position.set(-3,5,5);stage.add(sun);
 const back=new T.DirectionalLight(0xffab68,4.4);back.position.set(2,3,-4);stage.add(back);
 stage.add(new T.HemisphereLight(0xfff3e1,0x90a5c1,1.58));
 const cube=new T.BoxGeometry();
 function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  const m=new T.Mesh(cube,new T.MeshStandardMaterial({color:c,roughness:.84}));m.scale.set(w,h,d);m.position.set(x,y,z);stage.add(m);return m;
 }
 const pier=new T.Group();stage.add(pier);
 for(let j=0;j<25;j++)pier.add(box(0,-.048,1.95-j*.156,20,.085,.151,[0x664132,0x614134,0x50342c,0x634333][j%4]));
 for(const x of [-4,-2.75,-1.53,1.53,2.75,4]){pier.add(box(x,.23,-1.53,.135,.71,.135,0x493432));pier.add(box(x,.55,-1.53,.142,.035,.142,0xd09c5f))}
 const contact=document.createElement("canvas");contact.width=128;contact.height=128;const ctx=contact.getContext("2d")!;
 const shadow=ctx.createRadialGradient(64,64,1,64,64,64);shadow.addColorStop(0,"#080e19e8");shadow.addColorStop(.52,"#0c172485");shadow.addColorStop(1,"#0c152100");ctx.fillStyle=shadow;ctx.fillRect(0,0,128,128);
 const sm=new T.MeshBasicMaterial({map:new T.CanvasTexture(contact),transparent:true,depthWrite:false});
 const mark=(a:Actor)=>{stage.add(a.figure);const m=new T.Mesh(new T.PlaneGeometry(1.03,.65),sm);m.rotation.x=-Math.PI/2;stage.add(m);return m};
 // Three companies on one pier. The crew's bodies are only fetched when somebody asks to see them.
 type Company={folk:Actor[];marks:T.Mesh[];step:number[];name(i:number):string;line(i:number):string;first:number};
 const home:Company={folk:family,marks:family.map(mark),step:family.map(()=>0),name:i=>cast[i].name,line:i=>cast[i].line,first:0};
 const models=looks.map((_,k)=>worker(k));
 const team:Company={folk:models,marks:models.map(mark),step:looks.map(()=>0),first:firstHero,name:i=>looks[i],
  line:i=>["The plans go everywhere with him.","Easy to spot across the yard.","On the late shift.","Mara knows the crane stairs by heart."][i]};
 let site:Company|null=null,shown=home,kit:CrewKit|null=null,make:typeof import("./crew")|null=null,mine:import("../avatar/spec").AvatarSpec|null=null;
 const hired=new Map<number,CrewActor>();
 async function hire(){
  if(kit)return;
  const [{loadMatchKit},crew]=await Promise.all([import("../crew-assets"),import("./crew")]);
  make=crew;mine=crew.yours();kit=await loadMatchKit();
 }
 /** Whoever is number i: the family is 0 to 3, then the crew, then your own. */
 const spec=(k:number)=>k<make!.crew.length?make!.crew[k]:mine!;
 function person(i:number):Actor{
  if(i<4)return world[i];
  if(isHero(i))return workers[i-firstHero];
  let a=hired.get(i);const s=spec(i-4);
  if(!a){a=make!.crewActor(kit!,s,i);hired.set(i,a)}
  return a;
 }
 const medallion=new T.Mesh(new T.RingGeometry(.394,.407,60),new T.MeshBasicMaterial({color:0xffcf6d,side:T.DoubleSide}));medallion.rotation.x=-Math.PI/2;stage.add(medallion);
 let chosen=false,focus=0,t0=0,frame=0,last=0,owed=0;
 const eyeline=new T.Vector3();
 let opener:HTMLElement|null=null;
 let tabs:HTMLButtonElement[]=[];const names=picker.querySelector<HTMLDivElement>(".names")!,sets=Array.from(picker.querySelectorAll<HTMLButtonElement>(".sets button:not(#fitCrew):not(#playCast)"));
 function select(i:number){
  const n=shown.folk.length;focus=(i+n)%n;t0=performance.now();shown.folk[focus].act();
  tabs.forEach((b,j)=>b.setAttribute("aria-pressed",String(j===focus)));
  picker.querySelector(".story")!.textContent=shown.line(focus);
  btn("#playCast").textContent="Explore as "+shown.name(focus)+"　→";
 }
 /** Put one company on the pier and the other away. */
 function show(c:Company,i=0){
  for(const o of [team,home,site])if(o)for(const [j,a] of o.folk.entries())a.figure.visible=o.marks[j].visible=o===c;
  shown=c;const crew=c===site;names.classList.toggle("crew",crew);btn("#fitCrew").hidden=!crew;
  picker.querySelector("h1")!.textContent=crew?"Site crew":c===team?"Workers":"Chester Sound";
  sets.forEach((b,j)=>b.setAttribute("aria-pressed",String([team,home,site][j]===c)));
  names.replaceChildren(...c.folk.map((_,j)=>{const b=document.createElement("button");b.textContent=c.name(j);b.onclick=()=>select(j);return b}));
  tabs=Array.from(names.querySelectorAll("button"));for(const [j,a] of c.folk.entries()){c.step[j]=0;a.figure.position.set(0,0,0);a.reset()}
  select(i);
 }
 async function showCrew(i=0){
  const b=btn("#siteCrew");
  if(!site){
   b.disabled=true;b.textContent="Fetching the crew…";
   try{await hire()}catch{b.textContent="Site crew · try again";b.disabled=false;return}
   b.textContent="Site crew";b.disabled=false;
   const folk:Actor[]=[...make!.crew,mine!].map((s,k)=>make!.crewActor(kit!,s,k+4));
   site={folk,marks:folk.map(mark),step:folk.map(()=>0),first:4,name:i=>i<make!.crew.length?make!.crewName(spec(i)):"Yours",line:i=>i<make!.crew.length?make!.crewLine(spec(i)):"Your own crew member. Change the kit to make them yours."};
  }
  if(picker.open)show(site,i);
 }
 show(team);
 sets[0].onclick=()=>show(team);sets[1].onclick=()=>show(home);btn("#siteCrew").onclick=()=>void showCrew();
 // The locker room: body, face, workwear, name tag and chair. What it saves is yours, and stands at the end of the row.
 let fitting=false;
 btn("#fitCrew").onclick=async()=>{
  if(!site||fitting)return;fitting=true;const {openLocker}=await import("../locker");
  openLocker(kit!,spec(focus),s=>{
   mine=make!.keep(s);const k=make!.crew.length,old=site!.folk[k] as CrewActor;old.dispose();
   site!.folk[k]=make!.crewActor(kit!,mine,k+4);stage.add(site!.folk[k].figure);
   hired.get(k+4)?.dispose();hired.delete(k+4);show(site!,k);
  },()=>{fitting=false;btn("#fitCrew").focus({preventScroll:true})});
 };
 set("#prior",()=>select(focus-1));set("#after",()=>select(focus+1));
 function close(i?:number){
  if(!picker.open)return;
  cancelAnimationFrame(frame);
  picker.close();
  document.getElementById("free")!.classList.remove("choosing");
  if(i===undefined){opener?.focus({preventScroll:true});return}
  chosen=true;clear();choose(i);
 }
 set("#playCast",()=>close(shown.first+focus));set("#cancelCast",()=>close());picker.oncancel=e=>{e.preventDefault();close()};
 picker.onkeydown=e=>{if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();select(focus+(e.key==="ArrowRight"?1:-1))}};
 const reduced=calm(),clear=()=>{for(const a of [...world,...workers,...hired.values()])a.figure.removeFromParent()};
 function draw(now:number){
  if(!picker.open)return;
  if(fitting){last=now;frame=requestAnimationFrame(draw);return}
  const {folk,marks:line,step}=shown,mid=(folk.length-1)/2;
  const w=innerWidth,h=innerHeight,small=w/h<.98;
  const v=renderer.domElement;if(v.width!==Math.floor(w*renderer.getPixelRatio())||v.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  const k=Math.min(1,w/h/1.5);sky.repeat.x=k;sky.offset.x=(1-k)*.5;
  cam.aspect=w/h;cam.position.set(0,1.19,small?(shown!==site?6.02:7.1):Math.max(6.24,6.58/cam.aspect));cam.lookAt(0,.94,0);
  cam.updateProjectionMatrix();cam.setViewOffset(w,h,0,h*(small?shown!==site ? .024 : .075 : .012),w,h);
  // The same sixty steps a second as the game, whatever the screen does.
  owed=Math.min(6,owed+(now-(last||now))*.06);last=now;const ticks=Math.floor(owed);owed-=ticks;
  const gap=shown!==site?1.10:Math.min(.92,3.7*w/h/folk.length);
  for(const [j,a] of folk.entries()){
   a.figure.visible=line[j].visible=!small||j===focus;
   const x=small?0:(j-mid)*gap,z=small ? .24 : j===focus ? .22 : 0;
   // Whoever is chosen walks forward to be met. The others look their way.
   if(reduced||small)step[j]=z;
   for(let k=0;k<ticks;k++){const d=T.MathUtils.clamp(z-step[j],-.011,.011);step[j]+=d;a.move(Math.abs(d))}
   a.figure.position.set(x,0,step[j]);a.figure.rotation.y=-x*.135+.08;
   if(small||j===focus)eyeline.copy(cam.position);else eyeline.set((focus-mid)*gap,folk[focus].eye,step[focus]+.5);
   a.look(eyeline);
   if(j===focus&&!reduced)a.figure.rotation.y+=.13*Math.sin((now-t0)/930);
   a.pose(()=>0,0,reduced);
   line[j].position.set(x,.004,step[j]);
   if(j===focus)medallion.position.set(x,.009,step[j]);
  }
  renderer.setViewport(0,0,w,h);renderer.setScissorTest(false);renderer.render(stage,cam);
  frame=requestAnimationFrame(draw);
 }
 const api={family:world,person,get active(){return picker.open},clear,
  /** Is number i someone we can show right now? The crew has to have been fetched. */
  can:(i:number)=>isHero(i)||i<4||!!kit&&i<4+make!.crew.length+1,name:(i:number)=>isHero(i)?looks[i-firstHero]:i<4?cast[i].name:make!.crewName(spec(i-4)),hire,
  open(i:number){
  if(picker.open)return;
  last=owed=0;if(isHero(i)||!chosen&&i===0)show(team,Math.max(0,i-firstHero));else show(i<4?home:site??home,i<4?i:site?i-4:0);
  opener=document.activeElement instanceof HTMLElement?document.activeElement:null;
  document.getElementById("free")!.classList.add("choosing");picker.showModal();
  if(i>3&&!isHero(i)&&!site)void showCrew(i-4);
  tabs[focus].focus({preventScroll:true});frame=requestAnimationFrame(draw);
 }};
 return api;
}
