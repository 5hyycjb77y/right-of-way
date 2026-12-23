import * as T from "three";
import {makeActor,twin,calm,cast} from "./actor";

export async function harbour(renderer:T.WebGLRenderer,choose:(i:number)=>void){
 const family=await Promise.all(cast.map((_,i)=>makeActor(i)));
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
 #castHarbour button[aria-pressed=true]{background:#ffd995;color:#182b36;border-color:#ffebbe}
 #castHarbour .story{font:italic 18px/1.25 Georgia,serif;min-height:26px;margin:12px auto;color:#fff6d9}
 #castHarbour #playCast{background:#bcebdc;color:#10293b;min-width:240px}
 #castHarbour #cancelCast{position:absolute;right:3%;top:3%;font-size:22px;border-radius:50%;width:46px;padding:0}
 #castHarbour .arrow{position:absolute;top:45%;padding:0;width:46px;height:46px;border-radius:50%;font-size:26px}
 #castHarbour #prior{left:4%}#castHarbour #after{right:4%}
 #castHarbour button:focus-visible{outline:3px solid #fff;outline-offset:3px}
 #free.choosing{visibility:hidden}
 @media(max-width:600px){#castHarbour button{padding:8px;font-size:14px}#castHarbour .story{min-height:42px;font-size:17px;max-width:330px}}
 @media(max-height:560px){#castHarbour .mast{top:3%}#castHarbour h1{font-size:30px;margin:0}#castHarbour .story{display:none}#castHarbour .choose{display:flex;gap:8px;width:min(95vw,660px)}#castHarbour .names{flex:1}#castHarbour button{font-size:13px;padding:4px 9px}#castHarbour #playCast{min-width:0}}
 </style>
 <div class="mast"><small>✦　TIDEGLASS　/　RIGHT OF WAY　✦</small><h1>Chester Sound</h1></div>
 <button id="cancelCast" aria-label="Close">×</button>
 <button id="prior" class="arrow" aria-label="Previous character">‹</button><button id="after" class="arrow" aria-label="Next character">›</button>
 <div class="choose"><div class="names">${cast.map(c=>'<button>'+c.name+'</button>').join('')}</div><div class="story" aria-live="polite"></div><button id="playCast"></button></div>`;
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
 const line=family.map(a=>{stage.add(a.figure);const m=new T.Mesh(new T.PlaneGeometry(1.03,.65),sm);m.rotation.x=-Math.PI/2;stage.add(m);return m});
 const medallion=new T.Mesh(new T.RingGeometry(.394,.407,60),new T.MeshBasicMaterial({color:0xffcf6d,side:T.DoubleSide}));medallion.rotation.x=-Math.PI/2;stage.add(medallion);
 let focus=0,t0=0,frame=0,last=0,owed=0;
 const step=family.map(()=>0),eyeline=new T.Vector3();
 let opener:HTMLElement|null=null;
 const tabs=Array.from(picker.querySelectorAll<HTMLButtonElement>(".names button"));
 function select(i:number){
  focus=(i+4)%4;t0=performance.now();family[focus].act();
  tabs.forEach((b,j)=>b.setAttribute("aria-pressed",String(j===focus)));
  picker.querySelector(".story")!.textContent=cast[focus].line;
  btn("#playCast").textContent="Explore as "+cast[focus].name+"　→";
 }
 tabs.forEach((b,i)=>b.onclick=()=>select(i));set("#prior",()=>select(focus-1));set("#after",()=>select(focus+1));
 function close(i?:number){
  if(!picker.open)return;
  cancelAnimationFrame(frame);
  picker.close();
  document.getElementById("free")!.classList.remove("choosing");
  if(i===undefined){opener?.focus({preventScroll:true});return}
  for(const a of world)a.figure.removeFromParent();
  choose(i);
 }
 set("#playCast",()=>close(focus));set("#cancelCast",()=>close());picker.oncancel=e=>{e.preventDefault();close()};
 picker.onkeydown=e=>{if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();select(focus+(e.key==="ArrowRight"?1:-1))}};
 const reduced=calm();
 function draw(now:number){
  if(!picker.open)return;
  const w=innerWidth,h=innerHeight,small=w/h<.98;
  const v=renderer.domElement;if(v.width!==Math.floor(w*renderer.getPixelRatio())||v.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  const k=Math.min(1,w/h/1.5);sky.repeat.x=k;sky.offset.x=(1-k)*.5;
  cam.aspect=w/h;cam.position.set(0,1.19,small?6.02:Math.max(6.24,6.58/cam.aspect));cam.lookAt(0,.94,0);
  cam.updateProjectionMatrix();cam.setViewOffset(w,h,0,h*(small ? .024 : .012),w,h);
  // The same sixty steps a second as the game, whatever the screen does.
  owed=Math.min(6,owed+(now-(last||now))*.06);last=now;const ticks=Math.floor(owed);owed-=ticks;
  for(const [j,a] of family.entries()){
   a.figure.visible=line[j].visible=!small||j===focus;
   const x=small?0:(j-1.5)*1.10,z=small ? .24 : j===focus ? .22 : 0;
   // Whoever is chosen walks forward to be met. The others look their way.
   if(reduced||small)step[j]=z;
   for(let k=0;k<ticks;k++){const d=T.MathUtils.clamp(z-step[j],-.011,.011);step[j]+=d;a.move(Math.abs(d))}
   a.figure.position.set(x,0,step[j]);a.figure.rotation.y=-x*.135+.08;
   if(small||j===focus)eyeline.copy(cam.position);else eyeline.set((focus-1.5)*1.10,family[focus].eye,step[focus]+.5);
   a.look(eyeline);
   if(j===focus&&!reduced)a.figure.rotation.y+=.13*Math.sin((now-t0)/930);
   a.pose(()=>0,0,reduced);
   line[j].position.set(x,.004,step[j]);
   if(j===focus)medallion.position.set(x,.009,step[j]);
  }
  renderer.setViewport(0,0,w,h);renderer.setScissorTest(false);renderer.render(stage,cam);
  frame=requestAnimationFrame(draw);
 }
 return {family:world,get active(){return picker.open},open(i:number){
  if(picker.open)return;
  last=owed=0;for(const [j,a] of family.entries()){step[j]=0;a.figure.position.set((j-1.5)*1.10,0,0);a.reset()}
  opener=document.activeElement instanceof HTMLElement?document.activeElement:null;
  select(i);
  document.getElementById("free")!.classList.add("choosing");picker.showModal();
  tabs[i].focus({preventScroll:true});frame=requestAnimationFrame(draw);
 }};
}
