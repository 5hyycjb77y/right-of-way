import * as T from "three";
import {harbour} from "../family/harbour";
import {cast} from "../family/actor";
import {blocksRig,exitPoint,nearCab} from "./cabs";
import {floorAt,footing,type Foot} from "./footing";
import type {Unit} from "../machines/free";
import {freeNames} from "../machines/free-fleet";
import stairs from "./stairs.json";

const V=T.Vector3, up=new V(0,1,0), {clamp,lerp,smoothstep}=T.MathUtils;
const el=(s:string)=>document.getElementById(s)!;
export async function walkMode(renderer:T.WebGLRenderer,keys:Set<string>,release:()=>void,world:T.Scene,units:readonly Unit[],follow:()=>number,board:(i:number)=>void,tick:()=>number,blocked?:(x:number,y:number)=>boolean,label:(i:number)=>string=i=>freeNames[units[i].t]){
 const scene=new T.Group(),offset=new V(49.43,0,-43);scene.position.copy(offset);world.add(scene);
 const camera=new T.PerspectiveCamera(53,1,.04,570);
 // Cut only the benchmark geometry between the camera and the player.
 // The avatar keeps the normal camera frustum, even beside a stair wall.
 const cut=new T.Plane(new V(0,1,0),10000);
 const building=world.getObjectByName("station9-c44")!;
 for(const mesh of building.children)if(mesh instanceof T.Mesh)mesh.material.clippingPlanes=[cut];
 renderer.localClippingEnabled=true;
 const lamp=new T.PointLight(0xfff4d5,3.3,6,2);scene.add(lamp);
 const tint=new T.HemisphereLight(0xd8eef9,0xb9aba0,.65);scene.add(tint);
 let who=0;
 const picker=await harbour(renderer,i=>{
   who=i;const person=picker.family[i];
   scene.add(person.figure);person.reset();person.figure.visible=active&&!eyes;
   release();if(!active)toggle();
   draw();
 });
 const familyButton=document.createElement("button");familyButton.id="family";familyButton.textContent="Family";
 const wave=document.createElement("button");wave.id="sayHi";wave.textContent="Wave";
 const open=()=>{release();picker.open(who)};
 familyButton.onclick=open;wave.onclick=()=>picker.family[who].wave();
 document.querySelector(".walk-buttons")!.prepend(familyButton,wave);
 const castButton=document.createElement("button");castButton.id="pickFamily";castButton.textContent="Family";
 castButton.onclick=()=>{if(!units[follow()].c.v)open()};
 document.querySelector("#free nav")!.prepend(castButton);
 const shadowCanvas=document.createElement("canvas");shadowCanvas.width=shadowCanvas.height=128;
 const paint=shadowCanvas.getContext("2d")!,shade=paint.createRadialGradient(64,64,3,64,64,64);
 shade.addColorStop(0,"#071c29b0");shade.addColorStop(1,"#071c2900");paint.fillStyle=shade;paint.fillRect(0,0,128,128);
 const contact=new T.CanvasTexture(shadowCanvas);
 const legs=["l","r"].map(side=>{

  const shadow=new T.Mesh(new T.PlaneGeometry(.25,.26),new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  return {shadow};
 });
 function build(a:typeof stairs[number]){
  const group=new T.Group();scene.add(group);
  const rows=a.steps, x=rows[0][0],z=(rows[0][2]+rows[0][3])/2,b=(rows[21][2]+rows[21][3])/2;
  const w=a.width;
  const steel=0x204453,brass=0xffb137;
  function mesh(geo:T.BufferGeometry,color:number){
   const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color,flatShading:true,side:T.DoubleSide}));
   obj.castShadow=obj.receiveShadow=true;group.add(obj);return obj;
  }
  function box(X:number,Y:number,Z:number,l:number,h:number,d:number,color:number){
   const obj=mesh(new T.BoxGeometry(l,h,d),color);obj.position.set(X,Y,Z);return obj;
  }
  for(const [i,[x0,x1,z0,z1,h]] of rows.entries()){
   if(i!==11)box(i<11?x0+.026:x1-.026,h+.002,(z0+z1)/2,.052,.004,w-.05,brass);
  }
  // The C44 slab stops one going short of the last step. Only this game insert spans the gap.
  box(x+.14,a.top-.06,b,.28,.12,w,steel);
  box(x+.14,a.top+.002,b,.275,.004,w-.04,brass);

  const doorX=a===stairs[0]?12.001:35.140;
  const doorZ=a===stairs[0]?-21.013:-21.015;
  const pivot=new T.Group();pivot.position.set(doorX-.481,0,doorZ+.073);group.add(pivot);
  const leaf=box(0,0,0,.962,2.085,.045,0x196170);pivot.add(leaf);leaf.position.set(.481,1.0425,0);
  for(const [X,Y,Z,W,H,D,C] of [[.84,1,.043,.18,.034,.055,brass],[.47,.185,.026,.91,.29,.01,steel],[.51,1.56,.026,.46,.57,.012,0x86adba]]){
   const o=box(0,0,0,W,H,D,C);pivot.add(o);o.position.set(X,Y,Z)
  }
  const label=document.createElement("canvas");label.width=512;label.height=128;
  const c=label.getContext("2d")!;c.fillStyle="#123745";c.fillRect(0,0,512,128);c.fillStyle="#ffbc45";c.fillRect(0,0,12,128);
  c.fillStyle="#ffffed";c.font="bold 76px system-ui";c.fillText("STAIR 0"+(a===stairs[0]?1:2),37,94);
  const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
  const badge=new T.Mesh(new T.PlaneGeometry(1.24,.31),new T.MeshBasicMaterial({map}));badge.position.set(doorX,2.30,doorZ+.48);group.add(badge);
  return {doorX,doorZ,pivot};
 }
 const sets=stairs.map(build);scene.add(picker.family[0].figure);
 let active=false,eyes=false,walking=false,angle=0,heading=0,pitch=.25,zoom=1,stride=0;
 let pos:Foot={x:0,y:0,z:0},smoothZ=0,drag:number|null=null;
 picker.family[who].figure.visible=lamp.visible=tint.visible=false;legs.forEach(l=>l.shadow.visible=false);
 const clear=(p:{x:number;y:number})=>!blocked?.(p.x,p.y)&&floorAt(p.x,p.y)!==null;
 const nearby=()=>pos.x<236&&pos.z>.35?-1:nearCab(units,pos,clear);
 const status=()=>({character:cast[who].name,...pos,heading:angle,facing:heading,eyes,near:nearby(),rise:pos.x>=236?0:Math.max(0,Math.round(pos.z*23/3.962))});
 function toggle(){
  if(active){
   const i=nearby();if(i<0)return;
   board(i);
  }else{
   const i=follow(),u=units[i],p=exitPoint(units,i,clear);
   if(!p){u.until=tick()+120;u.notice=u.c.v?"Stop to exit":"No clear exit · Reposition the truck";return}
   pos={...p,z:floorAt(p.x,p.y)!};smoothZ=pos.z;
   angle=heading=u.c.pose.h*Math.PI/180;pitch=eyes?.05:.25;zoom=1;stride=0;
   walking=false;picker.family[who].reset();
  }
  cut.setComponents(0,1,0,10000);
  drag=null;release();active=!active;
  picker.family[who].figure.visible=lamp.visible=tint.visible=active;
  for(const l of legs)l.shadow.visible=false;
  for(const s of sets)s.pivot.rotation.y=0;
  el("free").classList.toggle("walking",active);
 }
 function view(){eyes=!eyes;el("eye").textContent=eyes?"V　Follow":"V　Eyes";pitch=eyes?.05:.25;zoom=1}
 el("eye").onclick=view;
 el("goDrive").onclick=toggle;
 const canvas=renderer.domElement;
 canvas.addEventListener("pointerdown",e=>{if(active){canvas.setPointerCapture(e.pointerId);drag=e.pointerId;e.stopImmediatePropagation()}},true);
 canvas.addEventListener("pointermove",e=>{if(active){if(drag===e.pointerId){angle-=e.movementX*.007;pitch=clamp(pitch+e.movementY*.006,-.55,1.25)}e.stopImmediatePropagation()}},true);
 canvas.addEventListener("lostpointercapture",()=>drag=null);
 canvas.addEventListener("wheel",e=>{if(active){e.preventDefault();e.stopImmediatePropagation();zoom=clamp(zoom*Math.exp(.001*e.deltaY),.45,2)}},{capture:true,passive:false});
 const on=(k:string)=>Number(keys.has(k));
 function advance(dx:number,dy:number){
  const p={x:pos.x+dx,y:pos.y+dy},z=footing(p,pos);
  if(z===null||Math.abs(z-pos.z)>.205||blocked?.(p.x,p.y)||blocksRig(units,p))return false;
  pos={...p,z};return true;
 }
 function step(){
  angle+=(on("arrowleft")-on("arrowright"))*.034;
  const f=on("w")-on("s"),l=on("a")-on("d"),n=Math.hypot(f,l);
  const old=pos;
  if(n){
   const pace=(pos.y>63.4&&pos.y<68&&pos.x>60&&pos.x<92?1.32:keys.has("shift")?4.6:2.25)/60/n;
   const dx=(Math.cos(angle)*f-Math.sin(angle)*l)*pace,dy=(Math.sin(angle)*f+Math.cos(angle)*l)*pace;
   if(!advance(dx,dy)){if(Math.abs(dx)>1e-7)advance(dx,0);if(Math.abs(dy)>1e-7)advance(0,dy)}
  }
  const moved=Math.hypot(pos.x-old.x,pos.y-old.y);
  walking=moved>1e-6;
  if(walking){
   const diff=Math.atan2(pos.y-old.y,pos.x-old.x)-heading;
   heading+=clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),-.22,.22);
   stride+=moved/.28;
  }
  smoothZ=lerp(smoothZ,pos.z,.24);
  picker.family[who].move(moved);
 }
 function draw(paint=true){
  const state=status();if(!paint)return state;
  const p=new V(pos.x-49.43,smoothZ,43-pos.y),f=new V(Math.cos(heading),0,-Math.sin(heading)),right=new V(f.z,0,-f.x);
  const person=picker.family[who];
  person.figure.position.copy(p);person.figure.rotation.y=heading+Math.PI/2;
  let j=0;
  person.pose((side,ahead)=>{
   const foot=p.clone().addScaledVector(right,side).addScaledVector(f,ahead);
   const support=footing({x:foot.x+49.43,y:43-foot.z},pos)??pos.z;
   const shadow=legs[j++].shadow;
   shadow.position.copy(foot);shadow.position.y=support+.008;
   shadow.visible=!eyes;
   return support-p.y;
  });
  for(const s of sets)s.pivot.rotation.y=1.57*(1-smoothstep(Math.hypot(p.x-s.doorX,p.z-s.doorZ,p.y),.9,2.15));
  const aim=new V(Math.cos(angle),0,-Math.sin(angle));
  const focus=p.clone().add(offset).addScaledVector(up,person.height*.59).addScaledVector(aim,.24);
  const indoors=pos.y>43&&pos.y<73&&pos.x>49&&pos.x<92;
  const dist=zoom*(indoors?3.25:3.85)*Math.max(1,.65*innerHeight/innerWidth)*(person.height/1.8);
  camera.aspect=innerWidth/innerHeight;camera.fov=eyes?76:56;
  picker.family[who].figure.visible=!eyes;
  if(!eyes&&indoors)cut.setFromNormalAndCoplanarPoint(aim,p.clone().add(offset).addScaledVector(aim,-.32));
  else cut.setComponents(0,1,0,10000);
  if(eyes){
   camera.near=.045;camera.position.copy(p).add(offset).addScaledVector(up,person.eye);
   camera.lookAt(camera.position.clone().add(aim).addScaledVector(up,-Math.tan(pitch)));
  }else{
   camera.position.copy(focus).addScaledVector(aim,-dist*Math.cos(pitch)).addScaledVector(up,dist*Math.sin(pitch));
   camera.near=indoors?Math.max(.09,dist-1.18):.08;camera.lookAt(focus);
  }
  camera.updateProjectionMatrix();lamp.position.copy(p).addScaledVector(up,1.93).addScaledVector(f,-.42);
  if(renderer.domElement.width!==Math.floor(innerWidth*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(innerHeight*renderer.getPixelRatio()))renderer.setSize(innerWidth,innerHeight,false);
  renderer.setViewport(0,0,innerWidth,innerHeight);
  renderer.shadowMap.needsUpdate=true;
  renderer.render(world,camera);
  const {near,rise}=state;
  el("goDrive").hidden=near<0;
  if(near>=0)el("goDrive").textContent="E　Board "+label(near);
  el("stairName").textContent=cast[who].name+"　/　"+(indoors?"Station 9":pos.y< -470?"Chester Inlet":"Works XL");
  el("rise").textContent=pos.x>=236&&pos.z>.05?"+"+pos.z.toFixed(2)+" m":rise===23?"Level 2":rise===12?"Landing":rise?"Step "+rise+" / 23":indoors?"Hall 117":"M　Map";
  el("progress").style.width=(100*rise/23)+"%";
  return state;
 }
 return {open,get choosing(){return picker.active},get active(){return active},step,draw,toggle,key(k:string){
  if(k==="g")picker.family[who].wave();else if(k==="v")view();
  else if(k==="f"){angle=heading;pitch=eyes?.05:.25;zoom=1}
  else keys.add(k);
 }};
}
