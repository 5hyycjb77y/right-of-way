// Follow the paved ribbon in free-drive Roll, including both ends.
import assert from "node:assert/strict";
import {wheelway as path,gateWidth} from "../station9/wheelway";
import {footing,floorAt} from "../station9/footing";
import {Roll} from "../station9/roll";
import {setSceneHit} from "../station9/solid";
import {neon} from "../station9/site";
import {Lot} from "../station9/lot";
import chair from "../avatar/wheelchair.json";
const lot=new Lot(6),C=chair.chair;
setSceneHit(neon.touches);
const wheels=[[0,C.driveWheelY],[0,-C.driveWheelY],[C.casterX,C.casterY],[C.casterX,-C.casterY]];
const S=[0];for(let i=1;i<path.length;i++)S.push(S[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
const end=S.at(-1)!;
function point(s:number){
 s=Math.max(0,Math.min(end,s));let i=1;while(S[i]<s)i++;
 const f=(s-S[i-1])/(S[i]-S[i-1]),[x,y]=path[i-1];
 return {x:x+f*(path[i][0]-x),y:y+f*(path[i][1]-y)};
}
function closest(x:number,y:number,i:number){
 let gap=Infinity,at=0;
 for(let k=Math.max(1,i-4);k<=Math.min(S.length-1,i+4);k++){
  const [a,b]=path[k-1],dx=path[k][0]-a,dy=path[k][1]-b,len=S[k]-S[k-1];
  const f=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/len**2));
  const d=Math.hypot(x-a-f*dx,y-b-f*dy);
  if(d<gap){gap=d;at=S[k-1]+f*len}
 }
 return {gap,at};
}
let p={...point(.2),z:-4.5},h=Math.PI,s=.2,i=1,t=0,maxStep=0,minClearance=10;
const roll=new Roll(),lips:number[]=[];
const last:{x:number;y:number;z:number}[]=[];
const mm=[0,0,0,0];
// Locate a jump at sub-millimetre resolution instead of calling a
// normal change on a slope a lip. Test both sides of every grid seam.
function seam(j:number,x:number,y:number,dx:number,dy:number,f:number){
 if(f<0||f>1)return;
 const a=floorAt(x+dx*(f-1e-5),y+dy*(f-1e-5)),b=floorAt(x+dx*(f+1e-5),y+dy*(f+1e-5));
 assert(a!==null&&b!==null);
 const lip=Math.round(Math.abs(a-b)*100000)/100;
 if(lip)lips.push(lip);
}
for(;t<60000&&s<end-.65;t++){
 const aim=point(s+.85),step=roll.step(p,h,aim.x-p.x,aim.y-p.y,false,footing,q=>lot.shut(q.x,q.y,p));
 h=step.heading;p=step.pos;s=closest(p.x,p.y,i).at;
 while(i<S.length-1&&s>S[i])i++;
 const cs=Math.cos(h),sn=Math.sin(h);
 for(const [j,[f,l]] of wheels.entries()){
  const x=p.x+(cs*f-sn*l)/1000,y=p.y+(sn*f+cs*l)/1000;
  const z=floorAt(x,y),q=closest(x,y,i);
  assert(z!==null,JSON.stringify({p,x,y,s,t}));
  minClearance=Math.min(minClearance,gateWidth(q.at)-q.gap-.015);
  if(t){
   const old=last[j],dx=x-old.x,dy=y-old.y;
   for(const [v,d] of [[x,dx],[y,dy],[x-y,dx-dy]])if(d){
    seam(j,x,y,-dx,-dy,(v-Math.round(v/2)*2)/d);
   }
   const delta=Math.abs(z-old.z)*1000;mm[j]=Math.max(mm[j],delta);maxStep=Math.max(delta,maxStep);
   if(delta>4)lips.push(delta);
  }
  last[j]={x,y,z};
 }
 if(t%5000===0)console.log("tick",t,"along",s,"xyz",p,"lip",roll.lip);
 if(t>90&&roll.v===0)throw Error(JSON.stringify({p,t,s,h,lip:roll.lip}));
}
console.log({end,s,p,t,minClearance,maxStep,perWheelMaxMm:mm,lips});
assert(s>=end-.65&&minClearance>0&&!lips.length);
