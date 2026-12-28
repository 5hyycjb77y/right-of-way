import * as T from "three";
import {pickup,pickupContacts,radius} from "../machines/pickup";
import {createRig} from "./high-lift/rig/pickup.js";
import {batchRigid} from "./high-lift/rig/batch.js";
import {parts,finish,stencil} from "./high-lift/equipment.js";

// Folded levelling rods, cone stack and instrument case. Service 07 keeps
// its own lockers, driver, service loop and centre-of-body convention.
function surveyKit({body,tailgatePivot}){
 const {box,cyl}=parts(body),black=finish(0x1c3032),orange=finish(0xf15720),white=finish(0xfff1cb);
 box(black,.56,1.17,0,.55,.58,1.46,.035);
 box(orange,.56,1.45,0,.57,.085,1.49,.024);
 for(const s of [-1,1]){
  box(black,.56,1.5,s*.5,.58,.026,.08);
  box(white,-.15,1.46,s*.87,1.83,.073,.079);
  for(let j=0;j<9;j++)box(orange,-.95+j*.2,1.46,s*.87,.099,.076,.082);
  for(const x of [-.79,.48])box(black,x,1.466,s*.87,.045,.092,.11);
 }
 for(const z of [-.27,.27]){
  for(let i=0;i<3;i++)box(black,-.6,.9+i*.052,z,.45,.05,.45,.018);
  cyl(orange,-.6,1.34,z,.18,.64,"y",20,.036);
  cyl(white,-.6,1.43,z,.107,.11,"y",20,.082);
 }
 const band=parts(tailgatePivot);
 band.box(black,-.05,.29,0,.018,.217,1.42);
 for(const s of [-1,1])for(let j=0;j<3;j++)
  band.box(j===1?orange:white,-.062,.29,s*(.45+j*.095),.01,.19,.067,0,[s*.39,0,0]);
 const tag=new T.Mesh(new T.PlaneGeometry(.74,.2),stencil("SURVEY 01","#1c3032","#fff1cb"));
 tag.position.set(-.065,.29,0);tag.rotation.y=-Math.PI/2;tailgatePivot.add(tag);
}

export function surveyPickup(group,height){
 const rig=createRig(true),{axles,flSteer,frSteer}=rig.joints;
 surveyKit(rig.joints);
 batchRigid({...rig,wheels:[...rig.wheels,...axles]});
 group.add(rig.root);
 const mounts=[rig.wheels[2],rig.wheels[3],flSteer,frSteer];
 const travel=[0,0,0,0],point=new T.Vector3();
 let metres=0,lastSpeed=0;
 return u=>{
  const {pose,steer,v}=u.c,h=pose.h*Math.PI/180,c=Math.cos(h),s=Math.sin(h);
  const angle=steer*Math.PI/180,k=Math.tan(angle)*1000/pickup.wheelbase;
  rig.update({steer:angle});
  group.updateMatrix();
  for(const [i,[f,l]] of pickupContacts.entries()){
   // The plane carries the body. Each upright takes the remaining signed
   // distance to its own contact, including the tilt of its local Y axis.
   const ground=height(pose.x/1000+c*f-s*l,pose.y/1000+s*f+c*l);
   point.set(f,0,-l).applyMatrix4(group.matrix);
   const dz=ground===null?0:(ground-point.y)/group.matrix.elements[5];
   travel[i]=T.MathUtils.clamp(dz,-.16,.16);
   mounts[i].position.y=radius+travel[i];
   const wheel=rig.wheels[(i+2)%4];
   wheel.rotation.z-=(u.metres-metres)*Math.hypot(1-k*l,k*f)/radius;
  }
  for(let i=0;i<2;i++){
   const a=travel[i*2],b=travel[i*2+1];
   axles[i].position.y=radius+(a+b)/2;
   axles[i].rotation.x=Math.atan2(a-b,pickup.track/1000);
  }
  rig.brake.emissiveIntensity=Math.abs(v)<Math.abs(lastSpeed)?2:.32;
  rig.reverse.emissiveIntensity=v<0?1.6:0;
  lastSpeed=v;metres=u.metres;
  return travel;
 };
}
