import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import a from "./arthur.glb";
import e from "./esme.glb";
import l from "./aly.glb";
import t from "./ethel.glb";

export const cast=[
 {name:"Arthur",bytes:a,line:"He can hear a missing tick from the next room."},
 {name:"Esme",bytes:e,line:"She knows which loose lead makes the whole stage go quiet."},
 {name:"Aly",bytes:l,line:"She wired the breakfast bell to a sliding bookcase."},
 {name:"Ethel",bytes:t,line:"She put the night sky on a window blind."}
];

export async function makeActor(i:number){
 const {scene:body}=await new GLTFLoader().parseAsync(cast[i].bytes.slice().buffer,"");
 return bindActor(i,body);
}
export function bindActor(i:number,body:T.Group){
 const figure=new T.Group();figure.add(body);
 body.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false}});
 const part=(n:string)=>{const p=body.getObjectByName(n);if(!p)throw Error("Missing joint "+n);return p};
 const height=new T.Box3().setFromObject(body,true).max.y;
 const head=part("Head"),torso=part("Torso");
 const limbs=["L","R"].map((s,j)=>{
  const hip=part("Leg"+s),shin=part("Shin"+s),foot=part("Foot"+s);
  return {hip,shin,foot,arm:part("Arm"+s),elbow:part("Fore"+s),side:j?-1:1,
   upper:shin.position.length(),lower:foot.position.length(),width:Math.abs(hip.position.x),forward:hip.position.z};
 });
 const eye=height*.89;
 const reach=limbs[0].upper+limbs[0].lower;
 const stepLen=Math.min(.54,reach*.64);
 let phase=0,time=0,weight=0,hello=0;
 function move(d:number){
  phase+=Math.PI*d/stepLen;time+=1/60;
  weight=T.MathUtils.lerp(weight,d>0?1:0,.32);
  hello=Math.max(0,hello-1/60);
 }
 function pose(surface:(side:number,front:number)=>number,clock=time,still=false){
  const w=still?0:weight,h=still?0:hello;

  const greet=h?Math.min(1,(1.65-h)*4,h*3):0;
  const rhythm=Math.sin(clock*2.5+i*1.37);
  const a=phase;
  const sway=Math.sin(a)*w;
  const y0=.007*rhythm*(1-w)-.024*w-.017*w*Math.cos(2*a);
  const feet=limbs.map((m,j)=>{
   const p=(a/Math.PI+j)%2;
   const f=(p<=1?.5-p:-.5+T.MathUtils.smoothstep(p,1,2))*stepLen*w;
   const air=p>1?Math.pow(Math.sin((p-1)*Math.PI),1.3)*w:0;
   const ground=surface(m.side*m.width,f);
   return {f,air,ground};
  });
  const bob=y0+Math.min(.155,Math.max(-.12,Math.min(...feet.map(f=>f.ground))*.7));
  body.position.y=bob;
  torso.rotation.set(.065*w+.014*rhythm,.09*sway,.027*sway+(.012*rhythm)*(1-w));
  head.rotation.set(.032*rhythm-.06*w,.17*Math.sin(clock*.84+i)*(1-w)-.065*sway,.025*Math.cos(clock*1.5+i));
  for(const [j,m] of limbs.entries()){
   const {f,air,ground}=feet[j],u=m.upper,b=m.lower;
   const vertical=Math.max(.06,u+b+bob-ground-air*Math.min(.17,reach*.19));
   const r=T.MathUtils.clamp(Math.hypot(vertical,f),Math.abs(u-b)+.0001,u+b);
   const bend=Math.acos(T.MathUtils.clamp((r*r-u*u-b*b)/(2*u*b),-1,1));
   const angle=-Math.atan2(f,vertical)-Math.atan2(b*Math.sin(bend),u+b*Math.cos(bend));
   m.hip.rotation.x=angle;m.shin.rotation.x=bend;
   m.foot.rotation.x=-angle-bend+.24*air;
   m.arm.rotation.x=f*1.46-.08+.023*rhythm;
   m.arm.rotation.z=m.side*(.045+.03*w);
   m.elbow.rotation.x=-.08-.31*w-.08*air;m.elbow.rotation.z=0;
   if(j===1&&greet>0){
    m.arm.rotation.x-=.65*greet;m.arm.rotation.z-=1.3*greet;
    m.elbow.rotation.z=-(1.32+.4*Math.sin(h*13))*greet;
   }
  }
  return feet;
 }
 return {i,figure,height,eye,stepLen,move,pose,wave(){hello=1.65},reset(){weight=phase=hello=0;pose(()=>0)}};
}
export type Actor=Awaited<ReturnType<typeof makeActor>>;
