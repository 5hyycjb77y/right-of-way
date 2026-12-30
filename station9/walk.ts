import {onFlight} from "./climb-routes";
import {driver,isHero} from "../family/hero";
import {mountSolids} from "./solid-view";
import {solid} from "./solid";
import {forest} from "./tree-solids";
import * as T from "three";
import {harbour} from "../family/harbour";
import {calm} from "../family/actor";
import type {CrewActor} from "../family/crew";
import {blocksRig,cabCenter,clearRig,exitPoint,nearCab} from "./cabs";
import {floorAt,footing,tread,type Foot} from "./footing";
import {Gait,pace} from "./gait";
import {push,Roll} from "./roll";
import {steps,under} from "./steps";
import {Climb,hoist,routes,type Route} from "./climb";
import {barAt,mountClimb} from "./climb-view";
import {company} from "./lot-view";
import {chairs,ease,knee,seatHigh,sitAt} from "./lot";
import type {Unit} from "../machines/free";
import {freeNames} from "../machines/free-fleet";
import stairs from "./stairs.json";
import {passenger,clearView,railBy} from "./klitsa/afoot";
import {decks,type Party} from "./klitsa/berth";

const V=T.Vector3, up=new V(0,1,0), {clamp,lerp,smoothstep}=T.MathUtils;
const el=(s:string)=>document.getElementById(s)!;
/** A soft pale ring for a landing. */
function haze(){
 const c=document.createElement("canvas");c.width=c.height=64;
 const g=c.getContext("2d")!,r=g.createRadialGradient(32,32,8,32,32,32);
 r.addColorStop(0,"#d9cfae00");r.addColorStop(.6,"#d9cfaecc");r.addColorStop(1,"#d9cfae00");g.fillStyle=r;g.fillRect(0,0,64,64);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}
export async function walkMode(renderer:T.WebGLRenderer,keys:Set<string>,release:()=>void,world:T.Scene,units:readonly Unit[],follow:()=>number,board:(i:number)=>void,tick:()=>number,blocked?:(x:number,y:number)=>boolean,label:(i:number)=>string=i=>freeNames[units[i].t],sight?:(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number})=>number,climbing=true,doors?:import("./doorkeeper").Doorkeeper){
 mountSolids(world,units);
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
 /** Whoever you are. One of the crew may roll instead of walk. */
 const me=()=>picker.person(who),wheels=()=>who>3&&(me() as CrewActor).rolls?me() as CrewActor:null,kneeAt=()=>knee[who]??me().knee,rolling=new Roll(doors);
 const fitButtons=()=>{const b=document.getElementById("hopFoot");if(b)b.textContent=b.textContent!.replace(/Jump|Tip/,wheels()?"Tip":"Jump");
  const g=b?.parentElement?.parentElement?.querySelector(".guide");if(g)g.textContent=g.textContent!.replace(/Space (jump|tip up)/,wheels()?"Space tip up":"Space jump")};
 /** Somebody in a wheelchair starts out facing whichever way there is room for it. */
 const makeRoom=()=>{if(wheels())for(let k=0;k<12;k++){const h=heading+(k%2?-1:1)*Math.ceil(k/2)*Math.PI/6;if(rolling.fits(pos,h,footing,stops)){heading=h;return}}};
 // The chair you are in or getting out of, and how far down you are.
 let chair=-1,down=0,rising=false;
 const picker=await harbour(renderer,i=>{
   who=i;chair=-1;down=0;rising=false;const person=me();
   scene.add(person.figure);person.reset();person.figure.visible=active&&!eyes;
   rolling.stop();gait.stop();fitButtons();release();if(active)makeRoom();else toggle();
   draw();
 });
 // Last time you were one of the crew: have them ready before the saved drive opens.
 try{if(/crew\\*":\d/.test(localStorage.getItem("row.xl.drive.1")??""))await picker.hire()}catch{/* The family is always here. */}
 const familyButton=document.createElement("button");familyButton.id="family";familyButton.textContent="People";
 const wave=document.createElement("button");wave.id="sayHi";wave.textContent="Wave";
 const open=()=>{if(active&&riding())return tell("Get down first");release();picker.open(who)};
 familyButton.onclick=open;wave.onclick=()=>hail();
 document.querySelector(".walk-buttons")!.prepend(familyButton,wave);
 const castButton=document.createElement("button");castButton.id="pickFamily";castButton.textContent="People";
 castButton.onclick=()=>{if(!units[follow()].c.v)open()};
 document.querySelector("#free nav")!.prepend(castButton);
 const shadowCanvas=document.createElement("canvas");shadowCanvas.width=shadowCanvas.height=128;
 const paint=shadowCanvas.getContext("2d")!,shade=paint.createRadialGradient(64,64,3,64,64,64);
 shade.addColorStop(0,"#071c29b0");shade.addColorStop(1,"#071c2900");paint.fillStyle=shade;paint.fillRect(0,0,128,128);
 const contact=new T.CanvasTexture(shadowCanvas);contact.colorSpace=T.SRGBColorSpace;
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
 const sets=stairs.map(build);scene.add(me().figure);
 let active=false,eyes=false,walking=false,soon=0,angle=0,heading=0,pitch=.25,zoom=1,stride=0,perch=0,swing=0;
 let pos:Foot={x:0,y:0,z:0},smoothZ=0,drag:number|null=null;
 // Run, jump and land. `wide` opens the picture a little at a run, and `puff` is the dust of a landing.
 const gait=new Gait(),quiet=calm();let wide=0,puff=0;const sound=steps();let heard=0;
 const dust=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:haze(),transparent:true,depthWrite:false,opacity:0}));
 dust.rotation.x=-Math.PI/2;dust.visible=false;scene.add(dust);
 const ferry=passenger();
 me().figure.visible=lamp.visible=tint.visible=false;legs.forEach(l=>l.shadow.visible=false);
 // The family at the lot carries on whether you drive or walk: once a tick, and once a picture.
 const lot=company(world,picker.family,units);world.userData.lotStep=()=>{
  lot.step(follow(),active?pos:null,who);
  // E pressed in the last moment of rolling, with 0 on the dial, opens the door once she is still.
  if(soon){const v=units[follow()].c.v;if(active||tick()>soon||Math.abs(v)>700)soon=0;else if(!v){soon=0;toggle()}}
 };world.userData.lotDraw=lot.draw;
 const drive=driver();
 world.userData.drawWorker=(truck:T.Group,camera:T.Camera)=>{
  if(active||!isHero(who))return;
  const u=units[follow()];
  drive(me() as CrewActor,truck,u.t,u.q.tilt||0,camera);
 };
 const hail=()=>{me().wave();lot.lot.hail()};
 // A chair stops you the way a wall does, but stepping away from one is always allowed.
 const wall=blocked;blocked=(x,y)=>!!wall?.(x,y)||lot.lot.shut(x,y,active?pos:undefined);
 const clear=(p:{x:number;y:number})=>!blocked?.(p.x,p.y)&&floorAt(p.x,p.y)!==null;
 const nearby=()=>pos.y>=-430&&pos.x<236&&pos.z>.35?-1:nearCab(units,pos,clear);
 const status=()=>({character:picker.name(who),...pos,lift:gait.lift,speed:gait.speed,heading:angle,facing:heading,eyes,climb:climb.phase,near:chair<0&&!gait.air&&!riding()?nearby():-1,chair:chair<0?wheels()||riding()?-1:lot.lot.chair(pos.x,pos.y):chair,seated:chair<0?0:down,rise:riding()||pos.x>=236||pos.y< -430?0:Math.max(0,Math.round(pos.z*23/3.962))});
 /** Out of the cab, or back into it. */
 function leave(){
  cut.setComponents(0,1,0,10000);
  drag=null;release();active=!active;
  if(me().figure.parent!==scene){scene.add(me().figure);fitButtons()}
  me().figure.visible=lamp.visible=tint.visible=active;
  for(const l of legs)l.shadow.visible=false;
  for(const s of sets)s.pivot.rotation.y=0;
  el("free").classList.toggle("walking",active);
 }
 function cabHint(){
  const u=units[follow()],p=cabCenter(u),dx=p.x-pos.x,dy=p.y-pos.y,d=Math.hypot(dx,dy);
  if(d>16)return "";
  const arrow=["↑","↖","←","↙","↓","↘","→","↗"][(Math.round((Math.atan2(dy,dx)-angle)*4/Math.PI)+16)%8];
  return (u.t==="ambulance"&&d>3?"Rear step · Inspect only · ":"")+arrow+" Cab "+Math.ceil(d)+" m";
 }
 function toggle(){
  if(active&&gait.air)return;
  // A cab door is no use to someone on a ladder, even when the truck is right under it.
  if(active&&riding())return tell(climb.phase==="wing"?"Land first":"Get down first");
  gait.stop();
  if(active){
   if(chair>=0){rising=true;return}
   const i=nearby();if(i<0){if(!wheels())chair=lot.lot.chair(pos.x,pos.y);if(chair<0)tell(cabHint()||"Move closer to a cab");return}
   board(i);
  }else{
   const i=follow(),u=units[i],p=exitPoint(units,i,clear);
   if(u.c.v&&Math.abs(u.c.v)<700){soon=tick()+90;return}
   if(!p){u.until=tick()+120;u.notice=u.c.v?"Stop to exit":"No clear exit · Reposition the truck";return}
   pos={...p,z:floorAt(p.x,p.y)!};smoothZ=pos.z;ferry.stand(pos,true);
   angle=heading=u.c.pose.h*Math.PI/180;pitch=eyes?.05:.25;zoom=1;stride=0;
   walking=false;me().reset();rolling.stop();
   makeRoom();
  }
  leave();
 }
 /** Back up to the chair, sit, and look at the water. Getting up is the same the other way. */
 function rest(){
  const t=chairs[chair],to=sitAt(chair,who,kneeAt()),left=Math.hypot(to.x-pos.x,to.y-pos.y),d=Math.min(left,.03),turn=(a:number)=>Math.atan2(Math.sin(t.yaw-a),Math.cos(t.yaw-a));
  if(rising)down=Math.max(0,down-1/45);
  else{
   if(d>1e-6)pos={...pos,x:pos.x+(to.x-pos.x)*d/left,y:pos.y+(to.y-pos.y)*d/left};
   heading+=clamp(turn(heading),-.08,.08);if(down<1)angle+=turn(angle)*.05;
   if(left<.001&&Math.abs(turn(heading))<.02)down=Math.min(1,down+1/45);
  }
  const back=kneeAt()*ease(down);
  me().brace(0);me().sit({height:seatHigh,lap:true},down);
  me().move(rising?0:d,{x:pos.x-49.43-back*Math.cos(heading),y:smoothZ,z:43-pos.y+back*Math.sin(heading),yaw:heading+Math.PI/2});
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
 const stops=(p:Foot)=>!!blocked?.(p.x,p.y)||blocksRig(units,p);
 // Ladders, cabin stairs, the crane hoist and the tarp wing. While one has them nothing else moves them, and on the ground it does nothing.
 let climb=new Climb(stops),base:Foot|null=null,tap="",told="",telling=0,lookout=false,peered=false;
 const drawClimb=climbing?mountClimb(world):undefined;
 const sail=world.getObjectByName("Tarp wing");
 const riding=()=>climb.phase!=="ground";
 let trail=1;
 // The hoist's cage and mast stop people on the ground. Trucks still ignore them, and anyone already inside may step out.
 const inHoist=(p:Foot)=>{const m=wheels()?.05:.2,dx=Math.abs(p.x-hoist.x),dy=Math.abs(p.y-hoist.y);return p.z<2.5&&(dx<.9+m&&dy<1.2+m||Math.abs(p.x-hoist.mastX)<.4+m&&dy<.4+m)};
 const walls=(p:Foot)=>stops(p)||climbing&&inHoist(p)&&!inHoist(pos);
 function tell(s:string){told=s;telling=150}
 /** The way up within a few steps. In a wheelchair that is only ever the hoist. */
 function wayUp(){
  let best:{r:Route;d:number}|null=null;
  if(climbing&&chair<0&&!gait.air&&!riding())for(const r of routes){const d=Math.hypot(r.foot.x-pos.x,r.foot.y-pos.y);if(d<(best?.d??7)&&(r.kind==="hoist"||!wheels()))best={r,d}}
  return best;
 }
 /** One tick on the way up, down or over. False leaves the tick to the walk below. */
 function ride(){
  if(!climbing)return false;
  const old=pos,was=climb.phase,held=tap?new Set([...keys,tap]):keys,asked=held.has("c");tap="";if(telling)telling--;
  const to=climb.keys(pos,heading,!!wheels(),held,gait.air);
  if(climb.notice&&(to||asked))tell(climb.notice);
  if(!to)return false;
  if(was==="ground")base=old;
  ({pos,heading}=to);smoothZ=pos.z;walking=false;gait.stop();rolling.stop();puff=0;wide=lerp(wide,0,.1);ferry.stand(pos,true);
  const now=climb.phase,flying=now==="wing",flat=Math.hypot(pos.x-old.x,pos.y-old.y),person=me();
  person.brace(0);person.hold(flying?[.26,-.26].map(x=>({x,y:barAt(person.height),z:.18})):null);wheels()?.roll(flying?0:flat*60,0);
  // The feet go up the rungs with them. In the car they stand, and under the wing they hang.
  person.move(flying?0:climb.current?.kind==="hoist"?flat:Math.hypot(flat,pos.z-old.z),{x:pos.x-49.43,y:smoothZ,z:43-pos.y,yaw:heading+Math.PI/2},flying&&!wheels()?-1:undefined);
  const top=now==="deck"&&climb.progress===1;
  // From behind, the crane's own steel fills the picture. So its lookout opens through their eyes, once, and V still changes it.
  if(top&&!lookout&&climb.current!.id.startsWith("T07")){angle=-.67;if(!eyes){view();peered=true}pitch=.42}
  if(!top&&peered){if(eyes)view();peered=false}
  lookout=top;
  if(flying)angle+=.06*Math.atan2(Math.sin(heading-angle),Math.cos(heading-angle));
  if(!riding()){base=null;if(was==="wing"){puff=wheels()?0:1;sound.play(under(pos),true,1)}}
  return true;
 }
 function advance(dx:number,dy:number){
  let to=tread(pos,dx,dy,gait.air?gait.lift:null,walls);
  if(!to&&!gait.air){
   // Off the edge of a kerb or a pallet, and down.
   to=tread(pos,dx,dy,0,walls);if(!to||pos.z-to.z<=.205)return false;
   gait.fall();
  }
  if(!to||gait.air&&solid(to.x,to.y,pos.z+gait.lift+.2,pos.z+gait.lift+me().height+.14,.32))return false;
  if(gait.air){gait.over(pos.z,to.z);smoothZ+=to.z-pos.z}
  pos=to;return true;
 }
 /** Heel and toe of both shoes, for anything that must not move while someone is standing on it. */
 function party():Party{
  const c=Math.cos(heading),s=Math.sin(heading);
  return {id:picker.name(who),driver:true,touch:[[-.14,-.1],[-.14,.1],[.14,-.1],[.14,.1]].map(([f,l])=>[pos.x+c*f-s*l,pos.y+s*f+c*l] as const)};
 }
 /** The same keys in a wheelchair. It turns to face the way you ask, then goes. */
 function roll(person:CrewActor,f:number,l:number,n:number){
  const old=pos,turned=heading,c=Math.cos(angle)/(n||1),s=Math.sin(angle)/(n||1);
  const to=rolling.step(pos,heading,c*f-s*l,s*f+c*l,keys.has("shift"),footing,walls);pos=to.pos;heading=to.heading;
  const moved=Math.hypot(pos.x-old.x,pos.y-old.y),spun=Math.atan2(Math.sin(heading-turned),Math.cos(heading-turned))*60;
  walking=moved>1e-6;ferry.stand(pos,moved>0);gait.stop();gait.vx=(pos.x-old.x)*60;gait.vy=(pos.y-old.y)*60;puff=0;
  wide=lerp(wide,Math.max(0,rolling.v-push.easy)*.5,.1);smoothZ=lerp(smoothZ,pos.z,.24);
  person.roll(rolling.v,spun,rolling.pitch+.17*rolling.tip,rolling.tip);
  person.move(moved,{x:pos.x-49.43,y:smoothZ,z:43-pos.y,yaw:heading+Math.PI/2});
 }
 function step(){
  // A deck that has moved has taken them with it, feet, eyes and all.
  const carried=ferry.ride(pos);
  if(carried!==pos){me().carry(carried.x-pos.x,pos.y-carried.y);smoothZ+=carried.z-pos.z;pos=carried}
  angle+=(on("arrowleft")-on("arrowright"))*.034;
  if(chair>=0)return rest();
  if(ride())return;
  const f=on("w")+on("arrowup")-on("s")-on("arrowdown"),l=on("a")-on("d"),n=Math.hypot(f,l);
  if(wheels())return roll(wheels()!,f,l,n);
  const old=pos;wide=lerp(wide,gait.speed>pace.walk?gait.running:0,.1);puff=puff>.02?puff*.9:0;
  const c=Math.cos(angle)/(n||1),s=Math.sin(angle)/(n||1);
  gait.steer(c*f-s*l,s*f+c*l,keys.has("shift"),pos.y>63.4&&pos.y<68&&pos.x>60&&pos.x<92?pace.stairs:forest.touches("bush",pos.x,pos.y,pos.z,pos.z+1,.3)?pace.walk*.82:Infinity);
  const dx=gait.vx/60,dy=gait.vy/60;
  if((dx||dy)&&!advance(dx,dy)){
   if(Math.abs(dx)>1e-7)advance(dx,0);if(Math.abs(dy)>1e-7)advance(0,dy);
   gait.bump(pos.x-old.x,pos.y-old.y);
  }
  const hit=gait.fly();if(hit){smoothZ=pos.z;puff=hit>2.4?1:0;sound.play(under(pos),true,Math.min(1.4,.5+hit*.12))}
  const moved=Math.hypot(pos.x-old.x,pos.y-old.y);
  walking=moved>1e-6;ferry.stand(pos,moved>0);
  if(walking){
   const diff=Math.atan2(pos.y-old.y,pos.x-old.x)-heading;
   heading+=clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),-.22,.22);
   stride+=moved/.28;
  }
  // Looking out over a rail within reach, they turn to it and rest their hands on it.
  if(!walking&&railBy(pos,angle)){const e=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));heading+=clamp(e,-.05,.05)}
  if(!gait.air)smoothZ=lerp(smoothZ,pos.z,.24);
  // Bent knees are easier to miss from behind than from inside, so the body shows them more than the eyes do.
  me().brace(gait.give*1.7,quiet?0:clamp(gait.push*.011,-.17,.13),quiet?0:clamp(gait.bank*.014,-.16,.16));
  me().move(moved,{x:pos.x-49.43,y:smoothZ+gait.lift,z:43-pos.y,yaw:heading+Math.PI/2},gait.air?gait.rise:undefined);
  me().hold(walking?null:railBy(pos,heading));
 }
 function draw(paint=true){
  const state=status();if(!paint)return state;
  // A boot has come down since the last picture. A landing has its own sound.
  const now=me().strikes;if(now!==heard){if(!gait.air&&gait.speed>.3&&gait.give<.02)sound.play(under(pos),false,.55+.45*gait.running);heard=now}
  const back=chair<0?0:kneeAt()*ease(down),p=new V(pos.x-49.43-back*Math.cos(heading),smoothZ+gait.lift,43-pos.y+back*Math.sin(heading)),f=new V(Math.cos(heading),0,-Math.sin(heading)),right=new V(f.z,0,-f.x);
  const person=me();
  // A change of kit makes a new body. Closing the picker without choosing again still leaves you standing here in it.
  if(!person.figure.parent){scene.add(person.figure);person.reset();rolling.stop();fitButtons();makeRoom();if(wheels()&&chair>=0){chair=-1;down=0;rising=false}}
  person.figure.position.copy(p);person.figure.rotation.y=heading+Math.PI/2;
  // Look at the cab within reach, otherwise where the camera is looking.
  const cab=state.near<0?null:cabCenter(units[state.near]);
  person.look(cab?{x:cab.x-49.43,y:p.y+1.9,z:43-cab.y}:{x:p.x+Math.cos(angle)*8,y:p.y+person.eye-8*Math.tan(pitch-.25),z:p.z-Math.sin(angle)*8});
  let j=0;
  const flight=climb.current?.id==="T07"&&onFlight(pos);
  person.ladder(flight?{rise:pos.z-flight.a.z,pitch:flight.pitch,reach:flight.reach}:null);
  person.pose((side,ahead)=>{
   const foot=p.clone().addScaledVector(right,side).addScaledVector(f,ahead);
   const support=footing({x:foot.x+49.43,y:43-foot.z},pos)??pos.z;
   const shadow=legs[j++].shadow;
   shadow.position.copy(foot);shadow.position.y=support+.008;
   // Higher up, the shadow is wider and fainter. It says where they will come down.
   shadow.scale.setScalar(1+gait.lift);shadow.material.opacity=1-.55*Math.min(1,gait.lift/.66);
   shadow.visible=!eyes&&(!riding()||climb.phase==="deck");
   return gait.air?0:support-p.y;
  });
  const chairNow=wheels();if(chairNow)for(const [k,{shadow}] of legs.entries()){shadow.position.set(p.x+f.x*(k?.42:.02),p.y+.008,p.z+f.z*(k?.42:.02));shadow.scale.setScalar(k?2.2:3.1);shadow.material.opacity=.8}
  for(const s of sets)s.pivot.rotation.y=1.57*(1-smoothstep(Math.hypot(p.x-s.doorX,p.z-s.doorZ,p.y),.9,2.15));
  const aim=new V(Math.cos(angle),0,-Math.sin(angle));
  dust.visible=puff>.02&&!quiet;
  if(dust.visible){dust.position.set(p.x,smoothZ+.012,p.z);dust.scale.setScalar(.5+1.5*(1-puff));dust.material.opacity=.5*puff}
  const focus=p.clone().add(offset).addScaledVector(up,person.height*.59-.8*person.low-Math.min(.3,.45*gait.lift)-gait.give).addScaledVector(aim,.24);
  // It trails a stride behind at a run, and they lead the way into the picture.
  if(!quiet){focus.x-=gait.vx*.045;focus.z+=gait.vy*.045}
  const indoors=!riding()&&pos.y>43&&pos.y<72&&pos.x>49.43&&pos.x<91.01;
  // Under the wing it hangs back far enough to see the sail.
  trail=lerp(trail,climb.phase==="wing"?1.9:1,.06);
  const dist=zoom*trail*(indoors?3.25:3.85)*Math.max(1,.65*innerHeight/innerWidth)*(person.height/1.8);
  camera.aspect=innerWidth/innerHeight;camera.fov=(eyes?76:56)+(quiet?0:5*wide);
  me().figure.visible=!eyes;
  if(!eyes&&indoors)cut.setFromNormalAndCoplanarPoint(aim,p.clone().add(offset).addScaledVector(aim,-.32));
  else cut.setComponents(0,1,0,10000);
  if(eyes){
   camera.near=.045;camera.position.copy(p).add(offset).addScaledVector(up,person.eye-person.low-gait.give);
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
   camera.position.copy(from(perch,swing));let near=open(camera.position);
   // Never interpolate through the blocking surface while the orbit catches up.
   if(near<.5&&most>near){camera.position.copy(from(want,round));near=open(camera.position)}
   if(near<.5){
    for(const turn of [Math.PI/2,-Math.PI/2,Math.PI]){
     const q=from(.55,turn),fraction=open(q);
     if(fraction>near){near=fraction;camera.position.copy(q)}
     if(near===1)break;
    }
   }
   if(near<1)camera.position.lerpVectors(focus,camera.position.clone(),near*.96);
   camera.near=indoors?Math.max(.09,camera.position.distanceTo(focus)-1.18):riding()&&pos.z>6?.6:.08; // From high up a longer near end keeps far road edges steady.
   camera.lookAt(focus);
  }
  drawClimb?.(climb,pos,heading,me().height);
  if(sail)sail.scale.z=climb.folded?.12:1;
  if(who>3)(person as CrewActor).detail(camera);
  camera.userData.standView=false;
  world.userData.standLens?.(camera);
  world.userData.plantLens?.(camera);
  world.userData.northLens?.(camera);
  if(world.userData.serviceLens?.(camera)||world.userData.wheelView?.(camera)){me().figure.visible=false;for(const l of legs)l.shadow.visible=false}
  camera.updateProjectionMatrix();// Outdoors it hangs well back. Close behind the head it burns the hair and cap white in the follow view.
  lamp.position.copy(p).addScaledVector(up,indoors?1.93:2.7).addScaledVector(f,indoors?-.42:-1.3);
  if(renderer.domElement.width!==Math.floor(innerWidth*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(innerHeight*renderer.getPixelRatio()))renderer.setSize(innerWidth,innerHeight,false);
  renderer.setViewport(0,0,innerWidth,innerHeight);
  renderer.shadowMap.needsUpdate=true;
  // The truck's view leaves the sky round the truck. Far from it, the far side of the sky is past what this camera sees.
  world.getObjectByName("Sky")?.position.copy(camera.position);
  const bowlFog=world.fog;
  if(camera.userData.standView&&bowlFog instanceof T.FogExp2){
   const before=bowlFog.density;
   try{bowlFog.density*=.32;renderer.render(world,camera)}finally{bowlFog.density=before}
  }else renderer.render(world,camera);
  const {near,rise}=state;
  el("goDrive").hidden=near<0;
  if(near>=0)el("goDrive").textContent="E　Board "+label(near);
  // Beside the bed there is no door, and a grey button does not say so.
  else{const t=units[follow()].c.pose;if(Math.hypot(t.x/1000-pos.x,t.y/1000-pos.y)<10)el("goDrive").textContent="Board at the cab"}
  const atLot=Math.abs(pos.x-140)<32&&Math.abs(pos.y+590)<35;
  const way=wayUp(),route=climb.current,flying=climb.phase==="wing";
  el("climbUp").hidden=!way||way.d>=.68;el("glide").hidden=!lookout;el("hopFoot").hidden=familyButton.hidden=riding();
  el("stairName").textContent=picker.name(who)+"　/　"+(flying?"Tarp wing":route?route.id==="T07"?"Crane ladder":route.kind==="hoist"?"Crane hoist":route.kind==="stairs"?"Cabin stairs":"Silo ladder":indoors?"Station 9":pos.y>= -470?"Works XL":atLot?"519 Chester":pos.y>= -700&&pos.x<465?"Chester hill":decks.get(units[0])?.word(picker.name(who))||(pos.y< -700?"Malahat":"Chester Inlet"));
  el("rise").textContent=telling?told:!riding()&&near<0&&chair<0&&!way&&cabHint()?cabHint():riding()?Math.round(pos.z)+" m　·　"+(flying?"A/D steer":lookout?"T glide, S down":"W up, S down"):way?way.d<.68?"C to climb":"Climb at the yellow ring":rolling.told&&wheels()?rolling.lip?"Lip "+rolling.lip+" mm · "+(rolling.lip<=75?"Tip up":"Too high"):"Too steep to roll":atLot?chair>=0&&!rising?"Stay as long as you like":"Pull up a chair, or wave":pos.y< -430?"M　Map":pos.x>=236&&pos.z>.05?"+"+pos.z.toFixed(2)+" m":rise===23?"Level 2":rise===12?"Landing":rise?"Step "+rise+" / 23":indoors?"Hall 117":"M　Map";
  el("progress").style.width=(route?100*climb.progress:flying?100*pos.z/57:100*rise/23)+"%";
  if(near<0&&state.chair>=0){el("goDrive").hidden=false;el("goDrive").textContent=chair<0?"E　Sit":"E　Stand"}
  return state;
 }
 /** Into cab i from anywhere on your feet. Not from a ladder or in the air. */
 function enter(i:number){
  if(!active||gait.air||riding())return false;
  gait.stop();chair=-1;rising=false;down=0;me().brace(0);
  board(i);leave();return true;
 }
 return {open,enter,hireCrew:picker.hire,lookFromEyes(down:number){
  if(!eyes)view();
  pitch=clamp(down,-.55,1.25);
 },facePoint(x:number,y:number,viewAngle?:number){
  if(active&&!riding()&&chair<0){
   const target=Math.atan2(y-pos.y,x-pos.x);
   if(viewAngle===undefined||!wheels())heading=target;
   angle=viewAngle??target;
  }
 },get hoistCar(){return climb.car},get choosing(){return picker.active},get active(){return active},party,
 person:()=>({id:picker.name(who),x:pos.x,y:pos.y,...wheels()?{chairHeading:heading}:{}}),
 // Restore the door clearance before placing the saved player. Use facing, independent of camera yaw.
 savedChairHeading(a:{crew?:number;foot?:number[]}){
  const i=a.crew;
  return i!==undefined&&i>3&&picker.can(i)&&(picker.person(i) as CrewActor).rolls?a.foot?.[4]:undefined;
 },
 step,draw,toggle,key(k:string){
  if(k==="g")hail();else if(k==="v")view();
  else if(k==="f"){angle=heading;pitch=eyes?.05:.25;zoom=1}
  else if(k===" "){if(wheels())rolling.ask();else if(chair<0)gait.ask()}
  else{if(k==="c"||k==="t")tap=k;keys.add(k)}
 },
 /** Any touch on the way out of the cab may switch the footsteps on. */
 wake:sound.wake,
 cancelInput(){soon=0;drag=null;tap="";keys.clear()},
 /** Who you are, and where you stand when you are out of the cab. Off the ground, that is where you left it. */
 save:()=>({who:who<4?who:0,...who>3?{crew:who}:{},...active?{foot:[...(p=>[p.x,p.y,p.z])(base??pos),angle,heading]}:{},...active&&chair>=0&&!rising?{chair}:{}}),
 /** False if nobody can stand there now. Then you are in the cab. */
 load(a:{who:number;crew?:number;foot?:number[];chair?:number}){
  climb=new Climb(stops);base=null;telling=0;lookout=peered=false;
  who=a.crew!==undefined&&picker.can(a.crew)?a.crew:a.who;lot.be(who);picker.clear();fitButtons();
  scene.add(me().figure);me().figure.visible=false;
  if(!a.foot)return true;
  const [x,y,z,turn,facing]=a.foot,at={x,y,z},floor=footing(at,at);
  // Someone in a chair is inside what the chair keeps clear, so the seat is asked for instead.
  const near=lot.lot.chair(x,y),seat=near>=0&&near===a.chair;
  // Someone who has just got up has not stepped clear of it yet either.
  const up=near>=0&&Math.hypot(sitAt(near,who,kneeAt()).x-x,sitAt(near,who,kneeAt()).y-y)<.2;
  if(floor===null||(seat||up?wall:blocked)?.(x,y)||blocksRig(units,at))return false;
  if(seat){chair=a.chair!;down=1;rising=false}
  pos={x,y,z:floor};smoothZ=floor;ferry.stand(pos,true);angle=turn;heading=facing;gait.stop();me().reset();
  active=true;me().figure.visible=lamp.visible=tint.visible=true;
  el("free").classList.add("walking");return true;
 }};
}
