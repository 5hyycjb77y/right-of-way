// The gentler way up to 519 Chester, tried on the real ground: slopes, crossfall, rests, edges, on foot and in the game's chair.
// rc.sh <you> chester-path [full | fault [quick]]   faults: hump, tilt, norest, gate, narrow, kerb. quick leaves out the long chair runs
import assert from "node:assert/strict";
import {hillHeight,inside,lot,chesterRoad} from "../station9/inlet";
import {path,rests,half,along,bench} from "../station9/chester-path";
import {footing} from "../station9/footing";
import {site} from "../station9/site";
import {support} from "../station9/support";
import {chair,CHAIR_SOURCE_MM as C} from "../chair";
import {chairStep,chairVehicle} from "../avatar/wheelchair";
import {drive} from "../spine/referee";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {practice} from "../machines/free";

const fault=process.argv[2]??"",quick=process.argv[3]==="quick";
if(fault==="hump")path[Math.round((rests[6].i+rests[7].i)/2)][2]+=.04;
if(fault==="norest"){const r=rests[4],i=Math.round(r.i);for(let k=-3;k<=3;k++)path[i+k][2]+=.03*k}
const wide=fault==="narrow"?.7:half;
const land=(x:number,n:number)=>{
 if(!inside(x,n,0)||fault==="gate"&&x>465&&x<466)return null;
 const p=along(x,n);let z=hillHeight(x,n);
 if(fault==="tilt"&&p.distance<2){const [a,b]=path[Math.floor(p.at)],[c,d]=path[Math.min(path.length-1,Math.floor(p.at)+1)];z+=.025*((x-a)*(d-b)-(n-b)*(c-a))/Math.hypot(c-a,d-b)}
 if(fault==="kerb"&&p.distance>half)z+=.02;
 return z;
};
const fmt=(x:number,n:number)=>"E "+x.toFixed(2)+" N "+n.toFixed(2);
type Worst={value:number;at:string};
const worst=()=>({value:0,at:""}) as Worst;
const note=(w:Worst,value:number,x:number,n:number,extra="")=>{if(value>w.value){w.value=value;w.at=fmt(x,n)+extra}};
// Stations every 0.1 m, with a direction taken over 1 m so a joint between two points is not a corner.
const S=[0];for(let i=1;i<path.length;i++)S.push(S[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
const length=S.at(-1)!;
function point(s:number):[number,number,number]{
 s=Math.max(0,Math.min(length,s));let i=1;while(i<S.length-1&&S[i]<s)i++;
 const t=(s-S[i-1])/(S[i]-S[i-1]);return [0,1,2].map(k=>path[i-1][k]+t*(path[i][k]-path[i-1][k])) as any;
}
const sOf=(i:number)=>S[Math.floor(i)]+(i%1)*(S[Math.min(S.length-1,Math.floor(i)+1)]-S[Math.floor(i)]);
const facing=(s:number)=>{const a=point(s-.5),b=point(s+.5);return Math.atan2(b[1]-a[1],b[0]-a[0])};
const failures:string[]=[],check=(ok:boolean,text:string)=>{console.log((ok?"pass  ":"FAIL  ")+text);if(!ok)failures.push(text)};
const pct=(x:number)=>(100*x).toFixed(2)+"%";

// 1. Slope of the ground itself, everywhere on the paving.
const gateEnd=S[path.findIndex(p=>p[2]>path[0][2]+1e-6)-1];
const up=worst(),cross=worst(),pad=worst(),arrive=worst();let climbing=0,run=0;
for(let s=.6;s<length-.6;s+=.1){
 const [x,n]=point(s),h=facing(s),c=Math.cos(h),k=Math.sin(h);
 for(let o=-wide;o<=wide+1e-9;o+=wide/8){
  const X=x-o*k,N=n+o*c,e=.02,z=land(X,N);
  if(z===null){note(up,9,X,N," no ground");continue}
  const f=land(X+e*c,N+e*k),b=land(X-e*c,N-e*k),l=land(X-e*k,N+e*c),r=land(X+e*k,N-e*c);
  if(f===null||b===null||l===null||r===null)continue;
  note(up,Math.abs(f-b)/(2*e),X,N," at "+s.toFixed(1)+" m");note(cross,Math.abs(l-r)/(2*e),X,N," at "+s.toFixed(1)+" m");
  if(s>length-9)note(arrive,Math.hypot(f-b,l-r)/(2*e),X,N);
 }
}
for(const r of rests)for(let a=-1.5;a<=1.5;a+=.25)for(let o=-1.5;o<=1.5;o+=.25){
 const s=sOf(r.i)+a,[x,n]=point(s),h=facing(s),X=x-o*Math.sin(h),N=n+o*Math.cos(h),e=.02;
 note(pad,Math.hypot(land(X+e,N)!-land(X-e,N)!,land(X,N+e)!-land(X,N-e)!)/(2*e),X,N);
}
let gap=0,gapAt=0,last=gateEnd;for(const r of [...rests.map(r=>sOf(r.i)),length-9.5]){if(r-4.5-last>gap){gap=r-4.5-last;gapAt=last}last=r+4.5}
check(up.value<=.05,"steepest along the paving "+pct(up.value)+" (limit 5%), "+up.at);
check(cross.value<=.02,"steepest across the paving "+pct(cross.value)+" (limit 2%), "+cross.at);
check(pad.value<=.02,"steepest any way on the middle 3 x 3 m of a rest "+pct(pad.value)+" (limit 2%), "+pad.at);
check(arrive.value<=.02,"last 9 m into the lot "+pct(arrive.value)+" (limit 2%), "+arrive.at);
check(gap<=32.5,"longest climb between rests "+gap.toFixed(1)+" m, from "+gapAt.toFixed(0)+" m along");
check(Math.abs(land(lot[0],lot[1])!-lot[2])<1e-9&&Math.abs(path.at(-1)![2]-lot[2])<1e-9,"ends at the lot's own height, "+path.at(-1)![2]+" m");
let road=Infinity,touched="";
for(const [x,n] of chesterRoad)for(let a=0;a<360;a+=15)for(const r of [0,5,11]){
 const X=x+r*Math.cos(a*Math.PI/180),N=n+r*Math.sin(a*Math.PI/180),z=hillHeight(X,N);
 if(!r)road=Math.min(road,along(X,N).distance);
 if(X<466&&bench(X,N,z)!==z)touched=fmt(X,N);
}
check(!touched,"the hill road and its shoulders are out of the path's reach"+(road<Infinity?", centrelines "+road.toFixed(1)+" m apart at the closest":", centrelines more than 18 m apart")+(touched&&", touched at "+touched));

// 2. The edges, where a small front wheel could catch. The largest rise within one 150 mm wheel, and within 10 mm.
const lipWheel=worst(),lip=worst(),fold=worst();
for(let s=.6;s<length-.6;s+=.05)for(const side of [-1,1]){
 const [x,n]=point(s),h=facing(s),q=(o:number)=>land(x-side*o*Math.sin(h),n+side*o*Math.cos(h));
 const X=x-side*half*Math.sin(h),N=n+side*half*Math.cos(h);
 const a=q(half-.075),b=q(half),c=q(half+.075),d=q(half-.005),e=q(half+.005);
 if([a,b,c,d,e].some(v=>v===null)){note(lip,9,X,N," no ground");continue}
 note(lipWheel,Math.abs(c!-a!),X,N);note(lip,Math.abs(e!-d!),X,N);note(fold,Math.abs((c!-b!)-(b!-a!))/.075,X,N);
}
check(lip.value<=.003,"worst step at an edge "+(1000*lip.value).toFixed(2)+" mm within 10 mm, "+lip.at);
check(lipWheel.value<=.013,"worst rise across an edge "+(1000*lipWheel.value).toFixed(1)+" mm within one 150 mm wheel, "+lipWheel.at);
console.log("      sharpest fold at an edge "+pct(fold.value)+", "+fold.at);

// 3. On foot, both ways, walking and hurrying, on the centreline and along each edge.
for(const pace of [2.25,4.6])for(const o of [0,-half,half])for(const back of [false,true]){
 let prev:any=null,big=0,at="",steps=0;
 for(let s=back?length:0;back?s>=0:s<=length;s+=(back?-1:1)*pace/60){
  const [x,n]=point(s),h=facing(s),p={x:x-o*Math.sin(h),y:n+o*Math.cos(h)};
  if(o&&(s<gateEnd+1||s>length-1))continue;
  if(!prev){const z=land(p.x,p.y)!;prev={...p,z};continue}
  const z=fault==="gate"&&land(p.x,p.y)===null?null:footing(p,prev);
  if(z===null){check(false,"on foot stopped at "+fmt(p.x,p.y));break}
  if(Math.abs(z-prev.z)>big){big=Math.abs(z-prev.z);at=fmt(p.x,p.y)}prev={...p,z};steps++;
 }
 if(big>.02||!o)check(big<=.02,"on foot "+(back?"down":"up")+" at "+pace+" m/s, "+steps+" steps, biggest "+(1000*big).toFixed(1)+" mm, "+at);
}

// 4. The game's chair and its own driver. Both edges of the paving are walls to it, so any wheel off the paving stops it.
const walls:PathObstacle[]=[],wallAt:number[]=[];
for(let s=gateEnd;s<length-1;s+=.5)for(const side of [-1,1]){
 const [x,n]=point(s+.25),h=facing(s+.25),o=wide+.05,X=1000*(x-side*o*Math.sin(h)),Y=1000*(n+side*o*Math.cos(h));
 if(rests.some(r=>Math.abs(sOf(r.i)-s-.25)<2.5))continue;
 walls.push({kind:"box",id:"edge "+(side<0?"right":"left")+" "+s.toFixed(1),x:[Math.round(X-250),Math.round(X+250)],y:[Math.round(Y-50),Math.round(Y+50)],z:[0,1500],rotDeg:h*180/Math.PI});wallAt.push(s);
}
const bins=new Map<number,PathObstacle[]>();walls.forEach((w,i)=>{for(let k=Math.floor(wallAt[i])-3;k<=Math.floor(wallAt[i])+3;k++){if(!bins.has(k))bins.set(k,[]);bins.get(k)!.push(w)}});
const near=(s:number)=>bins.get(Math.floor(s))??[];
const wheels=[[0,C.driveWheelY],[0,-C.driveWheelY],[C.casterX,C.casterY],[C.casterX,-C.casterY]].map(p=>[p[0]/1000,p[1]/1000] as [number,number]);
const rider=(x:number,n:number,h:number)=>{
 const m:any={state:{options:{map:"works"},blocked:{}},modeState:{mode:"free-drive"},tick:0,log:[],model:null};
 const c:any={id:"chair",team:0,def:chair,pose:{x:1000*x,y:1000*n,z:0,h:h*180/Math.PI,level:"works-yard"},v:0,steer:0,holdUntil:0,zones:[],mast:0};
 return {m,c,step(throttle:number,steer:number,obs:readonly PathObstacle[]){drive(m,c,{throttle,steer,buttons:0} as any,c.def,obs);m.tick++;const p=c.pose;return support(land,p.x/1000,p.y/1000,p.h*Math.PI/180,wheels)}};
};
const turnTo=(want:number,have:number)=>{const e=want-have;return Math.atan2(Math.sin(e),Math.cos(e))*180/Math.PI};
function follow(back:boolean,offset:number,stops:number[]){
 let s=back?length-.3:.3;const dir=back?-1:1,[x,n]=point(s),h0=facing(s)+(back?Math.PI:0);
 const r=rider(x-dir*offset*Math.sin(h0),n+dir*offset*Math.cos(h0),h0),out={pitch:worst(),roll:worst(),rock:worst(),stuck:0,ticks:0,held:0,drift:0};let wait=0;const todo=[...stops];
 for(let t=0;t<60000;t++){
  const p=r.c.pose,X=p.x/1000,N=p.y/1000,q=along(X,N);s=sOf(q.at);
  if(back?s<.5:s>length-.5){out.ticks=t;return {...out,done:true}}
  const aimS=s+dir*1.1,[a,b]=point(aimS),h=facing(aimS)+(back?Math.PI:0),o=offset*Math.min(1,Math.max(0,(Math.min(s,length-s)-gateEnd-1)/3)),ax=a-o*Math.sin(h),ay=b+o*Math.cos(h);
  const e=turnTo(Math.atan2(ay-N,ax-X),p.h*Math.PI/180);
  if(todo.length&&(back?s<=todo[0]:s>=todo[0])){todo.shift();wait=150}
  let throttle=1,steer=0;if(wait>0){wait--;throttle=0;if(wait<100){if(!(wait+1<100)){out.held++;(out as any).hx=p.x;(out as any).hy=p.y}out.drift=Math.max(out.drift,Math.hypot(p.x-(out as any).hx,p.y-(out as any).hy))}}
  else if(Math.abs(e)>1.2)steer=Math.max(-1,Math.min(1,e/2.8));
  const g=r.step(throttle,steer,near(s));
  if(!g.supported){note(out.pitch,9,X,N," no ground");return {...out,done:false,at:fmt(X,N)}}
  const when=" tick "+t;note(out.pitch,Math.abs(Math.tan(g.pitch)),X,N,when);note(out.roll,Math.abs(Math.tan(g.roll)),X,N,when);note(out.rock,g.residual,X,N,when);
  if(r.m.log.length>out.stuck){out.stuck=r.m.log.length;(out as any).why=r.m.log.at(-1).call.text}
  if(out.stuck>40)return {...out,done:false,at:fmt(X,N)};
 }
 return {...out,done:false,at:"time"};
}
const steepS=Number((up.at.match(/at ([\d.]+) m/)??[0,100])[1]);
if(!quick)for(const [back,offset] of fault==="full"?[[false,0],[true,0],[false,.36],[true,.36]] as const:[[false,0],[true,.36]] as const){
 const r:any=follow(back,offset,[steepS]);
 check(r.done&&!r.stuck&&r.held===1&&r.drift<1,"chair "+(back?"down":"up")+(offset?" keeping "+offset+" m to its left":" on the centreline")+": "+(r.done?(r.ticks/60).toFixed(0)+" s, ":"stopped at "+r.at+" "+(r.why??"")+", ")+"pitch "+pct(r.pitch.value)+" "+r.pitch.at+", roll "+pct(r.roll.value)+" "+r.roll.at+", one wheel light by "+(1000*r.rock.value).toFixed(1)+" mm "+r.rock.at+", stopped and restarted on the steepest metre");
}
// Two chairs meet on the steepest metre, each keeping left. 60 mm is the game's own buffer.
{
 const [x,n]=point(steepS),h=facing(steepS),v=chairVehicle();let clear=true,least=Infinity;
 const spot=(d:number,o:number,f:number)=>({x:1000*(x+d*Math.cos(h)-o*Math.sin(h)),y:1000*(n+d*Math.sin(h)+o*Math.cos(h)),headingDeg:(h+f)*180/Math.PI});
 for(let d=-1.6;d<=1.6;d+=.1){
  const other=spot(d,-.46,Math.PI);
  const cx=other.x+205*Math.cos(other.headingDeg*Math.PI/180),cy=other.y+205*Math.sin(other.headingDeg*Math.PI/180);
  const box:PathObstacle={kind:"box",id:"other chair",x:[Math.round(cx-592),Math.round(cx+592)],y:[Math.round(cy-351),Math.round(cy+351)],z:[0,1370],rotDeg:other.headingDeg};
  const r=checkSweptPath({vehicle:v,start:spot(0,.46,0),segments:[{kind:"straight",length:300}],obstacles:[box,...near(steepS)]});
  if(r.state!=="clear")clear=false;for(const g of r.clearance)least=Math.min(least,g.lower);
 }
 check(clear&&least>=60,"two chairs pass on the steepest metre, closest "+least.toFixed(0)+" mm (the other one is the 702 x 1183 mm survey size)");
}
// Turn right round, both ways, at every rest and in the middle of every bend, staying on the paving.
{
 const spots=rests.map((r,i)=>({s:sOf(r.i),name:"rest "+(i+1)}));
 const bends:{s:number;name:string}[]=[];let k0=0,s0=0;for(let s=gateEnd;s<length-3;s+=.5){const k=Math.abs(turnTo(facing(s+2),facing(s-2)))*Math.PI/180/4;if(k>1/30){if(k>k0){k0=k;s0=s}}else if(k0){bends.push({s:s0,name:"bend of "+(1/k0).toFixed(0)+" m"});k0=0}}
 let bad="",least=Infinity;
 for(const q of [...spots,...bends]){const [x,n]=point(q.s),h=facing(q.s);for(const deg of [360,-360]){
  const obs:PathObstacle[]=[];for(let d=-3;d<3;d+=.5)for(const side of [-1,1]){const [a,b]=point(q.s+d+.25),g=facing(q.s+d+.25),X=1000*(a-side*(wide+.05)*Math.sin(g)),Y=1000*(b+side*(wide+.05)*Math.cos(g));obs.push({kind:"box",id:"edge",x:[Math.round(X-250),Math.round(X+250)],y:[Math.round(Y-50),Math.round(Y+50)],z:[0,1500],rotDeg:g*180/Math.PI})}
  const r=chairStep({x:1000*x,y:1000*n,headingDeg:h*180/Math.PI},{kind:"spin",deg},obs) as any,res=r.result??r;
  if((res.state??r.state)!=="clear")bad=bad||q.name+" "+fmt(x,n);for(const g of res.clearance??[])least=Math.min(least,g.lower);
 }}
 check(!bad,"full turn on the 1.9 m paving at "+spots.length+" rests and "+bends.length+" bends, "+(bad?"blocked at "+bad:"closest "+least.toFixed(0)+" mm"));
}
// 5. Off the paving and back on: on the steepest metre, both sides, and at the top from the lot.
for(const [name,s,o,far] of [["left verge on the steepest metre",steepS,1,2.6],["right verge on the steepest metre",steepS,-1,2.6]] as const){
 const [x,n]=point(s),h=facing(s),r=rider(x,n,h+o*Math.PI/2),big={pitch:0,roll:0,rock:0};let reach=0,ok=true;
 for(const throttle of [1,-1])for(let t=0;t<240;t++){
  const g=r.step(throttle,0,[]),d=Math.hypot(r.c.pose.x/1000-x,r.c.pose.y/1000-n);ok&&=g.supported;reach=Math.max(reach,d);
  big.pitch=Math.max(big.pitch,Math.abs(Math.tan(g.pitch)));big.roll=Math.max(big.roll,Math.abs(Math.tan(g.roll)));big.rock=Math.max(big.rock,g.residual);
  if(throttle>0&&d>far||throttle<0&&d<.1)break;
 }
 check(ok&&reach>=far&&big.rock<.013,"chair leaves and rejoins, "+name+": "+reach.toFixed(1)+" m out, steepest under it "+pct(Math.max(big.pitch,big.roll))+", one wheel light by "+(1000*big.rock).toFixed(1)+" mm");
}
{
 const [x,n]=point(length),r=rider(x-6,n+4,0),big={slope:0,rock:0};let ok=true;
 for(let t=0;t<2400;t++){const p=r.c.pose,q=along(p.x/1000,p.y/1000),s=S[Math.min(S.length-1,Math.floor(q.at))],goal=point(Math.min(length-.2,s)-4),e=turnTo(Math.atan2(goal[1]-p.y/1000,goal[0]-p.x/1000),p.h*Math.PI/180);
  const g=r.step(1,Math.abs(e)>1.2?Math.max(-1,Math.min(1,e/2.8)):0,[]);ok&&=g.supported;big.slope=Math.max(big.slope,Math.abs(Math.tan(g.pitch)),Math.abs(Math.tan(g.roll)));big.rock=Math.max(big.rock,g.residual);if(s<length-10)break}
 check(ok&&big.slope<=.02&&along(r.c.pose.x/1000,r.c.pose.y/1000).distance<half,"chair rolls off the level lot onto the path: steepest "+pct(big.slope)+", one wheel light by "+(1000*big.rock).toFixed(1)+" mm");
}
// 6. The gate lets people through the quay rail and nothing wider.
check(inside(465.5,-547.95,.35)&&!inside(465.5,-540,.24)&&inside(465.5,-546.8,.35)&&!inside(465.5,-544.9,.24)&&!inside(465.5,-549.1,.24),"gate open at N -547.95 and -546.8, rail shut either side");
{
 for(const y of [-547950,-547000]){
 const truck=practice(["flatbed","pumper"],site(true));Object.assign(truck.units[0].c.pose,{x:478000,y,h:180});
 const r=checkSweptPath({vehicle:truck.units[0].c.def,start:{x:478000,y,headingDeg:180},segments:[{kind:"straight",length:14000}],obstacles:site(true).obstacles});
 check(r.state!=="clear","a truck does not fit the gate: "+(r.firstContact?.obstacle??r.state));
}
}
const rise=path.at(-1)![2]-path[0][2];
console.log("      "+length.toFixed(1)+" m long, "+rise.toFixed(2)+" m up, "+rests.length+" rests, "+pct(rise/length)+" overall");
assert.deepEqual(failures,[]);
