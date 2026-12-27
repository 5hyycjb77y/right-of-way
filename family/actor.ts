import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {clone} from "three/examples/jsm/utils/SkeletonUtils.js";
import {familyFile} from "../web/family-src";

export const cast=[
 {name:"Arthur",line:"He can hear a missing tick from the next room."},
 {name:"Esme",line:"She knows which loose lead makes the whole stage go quiet."},
 {name:"Aly",line:"She wired the breakfast bell to a sliding bookcase."},
 {name:"Ethel",line:"She put the night sky on a window blind."}
];
// One walk each. Step length and stance are in leg lengths, angles in radians, the rest in metres.
const walks=[
 {step:.76,toe:.17,track:1.10,sway:.021,bounce:.010,lean:.050,arm:.44,bend:.26,roll:.050,twist:.07,out:.13,nod:.020}, // Arthur: a rolling deckhand's walk
 {step:.84,toe:.05,track:.62,sway:.012,bounce:.012,lean:.030,arm:.62,bend:.34,roll:.030,twist:.13,out:.09,nod:.012}, // Esme: long, level and quick
 {step:.80,toe:.02,track:.84,sway:.010,bounce:.026,lean:.090,arm:.74,bend:.86,roll:.022,twist:.10,out:.12,nod:.034}, // Aly: up on her toes
 {step:.86,toe:-.05,track:1.12,sway:.019,bounce:.021,lean:.040,arm:.52,bend:.40,roll:.075,twist:.09,out:.30,nod:.040} // Ethel: a padded-coat trot
];
/** How somebody walks. */
export type Manner=typeof walks[number];
const {clamp,lerp,smoothstep:ss}=T.MathUtils,V=T.Vector3,tick=1/60;
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const hash=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const ease=(u:number)=>u*u*(3-2*u);
/** 0 → 1 → 0 across a stretch of time. */
const swell=(t:number,a:number,b:number,c:number,d:number)=>ss(t,a,b)*(1-ss(t,c,d));
export const calm=()=>typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function makeActor(i:number){
 const {scene:body}=await new GLTFLoader().parseAsync((await familyFile(i)).slice().buffer,"");
 return bindActor(i,body);
}
/** A second player with its own bones. Paint and geometry stay shared. */
export const twin=(a:Actor)=>bindActor(a.i,clone(a.figure.children[0]) as T.Group);

type Place={x:number;y:number;z:number;yaw:number};
/** `lap` is a chair on the ground: the boots stay where they were put and the hands rest. Without it, there is a wheel to hold. */
type Seat={height:number;reach?:number;wheel?:number;lap?:boolean};
/** Anyone with these joints can walk. The family is 0 to 3. Anyone after them brings a name and a manner of walking. */
export function bindActor(i:number,body:T.Group,name=cast[i].name,g:Manner=walks[i]){
 const figure=new T.Group();figure.add(body);
 body.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false}});
 const part=(n:string)=>{const p=body.getObjectByName(n);if(!p)throw Error("Missing joint "+n);return p};
 const root=part(name),height=root.userData.height as number,beat=i%4;
 const hips=part("Hips"),torso=part("Torso"),chest=part("Chest"),head=part("Head"),brows=part("Brows"),smile=part("Smile"),tail=part("Tail"),hair=part("Hair");
 const eyes=[part("EyeL"),part("EyeR")];
 const limbs=["L","R"].map((s,j)=>{
  const hip=part("Leg"+s),shin=part("Shin"+s),foot=part("Foot"+s),toe=part("Toe"+s);
  return {hip,shin,foot,toe,arm:part("Arm"+s),elbow:part("Fore"+s),hand:part("Hand"+s),grip:part("Grip"+s),point:part("Point"+s),side:j?-1:1,
   upper:shin.position.length(),lower:foot.position.length(),width:Math.abs(hip.position.x),forward:hip.position.z};
 });
 const eye=height*.89,tall=hips.position.y,m0=limbs[0],leg=m0.upper+m0.lower,ankle=tall-leg,ball=m0.toe.position.z,heel=ball*.74,welt=ankle+m0.toe.position.y;
 const upArm=m0.elbow.position.length(),foreArm=m0.hand.position.length(),still=calm();
 const rest=new Map([hips,chest,head,brows,smile,tail,hair,...eyes].map(o=>[o,o.position.clone()]));
 const stepLen=leg*g.step;
 // The body as the feet know it, in the figure's parent space, one sixtieth of a second at a time.
 type Step={x:number;z:number;yaw:number;fx:number;fz:number;fyaw:number;air:boolean;p0:number;u:number;lift:number;sx:number;sz:number;high:number};
 const feet:Step[]=limbs.map(()=>({x:0,z:0,yaw:0,fx:0,fz:0,fyaw:0,air:false,p0:0,u:0,lift:0,sx:0,sz:0,high:0}));
 const at={x:0,z:0,yaw:0},from={x:0,z:0,yaw:0};
 let phase=0,time=0,weight=0,hello=0,speed=0,turn=0,dirX=0,dirZ=1,idle=0,crouch=0,slopeX=0,slopeZ=0,settled=false,fresh=0;
 let steps:{d:number;p?:Place;rise?:number}[]=[],lastY=0;
 // Off the ground: how much of a leap the body shows, and which leg leads it. `dip` is knees bent by a landing. `tip` is what they lean into.
 let hang=0,first=0,dip=0,strikes=0;const tip={fore:0,side:0};
 let look:T.Vector3|null=null,lookYaw=0,lookPitch=0,seat:Seat|null=null,sitting=0;
 const swing={a:0,av:0,b:0,bv:0},stride={duty:.6,len:stepLen*2};
 const home=(j:number)=>{const m=limbs[j],w=m.side*m.width*lerp(1.12,g.track,weight),c=Math.cos(at.yaw),s=Math.sin(at.yaw);return {x:at.x+c*w,z:at.z-s*w}};
 const toeOut=(j:number)=>limbs[j].side*g.toe;
 function stand(){
  for(const [j,f] of feet.entries()){const h=home(j);Object.assign(f,{x:h.x,z:h.z,yaw:at.yaw+toeOut(j),air:false,u:0,lift:0,sx:h.x,sz:h.z})}
 }
 /** One tick of the game: how far, and where that left the figure. Without a place, the picture's own is shared out. */
 function move(d:number,p?:Place,rise?:number){steps.push({d,p,rise})}
 function advance(d:number,rise?:number){
  const vx=(at.x-from.x),vz=(at.z-from.z);
  time+=tick;hello=Math.max(0,hello-tick);
  const v=d/tick,go=v>.05;
  speed=go?(speed<.05?v:lerp(speed,v,.25)):0;
  weight=lerp(weight,go?1:0,go?.2:.14);if(!go&&weight<.002)weight=0;
  if(go&&Math.hypot(vx,vz)>1e-7){const l=Math.hypot(vx,vz);dirX=vx/l;dirZ=vz/l}
  turn=lerp(turn,wrap(at.yaw-from.yaw),.2);
  grip=clamp(grip+(holds&&!go&&!hello?tick:-2*tick)/.5,0,1);
  idle=go||hello||grip?0:idle+tick;
  if(rise!==undefined){leap(rise);return}
  if(hang>0)hang=hang<.02?0:lerp(hang,0,.22);
  // Faster means longer steps and less time on each foot. Under half is a run.
  const fr=speed/Math.sqrt(9.81*leg);
  stride.duty=clamp(.66-.20*fr,.36,.62);stride.len=2*stepLen*clamp(.62+.42*fr,.55,1.55);
  if(go){
   if(!feet.some(f=>f.air)&&weight<.35){
    // Start on whichever foot is already behind.
    const back=feet.map(f=>(f.x-at.x)*dirX+(f.z-at.z)*dirZ),k=back[0]<=back[1]?0:1;
    phase=stride.duty*.5+.5-k*.5;
   }
   phase=(phase+d/stride.len)%1;
  }
  // A downhill boot lands closer in: no further ahead than the leg can reach without dropping the hips.
  const c=stride.duty,fall=slopeX*dirX+slopeZ*dirZ,half=c*.5*stride.len,need=tall*.945-ankle+Math.max(0,-fall)*(half+speed*.053);
  const front=Math.min(half,Math.sqrt(Math.max(.012,leg*leg*.997-need*need)));
  for(const [j,f] of feet.entries()){
   const h=home(j);
   if(go){
    const p=(phase+j*.5)%1,far=Math.hypot(f.x-h.x,f.z-h.z)>half+leg*lerp(.10,.03,ss(speed,2.6,4.4));
    if(p>=c||far&&!f.air||f.air&&p>=f.p0){
     if(!f.air){f.air=true;f.p0=p;f.fx=f.x;f.fz=f.z;f.fyaw=f.yaw;f.u=0}
     f.u=clamp((p-f.p0)/(1-f.p0),0,1);
     const ahead=(1-p)*stride.len+front,k=ease(f.u);
     f.x=lerp(f.fx,h.x+dirX*ahead,k);f.z=lerp(f.fz,h.z+dirZ*ahead,k);
     f.yaw=f.fyaw+wrap(at.yaw+toeOut(j)-f.fyaw)*k;
    }else{
     if(f.air)strikes++;
     f.air=false;f.u=0;
     // A sharp turn pivots on whichever end of the planted boot is down, instead of wringing the leg.
     const e=wrap(at.yaw+toeOut(j)-f.yaw),k=e-clamp(e,-.7,.7),r=p<c*.26?-heel:ball;
     if(k){const x=f.x+Math.sin(f.yaw)*r,z=f.z+Math.cos(f.yaw)*r;f.yaw+=k;f.x=x-Math.sin(f.yaw)*r;f.z=z-Math.cos(f.yaw)*r}
    }
   }else if(f.air){
    // Finish the step and gather the feet.
    f.u=Math.min(1,f.u+tick/.24);const k=Math.min(1,ease(f.u)*.6+.1);
    f.x=lerp(f.x,h.x,k);f.z=lerp(f.z,h.z,k);f.yaw+=wrap(at.yaw+toeOut(j)-f.yaw)*k;
    if(f.u===1){f.x=h.x;f.z=h.z;f.yaw=at.yaw+toeOut(j);f.air=false;f.u=0}
   }
   const lift=f.air?Math.sin(Math.PI*Math.pow(f.u,.8))*(go?leg*(.10+.10*Math.min(1.6,fr)):leg*.075):0;
   f.lift=f.air?lerp(f.lift,lift,.55):0;
  }
  if(!go&&!(seat?.lap&&sitting)&&!feet.some(f=>f.air)){
   // Turning on the spot, or left with a foot out: one neat step at a time.
   let worst=-1,most=1;
   for(const [j,f] of feet.entries()){const h=home(j),e=Math.hypot(f.x-h.x,f.z-h.z)/(leg*.085)+Math.abs(wrap(f.yaw-at.yaw-toeOut(j)))/.42;if(e>most){most=e;worst=j}}
   if(worst>=0){const f=feet[worst];f.air=true;f.p0=0;f.u=0;f.fx=f.x;f.fz=f.z;f.fyaw=f.yaw}
  }
  // Scarf, plaits and pompom lag behind the body.
  const kick=(go?1:0)*speed*.05,bob=Math.sin(phase*4*Math.PI)*weight;
  swing.av+=(-(swing.a-kick-.10*bob)*90-swing.av*9)*tick;swing.a+=swing.av*tick;
  swing.bv+=(-(swing.b-turn*2.2-.05*Math.sin(phase*2*Math.PI)*weight)*70-swing.bv*7)*tick;swing.b+=swing.bv*tick;
  if(!seat?.lap)sitting=clamp(sitting+(seat?tick:-tick)/.35,0,1);
 }
 /** Off the ground the boots go with the body: one leads, one trails, both tuck at the top and reach down again. */
 function leap(rise:number){
  if(hang<.02){const b=feet.map(f=>(f.x-at.x)*dirX+(f.z-at.z)*dirZ);first=b[0]>=b[1]?0:1}
  hang=lerp(hang,1,.3);
  const tuck=1-.65*Math.min(1,Math.abs(rise)/3.6),split=leg*lerp(.05,.24,Math.min(1,speed/4.5));
  for(const [j,f] of feet.entries()){
   const h=home(j),lead=j===first?1:-1;
   f.x+=at.x-from.x;f.z+=at.z-from.z;f.x=lerp(f.x,h.x+dirX*split*lead,.2);f.z=lerp(f.z,h.z+dirZ*split*lead,.2);
   f.yaw+=wrap(at.yaw+toeOut(j)-f.yaw)*.25;f.air=true;f.p0=0;f.fx=f.x;f.fz=f.z;f.fyaw=f.yaw;
   f.u=lerp(f.u,rise>0?.12:.62,.2);f.lift=lerp(f.lift,leg*(lead>0?.26:.13)*tuck,.24);
  }
  swing.av+=(-(swing.a+rise*.09)*90-swing.av*9)*tick;swing.a+=swing.av*tick;
 }
 /** Down again: both boots are planted where they are, and the leading one takes the next step from there. */
 function land(y:number){
  for(const f of feet){f.air=false;f.u=0;f.lift=0;f.sx=f.x;f.sz=f.z;f.high=y}
  phase=(1.1-first*.5)%1;strikes+=2;
 }
 const q=new T.Quaternion(),q1=new T.Quaternion(),q2=new T.Quaternion(),mat=new T.Matrix4(),X=new V(),Y=new V(),Z=new V(),A=new V(),P=new V();
 const up=new V(0,1,0);
 /** Two bones to a point. The pole says which way the middle joint points. */
 function bones(first:T.Object3D,mid:T.Object3D,u:number,b:number,to:T.Vector3,pole:T.Vector3,sign:number,mix=1){
  A.copy(to).sub(first.position);const r=clamp(A.length(),Math.abs(u-b)+.002,(u+b)*.9996);A.normalize();
  P.copy(pole).addScaledVector(A,-pole.dot(A)).normalize();
  const h=Math.acos(clamp((u*u+r*r-b*b)/(2*u*r),-1,1)),k=Math.PI-Math.acos(clamp((u*u+b*b-r*r)/(2*u*b),-1,1));
  Y.copy(A).multiplyScalar(Math.cos(h)).addScaledVector(P,Math.sin(h)).normalize().negate();
  Z.copy(P).multiplyScalar(sign).addScaledVector(Y,-Y.dot(P)*sign).normalize();X.crossVectors(Y,Z);
  q.setFromRotationMatrix(mat.makeBasis(X,Y,Z));first.quaternion.slerp(q,mix);
  mid.quaternion.slerp(q1.setFromAxisAngle(X.set(1,0,0),k*sign),mix);
 }
 const reachTo=new V(),pole=new V();
 /** Bring a hand to a point given in chest space, mirrored for the right. */
 function reach(j:number,x:number,y:number,z:number,mix:number,curl=.25,point=curl,wrist=0,twist=0){
  if(mix<=0)return;
  const m=limbs[j];bones(m.arm,m.elbow,upArm,foreArm,reachTo.set(x,y,z),pole.set(m.side*.75,-.75,-.35),-1,mix);
  m.hand.rotation.x=lerp(m.hand.rotation.x,wrist,mix);m.hand.rotation.y=lerp(m.hand.rotation.y,m.side*twist,mix);
  m.grip.rotation.z=lerp(m.grip.rotation.z,-m.side*curl,mix);m.point.rotation.z=lerp(m.point.rotation.z,-m.side*point,mix);
 }
 const S=height/1.8;
 // One small habit each, from their line. Every number is seconds from the start.
 const habits=[
  {long:4.2,play(t:number){ // Arthur stops, cups an ear, finds the missing tick
   const k=swell(t,.1,.75,3.1,3.8),n=swell(t,3.0,3.2,3.5,4.0);
   head.rotation.z-=.13*k;head.rotation.y-=.42*k-.12*swell(t,1.6,1.8,2.1,2.4);head.rotation.x+=.08*k+.16*n;brows.position.y+=.012*S*swell(t,1.5,1.7,3.6,4);
   reach(0,head.position.x+.215*S,head.position.y+.035*S,.035*S,k,.55,.45,.05,1.2);
   return {smile:.25*n,yaw:-.5*k};
  }},
  {long:3.8,play(t:number){ // Esme seats a loose plug, then listens to the room come back
   const k=swell(t,.1,.7,3,3.7),c=ss(t,1.5,1.7),w=Math.sin(t*9)*.012*(1-c)*k;
   reach(0,(.085-.045*c)*S,-.05*S+w,.29*S,k,1.15,.75,-.5,.9);reach(1,-(.085-.045*c)*S,-.05*S-w*.4,.29*S,k,1.15,.75,-.5,.9);
   head.rotation.x+=.34*k*(1-ss(t,1.9,2.4))+.07*swell(t,1.6,1.7,1.75,1.95);brows.position.y+=.010*S*swell(t,1.8,2.1,3.2,3.7);
   return {smile:.35*ss(t,1.8,2.2)*k,yaw:0};
  }},
  {long:3.6,play(t:number){ // Aly presses a bell and watches for the bookcase
   const k=swell(t,.1,.5,2.1,2.7),b=swell(t,.75,.85,.95,1.08)+swell(t,1.2,1.3,1.4,1.53),s=swell(t,1.8,2.1,3,3.5);
   reach(1,-.13*S,.13*S,(.40+.05*b)*S,k,1.6,.0,-.15,.2);
   head.rotation.x+=.12*k*(1-s);head.rotation.y+=.62*s;head.rotation.z+=.09*s;brows.position.y+=.013*S*s;hips.position.y+=.018*S*Math.abs(Math.sin(t*9))*s;
   return {smile:.45*s,yaw:.9*s};
  }},
  {long:4.4,play(t:number){ // Ethel finds the cord, draws down the night, admires it
   const k=swell(t,.1,.7,3.2,4),d=ss(t,1.3,2.4),s=swell(t,2.5,2.8,3.7,4.3);
   reach(1,lerp(-.20,-.12,d)*S,lerp(.66,.02,d)*S,lerp(.12,.27,d)*S,k,1.6,1.5*ss(t,1.0,1.3),-.05,.3);
   head.rotation.x+=-.42*k*(1-d*.55)-.16*s;head.rotation.z+=.10*s;brows.position.y+=.012*S*k;
   return {smile:.45*s,yaw:-.25*k};
  }}
 ];
 // Anyone on the crew: hands on hips, a long look up at the work, and a nod.
 const trade={long:4.6,play(t:number){
  const k=swell(t,.1,.8,3.6,4.4),n=swell(t,2.7,2.85,2.95,3.1)+swell(t,3.1,3.25,3.35,3.5);
  for(const j of [0,1])reach(j,limbs[j].side*.19*S,hips.position.y-tall-chest.position.y+.10*S,.05*S,k,.9,.7,-.5,.5);
  head.rotation.x+=-.30*k*(1-.4*ss(t,2.5,2.8))+.15*n;head.rotation.y+=.22*k*Math.sin(t*1.1);torso.rotation.x-=.04*k;
  return {smile:.2*n,yaw:0};
 }};
 let gazeX=0,gazeY=0;
 /** Where to look: a point if there is one, else a few unhurried glances. The eyes get there first. */
 function gaze(rate=.20){
  const glance=(still?0:1)*(1-weight)*(hello?0:1),t=time/2.7+i*.31,slot=Math.floor(t),k=ss((t-slot)*2.7,.05,.42);
  const spot=(k:number)=>(hash(k*7+i*31)-.5)*(hash(k*3+i)>.45?.85:.18),nod=(k:number)=>(hash(k*5+i*17)-.45)*.16;
  let yaw=lerp(spot(slot-1),spot(slot),k)*glance+clamp(turn*7,-.55,.55),pitch=lerp(nod(slot-1),nod(slot),k)*glance;
  if(look){
   const dx=look.x-at.x,dz=look.z-at.z,yy=wrap(Math.atan2(dx,dz)-at.yaw),pp=-Math.atan2(look.y-figure.position.y-eye,Math.hypot(dx,dz));
   if(Math.abs(yy)<2.1){yaw=lerp(yaw,clamp(yy,-1.05,1.05),.88);pitch=lerp(pitch,clamp(pp,-.5,.5),.88)}
  }
  gazeX=yaw-lookYaw;gazeY=pitch-lookPitch;lookYaw+=gazeX*rate;lookPitch+=gazeY*rate;
 }
 const tilt=(yaw:number)=>{const wx=Math.sin(yaw),wz=Math.cos(yaw);return {fore:-Math.atan(slopeX*wx+slopeZ*wz),side:Math.atan(slopeX*wz-slopeZ*wx)}};
 type Under={x:number;z:number;ground:number};type Contact={u:Under;f:Step;pitch:number;yaw:number;bend:number};
 /** Ankle position when the boot turns about whichever end is on the ground. */
 function place(o:Contact,pitch:number,out:T.Vector3){
  const t=tilt(o.f.yaw),pivot=pitch>0?ball:-heel,ct=Math.cos(pitch+t.fore),st=Math.sin(pitch+t.fore),cf=Math.cos(t.fore),sf=Math.sin(t.fore);
  const r=pitch>0?welt:0,along=pivot*cf+r*sf+(ankle-r)*st-pivot*ct,high=r*cf-pivot*sf+(ankle-r)*ct+pivot*st,lean=-Math.sin(t.side)*ankle,sy=Math.sin(o.yaw),cy=Math.cos(o.yaw);
  // Toes that still point down after leaving the ground need room.
  const tip=o.f.air?Math.max(0,Math.sin(Math.max(0,pitch-o.bend))*ball*.8+.004*S):0;
  return out.set(o.u.x+sy*along+cy*lean,o.u.ground+Math.max(o.f.lift,tip)+high,o.u.z+cy*along-sy*lean);
 }
 /** Hips as tall as the legs allow, never pulling a planted boot off its mark. */
 function stance(under:Under[]){
  const quiet=still?0:1,w=weight,run=ss(speed,2.6,4.4)*w,a=phase*2*Math.PI,sway=Math.cos(a+.25)*w*quiet,breath=Math.sin(time*1.75+i*1.37)*quiet;
  hips.position.set(quiet*(1-w)*Math.sin(time*.41+i*2)*.013*S+g.sway*sway*S*1.5,tall,.012*w*S);
  hips.rotation.set(0,-g.twist*Math.sin(a)*w*.8,-g.roll*sway*.55);
  let top=tall-.006*S-(.010+.022*run)*w*S+g.bounce*quiet*w*(run>.5?1.5:1)*Math.cos(2*a+(run>.5?.6:2.4))*S+.0022*breath*S-dip;
  const contact:Contact[]=under.map((u,j)=>{
   const f=feet[j],p=(phase+j*.5)%1,k=f.air?0:clamp(p/stride.duty,0,1);
   // Weight rolls from heel to ball. In the air the toes trail, then lift for the next heel.
   let pitch=f.air?(w>.01?lerp(.60,-.25,ss(f.u,0,.75))*w:.22*Math.sin(Math.PI*f.u)):w*(.60*ss(k,.60,1)-.25*(1-ss(k,0,.16)));
   if(!f.air&&(w<.02||speed===0))pitch=0;
   return {u,f,pitch,yaw:wrap(f.yaw-at.yaw),bend:0};
  });
  const ank=contact.map(()=>new V()),most=leg*.9985;
  for(const [j,o] of contact.entries()){
   const hx=hips.position.x+limbs[j].side*limbs[j].width,hz=hips.position.z;
   if(!o.f.air)for(let k=0;k<12&&o.pitch>=0&&o.pitch<.95;k++){
    place(o,o.pitch,ank[j]);const flat=Math.hypot(ank[j].x-hx,ank[j].z-hz);
    if(Math.sqrt(Math.max(0,most*most-flat*flat))+ank[j].y>=Math.max(tall*.955,crouch-.012*S)+Math.min(0,o.u.ground)||ank[j].z>hz)break;
    o.pitch+=.07;
   }
   o.bend=Math.max(0,o.pitch)*(o.f.air?lerp(1,.25,ss(o.f.u,.08,.45)):1);
   place(o,o.pitch,ank[j]);
   // A boot about to land already has its say, so the hips sink into the step instead of dropping.
   const say=o.f.air?(speed>0?ss(o.f.u,.45,1):0):1;
   if(say){const flat=Math.hypot(ank[j].x-hx,ank[j].z-hz),y=ank[j].y-(o.f.air?Math.max(o.f.lift,0):0);top=lerp(top,Math.min(top,Math.sqrt(Math.max(.02,most*most-flat*flat))+y),say)}
  }
  top=Math.min(top,tall+Math.min(...under.map(u=>u.ground))+(w>0?.08:.05)*S);
  return {contact,ank,top};
 }
 function pose(surface:(side:number,front:number)=>number,clock=time,posed=false){
  // Catch up on every tick since the last picture, so 30, 60 and 120 frames a second walk the same walk.
  const nx=figure.position.x,nz=figure.position.z,nyaw=figure.rotation.y;
  if(!settled){at.x=from.x=nx;at.z=from.z=nz;at.yaw=from.yaw=nyaw;stand();settled=true;fresh=1;slopeX=slopeZ=0}
  const n=steps.length;
  if(n){
   const sx=at.x,sz=at.z,sy=at.yaw,dy=wrap(nyaw-sy),all=steps.reduce((a,b)=>a+b.d,0);let gone=0;
   for(let k=0;k<n;k++){
    const {d,p,rise}=steps[k];gone+=d;const u=all>1e-9?gone/all:(k+1)/n;
    from.x=at.x;from.z=at.z;from.yaw=at.yaw;
    at.x=p?p.x:lerp(sx,nx,u);at.z=p?p.z:lerp(sz,nz,u);at.yaw=p?p.yaw:sy+dy*(k+1)/n;
    if(rise===undefined&&aloft)land(p?p.y:figure.position.y);aloft=rise!==undefined;advance(d,rise);
    const y=p?p.y:lerp(lastY,figure.position.y,(k+1)/n),cc=Math.cos(at.yaw),cs=Math.sin(at.yaw);
    const {top}=stance(feet.map(f=>({x:cc*(f.x-at.x)-cs*(f.z-at.z),z:cs*(f.x-at.x)+cc*(f.z-at.z),ground:aloft?0:f.high+slopeX*(f.x-f.sx)+slopeZ*(f.z-f.sz)-y})));
    crouch=crouch?Math.min(crouch+(top-crouch)*.34,top+.03*S):top;gaze();
   }
   steps=[];
  }
  lastY=figure.position.y;if(posed)time=clock;
  const quiet=still?0:1,w=weight,c=Math.cos(nyaw),s=Math.sin(nyaw),shift=quiet*(1-w)*Math.sin(time*.41+i*2)*.013*S,run=ss(speed,2.6,4.4)*w;
  const breath=Math.sin(time*1.75+i*1.37)*quiet,a=phase*2*Math.PI,sway=Math.cos(a+.25)*w*quiet;
  // The ground under each foot, and the fall of the slope from where the feet have been.
  const under=feet.map((f,j)=>{
   const peek=fresh?ball*.8:0,dx=f.x+Math.sin(f.yaw)*peek-nx,dz=f.z+Math.cos(f.yaw)*peek-nz;
   const x=c*dx-s*dz,z=s*dx+c*dz,ground=surface(x,z);
   const px=f.x+Math.sin(f.yaw)*peek,pz=f.z+Math.cos(f.yaw)*peek,high=ground+figure.position.y;
   if(!fresh&&!aloft)learn(px-f.sx,pz-f.sz,high-f.high,1.1);f.sx=px;f.sz=pz;f.high=high;
   return {x:peek?c*(f.x-nx)-s*(f.z-nz):x,z:peek?s*(f.x-nx)+c*(f.z-nz):z,ground};
  });
  if(fresh){
   const [l,r]=feet,ax=l.sx-nx,az=l.sz-nz,bx=r.sx-nx,bz=r.sz-nz,p=l.high-figure.position.y,q=r.high-figure.position.y,d=ax*bz-az*bx,gx=(p*bz-q*az)/d,gz=(ax*q-bx*p)/d;
   if(Math.hypot(gx,gz)<.5){slopeX=gx;slopeZ=gz}
   feet.forEach((f,j)=>{under[j].ground-=ball*.8*(Math.sin(f.yaw)*slopeX+Math.cos(f.yaw)*slopeZ)});fresh=0;
  }else if(!aloft)learn(feet[0].sx-feet[1].sx,feet[0].sz-feet[1].sz,feet[0].high-feet[1].high,.24+Math.hypot(slopeX,slopeZ));
  const {contact,ank,top}=stance(under);
  if(!crouch||posed)crouch=top;
  hips.position.y=Math.min(crouch,top)+(sitting?((seat?.height??tall*.6)+.09*S-top)*ease(sitting):0);
  body.position.y=0;
  // Spine and head
  const sit=ease(sitting),wheel=seat?.lap?0:sit,greet=hello?Math.min(1,(1.65-hello)*4,hello*3):0,grade=clamp(slopeX*s+slopeZ*c,-.3,.3);
  torso.rotation.set(g.lean*w*(1+.9*run)+grade*.45*(1-sit)+.010*breath-.10*sit,-hips.rotation.y+g.twist*Math.sin(a)*w*.35,-hips.rotation.z*.7+g.roll*sway*.35-shift*1.4);
  torso.rotation.x+=tip.fore*(1-sit)+.10*hang;torso.rotation.z-=tip.side*(1-sit);
  chest.rotation.set(.012*breath+.03*greet,g.twist*Math.sin(a)*w*.75,-shift*1.2-.05*greet);
  chest.scale.set(1+.004*breath,1+.005*breath,1+.014*breath);
  if(posed)gaze(1);
  head.rotation.set(lookPitch-torso.rotation.x*.75-chest.rotation.x+g.nod*Math.cos(2*a+1)*w*quiet,lookYaw*.80-chest.rotation.y*.8,-.022*sway-chest.rotation.z*.7+quiet*.025*Math.cos(time*.9+i)*(1-w)+.09*greet);
  head.position.copy(rest.get(head)!);brows.position.copy(rest.get(brows)!);
  // Arms: opposite legs, looser at the wrist
  for(const [j,m] of limbs.entries()){
   const f=Math.sin(a+j*Math.PI)*w,b=g.bend*w*(1+run*1.5);
   m.arm.rotation.set(f*g.arm*(.75+.5*run)-.03+.012*breath-torso.rotation.x*.6,0,m.side*(g.out+.012*breath+.02*w));
   m.elbow.rotation.set(-.16-b*(1-.25*f)-.16*Math.max(0,-f)*(1+2*run),0,0);
   m.hand.rotation.set(.10*w-.06*f,0,m.side*-.05);m.grip.rotation.set(0,0,-m.side*(.42+.75*run+.12*w+.05*breath));m.point.rotation.set(0,0,-m.side*(.26+.85*run+.10*w));
   // Off the ground the arms come up and out for balance.
   if(hang){m.arm.rotation.z+=m.side*.62*hang;m.arm.rotation.x-=(j===first?-.25:.55)*hang;m.elbow.rotation.x-=.45*hang}
  }
  if(greet){
   const z=Math.sin(hello*13);
   reach(1,-(.30+.045*z)*S,.40*S,.10*S,greet,.02,-.04,-.08,1.45);limbs[1].hand.rotation.z=.30*z*greet;
  }
  if(grip&&rail){
   // Both hands on it, and a little weight.
   const k=ease(grip);torso.rotation.x+=.09*k;head.rotation.x-=.05*k;chest.updateWorldMatrix(true,false);
   for(const [j,o] of rail.entries()){const p=chest.worldToLocal(figure.localToWorld(new V(o.x,o.y,o.z)));reach(j,p.x,p.y,p.z,k,.75,.6,-.55,.35)}
  }
  let extra={smile:.35*greet,yaw:0};
  brows.position.y+=.007*S*greet+.008*S*hang;
  // A habit after a few quiet seconds, then now and again.
  const hb=habits[i]??trade,wait=idle-5.5-beat*.8,every=hb.long+10.5+beat*1.3;
  const turnOf=wait>=0?wait%every:-1;
  const show=posed?forced:forced>=0?forced:turnOf;
  if(quiet&&!greet&&!sitting&&show>=0&&show<hb.long)extra=hb.play(show);
  if(sitting){
   for(const [j,m] of limbs.entries()){
    if(seat?.lap)reach(j,m.side*(j?.075:.10)*S,(j?-.115:-.13)*S,(j?.245:.235)*S,sit*(1-greet*j),.55,.4,-.25,.95);
    else reach(j,m.side*.15*S,-.02*S+(seat?.wheel??0),seat?.reach??.36*S,sit,1.35,1.2,-.35,.5);
   }
  }
  // Eyes lead the head, blink, and close into a smile
  const bs=Math.floor(time/3.1+i*.37),bt=(time/3.1+i*.37-bs)*3.1-.4-hash(bs+i*9)*1.9,twice=hash(bs*3+i)>.78?bt-.26:9;
  const shut=quiet*Math.max(swell(bt,0,.05,.08,.16),swell(twice,0,.05,.08,.16));
  for(const o of eyes){
   const r=rest.get(o)!;o.scale.set(1+.05*shut,1-.90*shut,1);
   o.position.set(r.x+clamp(gazeX*.03+extra.yaw*.006,-.006,.006)*S,r.y-clamp(gazeY*.03,-.004,.004)*S-.004*shut*S,r.z);
  }
  smile.scale.set(1+extra.smile*.5,1+extra.smile*.7,1);
  tail.rotation.set(clamp(-swing.a*1.4-torso.rotation.x*.5+.015*breath,-.7,.25),0,clamp(swing.b,-.5,.5));
  hair.rotation.set(clamp(-swing.a*(i===2?.9:.28),-.6,.4),0,clamp(swing.b*(i===2?.5:.6),-.4,.4));
  // Legs last, from the hips down to boots that stay where they were put
  hips.updateMatrix();const inv=mat.copy(hips.matrix).invert().clone(),turnHips=q2.copy(hips.quaternion).invert().clone();
  for(const [j,m] of limbs.entries()){
   const o=contact[j],t=tilt(o.f.yaw);
   if(wheel){const k=new V(m.side*m.width*1.5,ankle,hips.position.z+m.upper*.93+.05*S);ank[j].lerp(k,sit);o.pitch*=1-sit}
   const to=ank[j].clone().applyMatrix4(inv);
   pole.set(Math.sin(o.yaw*.6)+m.side*.05,0,Math.cos(o.yaw*.6)).applyQuaternion(turnHips);if(sit)pole.y+=sit*1.2;
   bones(m.hip,m.shin,m.upper,m.lower,to,pole,1);
   // Boot: yaw, then the ground, then the roll of the step, seen from the shin
   q.setFromEuler(euler.set((o.pitch+t.fore)*1,o.yaw*(1-wheel),t.side,"YXZ"));
   q1.copy(m.shin.quaternion).premultiply(m.hip.quaternion).premultiply(hips.quaternion).invert();
   m.foot.quaternion.copy(q1.multiply(q));m.toe.rotation.x=-o.bend;
  }
  if(ladderPose)climbRungs(ladderPose);
  return feet.map((f,j)=>({f:under[j].z,air:f.air?f.lift:0,ground:under[j].ground}));
 }
 type Ladder={rise:number;pitch:number;reach:number};
 let ladderPose:Ladder|null=null;
 // Height drives the cycle in both directions. One boot and the opposite
 // hand stay on fixed world rungs while the free pair clears the steel.
 function climbRungs({rise,pitch,reach:depth}:Ladder){
  const n=Math.floor(rise/pitch),t=rise/pitch-n,u=t*t*(3-2*t);
  hips.position.set(0,tall-.065,.025);
  hips.rotation.set(0,0,0);torso.rotation.set(0,0,0);chest.rotation.set(0,0,0);
  head.rotation.set(-.21,0,0);
  const shoulder=hips.position.clone().add(torso.position).add(chest.position);
  const hands=Math.round((shoulder.y-.08)/pitch);
  for(const [j,m] of limbs.entries()){
   const step=n%2===j;
   const lift=.12*Math.sin(Math.PI*t);
   const foot=(n+(step?2*u:1))*pitch-rise;
   const hand=(n+hands+(step?1:2*u))*pitch-rise;
   const target=new V(m.side*m.width,foot+ankle+.026,depth-ball-(step?lift:0)).sub(hips.position);
   bones(m.hip,m.shin,m.upper,m.lower,target,pole.set(m.side*.22,0,1),1);
   m.foot.quaternion.copy(m.hip.quaternion).multiply(m.shin.quaternion).invert();
   m.toe.rotation.x=0;
   reach(j,m.side*.233,hand-shoulder.y,depth-shoulder.z-Math.abs(m.grip.position.y)-(step?0:lift),1,1,1);
   m.hand.quaternion.copy(m.arm.quaternion).multiply(m.elbow.quaternion).invert()
    .multiply(q.setFromAxisAngle(X.set(1,0,0),-Math.PI/2));
  }
 }
 const euler=new T.Euler();
 /** Nudge the slope toward what two nearby samples say. A stair riser is not a slope. */
 function learn(dx:number,dz:number,dh:number,most:number){
  const r=dx*dx+dz*dz;if(r<4e-4||r>.7||Math.abs(dh)>most*Math.sqrt(r))return;
  const e=(dh-slopeX*dx-slopeZ*dz)/r*.45;slopeX+=e*dx;slopeZ+=e*dz;
 }
 let aloft=false,forced=-1,grip=0,holds=false,rail:{x:number;y:number;z:number}[]|null=null;
 return {i,figure,height,eye,stepLen,move,pose,ladder(p:Ladder|null){ladderPose=p},wave(){hello=1.65},
  /** Start the habit now rather than waiting for a quiet moment. */
  act(){idle=5.5+beat*.8},
  reset(){ladderPose=null;aloft=false;hang=dip=tip.fore=tip.side=0;grip=0;holds=false;weight=phase=hello=speed=turn=idle=lookYaw=lookPitch=sitting=0;steps=[];seat=null;settled=false;crouch=0;swing.a=swing.av=swing.b=swing.bv=0;pose(()=>0);settled=false},
  /** A point worth looking at, in the figure's parent space. */
  look(p:{x:number;y:number;z:number}|null){look=p?(look??new V()).set(p.x,p.y,p.z):null},
  /** Something to rest both hands on, left then right, in the figure's own frame: x left, y up, z ahead. Null lets go. */
  hold(p:{x:number;y:number;z:number}[]|null){holds=!!p;if(p)rail=p},
  /** Ride on something that moves: the feet go with it. */
  carry(dx:number,dz:number,dyaw=0,ox=at.x,oz=at.z){
   const c=Math.cos(dyaw),s=Math.sin(dyaw),go=(o:{x:number;z:number})=>{const x=o.x-ox,z=o.z-oz;o.x=ox+c*x+s*z+dx;o.z=oz-s*x+c*z+dz};
   for(const o of [at,from,...steps.flatMap(s=>s.p??[])])go(o),o.yaw+=dyaw;
   for(const f of feet){go(f);f.yaw+=dyaw;const p={x:f.fx,z:f.fz},b={x:f.sx,z:f.sz};go(p);go(b);f.fx=p.x;f.fz=p.z;f.fyaw+=dyaw;f.sx=b.x;f.sz=b.z}
  },
  /** Sit at a seat height above the figure's floor. Null stands up again. On a chair, the caller says how far down, 0 to 1. */
  sit(s:Seat|null,down?:number){seat=s;if(down!==undefined)sitting=down;if(s?.lap&&!sitting)seat=null},
  /** How far the boots stand in front of the hips on a chair, and how much lower the head is just now. */
  knee:m0.upper*.93+.05*S,get low(){return sitting?ease(sitting)*(tall-(seat?.height??tall*.6)-.09*S):0},
  /** Knees bent by a landing, and what the body leans into: metres, then radians ahead and to the left. */
  brace(knees:number,fore=0,side=0){dip=knees;tip.fore=fore;tip.side=side},
  /** Boots that have come down so far. */
  get strikes(){return strikes},
  /** Not now: put off the next habit. */
  hush(){idle=0},
  /** Play the habit at a chosen second, for pictures and checks. Negative returns to normal. */
  habit(t:number){forced=t},habitLength:(habits[i]??trade).long,joints:{hips,head,limbs,eyes},feet};
}
export type Actor=ReturnType<typeof bindActor>;
