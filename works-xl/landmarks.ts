// SPDX-License-Identifier: Apache-2.0
// XL adaptations of MutinyBIM M100, Night Works II №182 and Grain Leg №178.
// The articulated parts stay above the roads. Their foundations, building walls
// and cargo are the obstacles at grade. The host pauses each swept area as a unit.
import {atan2,cos,sin} from "../spine/deterministic-math";
import type {Box,Machine,Rect} from "./machine";

const pi=Math.PI,deg=pi/180;
const dark=0x213845,steel=0x536d76,alloy=0xa7bdc2,cream=0xf2e9ce,glass=0x2d6579;
const amber=0xffb727,rust=0xc05231,red=0xff5434,mint=0x36bda9,lamp=0xffed83;
const sides=[-1,1];
function frame(box:Box,x:number,y:number,z:number,yaw=0,scale=1):Box {
 const c=cos(yaw)*scale,s=sin(yaw)*scale;
 return (u,v,h,w,d,t,color,a=0,p=0,shape)=>
  box(x+c*u-s*v,y+s*u+c*v,z+h*scale,w*scale,d*scale,t*scale,color,yaw+a,p,shape);
}
function beam(b:Box,x1:number,x2:number,y:number,z1:number,z2:number,size:number,color:number){
 const dx=x2-x1,dz=z2-z1;
 b((x1+x2)/2,y,(z1+z2)/2,Math.sqrt(dx*dx+dz*dz),size,size,color,0,atan2(dz,dx));
}
function truss(b:Box,x:number,y:number,width:number,height:number,levels:number,color:number){
 const r=width/2,step=height/levels;
 for(const i of sides)for(const j of sides)b(x+i*r,y+j*r,height/2,.56,.56,height,color);
 for(let f=0;f<4;f++){
  const face=frame(b,x,y,0,f*pi/2);
  for(let k=0;k<levels;k++){
   const offset=k%2?r:-r;
   beam(face,offset,-offset,r,k*step,(k+1)*step,.34,color);
   face(0,r,k*step,width,.38,.36,steel);
  }
 }
}

// The Works mast and D15 travel arc, with the M100 joint chain from
// tier-pave-templates.ts. Scale the 0.25 m roller for the 22 m working radius.
// Hoist first, traverse, then pay out. Neither end lands on the public spur.
const crane:Machine={
 id:"T07",area:[-250,105,-165,185],solids:[[-229,155,-219,165]],
 build(b){
  b(-224,160,.5,10,10,1,steel);
  truss(b,-224,160,6.8,57,8,amber);
  b(-224,160,57.5,10,9,1.2,dark);
  b(-224,160,58.6,7,7,1.2,rust,0,0,"cylinder");
 },
 move(b,tick){
  const cycle=tick%1800,t=Math.min(cycle,1800-cycle);
  const ease=(at:number,span:number)=>.5-.5*cos(pi*Math.min(1,Math.max(0,(t-at)/span)));
  const slew=ease(180,540),motor=-130*deg*slew;
  const wheel=(1800-1080*slew)*deg,reach=wheel*.25*(22/(450*deg));
  const payout=2*(55-17*(ease(0,200)-ease(700,200)));
  const jib=frame(b,-224,160,0,motor*20/40);
  jib(16,0,60,80,2.5,.85,amber);
  jib(16,0,63,80,.65,.65,amber);
  for(let i=0;i<16;i++)beam(jib,-24+5*i,-19+5*i,0,i%2?63:60,i%2?60:63,.42,amber);
  for(const x of [-23,26,54])beam(jib,0,x,0,72,63,.24,dark);
  for(const i of sides)beam(jib,i*3,0,0,60,72,.7,amber);
  jib(0,0,72,1,1,1,red);
  jib(-20,0,59,7,4,4,steel);
  for(const x of [-22,-20,-18])jib(x,0,59,.48,4.1,4.2,cream);
  jib(6,-1.5,57,4,3.5,4,amber);
  jib(6,-1.5,57.5,4.1,3.6,2.2,glass);
  jib(reach,0,59,2.6,3.2,1.1,dark);
  const drop=payout/2;
  for(const s of sides)jib(reach,s*.42,59-drop/2,.13,.13,drop,dark);
  jib(reach,0,59-drop,.8,1.3,1,amber);
  jib(reach,0,58.1-drop,2.6,1.9,1.2,rust);
  for(const s of sides)jib(reach+s*.85,0,58.1-drop,.25,2,1.25,cream);
 }
};

// №182 high-luff pose. A uniform 0.57 scale fits the 8 m deep plot. The
// north parapet carries C-17, and the plumb cradle inherits the slew yaw.
const roof=23,station=[-194,193.8] as const,modelScale=.57;
const gondola:Machine={
 id:"T19",area:[-206,192,-180,200],solids:[[-205.06,192,-188.64,199.3]],
 build(b){
  b(-196.85,195.65,roof/2,16.3,7.1,roof,steel);
  for(let i=0;i<5;i++){
   b(-196.85,195.65,3+4*i,16.35,7.15,2.8,glass);
   b(-196.85,195.65,4.5+4*i,16.42,7.25,.2,alloy);
  }
  for(let i=0;i<6;i++)b(-204.4+3*i,195.65,roof/2,.32,7.3,roof,alloy);
  const top=frame(b,station[0],station[1],roof,0,modelScale);
  top(-5,9,.6,28,.6,1.2,cream);
  top(9,2.8,.6,.6,11.8,1.2,cream);
  top(7.7,9.6,2.6,.3,.6,5.2,red);
  top(0,0,1.5,2,2,3,amber,0,0,"cylinder");
 },
 move(b,tick){
  const a=pi/4*(1-cos(2*pi*(tick%840)/840)),luff=38*deg;
  const turn=frame(b,station[0],station[1],roof+3*modelScale,a,modelScale);
  const x=12*cos(luff),z=12*sin(luff);
  turn(x/2,0,z/2,12,.37,.37,amber,0,luff);
  turn(-1.1,0,0,2.2,1.6,1.6,dark);
  turn(x,0,z,.3,5.7,.25,steel);
  for(const i of sides)turn(x,i*2.7,z-.6,.11,.11,1.2,dark);
  turn(x,0,z-1.2,.9,6,1.2,amber);
  for(const y of [-2,0,2])turn(x,y,z-1.2,.94,1.75,.9,lamp);
 }
};

// №178 design fixture. Preserve the unequal-drum open belt path and the
// 157-bucket pitch. Draw only the marked inspection cups on this cutaway.
const head=.5,boot=.4,length=30,straight=Math.sqrt(length*length-(head-boot)*(head-boot));
const tangent=atan2(head-boot,straight),half=head*(pi/2+tangent),bottom=boot*(pi-2*tangent);
const loop=2*(straight+half)+bottom;
function cup(b:Box,s:number){
 let x:number,z:number,angle:number;
 if(s<half || s>=loop-half){
  angle=pi/2-(s<half?s:s-loop)/head;
  x=head*cos(angle);z=head*sin(angle);
 }else if(s<half+straight){
  angle=-tangent;x=head*cos(angle)-(s-half)*sin(tangent);z=head*sin(angle)-(s-half)*cos(tangent);
 }else if(s<half+straight+bottom){
  angle=-tangent-(s-half-straight)/boot;
  x=boot*cos(angle);z=-length+boot*sin(angle);
 }else{
  const u=s-half-straight-bottom;
  angle=pi+tangent;x=boot*cos(angle)-u*sin(tangent);z=-length+boot*sin(angle)+u*cos(tangent);
 }
 b(x+.1075*cos(angle),0,z+.1075*sin(angle),.215,.3,.35,amber,0,angle);
}
const grain:Machine={
 id:"T22",area:[242,-178,264,-159],solids:[[249,-172.5,257,-164.5],[244,-164,248,-160],[242,-178,249.95,-166]],
 build(b){
  const mast=frame(b,253,-168.5,0);
  mast(0,0,5,8,8,10,steel);
  truss(mast,0,0,6,42,7,mint);
  mast(0,0,26,2.8,3.4,32,cream);
  mast(0,0,42,8,8,1,dark);
  mast(0,0,44.5,6,5,4,amber);
  mast(0,0,45,6.1,5.1,1.8,glass);
  mast(0,0,46.6,7,6,.4,cream);
  mast(0,0,48,.6,.6,2.5,red);
  for(const z of [12,24,36])mast(0,0,z,7,7,.32,steel);
  const belt=frame(mast,0,-2.2,41);
  for(const side of sides)beam(belt,.4*side,.5*side,0,-30,0,.12,dark);
  for(const [z,d] of [[0,1],[-30,.8]])belt(0,0,z,d,d,.35,alloy,pi/2,pi/2,"cylinder");
  // Twin slide loader on a separate stand, fed by the enclosed downspout.
  const feed=frame(b,253,-168.5,0,atan2(6.5,-7));
  beam(feed,0,Math.sqrt(7*7+6.5*6.5),0,41,20,1.2,steel);
  b(246,-162,10,4,4,20,alloy);
  b(246,-162,20,4,4,1,dark,0,0,"cylinder");
  b(245.975,-172,3,7.95,12,6,steel);
  b(245.975,-172,6,7.95,12,.3,amber);
  b(245.975,-172,6.2,7.5,11.5,.18,dark);
 },
 move(b,tick){
  const belt=frame(b,253,-170.7,41);
  const travel=(tick/60*1.8)%loop;
  for(let i=0;i<157;i+=8)cup(belt,(travel+i*loop/157)%loop);
  const cycle=.5-.5*cos((tick%636)*2*pi/636),stage=4+3*cycle;
  const arm=frame(b,246,-162,20.6,(28*cycle-104)*deg);
  for(const at of [0,stage]){
   arm(at+2,0,0,4,1.5,1.1,amber);
   arm(at+stage-2,0,0,4,1,.7,dark);
  }
  arm(stage*2,0,-3.6,.8,.8,7.2,rust,0,0,"cylinder");
  arm(stage*2,0,-10.7,.27,.27,7,amber);
 }
};

// Works/world.ts erection shed after W3 translation. Keep the six metre
// opening on the south wall and both side aisles at the pocket lift clear.
const shed:Machine={
 id:"crane-shed",area:[-296,165,-272,184],solids:[
  [-295.21,165.79,-294.79,183.21],[-273.21,165.79,-272.79,183.21],[-295,182.9,-273,183.1],
  [-295,165.83,-287,166.17],[-281,165.83,-273,166.17],
 ],
 build(b){
  const bay=frame(b,-284,174.5,0);
  bay(0,8.5,4,22,.2,8,steel);
  bay(0,-8.5,7.1,6,.2,1.8,amber);
  bay(0,0,10,1.2,18,.4,steel);
  for(const i of sides){
   bay(i*11,0,4,.2,17,8,steel);
   bay(i*7,-8.5,4,8,.2,8,steel);
   bay(i*7,-8.5,5.2,7,.25,1.8,glass);
   bay(i*11,0,5.2,.25,16,1.8,glass);
   bay(i*5.6,0,9.05,11.85,18,.45,cream,0,-i*.17);
   for(const y of [-8.4,-4.2,0,4.2,8.4]){
    bay(i*11,y,4,.42,.42,8,alloy);
    bay(i*5.6,y,9.3,11.85,.16,.12,alloy,0,-i*.17);
   }
   bay(i*3.15,-8.5,3.1,.3,.34,6.2,amber);
   bay(i*3.15,-8.74,6.8,.8,.27,.34,lamp);
  }
 }
};

const vessels=[[230,-146,27],[242,-151,23],[255,-138,19]];
const silos:Machine={
 id:"batch-silos",area:[225,-156,260,-133],solids:vessels.map(([x,y]):Rect=>[x-4.25,y-4.25,x+4.25,y+4.25]),
 build(b){
  for(const [x,y,h] of vessels){
   const drum=(z:number,d:number,t:number,c:number)=>b(x,y,z,d,d,t,c,0,0,"cylinder");
   drum(h/2,8.2,h,alloy);
   for(const z of [1,5,h-5,h-1])drum(z,8.5,.38,dark);
   drum(h-3,8.4,2.2,rust);
   for(let i=0;i<5;i++)drum(h+.25+i*.5,8.5-i*1.55,.52,cream);
   drum(h+2.65,1,.5,steel);
   for(const s of sides)b(x+s*.44,y-4.2,h/2,.14,.14,h,amber);
  }
  for(let i=1;i<vessels.length;i++){
   const [x,y,h]=vessels[i-1],[dx,dy,z]=vessels[i];
   const gallery=frame(b,x,y,0,atan2(dy-y,dx-x));
   beam(gallery,0,Math.sqrt((dx-x)*(dx-x)+(dy-y)*(dy-y)),0,h+3,z+3,1.2,steel);
  }
 }
};

// Keep a cross aisle at x=−224 for the southern port. Each stack, including
// the door hardware, has a single conservative plan envelope.
const rows=[[-252,21,3],[-238,21,2],[-211,22,4],[-197,22,2],[-211,26,3],[-251,-27,2],[-237,-27,3]];
const cargo=[rust,mint,0x346388,amber,0xba3941];
function container(b:Box,x:number,y:number,z:number,paint:number){
 b(x,y,z+1.3,12,2.46,2.6,paint);
 b(x,y,z+2.53,12.1,2.5,.14,dark);
 for(const side of sides){
  b(x+side*5.91,y,z+1.3,.2,2.53,2.6,steel);
  b(x+6.03,y+side*.65,z+1.3,.1,.1,2.2,cream);
  b(x+4.6,y+side*1.24,z+1.9,1.5,.04,.58,cream);
 }
}
const stacks:Machine={
 id:"dock-stacks",area:[-259,-29,-190,28],
 solids:rows.map(([x,y]):Rect=>[x-6.1,y-1.3,x+6.1,y+1.3]),
 build(b){
  rows.forEach(([x,y,n],i)=>{
   for(let k=0;k<n;k++)container(b,x,y,k*2.6,cargo[(2*i+k)%cargo.length]);
  });
 }
};

// A parked rake on its own siding, 12 m south of the moving D13 consist.
const freight:Machine={
 id:"freight-siding",area:[-288,-178,-211,-174],
 solids:[[-286,-177.5,-222,-174.5]],
 build(b){
  const rail=frame(b,0,-176,0);
  for(const y of [-.7175,.7175])rail(-250,y,.12,76,.12,.18,steel);
  for(let x=-287;x<-212;x+=2)rail(x,0,.03,.4,2.6,.08,dark);
  for(let j=0;j<4;j++){
   const x=-278+16*j;
   const car=frame(rail,x,0,0);
   car(0,0,1,15,2.9,.4,steel);
   car(0,0,.74,16,.35,.28,dark);
   for(const end of sides){
    car(end*5,0,.68,3.3,2.3,.48,dark);
    for(const d of sides)car(end*5+d,0,.6,.92,.92,2.6,dark,pi/2,pi/2,"cylinder");
   }
   if(j%2)container(car,0,0,1.2,cargo[j]);
   else{
    car(0,0,2.6,2.8,2.8,13,cream,0,pi/2,"cylinder");
    for(const i of sides)car(i*4,0,2.6,2.92,2.92,.42,rust,0,pi/2,"cylinder");
    car(0,0,4,2,1,.5,steel);
   }
  }
 }
};

export const landmarks:Machine[]=[crane,gondola,grain,shed,silos,stacks,freight];
