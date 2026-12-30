import * as T from "three";
import {loadWinch,releaseFinish,type bindWinch} from "./winch-art";
import {X,invert} from "./creek-grade";

// Stand on the east shoulder, clear of the 8.5 m bank stop. The winch itself is on its creek side.
export const culvertWork={x:X+9.3,y:15.35,r:1.6} as const;

// White seams in the existing ribbon at the two portals. The inflow here is the
// upstream crossing's discharge, not the next reach's outflow or the state of the latch.
export const culvertWake=`
 if(culvertFlow.x>.3 && p.z< -15. && p.z> -23. && abs(p.x-(${X.toFixed(1)}))<4.){
  float back=-p.z-15.;
  float u=(p.x-(${X.toFixed(1)}))/(.72+.24*back);
  float pull=field(vec2(u*12.,(back+culvertFlow.y)*1.45));
  float seam=1.-smoothstep(.03,.26,abs(abs(u)-.73));
  foam=max(foam,nearEye*(culvertFlow.x-.3)*smoothstep(.05,.25,depth)*
   (1.-smoothstep(1.,7.,back))*smoothstep(.26,.83,pull)*(.7*seam+.32*(1.-smoothstep(.1,1.,abs(u)))));
 }
 if(culvertFlow.x>0. && p.z> -4.1 && p.z<8. && abs(p.x-(${X.toFixed(1)}))<3.){
  float q=culvertFlow.x;
  float along=p.z+4.1;
  float sweep=along-culvertFlow.y;
  float side=p.x-(${X.toFixed(1)})+.09*sin(1.8*sweep+.7*along);
  float width=.24+.42*q+along*.095;
  float crossJet=abs(side)/width;
  float edge=1.-smoothstep(.06,.35,abs(crossJet-.77));
  float flecks=field(vec2(side*5.,sweep*3.1));
  float lace=smoothstep(.28,.78,flecks+.12*sin(11.*sweep+6.*side));
  float fan=(1.-smoothstep(.05,1.22,crossJet))*(1.-smoothstep(.1,2.8,along));
  float fade=(1.-smoothstep(1.,3.5+8.5*q,along))*smoothstep(.015,.13,depth);
  foam=max(foam,nearEye*q*fade*min(.92,(.2+.8*lace)*(.88*fan+.7*edge)));
 }
`;

export function mountCulvert(root:T.Group,jam:T.Group,surface:T.ShaderMaterial){
 const still=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
 const flow=new T.Vector2();
 surface.uniforms.culvertFlow={value:flow};
 // The creek already owns a neutral, instanced Lambert batch. Reuse its lighting and disposal.
 const packed=root.children.find(m=>m instanceof T.InstancedMesh&&m.geometry instanceof T.BoxGeometry&&
  m.material instanceof T.MeshLambertMaterial&&m.instanceColor&&m.material.color.getHex()===0xffffff);
 const material=packed instanceof T.InstancedMesh?packed.material:new T.MeshLambertMaterial();
 const rig=new T.Group(),east=X+7.66,north=15.82;
 rig.name="North Road · branch winch";rig.position.set(east,0,-north);rig.visible=false;root.add(rig);
 const casework=new T.InstancedMesh(new T.BoxGeometry(),material,24);
 const rounds=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,12),material,32);
 for(const batch of [casework,rounds]){batch.count=0;rig.add(batch)}
 casework.name="Maintenance pedestal";rounds.name="Hand crank and haul line";
 const ink=0x18383f,slate=0x48636a,zinc=0xb6d1cf,glaze=0x16877f,gold=0xffb830,cream=0xffefce;
 const color=new T.Color(),pose=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3();
 function place(batch:T.InstancedMesh,tint:number){
  const i=batch.count++;pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);batch.setColorAt(i,color.setHex(tint));return i;
 }
 function box(x:number,n:number,z:number,w:number,d:number,h:number,tint:number,angle=0){
  pose.position.set(x,z,-n);pose.scale.set(w,h,d);pose.rotation.set(angle,0,0);
  return place(casework,tint);
 }
 function rod(x:number,n:number,z:number,a:number,b:number,h:number,r:number,tint:number){
  axis.set(a-x,h-z,n-b);pose.scale.set(r,axis.length(),r);
  pose.quaternion.setFromUnitVectors(up,axis.normalize());pose.position.set((x+a)/2,(z+h)/2,-(n+b)/2);
  return place(rounds,tint);
 }
 // Socketed footing, enamel cheeks, stainless fairlead and a striped, two-sided pull handle.
 box(0,0,-.185,.56,.64,.48,0x969486);
 box(0,0,.071,.48,.55,.057,ink);
 box(0,0,.42,.22,.25,.68,slate);
 for(const z of [.23,.34])box(0,0,z,.226,.256,.055,gold);
 box(0,0,.704,.45,.53,.093,ink);
 for(const s of [-1,1]){
  box(s*.158,0,.88,.054,.45,.35,glaze);
  box(s*.158,0,1.052,.061,.46,.041,zinc);
  box(s*.158,0,.763,.059,.445,.049,gold);
  rod(s*.121,0,.93,s*.144,0,.93,.207,ink);
  rod(-.15,s*.17,.785,.15,s*.17,.785,.021,zinc);
  rod(s*.18,.19,.7,s*.18,.19,1.42,.026,ink);
 }
 box(0,.19,1.365,.411,.078,.207,gold);
 for(const s of [-1,1])box(s*.105,.19,1.365,.055,.085,.21,ink);
 box(0,.19,1.491,.414,.095,.053,cream);
 rod(-.12,0,.93,.12,0,.93,.128,slate);
 for(let i=-3;i<=3;i++)rod(i*.032-.012,0,.93,i*.032+.012,0,.93,.138,zinc);
 rod(.184,0,.93,.238,0,.93,.083,gold);
 rod(-.199,.22,.815,-.199,.22,1.036,.043,zinc);
 const fixed=rounds.count;
 // Logs are authored in world space. Rotate the existing group about the
 // bundle's centre and haul it onto the same solid bank as the winch.
 function haul(t:number,lift:number){
  const a=t*Math.PI/2,c=Math.cos(a),s=Math.sin(a),n=17;
  const x=X+7.25*t,y=n+3.7*t*t;
  const h=lift+(-invert(16)-.24-lift)*t+.16*Math.sin(Math.PI*t);
  jam.visible=true;jam.rotation.y=a;
  jam.position.set(x-(X*c-n*s),h,-y+X*s+n*c);
  return {x:x+.85*c+.36*s-east,n:y+.85*s-.36*c-north,z:invert(16)+.7+h};
 }
 let finish:ReturnType<typeof bindWinch>|undefined,rotation=0,attached=false;
 function wind(u:number,lift:number){
  rounds.count=fixed;
  const ease=u*u*(3-2*u),a=-.62+ease*Math.PI*2.36,n=.293*Math.sin(a),z=.93+.293*Math.cos(a);
  rod(.239,0,.93,.239,n,z,.029,ink);
  rod(.235,n,z,.373,n,z,.028,zinc);
  rod(.268,n,z,.388,n,z,.045,gold);
  const tip=haul(ease,lift);
  rotation=a;attached=u<1;
  if(finish){finish.pose(rotation,jam,attached);return}
  if(u<1)rod(-.199,.22,.93,tip.x,tip.n,tip.z,.014,0x56483a);
  rounds.instanceMatrix.needsUpdate=true;rounds.instanceColor!.needsUpdate=true;
 }
 // The changing cable endpoint must never be culled by a stale per-instance sphere.
 rounds.boundingSphere=new T.Sphere(new T.Vector3(-3.5,0,0),5.6);
 let blocked=false,last=-1,release=-1,lift=0,retired=false;
 // Install both models together. Until then keep the original moving rig.
 // A late response adopts the current pose, never the original jam position.
 if(typeof window!=="undefined"&&typeof document!=="undefined"){
  rig.userData.ready=loadWinch(rig.position).then(art=>{
   if(retired){
    releaseFinish(art.group);
    art.group.traverse(p=>{if(p instanceof T.Mesh){p.geometry.dispose();p.material.dispose()}});
    return;
   }
   art.pose(rotation,jam,attached);
   rig.add(art.group);finish=art;
   casework.visible=rounds.visible=false;
  }).catch(()=>{}); // The original rig is complete even without the field pack.
 }
 function animate(tick:number){
  if(retired)return;
  flow.y=still?0:tick/34;
  if(release<0)return;
  const u=(tick-release)/108;
  if(u<0||u>=1){release=-1;wind(1,lift);return}
  wind(u,lift);
 }
 function update(jammed:boolean,discharge:number,hidden:boolean,tick:number,serviced:boolean){
  if(retired||hidden){
   rig.visible=false;jam.visible=false;flow.set(0,0);release=-1;blocked=false;last=-1;return;
  }
  flow.x=discharge>0?Math.min(1,Math.sqrt(discharge/3)):0;
  // A restored trip first draws tick zero, then seeks to the saved water step.
  if(jammed){
   release=-1;
   if(!blocked||jam.position.y!==lift){lift=jam.position.y;wind(0,lift)}
   rig.visible=true;
  }else if(serviced){
   if(!still&&blocked&&last>0&&tick-last===6)release=tick;
   if(release<0){
    if(!rig.visible||blocked)wind(1,0);
    else haul(1,0);
   }
   rig.visible=true;
  }else{rig.visible=false;release=-1}
  blocked=jammed;last=tick;animate(tick);
 }
 function hide(){if(!retired&&finish)releaseFinish(finish.group);retired=true;rig.visible=false;jam.visible=false;flow.set(0,0);release=-1}
 return {update,animate,hide};
}
