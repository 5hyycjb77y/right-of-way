import * as T from "three";
import {checkSweptPath,type PathObstacle,type VehicleLayer} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {crewBoxes} from "../mech/bodies";
import type {Unit} from "../machines/free";
import profiles from "../web/bay.json";
import {bays,ground} from "./site";

// World XY in mm, Three.js east/up/-north in metres. Only the preview moves.
const x=71277, left=70867;
export function bayCheck(units:readonly Unit[],walls:readonly PathObstacle[],profile:number,housing:number,cart:number,reverse:boolean){
 const fixtures:PathObstacle[]=[{kind:"box",id:"housing",x:[left,left+housing],y:[45800,46000],z:[720,890]}];
 if(cart)fixtures.push({kind:"box",id:"cart",x:[left-430-(cart-1)*200,left+120-(cart-1)*200],y:[44000,44400],z:[0,850]});
 const layers=profiles[profile]?.layers?.map(l=>({id:l.id,x:[l.x[0],l.x[1]],y:[l.y[0],l.y[1]],z:[l.z[0],l.z[1]]} satisfies VehicleLayer));
 const obstacles=[...walls,...units.flatMap(u=>crewBoxes(u.c)),...fixtures];
 const start=reverse?45900:43000;
 const result=layers?checkSweptPath({vehicle:{wheelbase:500,track:540,maxSteerDeg:89,layers},
  start:{x,y:start,headingDeg:90},segments:[{kind:"straight",length:reverse?-2900:2900}],obstacles}):null;
 return {result,fixtures,layers,start};
}
export function accessLab(scene:T.Scene,renderer:T.WebGLRenderer,root:HTMLElement,units:()=>readonly Unit[],obstacles:readonly PathObstacle[],release:()=>void){
 const walls=obstacles.filter(o=>o.kind==="box"&&o.x[0]<76000&&o.x[1]>70000&&o.y[0]<47000&&o.y[1]>42000);
 const launch=document.createElement("button");launch.textContent="L · Access lab";launch.id="accessLaunch";
 root.querySelector("nav")!.prepend(launch);
 const foot=launch.cloneNode(true) as HTMLButtonElement;foot.id="accessFoot";
 root.querySelector(".walk-buttons")!.append(foot);
 const panel=document.createElement("dialog");panel.id="bayLab";
 panel.innerHTML=`<style>
 #free.bay-open{visibility:hidden}
 #bayLab{position:fixed;inset:0 12px 0 auto;margin:auto 0;width:min(320px,40vw);max-height:94dvh;padding:16px;border:1px solid #547579;border-radius:14px;background:#10272df7;color:#fff9ea;font:15px/1.35 system-ui;pointer-events:auto;box-sizing:border-box}
 #bayLab::backdrop{background:transparent}#bayLab strong{color:#83f5d3}#bayLab p{margin:8px 0}#bayLab select,#bayLab button,#bayLab input{box-sizing:border-box;width:100%;min-height:36px;font:inherit;margin:3px 0 6px}
 #bayLab select{color:#fff;background:#23414a;border:1px solid #779193;border-radius:6px;padding:4px}
 #bayLab button{background:#ffd264;color:#11262e;border:0;border-radius:7px;font-weight:750}
 #bayLab output{display:block;border-left:3px solid #ffb53e;padding:5px 9px;background:#233f49}#bayLab input{accent-color:#82efd0}
 @media(max-width:680px){#bayLab{inset:auto 0 0;margin:0;width:100%;max-width:none;max-height:51dvh;padding:10px;font-size:14px}#bayLab .pairs{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}#bayLab p{margin:4px 0}}
 </style><strong>STATION 9 / BAY C · XL PAUSED</strong>
 <p>Preview fixtures only · no extra housing in live Bay C.</p><div class="pairs">
 <label>Example<select id="bayProfile">${profiles.map(p=>"<option>"+p.name+"</option>").join("")}</select></label>
 <label>Housing<select id="bayHousing"><option>120 mm</option><option>35 mm</option><option>1 mm</option></select></label>
 <label>Cart<select id="bayCart"><option>Absent</option><option>In aisle</option><option>200 mm west</option></select></label>
 <label>Movement<select id="bayDir"><option>Approach</option><option>Reverse</option></select></label></div>
 <output aria-live="polite"></output>
 <label>Preview · <span></span><input aria-label="Movement preview" type="range" min="0" max="100" value="100"></label>
 <details><summary>Switch reach estimate</summary><label>Switch height in mm<input id="bayHeight" type="range" min="750" max="1650" step="10" value="1100"></label><div id="bayEstimate"></div><small>Example shoulder 1,050 mm seated or 1,320 mm standing. Straight wrist distance only. Use and grip untested.</small></details>
 <button>Resume Free Drive</button><small>Independent straight sweeps. Assumes level ground and an open bay. Comfort and turning remain unchecked.</small>`;
 document.body.append(panel);
 const [profile,housing,cart,dir]=Array.from(panel.querySelectorAll("select")),slider=panel.querySelector("input")!,out=panel.querySelector("output")!;
 const group=new T.Group(),body=new T.Group(),camera=new T.OrthographicCamera(-2,2,2,-2,6.9,14);
 group.visible=false;scene.add(group);
 const cube=new T.BoxGeometry(),materials=new Map<number,T.MeshBasicMaterial>();
 function box(parent:T.Group,color:number,a:number,b:number,z:number,w:number,d:number,h:number){
  if(!materials.has(color))materials.set(color,new T.MeshBasicMaterial({color}));
  const mesh=new T.Mesh(cube,materials.get(color));mesh.scale.set(w,h,d);mesh.position.set(a,z,-b);parent.add(mesh);
 }
 const height=panel.querySelector<HTMLInputElement>("#bayHeight")!,estimate=panel.querySelector<HTMLElement>("#bayEstimate")!;
 let start=43000,stop=0,clear=false;
 // Same illustrative shoulder and wrist dimensions as the reach page.
 function reach(){
  const h=height.valueAsNumber,shoulder=profile.selectedIndex===3?1320.1:1050;
  const margin=480.48-Math.hypot(x-left-170.015,h-shoulder);
  estimate.textContent=h+" mm · "+(!clear||dir.selectedIndex?"Check a clear approach first":Math.round(Math.abs(margin))+" mm "+(margin>=0?"within span":"short of switch"));
 }
 height.oninput=reach;
 function position(){
  const mm=stop*slider.valueAsNumber/100,y=(start+(dir.selectedIndex?-mm:mm))/1000;
  body.position.set(x/1000,ground.heightM(x/1000,y)??0,-y);
  panel.querySelector("span")!.textContent=slider.disabled?"unavailable":(mm/1000).toFixed(2)+" m";
 }
 function refresh(){
  const {result,fixtures,layers,start:s}=bayCheck(units(),walls,profile.selectedIndex,parseInt(housing.value),cart.selectedIndex,!!dir.selectedIndex);
  start=s;group.clear();body.clear();group.add(body);
  for(const b of fixtures)if(b.kind==="box"){
   const cart=b.id==="cart";
   box(group,cart?0xff9935:0xff4433,(b.x[0]+b.x[1])/2000,(b.y[0]+b.y[1])/2000,(b.z[0]+b.z[1])/2000,(b.x[1]-b.x[0])/1000,(b.y[1]-b.y[0])/1000,(b.z[1]-b.z[0])/1000);
  }
  const hit=result?.firstContact;
  stop=hit?.at??(result?.state==="clear"?2900:0);
  for(let i=0;i<=28;i++){
   const y=43+i*.1;
   box(group,0xffda67,x/1000,y,(ground.heightM(x/1000,y)??0)+.04,.035,.055,.01);
  }
  for(const l of layers??[])box(body,l.id==="controller"?0xffbf22:l.z[1]>1100?0x095960:l.z[1]<400?0x7ff9db:0x17af9b,-(l.y[0]+l.y[1])/2000,(l.x[0]+l.x[1])/2000,(l.z[0]+l.z[1])/2000,(l.y[1]-l.y[0])/1000,(l.x[1]-l.x[0])/1000,(l.z[1]-l.z[0])/1000);
  if(hit&&hit.obstacle==="housing")box(group,0xff5140,left/1000,45.9,1.9,.07,.23,.03);
  const obstacle=hit?.obstacle.startsWith("[")?"parked rig":hit?.obstacle;
  out.textContent=(dir.selectedIndex?"Reverse · ":"Approach · ")+(!result?"No geometry supplied. Choose an example.":hit?"Blocked · "+hit.layer.split(" · ").pop()+" / "+obstacle+" at "+(stop/1000).toFixed(2)+" m":result.state==="clear"?"Straight path clear · "+Math.floor(Math.min(...result.clearance.map(c=>c.lower))+1e-6)+" mm minimum gap":"Path unproven");
  clear=result?.state==="clear";reach();
  slider.disabled=!stop;slider.value="100";position();
 }
 panel.onchange=e=>{if(e.target instanceof HTMLSelectElement)refresh()};slider.oninput=position;
 function open(){
  if(panel.open)return;
  release();refresh();root.classList.add("bay-open");group.visible=true;panel.showModal();
 }
 function close(){panel.close();root.classList.remove("bay-open");group.visible=false;release();renderer.domElement.focus()}
 panel.oncancel=e=>{e.preventDefault();close()};panel.querySelector("button")!.onclick=close;
 function draw(){
  const width=innerWidth,height=innerHeight,mobile=width<=680;
  const px=Math.min((width-(mobile?0:panel.offsetWidth+24))/3.5,(height-(mobile?panel.offsetHeight:0))/5.4);
  const dx=width/(2*px),dy=height/(2*px);
  camera.left=-dx;camera.right=dx;camera.top=dy;camera.bottom=-dy;
  camera.position.set(bays[2]-1.3+(mobile?0:panel.offsetWidth/(2*px)),9,-44.7+(mobile?panel.offsetHeight/(2*px):0));
  camera.up.set(0,0,-1);camera.lookAt(camera.position.x,0,camera.position.z);camera.updateProjectionMatrix();
  if(renderer.domElement.width!==Math.floor(width*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(height*renderer.getPixelRatio()))renderer.setSize(width,height,false);
  renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);renderer.render(scene,camera);
 }
 return {launch,foot,open,draw,get active(){return panel.open}};
}
