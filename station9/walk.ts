import * as T from "three";
import {harbour} from "../family/harbour";
import {cast} from "../family/actor";
import {blocksRig,cabCenter,clearRig,exitPoint,nearCab} from "./cabs";
import {floorAt,footing,type Foot} from "./footing";
import {company} from "./lot-view";
import {chairs,ease,knee,seatHigh,sitAt} from "./lot";
import type {Unit} from "../machines/free";
import {freeNames} from "../machines/free-fleet";
import stairs from "./stairs.json";
import {passenger,clearView,railBy} from "./klitsa/afoot";
import {decks,type Party} from "./klitsa/berth";

const V=T.Vector3, up=new V(0,1,0), {clamp,lerp,smoothstep}=T.MathUtils;
const el=(s:string)=>document.getElementById(s)!;
export async function walkMode(renderer:T.WebGLRenderer,keys:Set<string>,release:()=>void,world:T.Scene,units:readonly Unit[],follow:()=>number,board:(i:number)=>void,tick:()=>number,blocked?:(x:number,y:number)=>boolean,label:(i:number)=>string=i=>freeNames[units[i].t],sight?:(a:{x:number;y:number},b:{x:number;y:number})=>number){
 const scene=new T.Group(),offset=new V(49.43,0,-43);scene.position.copy(offset);world.add(scene);
 const camera=new T.PerspectiveCamera(53,1,.04,570);
 // Cut only the benchmark geometry between the camera and the player.
 // The avatar keeps the normal camera frustum, even beside a stair wall.
 const cut=new T.Plane(new V(0,1,0),10000);
 const building=world.getObjectByName("station9-c44")!;
 for(const mesh of building.children)if(mesh instanceof T.Mesh)mesh.material.clippingPlanes=[cut];
 world.getObjectByName("Station 9 bay doors")?.traverse(o=>{if(o instanceof T.Mesh)o.material.clippingPlanes=[cut]});
 renderer.localClippingEnabled=true;
 const lamp=new T.PointLight(0xfff4d5,3.3,6,2);scene.add(lamp);
 const tint=new T.HemisphereLight(0xd8eef9,0xb9aba0,.65);scene.add(tint);
 let who=0;
 // The chair you are in or getting out of, and how far down you are.
 let chair=-1,down=0,rising=false;
 const picker=await harbour(renderer,i=>{
   who=i;chair=-1;down=0;rising=false;const person=picker.family[i];
   scene.add(person.figure);person.reset();person.figure.visible=active&&!eyes;
   release();if(!active)toggle();
   draw();
 });
 const familyButton=document.createElement("button");familyButton.id="family";familyButton.textContent="Family";
 const wave=document.createElement("button");wave.id="sayHi";wave.textContent="Wave";
 const open=()=>{release();picker.open(who)};
 familyButton.onclick=open;wave.onclick=()=>hail();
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
 let active=false,eyes=false,walking=false,soon=0,angle=0,heading=0,pitch=.25,zoom=1,stride=0,perch=0,swing=0;
 let pos:Foot={x:0,y:0,z:0},smoothZ=0,drag:number|null=null;
 const ferry=passenger();
 picker.family[who].figure.visible=lamp.visible=tint.visible=false;legs.forEach(l=>l.shadow.visible=false);
 // The family at the lot carries on whether you drive or walk: once a tick, and once a picture.
 const lot=company(world,picker.family,units);world.userData.lotStep=()=>{
  lot.step(follow(),active?pos:null,who);
  // E pressed in the last moment of rolling, with 0 on the dial, opens the door once she is still.
  if(soon){const v=units[follow()].c.v;if(active||tick()>soon||Math.abs(v)>700)soon=0;else if(!v){soon=0;toggle()}}
 };world.userData.lotDraw=lot.draw;
 const hail=()=>{picker.family[who].wave();lot.lot.hail()};
 // A chair stops you the way a wall does, but stepping away from one is always allowed.
 const wall=blocked;blocked=(x,y)=>!!wall?.(x,y)||lot.lot.shut(x,y,active?pos:undefined);
 const clear=(p:{x:number;y:number})=>!blocked?.(p.x,p.y)&&floorAt(p.x,p.y)!==null;
 const nearby=()=>pos.y>=-430&&pos.x<236&&pos.z>.35?-1:nearCab(units,pos,clear);
 const status=()=>({character:cast[who].name,...pos,heading:angle,facing:heading,eyes,near:chair<0?nearby():-1,chair:chair<0?lot.lot.chair(pos.x,pos.y):chair,seated:chair<0?0:down,rise:(pos.x>=236||pos.y< -430)?0:Math.max(0,Math.round(pos.z*23/3.962))});
 function toggle(){
  if(active){
   if(chair>=0){rising=true;return}
   const i=nearby();if(i<0){chair=lot.lot.chair(pos.x,pos.y);return}
   board(i);
  }else{
   const i=follow(),u=units[i],p=exitPoint(units,i,clear);
   if(u.c.v&&Math.abs(u.c.v)<700){soon=tick()+90;return}
   if(!p){u.until=tick()+120;u.notice=u.c.v?"Stop to exit":"No clear exit · Reposition the truck";return}
   pos={...p,z:floorAt(p.x,p.y)!};smoothZ=pos.z;ferry.stand(pos,true);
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
 /** Back up to the chair, sit, and look at the water. Getting up is the same the other way. */
 function rest(){
  const t=chairs[chair],to=sitAt(chair,who),left=Math.hypot(to.x-pos.x,to.y-pos.y),d=Math.min(left,.03),turn=(a:number)=>Math.atan2(Math.sin(t.yaw-a),Math.cos(t.yaw-a));
  if(rising)down=Math.max(0,down-1/45);
  else{
   if(d>1e-6)pos={...pos,x:pos.x+(to.x-pos.x)*d/left,y:pos.y+(to.y-pos.y)*d/left};
   heading+=clamp(turn(heading),-.08,.08);if(down<1)angle+=turn(angle)*.05;
   if(left<.001&&Math.abs(turn(heading))<.02)down=Math.min(1,down+1/45);
  }
  const back=knee[who]*ease(down);
  picker.family[who].sit({height:seatHigh,lap:true},down);
  picker.family[who].move(rising?0:d,{x:pos.x-49.43-back*Math.cos(heading),y:smoothZ,z:43-pos.y+back*Math.sin(heading),yaw:heading+Math.PI/2});
  if(rising&&!down){chair=-1;rising=false}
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
 /** Heel and toe of both shoes, for anything that must not move while someone is standing on it. */
 function party():Party{
  const c=Math.cos(heading),s=Math.sin(heading);
  return {id:cast[who].name,driver:true,touch:[[-.14,-.1],[-.14,.1],[.14,-.1],[.14,.1]].map(([f,l])=>[pos.x+c*f-s*l,pos.y+s*f+c*l] as const)};
 }
 function step(){
  // A deck that has moved has taken them with it, feet, eyes and all.
  const carried=ferry.ride(pos);
  if(carried!==pos){picker.family[who].carry(carried.x-pos.x,pos.y-carried.y);smoothZ+=carried.z-pos.z;pos=carried}
  angle+=(on("arrowleft")-on("arrowright"))*.034;
  if(chair>=0)return rest();
  const f=on("w")+on("arrowup")-on("s")-on("arrowdown"),l=on("a")-on("d"),n=Math.hypot(f,l);
  const old=pos;
  if(n){
   const pace=(pos.y>63.4&&pos.y<68&&pos.x>60&&pos.x<92?1.32:keys.has("shift")?4.6:2.25)/60/n;
   const dx=(Math.cos(angle)*f-Math.sin(angle)*l)*pace,dy=(Math.sin(angle)*f+Math.cos(angle)*l)*pace;
   if(!advance(dx,dy)){if(Math.abs(dx)>1e-7)advance(dx,0);if(Math.abs(dy)>1e-7)advance(0,dy)}
  }
  const moved=Math.hypot(pos.x-old.x,pos.y-old.y);
  walking=moved>1e-6;ferry.stand(pos,moved>0);
  if(walking){
   const diff=Math.atan2(pos.y-old.y,pos.x-old.x)-heading;
   heading+=clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),-.22,.22);
   stride+=moved/.28;
  }
  // Looking out over a rail within reach, they turn to it and rest their hands on it.
  if(!walking&&railBy(pos,angle)){const e=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));heading+=clamp(e,-.05,.05)}
  smoothZ=lerp(smoothZ,pos.z,.24);
  picker.family[who].move(moved,{x:pos.x-49.43,y:smoothZ,z:43-pos.y,yaw:heading+Math.PI/2});
  picker.family[who].hold(walking?null:railBy(pos,heading));
 }
 function draw(paint=true){
  const state=status();if(!paint)return state;
  const back=chair<0?0:knee[who]*ease(down),p=new V(pos.x-49.43-back*Math.cos(heading),smoothZ,43-pos.y+back*Math.sin(heading)),f=new V(Math.cos(heading),0,-Math.sin(heading)),right=new V(f.z,0,-f.x);
  const person=picker.family[who];
  person.figure.position.copy(p);person.figure.rotation.y=heading+Math.PI/2;
  // Look at the cab within reach, otherwise where the camera is looking.
  const cab=state.near<0?null:cabCenter(units[state.near]);
  person.look(cab?{x:cab.x-49.43,y:p.y+1.9,z:43-cab.y}:{x:p.x+Math.cos(angle)*8,y:p.y+person.eye-8*Math.tan(pitch-.25),z:p.z-Math.sin(angle)*8});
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
  const focus=p.clone().add(offset).addScaledVector(up,person.height*.59-.8*person.low).addScaledVector(aim,.24);
  const indoors=pos.y>43&&pos.y<73&&pos.x>49&&pos.x<92;
  const dist=zoom*(indoors?3.25:3.85)*Math.max(1,.65*innerHeight/innerWidth)*(person.height/1.8);
  camera.aspect=innerWidth/innerHeight;camera.fov=eyes?76:56;
  picker.family[who].figure.visible=!eyes;
  if(!eyes&&indoors)cut.setFromNormalAndCoplanarPoint(aim,p.clone().add(offset).addScaledVector(aim,-.32));
  else cut.setComponents(0,1,0,10000);
  if(eyes){
   camera.near=.045;camera.position.copy(p).add(offset).addScaledVector(up,person.eye-person.low);
   camera.lookAt(camera.position.clone().add(aim).addScaledVector(up,-Math.tan(pitch)));
  }else{
   const beside=new V(-aim.z,0,aim.x);
   const from=(r:number,s=0)=>{const q=Math.max(pitch,Math.min(1.25,pitch+r)),k=-dist*Math.cos(q);return focus.clone().addScaledVector(aim,k*Math.cos(s)).addScaledVector(beside,k*Math.sin(s)).addScaledVector(up,dist*Math.sin(q))};
   const open=(c:T.Vector3)=>{const a={x:focus.x,y:-focus.z,z:focus.y},b={x:c.x,y:-c.z,z:c.y};return Math.min(clearView(a,b),indoors?1:Math.min(clearRig(units,a,b,pos.z),sight?.(a,b)??1))};
   // Aboard, the steel is closer than the camera likes to be. With a rail behind them it looks from higher up.
   let want=0,most=open(from(0));
   for(let r=.2;r<=.6&&most<.45;r+=.2){const n=open(from(r));if(n>most+.04){most=n;want=r}}
   // With a casing or a truck right behind them no height is clear, so it comes round to one side, the side it is already on first.
   const side=swing<0?-1:1;let round=0;
   if(most<.45)for(const s of [.6*side,-.6*side,1.2*side,-1.2*side])for(let r=0;r<=1;r+=.25){const n=open(from(r,s));if(n>most+.04){most=n;want=r;round=s}}
   swing=round||Math.abs(swing)>.01?lerp(swing,round,.3):0;
   perch=want||perch>.01?lerp(perch,want,.3):0;
   camera.position.copy(from(perch,swing));const near=open(camera.position);
   if(near<1)camera.position.lerpVectors(focus,camera.position.clone(),Math.max(Math.min(1,.9/dist),near));
   camera.near=indoors?Math.max(.09,dist-1.18):.08;camera.lookAt(focus);
  }
  camera.updateProjectionMatrix();// Outdoors it hangs well back. Close behind the head it burns the hair and cap white in the follow view.
  lamp.position.copy(p).addScaledVector(up,indoors?1.93:2.7).addScaledVector(f,indoors?-.42:-1.3);
  if(renderer.domElement.width!==Math.floor(innerWidth*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(innerHeight*renderer.getPixelRatio()))renderer.setSize(innerWidth,innerHeight,false);
  renderer.setViewport(0,0,innerWidth,innerHeight);
  renderer.shadowMap.needsUpdate=true;
  renderer.render(world,camera);
  const {near,rise}=state;
  el("goDrive").hidden=near<0;
  if(near>=0)el("goDrive").textContent="E　Board "+label(near);
  // Beside the bed there is no door, and a grey button does not say so.
  else{const t=units[follow()].c.pose;if(Math.hypot(t.x/1000-pos.x,t.y/1000-pos.y)<10)el("goDrive").textContent="Board at the cab"}
  const atLot=Math.abs(pos.x-140)<32&&Math.abs(pos.y+590)<35;
  el("stairName").textContent=cast[who].name+"　/　"+(indoors?"Station 9":pos.y>= -470?"Works XL":atLot?"519 Chester":pos.y>= -700&&pos.x<465?"Chester hill":decks.get(units[0])?.word(cast[who].name)||(pos.y< -700?"Malahat":"Chester Inlet"));
  el("rise").textContent=atLot?chair>=0&&!rising?"Stay as long as you like":"Pull up a chair, or wave":pos.y< -430?"M　Map":pos.x>=236&&pos.z>.05?"+"+pos.z.toFixed(2)+" m":rise===23?"Level 2":rise===12?"Landing":rise?"Step "+rise+" / 23":indoors?"Hall 117":"M　Map";
  el("progress").style.width=(100*rise/23)+"%";
  if(near<0&&state.chair>=0){el("goDrive").hidden=false;el("goDrive").textContent=chair<0?"E　Sit":"E　Stand"}
  return state;
 }
 return {open,get choosing(){return picker.active},get active(){return active},party,person:()=>({id:cast[who].name,x:pos.x,y:pos.y}),step,draw,toggle,key(k:string){
  if(k==="g")hail();else if(k==="v")view();
  else if(k==="f"){angle=heading;pitch=eyes?.05:.25;zoom=1}
  else keys.add(k);
 },
 /** Who you are, and where you stand when you are out of the cab. */
 save:()=>({who,...active?{foot:[pos.x,pos.y,pos.z,angle,heading]}:{},...active&&chair>=0&&!rising?{chair}:{}}),
 /** False if nobody can stand there now. Then you are in the cab. */
 load(a:{who:number;foot?:number[];chair?:number}){
  who=a.who;lot.be(who);for(const p of picker.family)p.figure.removeFromParent();
  scene.add(picker.family[who].figure);picker.family[who].figure.visible=false;
  if(!a.foot)return true;
  const [x,y,z,turn,facing]=a.foot,at={x,y,z},floor=footing(at,at);
  // Someone in a chair is inside what the chair keeps clear, so the seat is asked for instead.
  const near=lot.lot.chair(x,y),seat=near>=0&&near===a.chair;
  // Someone who has just got up has not stepped clear of it yet either.
  const up=near>=0&&Math.hypot(sitAt(near,who).x-x,sitAt(near,who).y-y)<.2;
  if(floor===null||(seat||up?wall:blocked)?.(x,y)||blocksRig(units,at))return false;
  if(seat){chair=a.chair!;down=1;rising=false}
  pos={x,y,z:floor};smoothZ=floor;ferry.stand(pos,true);angle=turn;heading=facing;picker.family[who].reset();
  active=true;picker.family[who].figure.visible=lamp.visible=tint.visible=true;
  el("free").classList.add("walking");return true;
 }};
}
