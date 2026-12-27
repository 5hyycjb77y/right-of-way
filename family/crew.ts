// The construction crew on foot. Their bodies, kit and colours are the locker room's own (avatar/runtime.ts, avatar/spec.ts).
// They move on the family's engine: a set of joints is cut to each body, bindActor walks, runs, jumps and sits it down, and
// every bone in the body follows its joint. One way of moving, and any body can have it.
import * as T from "three";
import {CrewAvatar,LOD_DISTANCES_M,type CrewKit} from "../avatar/runtime";
import {fitSpec,normalizeSpec,SAMPLE_SPECS,type AvatarSpec} from "../avatar/spec";
import measures from "../avatar/assets/crew-measures.json";
import {bindActor,type Actor,type Manner} from "./actor";

const V=T.Vector3,Q=T.Quaternion,down=new V(0,-1,0),ahead=new V(0,0,1);
const {clamp}=T.MathUtils;
/** What the locker room saves, on this device. The race's crew panel keeps it in the same place. */
const kept="row.avatar.v1";
const measured=(s:unknown)=>fitSpec(normalizeSpec(s),measures);
export function yours():AvatarSpec{
 try{const s=localStorage.getItem(kept);if(s)return measured(JSON.parse(s))}catch{/* Storage is off or the note is torn. */}
 return measured({...SAMPLE_SPECS[0]!,nameTag:"YOU",ppe:{...SAMPLE_SPECS[0]!.ppe,hat:"orange",hiVis:"orange"}});
}
export function keep(s:AvatarSpec){const fit=measured(s);try{localStorage.setItem(kept,JSON.stringify(fit))}catch{/* This visit only. */}return fit}
/** Ready to go, one each. Every one of them can be changed in the locker room. */
export const crew=SAMPLE_SPECS;
const said=(s:string)=>s.charAt(0)+s.slice(1).toLowerCase();
export const crewName=(s:AvatarSpec)=>said(s.nameTag||"Crew");
export const rolls=(s:AvatarSpec)=>s.mobility.mode==="manual-wheelchair";
const lines:Record<string,string>={
 DEV:"Dev walks the site twice before the first coffee.",
 ALIX:"Alix can tell a loose shackle by the sound.",
 SAM:"Sam finds every lip and ramp the drawings forgot.",
 JUNE:"June lifts the heavy end and hums the whole time.",
 NOOR:"Noor has poured more concrete than the plant remembers.",
 RIO:"Rio is already at the top of the pallets."
};
export const crewLine=(s:AvatarSpec)=>lines[s.nameTag]??"Your own crew member, dressed your way.";

/** A walk that suits the body: broad people swing wider, older ones step shorter. */
function gaitOf(s:AvatarSpec):Manner{
 const b=clamp(s.body.build,-1,2),old=s.body.ageBand==="60-70"?1:s.body.ageBand==="45-59"?.5:0,m=s.body.muscle;
 return {step:.82-.07*old,toe:.08+.04*b,track:1.02+.10*Math.max(0,b),sway:.013+.004*b,bounce:.014-.004*old,lean:.040+.02*old,
  arm:.54-.10*old,bend:.32,roll:.036+.012*b,twist:.10-.02*old,out:.15+.06*Math.max(0,b)+.05*Math.max(0,m),nod:.015};
}
const at=(o:T.Object3D)=>o.getWorldPosition(new V());
/** The turn that takes two directions on a body to two in the world. The first is exact. */
function frame(a:T.Vector3,b:T.Vector3,to:T.Vector3,side:T.Vector3){
 const basis=(d:T.Vector3,s:T.Vector3)=>{const y=d.clone().normalize(),z=s.clone().addScaledVector(y,-s.dot(y)).normalize();return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(y,z),y,z))};
 return basis(to,side).multiply(basis(a,b).invert());
}

/** One of the crew as something the walker, the picker and the camera can all use. */
export type CrewActor=Actor&{spec:AvatarSpec;hash:string;rolls:boolean;roll(speed:number,turn:number,tilt?:number,tip?:number):void;detail(camera:T.Camera):void;dispose():void};

export function crewActor(kit:CrewKit,wanted:AvatarSpec,i:number):CrewActor{
 const spec=normalizeSpec(wanted),chair=rolls(spec),body=new CrewAvatar(kit,spec),name=crewName(spec);
 body.root.updateMatrixWorld(true);
 const bone=(n:string)=>{const b=body.bones.get(n);if(!b)throw Error("Missing bone "+n);return b};
 // Where this body's joints are before anything moves.
 const p=(n:string)=>at(bone(n)),turned=new Map([...body.bones].map(([n,b])=>[n,b.getWorldQuaternion(new Q())]));
 const hip=p("thigh_l").add(p("thigh_r")).multiplyScalar(.5),long=(a:string,b:string)=>p(a).distanceTo(p(b));
 const upper=long("thigh_l","calf_l"),lower=long("calf_l","foot_l"),ankle=p("foot_l").y,tall=upper+lower+ankle;
 const height=spec.body.statureMm/1000,S=height/1.8;
 // The same joints the family has, at this body's own lengths.
 const rig=new T.Group(),add=(n:string,to:T.Object3D,x=0,y=0,z=0)=>{const o=new T.Object3D();o.name=n;o.position.set(x,y,z);to.add(o);return o};
 const root=add(name,rig);root.userData.height=height;
 const hips=add("Hips",root,0,tall,0),torso=add("Torso",hips),up=p("spine_03").sub(hip),chest=add("Chest",torso,0,up.y,up.z);
 const neck=p("head").sub(p("spine_03")),head=add("Head",chest,0,neck.y,neck.z);
 add("EyeL",head,.032*S,.08*S,.09*S);add("EyeR",head,-.032*S,.08*S,.09*S);add("Brows",head,0,.1*S,.09*S);add("Smile",head,0,.03*S,.09*S);
 add("Tail",chest,0,.1*S,.1*S);add("Hair",head,0,.1*S,-.05*S);
 for(const [s,k] of [["L","l"],["R","r"]] as const){
  const a=p("upperarm_"+k).sub(p("spine_03")),arm=add("Arm"+s,chest,a.x,a.y,a.z),fore=add("Fore"+s,arm,0,-long("upperarm_"+k,"lowerarm_"+k),0);
  const hand=add("Hand"+s,fore,0,-long("lowerarm_"+k,"hand_"+k),0);add("Grip"+s,hand,0,-.09*S,0);add("Point"+s,hand,0,-.09*S,.03*S);
  const h=p("thigh_"+k).x,leg=add("Leg"+s,hips,h,0,0),shin=add("Shin"+s,leg,0,-upper,0),foot=add("Foot"+s,shin,0,-lower,0),ball=p("ball_"+k).sub(p("foot_"+k));
  add("Toe"+s,foot,0,ball.y,Math.hypot(ball.x,ball.z));
 }
 const actor=bindActor(i,rig,name,gaitOf(spec)),joint=(n:string)=>rig.getObjectByName(n)!;
 // How each bone sits when its joint is at rest: arms hanging with the palms in, legs straight, boots flat.
 type Tie={bone:T.Bone;joint:T.Object3D;half?:T.Object3D;rest:T.Quaternion;curl?:{side:number;grip:T.Object3D;much:number}};
 const ties:Tie[]=[],tie=(n:string,j:string,fix=new Q(),more:Partial<Tie>={})=>{const b=body.bones.get(n);if(b)ties.push({bone:b,joint:joint(j),rest:fix.clone().multiply(turned.get(n)!),...more})};
 tie("pelvis","Hips");tie("spine_01","Torso",undefined,{half:joint("Hips")});tie("spine_02","Torso");tie("spine_03","Chest");
 tie("neck_01","Head",undefined,{half:joint("Chest")});tie("head","Head");
 for(const [s,k,side] of [["L","l",1],["R","r",-1]] as const){
  const dir=(a:string,b:string)=>p(b+"_"+k).sub(p(a+"_"+k));
  const arm=dir("upperarm","lowerarm"),fore=dir("lowerarm","hand"),palm=dir("hand","middle_01"),across=dir("pinky_01","index_01");
  tie("clavicle_"+k,"Chest",new Q().setFromAxisAngle(ahead,-side*.14));tie("upperarm_"+k,"Arm"+s,frame(arm,fore,down,ahead));
  tie("lowerarm_"+k,"Fore"+s,frame(fore,across,down,ahead));
  const hand=frame(palm,across,down,ahead);tie("hand_"+k,"Hand"+s,hand);
  for(const f of ["index","middle","ring","pinky"])[.35,.95,1.35].forEach((much,n)=>tie(f+"_0"+(n+1)+"_"+k,"Hand"+s,hand,{curl:{side,grip:joint((f==="index"?"Point":"Grip")+s),much}}));
  for(const n of [1,2,3])tie("thumb_0"+n+"_"+k,"Hand"+s,hand);
  tie("thigh_"+k,"Leg"+s,frame(dir("thigh","calf"),ahead,down,ahead));tie("calf_"+k,"Shin"+s,frame(dir("calf","foot"),ahead,down,ahead));
  tie("foot_"+k,"Foot"+s);tie("ball_"+k,"Toe"+s);
 }
 // Parents first, so each bone knows where the one above it ended up.
 const depth=(o:T.Object3D)=>{let n=0;for(let a=o.parent;a;a=a.parent)n++;return n};ties.sort((a,b)=>depth(a.bone)-depth(b.bone));
 const {figure}=actor;figure.add(body.root);
 const pelvis=bone("pelvis"),drop=p("pelvis").sub(hip),still=new Map([...body.bones.values()].map(b=>[b,b.position.clone()]));
 const inv=new Q(),q=new Q(),want=new Q(),half=new Q(),curl=new Q(),z=new V(0,0,1),place=new V(),m=new T.Matrix4(),eye=new V();
 let speed=0,turn=0,last=0;
 function dress(){
  if(chair)return;
  figure.updateMatrixWorld(true);figure.getWorldQuaternion(inv).invert();
  for(const t of ties){
   t.joint.getWorldQuaternion(want).premultiply(inv);if(t.half)want.slerp(t.half.getWorldQuaternion(half).premultiply(inv),.5);
   if(t.curl)want.multiply(curl.setFromAxisAngle(z,t.curl.grip.rotation.z*t.curl.much));
   want.multiply(t.rest);
   const over=t.bone.parent!;over.getWorldQuaternion(q).premultiply(inv).invert();t.bone.quaternion.copy(q.multiply(want));
   if(t.bone===pelvis){
    place.copy(drop).applyQuaternion(joint("Hips").getWorldQuaternion(half).premultiply(inv)).add(hips.position);
    pelvis.position.copy(place.applyMatrix4(m.copy(over.matrixWorld).invert().multiply(figure.matrixWorld)));
   }else t.bone.position.copy(still.get(t.bone)!);
   t.bone.updateMatrix();t.bone.matrixWorld.multiplyMatrices(over.matrixWorld,t.bone.matrix);
  }
 }
 const pose:Actor["pose"]=(...a)=>{
  const out=actor.pose(...a);
  if(chair){
   // The chair is the body's own: hands on the rims, wheels turning with the push.
   const now=performance.now()/1000,dt=clamp(now-(last||now),0,.1);last=now;
   const next=Math.abs(turn)>.35&&Math.abs(speed)<.5?"chair_turn":Math.abs(speed)>.08?"chair_push":"sit";
   if(body.actionName!==next)body.setAction(next);
   body.update(dt*clamp(Math.abs(speed)/1.2+.35,.5,1.8));
  }else dress();
  return out;
 };
 return {...actor,get low(){return chair?0:actor.low},get strikes(){return chair?0:actor.strikes},
  height:chair?1.32:actor.height,eye:chair?1.22:actor.eye,
  pose,spec,hash:body.hash,rolls:chair,roll(v:number,w:number,tilt=0,tip=0){speed=v;turn=w;body.balance(tilt,tip)},
  /** Nearer the camera, the finer body. */
  detail(camera:T.Camera){const d=camera.getWorldPosition(eye).distanceTo(figure.getWorldPosition(place)),n=d<LOD_DISTANCES_M[0]?0:d<LOD_DISTANCES_M[1]?1:2;if(n!==body.lodLevel)body.setLod(n)},
  dispose(){figure.removeFromParent();body.dispose()}} as CrewActor;
}
