import {Matrix4,Vector3,Box3} from "three";
import {coilRadius,type FlexCoil} from "../../../moves-answer/packages/bim-lint/src/geometry/flex";
import {partBoxes,responseHardware as H,responseSpec,responseTypes,type ResponseType} from "./spec";
import type {MachineDef} from "../spine/contract";

export const rad=Math.PI/180;
export type Joints=Record<string,number>;
export const bays=["L1","L2","L3","R1","R2","R3","Tail"];
export const tools:Record<ResponseType,string[]>={
  ambulance:["doorL","doorR","entry","cot"],
  pumper:["frontL","frontR","backL","backR",...bays.map(b=>"shutter"+b),"ladder","tilt","slew","elevation","depress"],
  hazmat:["mast","lamp","slideL","slideA","slideB"],
};
export const labels:Record<string,string>={
  doorL:"Rear left",doorR:"Rear right",entry:"Curb door",cot:"Cot loader",
  frontL:"Front left",frontR:"Front right",backL:"Crew left",backR:"Crew right",
  ladder:"Ladder rack",tilt:"Tilt cab",slew:"Gun slew",elevation:"Gun elevation",depress:"Gun down",
  mast:"Camera mast",lamp:"Light tower",slideL:"Left room",slideA:"Curb front",slideB:"Curb rear",
  ...Object.fromEntries(bays.map(b=>["shutter"+b,"Roll-up "+b])),
};
export const specs=Object.fromEntries(responseTypes.map(t=>[t,responseSpec(t)])) as Record<ResponseType,ReturnType<typeof responseSpec>>;
export const drop=(id:string)=>(id.endsWith("Tail")?H.dropTail:id.endsWith("2")?H.dropShort:H.dropTall)[0]-H.bottomBar[0];
export function curtain(id:string):FlexCoil{
  const lim=(value:number,unit:"mm"|"ratio"="mm")=>({value,unit,source:"ASSUMED · slatted door"});
  // Fire-curtain P travel + FLEX COIL. The bottom bar stays outside the drum.
  const [,lo,hi]=partBoxes("pumper")[id],k=id.endsWith("Tail")?2:0;
  return {id,template:"COIL",w:[lo[k],hi[k]],axis:{link:"head",at:[0,0]},
    wound:{joint:"travel",base:0,ratio:1},limits:{coreR:lim(H.coilCore[0]),thick:lim(H.slat[0]),
    loose:lim(H.slack[0],"ratio"),woundMax:{...lim(drop(id)),source:"DERIVED · aperture less bar"}}};
}
export function coil(id:string,q:number){
  const r=coilRadius(curtain(id),[0,q*drop(id)]);
  if(2*r>H.maxCoilDiameter[0])throw Error("Roll-up exceeds drum housing");
  return r;
}
export function cut(t:ResponseType,deg:number,left:boolean){
  if(!deg)return 0;
  const {wheelbase:w,track}=specs[t];
  return Math.atan(w/(w/Math.tan(deg*rad)+(left?-1:1)*track/2))/rad;
}
const move=(x:number,y:number,z:number)=>new Matrix4().makeTranslation(x,y,z);
const pos=(a:number[])=>move(a[0],a[1],a[2]);
const Rx=(a:number)=>new Matrix4().makeRotationX(a);
const Ry=(a:number)=>new Matrix4().makeRotationY(a);
const Rz=(a:number)=>new Matrix4().makeRotationZ(a);
const scale=(x:number,y:number,z:number)=>new Matrix4().makeScale(x,y,z);
const at=(a:number[],op:Matrix4)=>pos(a).multiply(op).multiply(move(-a[0],-a[1],-a[2]));
export const doorAngle=(id:string)=> (id.endsWith("L")?-1:1)*(id==="entry"?H.entry[0]:id.startsWith("door")?H.holdOpen[0]:H.cabDoor[0]);
export const isDoor=(id:string)=>/^(door|entry|front|back)/.test(id);
export const isWheel=(id:string)=>/^(steer|rear)/.test(id);
export function transforms(t:ResponseType,q:Joints,steer=0,distance=0){
  const boxes=partBoxes(t),out:Record<string,Matrix4>={};
  const tilt=t==="pumper"?at(boxes.cab[0],Rz(-(q.tilt||0)*H.tilt[0]*rad)):new Matrix4();
  const lift=(q.ladder||0)*H.liftAngle[0]*rad;
  const reach=Math.min(1,(q.cot||0)*1.5)*H.cotReach[0],arm=Math.max(0,(q.cot||0)*3-2)*H.cotAngle[0]*rad;
  for(const [id,[p]] of Object.entries(boxes)){
    const m=out[id]=pos(p),u=q[id]||0;
    if(isWheel(id)){
      if(id.startsWith("steer"))m.multiply(Ry(cut(t,steer,id.endsWith("L"))*rad));
      m.multiply(Rz(-distance/p[1]));
    }else if(isDoor(id))m.multiply(Ry(doorAngle(id)*rad*u));
    if(t==="pumper"){
      if(/^(cab|front|back|mirror)/.test(id))m.premultiply(tilt);
      if(id==="ram"){
        const tip=new Vector3(p[0],p[1]+H.ramLength[0],0).applyMatrix4(tilt).sub(new Vector3(...p));
        m.multiply(Rz(-Math.atan2(tip.x,tip.y))).multiply(scale(1,tip.length()/H.ramLength[0],1));
      }
      if(id.startsWith("shutter"))m.multiply(scale(1,1-u*drop(id)/(drop(id)+H.bottomBar[0]),1));
      if(id.startsWith("pull")){
        const key=id.replace("pull","shutter");
        m.multiply(move(0,(q[key]||0)*drop(key),0));
      }
      if(id.startsWith("coil")){
        const key=id.replace("coil","shutter"),r=coil(key,q[key]||0)/H.coilCore[0];
        m.multiply(id.endsWith("Tail")?scale(r,r,1):scale(1,r,r));
      }
      if(id==="ladder")m.multiply(move(0,H.liftLength[0]*(Math.cos(lift)-1),H.liftLength[0]*Math.sin(lift)));
      if(id.startsWith("arm")||id.startsWith("follow"))m.multiply(Rx(lift));
      if(id.startsWith("jack")){
        const y=H.jackBelow[0]+H.crankPin[0]*Math.cos(lift),z=H.crankPin[0]*Math.sin(lift);
        m.multiply(Rx(Math.atan2(z,y))).multiply(scale(1,Math.hypot(y,z)/H.jackLength[0],1));
      }
      if(id==="turret"||id==="nozzle")m.multiply(move(0,H.gunRise[0]*Math.max(q.elevation||0,q.depress||0),0)).multiply(Ry((q.slew||0)*H.slew[0]*rad));
      if(id==="nozzle")m.multiply(Rz(((q.depress||0)*H.depression[0]-(q.elevation||0)*H.nozzle[0])*rad));
    }
    if(t==="ambulance"){
      if(id==="strut"){
        const a=(q.entry||0)*H.entry[0]*rad,x=-530*Math.cos(a)+50,z=530*Math.sin(a)+157.6;
        m.multiply(Ry(Math.atan2(z,-x))).multiply(scale(Math.hypot(x,z)/480,1,1));
      }
      if(id==="loader"||id.startsWith("link"))m.multiply(move(-reach,0,0));
      if(id.startsWith("link"))m.multiply(Rz(arm));
      if(id==="cot")m.multiply(move(-reach-H.cotLength[0]*Math.sin(arm),H.cotLength[0]*(Math.cos(arm)-1),0));
    }
    if(t==="hazmat"){
      if(id.startsWith("mast")){
        const stage=Number(id.at(-1)),stroke=(q.mast||0)*H.mastTravel[0]/4;
        m.multiply(move(0,stage*stroke,0)).multiply(scale(1,1+stroke/300,1));
      }
      if(id==="camera")m.multiply(move(0,(q.mast||0)*H.mastTravel[0],0));
      if(id==="post")m.multiply(scale(1,1+(q.lamp||0)*H.lampTravel[0]/220,1));
      if(id==="lamp")m.multiply(move(0,u*H.lampTravel[0],0));
      if(id.startsWith("slide"))m.multiply(move(0,0,(id==="slideL"?-1:1)*u*H.slideTravel[0]));
    }
  }
  return out;
}
// For any joint pose the image of a local box under its affine transform
// lies in the hull of its eight transformed corners. No pose sampling here.
// Wheel bands enclose every spin and steering cut, including stop-to-steer.
export function vehicle(t:ResponseType,q:Joints):MachineDef{
  const ms=transforms(t,q),boxes=partBoxes(t),s=specs[t];
  const layers=s.parts.map(({id})=>{
    const [p,lo,hi]=boxes[id];
    const b=new Box3(new Vector3(...lo),new Vector3(...hi)).applyMatrix4(ms[id]);
    if(isWheel(id)){
      const r=Math.ceil(p[1])+1;
      const spin=id.startsWith("steer")?Math.ceil(Math.hypot(r,Math.max(-lo[2],hi[2]))):r;
      b.min.x=p[0]-spin;b.max.x=p[0]+spin;b.min.y=0;b.max.y=2*r;
      if(id.startsWith("steer")){b.min.z=p[2]-spin;b.max.z=p[2]+spin}
    }
    const range=(a:number,b:number)=>[Math.floor(a),Math.ceil(b)] as const;
    return {id,x:range(b.min.x,b.max.x),y:range(-b.max.z,-b.min.z),z:range(b.min.y,b.max.y)};
  });
  return {type:t,name:s.name,wheelbase:s.wheelbase,track:s.track,maxSteerDeg:s.maxSteerDeg,maxSpeed:s.maxSpeed,accel:s.accel,
    cabX:s.cab,cab:t==="ambulance"?1550:1980,layers,...(s.tandem?{tandem:s.tandem}:{})};
}
