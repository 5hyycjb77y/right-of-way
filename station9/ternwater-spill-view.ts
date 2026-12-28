import * as T from "three";
import {X,channel} from "./creek-grade";
import {nx,ny,west,south,source} from "./ternwater-spill";
import type {Well} from "./ternwater";

// Water lives in the XL scene. Only the survey camera adds pins and a
// stronger shoreline. Smooth sampling is for display, never for balances.
export function reliefView(scene:T.Scene,well:Well){
 const group=new T.Group();group.name="Ternwater / emergency relief";scene.add(group);
 const grate=new T.Mesh(new T.BoxGeometry(.86,.026,.86),new T.MeshStandardMaterial({color:0x233339}));
 grate.position.set(source.x,.018,-source.n);group.add(grate);
 const rim=new T.Mesh(new T.BoxGeometry(.05,.025,.81),new T.MeshStandardMaterial({color:0xf4a941}));
 for(let i=0;i<7;i++){
  const bar=rim.clone();bar.position.set(source.x+(i-3)*.124,.034,-source.n);group.add(bar);
 }
 const bytes=new Uint8Array(nx*ny*4);
 const field=new T.DataTexture(bytes,nx,ny,T.RGBAFormat);
 field.magFilter=field.minFilter=T.LinearFilter;
 const geo=new T.PlaneGeometry(nx,ny,nx*3,ny*3).rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{field:{value:field},clock:{value:0},activeFlow:{value:0},tracing:{value:0},origin:{value:new T.Vector2(source.x,-source.n)}},
  vertexShader:`
   uniform sampler2D field;
   varying vec2 st;varying vec2 world;
   void main(){
    st=uv;vec3 p=position;vec4 sampleAt=texture2D(field,uv);
    p.y=sampleAt.b*.4-.2+sampleAt.r*sampleAt.r*.5+.014;
    vec4 wp=modelMatrix*vec4(p,1.);world=wp.xz;
    gl_Position=projectionMatrix*viewMatrix*wp;
   }`,
  fragmentShader:`
   uniform sampler2D field;uniform float clock,tracing,activeFlow;uniform vec2 origin;
   varying vec2 st;varying vec2 world;
   void main(){
    vec4 f=texture2D(field,st);
    float d=f.r*f.r*500.;
    vec2 side=min(st,1.-st)*vec2(${nx}.,${ny}.);
    if(tracing>.5&&min(side.x,side.y)<.17&&fract((world.x+world.y)*.5)<.62){
     gl_FragColor=vec4(1.,.88,.61,.83);return;
    }
    if(d<.35||f.g>.45)discard;
    vec2 p=world-origin;
    float r=length(p),wave=sin(5.*p.y+sin(2.*p.x+clock*.7)+clock);
    float glint=pow(.5+.5*sin(11.*p.y+2.*wave+sin(p.x*7.)-clock*1.6),14.);
    float front=1.-smoothstep(.45,2.2,d);
    float rings=pow(max(0.,cos(12.*r-5.*clock+wave*.28)),7.)*exp(-.47*r);
    vec3 c=mix(vec3(.64,.32,.067),vec3(.18,.077,.031),smoothstep(3.,85.,d));
    c+=vec3(.44,.36,.24)*(glint*.25+rings*.85*activeFlow);
    c=mix(c,vec3(1.,.79,.30),front*(.64+tracing*.36));
    c+=vec3(.48,.23,.04)*tracing*.38;
    gl_FragColor=vec4(c,(.57+tracing*.15+.20*smoothstep(0.,25.,d))*smoothstep(.32,.74,d));
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(geo,mat);mesh.position.set(west+nx/2,0,-south-ny/2);mesh.renderOrder=4;
 mesh.visible=false;group.add(mesh);
 let last=-1;
 return {draw(tracing:boolean){
  const flow=well.surface.flow;
  mesh.visible=!!flow;
  if(!flow)return;
  mat.uniforms.clock.value=well.now/60;mat.uniforms.tracing.value=Number(tracing);
  if(last===flow.time)return;last=flow.time;
  mat.uniforms.activeFlow.value=Number((well.reading()?.overflow??0)>0);
  for(let i=0;i<flow.v.length;i++){
   bytes[i*4]=Math.min(255,Math.round(Math.sqrt(flow.v[i]/500000)*255));
   bytes[i*4+1]=flow.s.solid[i]*255;
   bytes[i*4+2]=Math.max(0,Math.min(255,Math.round((.2+flow.s.ground[i]/1e6)*255/.4)));
   bytes[i*4+3]=255;
  }
  field.needsUpdate=true;
 },dispose(){
  group.removeFromParent();field.dispose();geo.dispose();mat.dispose();
  grate.geometry.dispose();grate.material.dispose();rim.geometry.dispose();rim.material.dispose();
 }};
}

const fmt=new Intl.NumberFormat("en-CA",{maximumFractionDigits:0});
const volume=(ml:number)=>ml>0&&ml<1000?"<1 L":fmt.format(ml/1000)+" L";
export function spillPanel(dialog:HTMLDialogElement,well:Well){
 const panel=document.createElement("div");panel.hidden=true;panel.id="twSurvey";
 panel.innerHTML=`<style>
 #ternwater #twTrace{margin:7px 0 0;width:100%;background:#543a1b;color:#ffe6a9;border-color:#f5bc55}
 #twSurvey .spPin{position:absolute;background:#10272bef;padding:5px 9px;border-radius:5px;white-space:nowrap;transform:translate(-50%,-100%);pointer-events:none;font-size:12px;font-weight:650}
 #twSurvey .spPin:after{content:"";position:absolute;left:50%;top:100%;height:15px;border-left:2px solid #ffdc85}
 #twSurvey .spPin:before{content:"";position:absolute;left:calc(50% - 3px);top:calc(100% + 14px);height:8px;width:8px;border-radius:50%;background:#ffda79}
 #twSurvey .spPanel{position:absolute;left:16px;top:50%;transform:translateY(-50%);width:min(310px,34vw);padding:16px 18px;background:#09242df7;border:1px solid #b0e5de44;border-radius:15px;max-height:95%;overflow:auto;touch-action:pan-y}
 #twSurvey svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 #twSurvey polyline{fill:none;stroke:#ffdb85;stroke-width:3;stroke-dasharray:6 4;filter:drop-shadow(0 1px 2px #392810)}
 #twSurvey .spPin[data-arrived=yes]{background:#ffd580;color:#352408}
 #ternwater #twMouth{background:#f6cc7a;color:#202e31;width:100%;margin-top:10px}
 #twSurvey .spRuns{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
 #twSurvey .spRuns div{padding:8px;background:#143942;border-radius:7px;font-size:12px;color:#badeda}
 #twSurvey .spRuns b{display:block;color:#ffe0a1;font-size:18px}
 #twSurvey .spRuns small{display:block;font-size:11px}
 #twSurvey .spMain{font-size:26px;margin-top:9px;color:#ffd078;font-weight:750}
 #twSurvey .spBars{margin:12px 0}
 #twSurvey .spBars div{display:flex;justify-content:space-between;gap:6px;line-height:2.15;border-top:1px solid #8bc9c533;position:relative}
 #twSurvey .spBars i{position:absolute;bottom:0;height:2px;background:#ffc463}
 #twSurvey .spDesc{font-size:12px;color:#b9d8da;margin:7px 0}
 #ternwater #twReturn{background:#91edd8;color:#102934}
 #twSurvey .spButtons{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
 @media(max-width:675px) and (orientation:portrait){
 #twSurvey .spPanel{top:auto;bottom:max(8px,env(safe-area-inset-bottom));left:8px;width:calc(100% - 16px);padding:12px;transform:none;max-height:52%}
 #twSurvey .spBars{margin:6px 0;display:grid;grid-template-columns:1fr 1fr;column-gap:14px;font-size:12px}
 #twSurvey .spMain{margin-top:4px;font-size:22px}
 #twSurvey .spPin{font-size:10px;padding:4px 6px}
 #twSurvey h2{font-size:21px}
 }
 </style>
 <svg aria-hidden="true"><polyline/><polyline/></svg>
 <span class="spPin">01 · Relief</span><span class="spPin">North Road</span>
 <span class="spPin">North</span><span class="spPin">South</span>
 <div class="spPanel"><div class="twtag">Ternwater &nbsp; / &nbsp; 01</div><h2>Overflow survey</h2>
 <div class="spMain"></div><div class="spStatus"></div>
 <div class="spBars">${["Paving","Road","Ditches","Verge","To creek","Past edge"].map(s=>`<div>${s}<b></b><i></i></div>`).join("")}</div>
 <div class="spRuns" hidden><div>North ditch<b></b><small></small></div><div>South ditch<b></b><small></small></div></div>
 <div class="spDesc"></div><button id="twMouth">Follow to creek ↗</button><div class="spButtons"><button id="twReturn">Pump panel</button><button id="twTrip">Back to trip</button></div></div>`;
 dialog.append(panel);
 const get=(s:string)=>panel.querySelector<HTMLElement>(s)!;
 const pins=Array.from(panel.querySelectorAll<HTMLElement>(".spPin"));
 const bars=Array.from(panel.querySelectorAll<HTMLElement>(".spBars div"));
 const box=get(".spPanel");
 const paths=panel.querySelectorAll("polyline"),runs=panel.querySelectorAll<HTMLElement>(".spRuns div");
 let last=-1,close=false;
 const toggle=get("#twMouth");
 toggle.onclick=()=>{
  close=!close;last=-1;
  toggle.textContent=close?"← Whole survey":"Follow to creek ↗";
  get("h2").textContent=close?"Creek arrivals":"Overflow survey";
  get(".spBars").hidden=close;get(".spRuns").hidden=!close;pins[0].hidden=close;
  update();
 };
 function camera(cam:T.PerspectiveCamera,w:number,h:number,portrait:boolean){
  const rect=box.getBoundingClientRect(),left=portrait?0:rect.right+6,bottom=portrait?h-rect.top:0;
  const height=Math.max(close?39:75,(close?54:112)*(h-bottom)/(w-left)),dist=height*h/(h-bottom)/2/Math.tan(Math.PI/8);
  const x=close?-99:-75,n=close?10:18;
  cam.aspect=w/h;cam.fov=45;
  cam.position.set(x,dist*.95,-n+dist*.312);cam.lookAt(x,0,-n);
  cam.setViewOffset(w,h,-left/2,bottom/2,w,h);
  cam.updateProjectionMatrix();cam.updateMatrixWorld();
  function project(e:number,y:number,z=.2){
   const p=new T.Vector3(e,z,-y).project(cam);
   return [(p.x+1)*w/2,(1-p.y)*h/2];
  }
  [[source.x,source.n],[close?-87:-63,10],[west,18],[west,2]].forEach(([e,y],i)=>{
   const [u,v]=project(e,y);
   pins[i].style.left=u+"px";pins[i].style.top=v-18+"px";
   if(i>=2){
    const [cx,cy]=project(X+channel(y).centre,y,-2);
    paths[i-2].setAttribute("points",[u,v,cx,cy].join(" "));
   }
  });
 }
 function update(){
  if(last===well.now)return;last=well.now;
  const r=well.surface.flow?.report(),total=r?.received??0,rate=well.reading()?.overflow??0;
  get(".spMain").textContent=close?volume(r?.entered??0)+" to creek":volume(total)+" mapped";
  runs.forEach((node,i)=>{
   const ml=r?.creek[i]??0,first=r?.first[i]??0;
   const pin=pins[i+2];
   pin.textContent=(i?"South":"North")+(close?" · "+volume(ml):"");
   pin.dataset.arrived=ml?"yes":"no";
   paths[i].style.display=ml?"":"none";
   node.querySelector("b")!.textContent=volume(ml);
   node.querySelector("small")!.textContent=well.surface.submerged(i)?"High creek":first?"First at "+fmt.format(first)+" s":"No arrival yet";
  });
  get(".spStatus").textContent=rate>0?"Spilling "+rate.toFixed(0)+" L/s":total?"No new overflow":"Waiting for overflow";
  const amounts=[...(r?.zones??[0,0,0,0]),r?.entered??0,r?.left??0];
  bars.forEach((b,i)=>{
   b.querySelector("b")!.textContent=volume(amounts[i]);
   b.querySelector("i")!.style.width=(total?100*amounts[i]/total:0)+"%";
  });
  if(close){
   get(".spDesc").textContent=(r?fmt.format(r.time)+" s since spill began. ":"")+"Gold marks a confirmed transfer. Totals count spill only.";
   return;
  }
  const edge=r&&r.out.some(v=>v>0)?["west","east","south","north"][r.out.indexOf(Math.max(...r.out))]:"";
  get(".spDesc").textContent=(well.surface.prior?volume(well.surface.prior)+" earlier spill unlocated. ":"")+
   (r?.legacy?volume(r.legacy)+" left the old survey. ":"")+
   (r?fmt.format(r.wet)+" m² at least 1 mm deep. ":"The amber trace starts at the screen house. ")+
   (edge?"Largest exit · "+edge+". Destination beyond the dashes unknown.":"Dashes mark the survey limit.");
 }
 return {panel,update,camera};
}
