// Scaled gate, hinged lip, alarm vane and rack-and-sector demonstrations.
// Integer phases alone admit traffic. No trigonometry affects a ruling.
import {sin,cos} from "../spine/deterministic-math";
import {railFrame} from "./core";
import type {Box,Machine,Phase,Rect} from "./machine";
const steel=0x476471,dark=0x213b48,teal=0x0d797c,white=0xfff1d3,yellow=0xffae15,red=0xeb4932;
const half=Math.PI/2,signs=[-1,1];
const signal=(p:Phase,t:number)=>p==="closed"?red:p==="open"?0x56edaf:t%30<15?yellow:0xffe981;
function cycle(period:number,offset:number,open:number,duration:number){
 const local=(tick:number)=>(tick+offset)%period;
 function phase(tick:number):Phase{
  const t=local(tick);return t<open?"open":t<open+180?"warning":"closed";
 }
 function stroke(tick:number){
  const t=local(tick),f=Math.max(0,Math.min(1,(t-open-180)/duration,(period-t)/duration));
  return .5-.5*cos(f*Math.PI);
 }
 return {phase,stroke};
}

// An M109 opposing pair at the freight approach. Each leaf swings in plan
// about its own post. The road is reserved through the whole swept quadrant.
function gates(b:Box,x:number,y:number,reach:number,amount:number){
 for(const s of signs){
  const a=(s===1?Math.PI:0)-(1-amount)*half*s;
  const hinge=x+s*reach,c=cos(a),q=sin(a);
  for(const z of [.63,1.46]){
   b(hinge+c*reach/2,y+q*reach/2,z,reach-.1,.17,.22,white,a);
   for(let i=.6;i<reach;i+=1.25)b(hinge+c*i,y+q*i,z,.56,.19,.24,red,a);
  }
  for(const k of [.05,.46,.95])b(hinge+c*k*reach,y+q*k*reach,1.05,.19,.19,.92,dark,a);
 }
}
export function freight(rail:Machine):Machine{
 return {...rail,move(b,t){
  rail.move!(b,t);
  gates(b,-204,-161.6,4.42,1-railFrame(t).angle/half);
 }};
}
const west=cycle(1020,330,510,78),tide=cycle(900,165,420,60);
const vane=cycle(1080,510,600,72),roll=cycle(1320,800,780,108);

// Share only actuator commands and signals with Free Drive. The race
// referee keeps its own geometry and the original integer phase rules.
export const trapDrive:Record<string,{stroke:(t:number)=>number;light:(t:number)=>number}>=
 Object.fromEntries(Object.entries({T13:tide,T20:roll,T24:vane}).map(([id,c])=>
  [id,{stroke:c.stroke,light:(t:number)=>signal(c.phase(t),t)}]));

type Motion=ReturnType<typeof cycle>;
function crossing(id:string,area:Rect,barrier:Rect,motion:Motion,posts:number[][],
 build:(b:Box)=>void,move:(b:Box,stroke:number,color:number)=>void,solids:Rect[]=[]):Machine{
 return {id,area,barrier,phase:motion.phase,
  solids:[...solids,...posts.map(([x,y]):Rect=>[x-.36,y-.36,x+.36,y+.36])],
  build(b){
   for(const [x,y] of posts){
    b(x,y,1.68,.43,.43,3.36,dark);
    b(x,y,2.85,.75,.75,1.45,dark);
    for(let j=0;j<3;j++)b(x,y,.25+j*.51,.45,.45,.27,yellow);
   }
   build(b);
  },
  move(b,t){
   const color=signal(motion.phase(t),t);
   for(const [x,y] of posts)b(x,y,3.12,.8,.8,.61,color);
   move(b,motion.stroke(t),color);
  }};
}
const garden=crossing("West gates",[-352,143,-338,157],[-351,144,-339,156],west,
 [[-350.9,150],[-339.1,150]],b=>{
  for(const y of [140,160])b(-345,y,.118,10,.6,.018,white);
 },(b,u)=>gates(b,-345,150,5.85,u));

// T13 interleaves M133 hinged dock lips. The bank at the authored site
// operates a second, flush bank across the adjacent East Dock approach.
function fingers(b:Box,x:number,y:number,u:number){
 for(let i=-3;i<=3;i++){
  const sign=i%2?1:-1,a=sign*u*1.08;
  b(x+i,y+1.35*sign*(cos(a)-1),.15+1.35*sign*sin(a),2.7,.92,.14,i%2?teal:yellow,half,a);
  b(x+i,y+sign*(2.53*cos(a)-1.35),.23+2.53*sign*sin(a),.28,.93,.06,white,half,a);
 }
}
const hinge=crossing("T13",[-212,-25,-177,-14],[-185.7,-21.1,-178.3,-17.9],tide,
 [[-186.45,-19.5],[-177.55,-19.5]],b=>{
  b(-205.5,-19.5,.03,12,7,.22,dark);
  for(const y of [-16.9,-22.1])b(-205.5,y,.7,12,.43,1.4,teal);
  for(const y of [-25,-14])b(-182,y,.12,7,.55,.02,white);
 },(b,u)=>{
  fingers(b,-205.5,-19.5,u);fingers(b,-182,-19.5,u);
 },[[-211.5,-23,-199.5,-16]]);

// T24. A deflected M235 alarm vane trips a pair of overhead stop paddles.
// The 3 s amber signal precedes the descent even on the wide apron.
const paddle=crossing("T24",[232,189,246,252],[238,239.5,240,250.5],vane,
 [[239,239],[239,251]],b=>{
  b(239,195,1.2,8,4,2.4,teal);b(239,195,3.35,1.2,1.2,2.2,dark);
  b(239,245,8.3,1,13,.8,yellow);
  for(const s of signs){
   b(239,245+6*s,5.8,.5,.5,5.5,dark);
   b(239+6*s,245,.12,.54,10,.02,white);
  }
 },(b,u,col)=>{
  const a=u*.91;
  b(239+1.65*sin(a),195,4.45+1.65*cos(a),3.3,.35,.45,yellow,0,half-a);
  b(239+3.3*sin(a),195,4.45+3.3*cos(a),1.7,.45,1.8,col,0,-a);
  for(const s of signs){
   const y=245+s*2.44;
   b(239,y,7-2.49*u,.23,.27,2+4.98*u,dark);
   b(239,y,7-5.3*u,.38,4.82,1.46,col);
   b(239,y,7-5.3*u,.42,2.7,.24,white);
  }
 },[[235,193,243,197]]);

// M174 rolling bascule. The pitch circle rolls without slip on the rack,
// so the hinge translates backwards by exactly radius × radians.
const rolling=crossing("T20",[-2,-75,18,-32],[.8,-73.6,14,-62.4],roll,
 [[1,-74.2],[1,-61.8],[15,-74.2],[15,-61.8]],b=>{
  b(9,-38,.71,8,8,1.42,teal);b(9,-38,1.48,6,6,.2,dark);
  b(9,-68,.13,10,11,.012,0x34858d);
  for(const y of [-73.32,-62.68]){
   b(2.7,y,.28,5.4,.42,.56,steel);
   for(let i=0;i<13;i++)b(.4+i*.38,y,.64,.2,.47,.26,yellow);
  }
 },(b,u,col)=>{
  const a=u*1.19,r=2.42,x=4-r*a+r*sin(a),z=.2+r*(1-cos(a)),c=cos(a),s=sin(a);
  b(x+5*c,-68,z+5*s,10,10.25,.12,steel,0,a);
  for(const sign of signs){
   const y=-68+sign*5.29;
   b(x+5*c,y,z+5*s,10,.3,.45,yellow,0,a);
   b(4-r*a,y,.73+r,2*r,2*r,.46,teal,half,half,"cylinder");
   for(let i=0;i<5;i++)b(4-r*a,y+sign*.25,.73+r,2*r,.1,.18,white,0,a+i*Math.PI/5);
  }
  for(let i=1;i<=9;i+=2)b(x+i*c-.08*s,-68,z+i*s+.08*c,1.2,.2,.03,white,0,a);
  b(9,-38,2.55,2,2,2,col,0,a,"cylinder");
 },[[5,-42,13,-34],[0,-73.55,5.4,-73.09],[0,-62.91,5.4,-62.45]]);
export const traps:Machine[]=[garden,hinge,paddle,rolling];
