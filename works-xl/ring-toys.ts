// Scaled game adaptations of the synthetic Moves fixtures, in metres.
// The raised plinth is the fixed obstacle. All moving parts stay over it.
// One clock per station lets the referee hold the whole assembly together.
import {sin,cos,atan2} from "../spine/deterministic-math";
import type {Box,Machine,Rect} from "./machine";
import xl from "./works-xl.json";

const steel=0x354e60,shadow=0x192e3a,paint=0x158c91,red=0xde5532,amber=0xffad29,ivory=0xe5e6d4,aluminium=0x9cbbc1;
const rad=Math.PI/180;
const stroke=(tick:number,period:number)=>(1-cos(2*Math.PI*((tick%period)/period)))*.5;

function station(id:string,build:(b:Box)=>void,move:(b:Box,t:number)=>void):Machine{
 const site=xl.toySites.find(s=>s.id===id)!;
 const [x,y]=site.anchorM,[x0,y0,x1,y1]=site.workspaceRectXYM,area:Rect=[x0,y0,x1,y1];
 const local=(b:Box):Box=>(u,v,...rest)=>b(x+u,y+v,...rest);
 return {id,area,solids:[area],build(b){
  b(x,y,.09,x1-x0,y1-y0,.18,steel);
  for(const edge of [y0+.1,y1-.1])b(x,edge,.19,x1-x0,.16,.03,amber);
  build(local(b));
 },move:(b,t)=>move(local(b),t)};
}

export const stations:Machine[]=[
 // M135 vertical-storing leveler. Extend the 400 mm lip only at bed height.
 station("T10",b=>{
  b(-3,0,.7,5,8,1.04,aluminium);
  b(-4,0,3.3,3,8,4.2,paint);
  b(-2.46,0,3.3,.1,4,4.2,shadow);
  b(-3,0,5.6,5.4,8,.4,ivory);
  b(3.42,0,.69,3.06,3.2,1.06,steel);
  for(const s of [-1,1]){
   b(-.55,s*1.84,1.6,.5,.32,2.84,amber);
   b(-2.3,s*2.2,4.9,.24,.24,.5,amber);
  }
 },(b,t)=>{
  const u=stroke(t,480),angle=Math.max(0,1-u*1.35)*90*rad,lip=.4*Math.max(0,(u-.75)*4);
  b(-.5+cos(angle),0,1.15+sin(angle),2,3,.14,amber,0,angle);
  b(-.5+2*cos(angle)+lip*.5,0,1.15+2*sin(angle),.03+lip,3,.13,ivory);
 }),
 // M196 rising stem on the pressure bench.
 station("T11",b=>{
  b(0,0,1.45,9,.85,.85,paint);
  for(const s of [-1,1]){
   b(s*3.8,0,2.15,2.3,2.3,4,aluminium,0,0,"cylinder");
   b(s*3.8,0,3.7,2.36,2.36,.4,paint,0,0,"cylinder");
  }
  b(0,0,1.6,2,2,2.2,red,0,0,"cylinder");
 },(b,t)=>{
  const u=stroke(t,320),a=4*Math.PI*u;
  b(0,0,3+u,.28,.28,2.4,ivory,0,0,"cylinder");
  for(let i=0;i<3;i++)b(0,0,3.48,3.4,.18,.19,amber,a+i*Math.PI/3);
  b(1.6*cos(a),1.6*sin(a),3.7,.3,.3,.46,red);
 }),
 // M351 eccentric cams. Each follower rides the top of its own disk.
 station("T12",b=>{
  b(0,0,1,7,.22,.22,aluminium);
  for(const s of [-1,1])b(s*3.5,0,.83,.35,1,1.3,steel);
  b(0,0,2.18,7,.6,.3,paint);
 },(b,t)=>{
  for(let i=0;i<5;i++){
   const a=2*Math.PI*(t%240)/240+i*1.25,x=(i-2)*1.35,z=1+.27*sin(a);
   b(x,.27*cos(a),z,1.04,1.04,.5,red,0,Math.PI/2,"cylinder");
   b(x,0,z+1.72,.48,.66,2.4,ivory);
   b(x,0,z+2.9,.69,.8,.22,amber);
  }
 }),
 // Angled dispatch bay. A vertical M062 shutter clears before the pallet travels.
 station("T14",b=>{
  b(-4,0,2.6,4,9,4.9,paint);
  b(-4,0,5.2,5.4,9.6,.4,ivory);
  b(-1.93,-1,2.1,.18,4,3.84,shadow);
  for(const s of [-1,1])b(1.42-.5*s,.2+1.36*s,.24,8.2,.15,.1,amber,20*rad);
 },(b,t)=>{
  const u=stroke(t,480),offset=Math.max(0,(u-.4)/.6)*4.5;
  const x=-.38+cos(20*rad)*offset,y=-.45+sin(20*rad)*offset;
  const h=3.65-2.2*Math.min(1,u/.4);
  b(-1.81,-1,3.98-h/2,.15,4,h,aluminium);
  b(x,y,.46,2.4,2,.32,amber,20*rad);
  b(x,y,1.18,2.25,1.78,1.12,red,20*rad);
 }),
 // Service Yard №76–79. Four scaled demonstrators on separate marked pads.
 station("T15",b=>{
  for(const x of [-3.2,3.2])for(const y of [-2.45,2.45]){
   b(x,y,.21,6,4.4,.06,aluminium);
   b(x,y,.25,5.6,4,.04,shadow);
  }
 },(b,t)=>{
  function cart(x:number,y:number,a:number,c:number,len=2){
   b(x,y,.62,len,1.18,.5,c,a);
   b(x,y,1.12,len*.51,1, .55,ivory,a);
   for(const s of [-1,1])b(x-s*.61*sin(a),y+s*.61*cos(a),.46,len*.85,.2,.38,shadow,a);
  }
  const a=2*Math.PI*(t%480)/480,s=sin(a),c=cos(a);
  cart(-3.2+1.4*s,2.45+.7*s,0,amber);
  cart(3.2,2.45,a,red);
  cart(-3.2+c,-2.45+s,0,paint);
  // The axle pivots share one drawbar pin at the middle of the fourth pad.
  for(const side of [-1,1]){
   const yaw=a+side*.22;
   cart(3.2+side*.68*cos(yaw),-2.45+side*.68*sin(yaw),yaw,side>0?amber:paint,1.36);
  }
 }),
 // Linkspan №179 at half scale. A rigid chord follows the changing tide.
 // The M136 lip turns independently by 72° and rests on the ferry at seat.
 station("T16",b=>{
  b(0,0,.21,14.8,6,.05,0x216579);
  b(-6.2,0,1.45,1.6,5,2.55,steel);
  for(const s of [-1,1]){
   b(-5.6,s*1.64,3.2,.38,.38,6,amber);
   b(5.6,s*1.64,3.2,.38,.38,6,aluminium);
  }
 },(b,t)=>{
  const rise=2.5*stroke(t,900)-1.3,run=Math.sqrt(100-rise*rise),a=atan2(rise,run);
  const lip=72*rad*Math.max(0,1-1.6*stroke(t+135,450));
  b(-5.4+run/2,0,2.7+rise/2,10,2.1,.17,ivory,0,a);
  for(const s of [-1,1])b(-5.4+run/2,s,2.83+rise/2,10,.18,.21,amber,0,a);
  b(-5.4+run+.375*cos(lip),0,2.75+rise+.375*sin(lip),.75,2.1,.06,red,0,lip);
  b(6.1,0,2.37+rise,2,4,.65,paint);
 }),
 // Pocket version of Lift Yard №187, 1:3 boom on a 4/3 m pivot.
 station("T17",b=>{
  b(0,-.8,.8,.9,1,1.25,paint);
  b(0,-.8,1.38,.7,.7,.34,steel);
 },(b,t)=>{
  const a=70*rad*stroke(t,420);
  b(0,-.8+cos(a),1.38+sin(a),2,.14,.14,amber,Math.PI/2,a);
  b(0,-.8+2*cos(a),1.38+2*sin(a),.86,.66,.6,red);
 }),
 // Hatchway №186. Opposed 750 mm leaves, single opening command.
 station("T18",b=>{
  b(0,0,2.34,10,6,4.32,paint);
  b(0,0,4.58,10.35,6.35,.16,ivory);
  for(const x of [-3,0,3])b(x,0,4.82,1.6,1.6,.32,shadow);
  for(const s of [-1,1])b(0,s*3,2.8,8,.12,1.15,steel);
 },(b,t)=>{
  for(let i=-1;i<=1;i++){
   const a=110*rad*stroke(t+60*(i+1),480);
   for(const s of [-1,1])b(i*3+s*(.75-.375*cos(a)),0,5+.375*sin(a),.75,1.5,.032,amber,0,-s*a);
  }
 }),
 // Plant Room №184. Linked 90° louvers and two roof fans.
 station("T21",b=>{
  b(0,0,3,18,8,5.64,aluminium);
  b(0,0,5.97,19,9,.32,ivory);
  b(-9.03,0,3,.08,6,4.4,shadow);
  for(const x of [-5,5])b(x,0,6.48,5.2,5.2,.7,steel,0,0,"cylinder");
 },(b,t)=>{
  const opening=stroke(t,540),turn=2*Math.PI*(t%180)/180;
  for(let j=-2;j<=2;j++)b(-9.6,0,3+j*.8,.81,5.9,.1,paint,0,Math.PI/2*(1-opening));
  for(const x of [-5,5])for(let j=0;j<3;j++)b(x,0,6.98,4.8,.53,.2,amber,j*Math.PI/3+turn);
 }),
 // Bend Shop №193. Enlarged rotary draw head on the 60° second bend.
 station("T23",b=>{
  b(0,0,.82,15,6,1.28,paint);
  b(2,0,1.87,1.5,1.5,.86,steel,0,0,"cylinder");
  b(-2.5,-.84,2.05,9,.21,.21,ivory);
  for(const x of [-6,-3,0])b(x,-.84,1.68,.4,1.1,.44,amber);
 },(b,t)=>{
  const a=60*rad*stroke(t,400),s=sin(a),c=cos(a);
  b(2+1.45*c+.84*s,1.45*s-.84*c,2.05,2.9,.21,.21,ivory,a);
  b(2+1.3*c,1.3*s,1.72,2.7,.54,.4,red,a);
  b(2+2.45*c+1.21*s,2.45*s-1.21*c,1.83,.64,.52,.74,amber,a);
  // Three chords keep the tooling tangent to both straight sections.
  for(let j=0;j<3;j++){
   const theta=(j+.5)*a/3;
   b(2+.84*sin(theta),-.84*cos(theta),2.05,.01+1.68*sin(a/6),.21,.21,ivory,theta);
  }
 })
];
