import {Matrix4, Vector3} from "three";
import {certifyChain, type PlanarChain} from "../../../../moves-answer/packages/bim-lint/src/geometry/chain";
import {checkChainWitness} from "../../../../moves-answer/packages/bim-lint/src/geometry/chain-witness";

// All values below are visual travel choices inside the existing envelope.
// The lift, pit and width endpoints come from the unmodified roster configs.
export const roster=["flatbed","tender","broom","reach","telehandler","mixer"] as const;
export type Kind=typeof roster[number];
export type V=[number,number,number];
export type Controls=Record<string,number>;
export const names:Record<Kind,string>={flatbed:"Yard flatbed",tender:"Crash tender",broom:"Runway broom",reach:"Reach stacker",telehandler:"Telehandler",mixer:"Transit mixer"};
type Stroke={label:string;kind:"R"|"P";end:number};
const slide=(label:string,end:number):Stroke=>({label,kind:"P",end});
const pin=(label:string,end:number):Stroke=>({label,kind:"R",end});
export const joints:Record<Kind,Record<string,Stroke>>={
 flatbed:{stake:slide("Side stakes",640),load:slide("Load lift",316)},
 tender:{doorL:slide("Left crew door",-1370),doorR:slide("Right crew door",-1370),
   roofYaw:pin("Roof slew",270),roofAim:pin("Roof elevation",14),bumperYaw:pin("Bumper slew",108),bumperAim:pin("Bumper elevation",45)},
 broom:{lift:slide("Head lift",193),yaw:pin("Windrow angle",12),spin:pin("Brush",360),fan:pin("Blower",360),wide:slide("Each brush wing",800)},
 reach:{lift:slide("Boom lift",11080),extend:slide("Telescope",792),slew:pin("Spreader skew",2.65),wide:slide("Each spreader wing",3050),lock:pin("Twistlocks",90)},
 telehandler:{lift:slide("Boom lift",1550),extend:slide("Telescope",565),tilt:pin("Fork pitch",14),level:pin("Frame level",2.25),wide:slide("Each fork wing",550)},
 mixer:{drum:pin("Mixing drum",360),swing:pin("Discharge swing",39),fold:pin("Chute fold",76)}
};
// Tuck the wheel art inside the old straight-ahead hull. Clipping the
// displayed cut does not affect the referee's steering angle or turn circle.
export const cuts:Record<Kind,number>={flatbed:13,tender:7,broom:9,reach:13,telehandler:11,mixer:8};
export const radii:Record<Kind,number>={flatbed:441,tender:608,broom:495,reach:652,telehandler:454,mixer:531};
export const drives=(t:Kind)=>({roll:pin("Wheel rotation",360),steer:pin("Steering arc",cuts[t]*2)});
export const strokes=(t:Kind):Record<string,Stroke>=>({...joints[t],...drives(t)});
export const rad=Math.PI/180;
export type Action={key:string;axis:V;centre:V;mode:"turn"|"move"|"scale";gain:number;bias:number};
const origin:V=[0,0,0],X:V=[1,0,0],Y:V=[0,1,0],Z:V=[0,0,1];
export function actions(t:Kind,id:string,p:V):Action[]{
 const a:Action[]=[];
 function add(key:string,axis:V,mode:Action["mode"],centre:V,gain:number,bias=0){
   if(!strokes(t)[key])throw Error("Unknown stroke "+key);
   a.push({key,axis,mode,centre,gain,bias});
 }
 const turn=(key:string,axis:V,c=p,mult=1)=>add(key,axis,"turn",c,joints[t][key].end*rad*mult);
 const move=(key:string,axis:V,mult=1,bias=0)=>add(key,axis,"move",origin,joints[t][key].end/1000*mult,bias);
 const scale=(key:string,axis:V,gain:number,centre=p,bias=1)=>add(key,axis,"scale",centre,gain,bias);
 if(id==="shell")return a;
 if(/^(case|steer|axle)/.test(id)){
   if(!id.startsWith("case"))add("roll",Z,"turn",p,-2*Math.PI);
   if(!id.startsWith("axle"))add("steer",Y,"turn",p,2*cuts[t]*rad,-cuts[t]*rad);
   return a;
 }
 if(t==="flatbed"){
   if(id==="jacks")scale("load",Y,.316/.08);
   else move(id==="stakes"?"stake":"load",Y);
 }
 if(t==="tender"){
   if(id.startsWith("door"))move(id,X);
   else {
     const top=id.startsWith("roof"),k=top?"roof":"bumper";
     if(id.endsWith("Aim"))turn(k+"Aim",Z);
     turn(k+"Yaw",Y,top?[5.912,3.309,0]:[7.424,.878,0]);
   }
 }
 if(t==="broom"){
   if(id.startsWith("fan"))turn("fan",X,p,id==="fanL"?1:-1);
   else{
     if(id==="brush")turn("spin",Z);
     scale("wide",Z,.8/2.1);
     turn("yaw",Y);move("lift",Y);
   }
 }
 if(t==="telehandler"){
   if(id==="level")turn("level",X);
   else if(id==="rams")scale("lift",Y,1.55/.488);
   else{
     if(id==="forks"){scale("wide",Z,.55/.92);turn("tilt",Z,p,-1)}
     if(id==="inner")move("extend",X,1,-.565);
     if(id==="piston")scale("extend",X,-.565/.468,p,1+.565/.468);
     move("lift",Y);
   }
 }
 if(t==="reach"){
   if(id.startsWith("tower")){
     const stage=Number(id.at(-1));
     move("lift",Y,stage/4);
     scale("lift",Y,11.08/(4*3.054),[p[0],p[1],p[2]]);
     // Scale about the heel, then translate each nested sleeve.
     a.reverse();
   }else{
     if(id.startsWith("lock")){
       turn("lock",Y);
       move("wide",Z,id[4]==="L"?-1:1);
     }
     if(id.startsWith("wing"))scale("wide",Z,1);
     if(id!=="shoulder"&&id!=="extend")turn("slew",Y,[9.628,4.37,0]);
     if(id!=="shoulder")move("extend",X,1,-.792);
     move("lift",Y);
   }
 }
 if(t==="mixer"){
   if(id==="drum")turn("drum",[1,-.107,0]);
   else{
     if(id==="fold")turn("fold",Z,p,-1);
     turn("swing",Y,[-2.675,1.958,0]);
   }
 }
 if(!a.length)throw Error("Unbound mesh "+t+"/"+id);
 return a;
}
// Scalar controls are independent visual degrees of freedom. Composite parts
// apply the ordered screws above, in the same local frame as the glTF pivot.
const temp=new Matrix4(),axis=new Vector3(),back=new Matrix4();
export function pose(out:Matrix4,p:V,ops:Action[],q:Controls){
 out.makeTranslation(...p);
 for(const op of ops){
   const value=op.bias+op.gain*(q[op.key]??(op.key==="steer"?.5:0));
   const [x,y,z]=op.axis,[a,b,c]=op.centre;
   if(op.mode==="move")out.premultiply(temp.makeTranslation(x*value,y*value,z*value));
   else{
     out.premultiply(back.makeTranslation(-a,-b,-c));
     if(op.mode==="turn")out.premultiply(temp.makeRotationAxis(axis.set(x,y,z).normalize(),value));
     else out.premultiply(temp.makeScale(x?value:1,y?value:1,z?value:1));
     out.premultiply(back.makeTranslation(a,b,c));
   }
 }
 return out;
}
export function witness(t:Kind,key:string){
 const {kind,end,label}=strokes(t)[key];
 const joint:PlanarChain["joints"][number]=kind==="R"?{kind,id:key,a:"bed",b:"link",at:{a:[0,0],b:[0,0]}}:
   {kind,id:key,a:"bed",b:"link",line:{at:[0,0],dir:[1,0]},point:[0,0]};
 const chain:PlanarChain={driver:key,ground:"bed",links:[{id:"bed"},{id:"link"}],joints:[joint]};
 const stroke={from:0,to:end,start:{link:{x:0,y:0,deg:0}}};
 const run=certifyChain(chain,stroke);
 const proof=checkChainWitness(chain,{from:0,to:end},run.segments);
 if(run.state!=="certified"||!proof.ok||proof.to!==end)throw Error("Uncertified stroke "+t+"/"+key);
 return {t,key,label,chain,stroke,proof,segments:run.segments};
}
const checked=new Set<Kind>();
export function requireRig(t:Kind){
 if(!checked.has(t)){for(const k of Object.keys(strokes(t)))witness(t,k);checked.add(t)}
}
// These deterministic cues drive the workshop and the recorded reel only.
// Live driving binds the published controls in render/yard-rig.ts.
export function demonstration(t:Kind,f:number):Controls{
 const ramp=(u:number)=>{const v=Math.min(1,Math.max(0,u));return v*v*(3-2*v)};
 const cue=(a:number,b:number,c=.77,d=.99)=>ramp((f-a)/(b-a))*(1-ramp((f-c)/(d-c)));
 const q:Controls={};
 Object.keys(joints[t]).forEach((k,i)=>q[k]=cue(.04+.043*i,.32+.065*i));
 if(t==="broom"){q.spin=f*4%1;q.fan=f*9%1;q.lift=1-cue(.07,.44);q.wide=cue(.15,.49)}
 if(t==="reach"){q.lift=cue(.07,.59);q.wide=cue(.25,.58);q.lock=cue(.51,.66,.71,.79)}
 if(t==="tender"){q.roofYaw=cue(.03,.69,.73,.99);q.bumperYaw=cue(.22,.62)}
 if(t==="telehandler")q.lift=cue(.08,.6);
 if(t==="mixer"){q.drum=f*1.63%1;q.fold=1-cue(.05,.38,.72,.96);q.swing=cue(.15,.57)}
 return q;
}
