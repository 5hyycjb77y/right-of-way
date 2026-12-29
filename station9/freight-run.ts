// Optional flying lap in the live trip. A route observes the rear axle. It cannot issue drive inputs.
import {edges,points,widths} from "../works-xl/track";
import {rows} from "./freight-road";
import type {Unit} from "../machines/free";
export type Line="Bridge"|"Belt";
type XY=[number,number];
type Leg={x:number;n:number;dx:number;dn:number;length:number;half:number;at:number;turn:string};
const start:XY=[24,-420];
const link=(a:string,b:string)=>Object.values(edges).find(e=>e.a===a&&e.b===b||e.a===b&&e.b===a);
function build(line:Line){
 const path:Leg[]=[];let total=0;
 function add([x,n]:XY,[e,y]:XY,half:number){
  const length=Math.hypot(e-x,y-n);
  path.push({x,n,dx:(e-x)/length,dn:(y-n)/length,length,half,at:total,turn:""});total+=length;
 }
 // These ends belong to the same survey edge, split by the timing stripe.
 const south=link("0,-420","600,-420")!;
 const ribbon:XY[]=[start,...rows.map(([x,y]):XY=>[x,y]),[600,-420]];
 for(let i=1;i<ribbon.length;i++)add(ribbon[i-1],ribbon[i],widths.get(south.laneId)!/2);
 const route:XY[]=[[600,-420],[600,-90],[214,-90],...line==="Bridge"?
  [[145,-90],[145,-68],[-145,-68],[-145,-90]] as XY[]:
  [[214,-150],[-145,-150],[-145,-90]] as XY[],[-345,-90],[-345,-245],[0,-245],[0,-420]];
 for(let i=1;i<route.length;i++){
  let here=route[i-1];const dest=route[i],axis=here[0]===dest[0]?1:0;
  while(here.join()!==dest.join()){
   const key=here.join(),remain=dest[axis]-here[axis];
   const options=Object.values(edges).filter(e=>e.a===key||e.b===key).map(e=>({e,p:points[e.a===key?e.b:e.a] as XY}))
    .filter(({p})=>p[1-axis]===dest[1-axis]&&(p[axis]-here[axis])*remain>0&&Math.abs(p[axis]-here[axis])<=Math.abs(remain));
   if(options.length!==1)throw Error("Freight survey changed at "+key);
   const {e,p}=options[0];add(here,p,widths.get(e.laneId)!/2);here=p;
  }
 }
 add([0,-420],start,widths.get(south.laneId)!/2);
 for(const [i,p] of path.entries()){
  const next=path[(i+1)%path.length],cross=p.dx*next.dn-p.dn*next.dx;
  if(Math.abs(cross)>.8)p.turn=cross>0?"Left":"Right";
 }
 const turns=path.filter(p=>p.turn);
 return {path,total,turns};
}
export const routes={Bridge:build("Bridge"),Belt:build("Belt")};
export const clock=(ticks:number)=>(ticks/3600|0)+":"+((ticks%3600)/60).toFixed(2).padStart(5,"0");
export class FreightRun{
 line?:Line;
 status="";index=0;distance=0;began=-1;finish=0;
 private last?:{x:number;n:number;u:Unit;tick:number};
 private driver?:Unit;
 private split=0;
 private best=new Map<string,number>();
 select(line?:Line){
  this.line=line;this.last=this.driver=undefined;this.distance=this.index=this.finish=this.split=0;this.began=-1;this.status="";
 }
 cancel(reason:string){
  if(!this.line||this.began<0||this.finish)return;
  this.select(this.line);this.status=reason+" · Restart at the stripe";
 }
 observe(u:Unit,tick:number){
  if(!this.line||this.finish)return;
  const x=u.c.pose.x/1000,n=u.c.pose.y/1000,prev=this.last;
  this.last={x,n,u,tick};
  if(!prev)return;
  const jumped=prev.u!==u||prev.tick+1!==tick||Math.hypot(x-prev.x,n-prev.n)>1;
  const crosses=prev.x<24&&x>=24&&Math.abs(n+420)<6&&Math.cos(u.c.pose.h*Math.PI/180)>.75&&u.c.v>0;
  if(this.began<0){
   if(!jumped&&crosses){
    this.began=tick;this.driver=u;this.status="Freight Run · "+this.line+" · Go";
   }
   return;
  }
  if(jumped||u!==this.driver)return this.cancel("Drive interrupted");
  const {path,total}=routes[this.line];
  // Search by station so a shortcut, jump or adjacent return leg cannot advance a lap.
  let nearest=Infinity,at=0,idx=0;
  for(let i=Math.max(0,this.index-6);i<path.length&&path[i].at<=this.distance+14;i++){
   const p=path[i],a=x-p.x,b=n-p.n,t=Math.max(0,Math.min(p.length,a*p.dx+b*p.dn));
   const gap=Math.hypot(a-t*p.dx,b-t*p.dn);
   if(gap<=p.half&&gap<nearest){nearest=gap;at=p.at+t;idx=i}
  }
  if(!Number.isFinite(nearest)||at<this.distance-8||at>this.distance+14)return this.cancel("Off course");
  this.index=idx;this.distance=Math.max(this.distance,at);
  const elapsed=tick-this.began;
  if(crosses&&this.distance>=total-.05){
   const key=u.t+":"+this.line,old=this.best.get(key);
   this.finish=elapsed;
   if(!old||old>elapsed)this.best.set(key,elapsed);
   this.status=this.line+" · "+clock(elapsed)+(old&&old>elapsed?" · New best":old?" · Best "+clock(old):" · Finish");
   return;
  }
  const stage=this.distance>total-100?4:this.distance>total*.75?3:this.distance>total*.5?2:this.distance>total*.25?1:0;
  if(stage!==this.split){this.split=stage;this.status=(stage===4?"Home straight":stage+"/4")+" · "+clock(elapsed)}
 }
 cue(x:number,n:number,phase?:"open"|"warning"|"closed"){
  if(!this.line)return "";
  if(this.finish)return this.status;
  if(this.began<0)return this.status||(Math.hypot(x-24,n+420)<105?"Cross the chequers heading east":"Freight Run · South to the start");
  const bridge=this.line==="Bridge";
  if(bridge?Math.abs(n+68)<6&&x>18&&x<86:Math.abs(x-214)<6&&n< -94&&n> -114){
   const name=bridge?"Rolling bridge":"Freight belt";
   return phase==="open"?name+" · Open now":"Wait · "+name;
  }
  const {turns,total}=routes[this.line],k=turns.findIndex(p=>p.at+p.length>this.distance+2);
  if(k>=0){
   const p=turns[k],d=p.at+p.length-this.distance;
   if(d<65)return p.turn+" in "+(Math.ceil(d/5)*5)+" m · Turn "+(k+1);
  }
  return this.distance<total?this.status:"Cross the chequers";
 }
}
