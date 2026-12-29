import type {Machine} from "../works-xl/machine";
import xl from "../works-xl/works-xl.json";
import {cos,sin,atan2} from "../spine/deterministic-math";
import {DrivenFrames,direct,rad,zero} from "./driven-frames";
import {tower,gondola,elevator} from "./yard-landmarks";
import {crossing} from "./yard-crossings";

const stroke=(t:number,n:number)=>(1-cos(2*Math.PI*((t%n)/n)))/2;
export function bindDrive(m:Machine){
 // The commissioned core already has its own Mutiny transmission records.
 if(["T01","T02","T03","T04","T05","T06","T08","T09"].includes(m.id))return;
 const r=new DrivenFrames(m);
 const [x,y]=xl.toySites.find(s=>s.id===m.id)!.anchorM;
 const motor=(period:number)=>r.input("motor","deg",[0,360],t=>360*(t%period)/period);
 const sides=[-1,1];
 switch(m.id){
 case "T07":tower(r);break;
 case "T19":gondola(r);break;
 case "T22":elevator(r);break;
 case "T13":case "T20":case "T24":crossing(r);break;
 case "T10":{
  const lift=r.input("lift","deg",[0,90],t=>90*Math.max(0,1-stroke(t,480)*1.35));
  const slide=r.input("lip","m",[0,.4],t=>.4*Math.max(0,(stroke(t,480)-.75)*4));
  const deck=r.joint("deck","R",1,[x-.5,y,1.15],[direct(lift,-1)],[-90,0]);
  const lip=r.joint("extension","P",0,zero,[direct(slide)],[0,.4]);
  r.place(0,deck,[1,0,0],undefined,r.angle(deck,"xz"));r.place(1,deck,[2,0,0]);
  r.after((b,p)=>{const s=p.origins[lip][0];b[1][0]+=s/2;b[1][3]=.03+s});
  break;
 }
 case "T11":{
  const d=r.input("wheel","deg",[0,720],t=>720*stroke(t,320));
  const wheel=r.joint("handwheel","R",2,[x,y,3.48],[direct(d)],[0,720]);
  const stem=r.joint("stem","P",2,[x,y,3],[{kind:"screw",driver:d,lead:.5}],[0,1]);
  const turn=r.angle(wheel);
  r.place(0,stem,zero);
  for(let i=0;i<3;i++)r.place(i+1,wheel,zero,p=>turn(p)+i*Math.PI/3);
  r.place(4,wheel,[1.6,0,.22]);
  break;
 }
 case "T12":{
  const d=motor(240);
  for(let i=0;i<5;i++){
   const phase=i*1.25/rad;
   const cam=r.joint("eccentric "+i,"R",0,[x+(i-2)*1.35,y,1],[direct(d)],[phase,phase+360],-1,phase);
   const j=i*3;r.place(j,cam,[0,.27,0]);
   r.after(b=>{b[j+1][2]=b[j][2]+1.72;b[j+2][2]=b[j][2]+2.9});
  }
  break;
 }
 case "T14":{
  const lift=r.input("shutter lift","m",[0,2.2],t=>2.2*Math.min(1,stroke(t,480)/.4));
  const slide=r.input("feed","m",[0,4.5],t=>4.5*Math.max(0,(stroke(t,480)-.4)/.6));
  const shutter=r.joint("hem","P",2,[x-1.81,y-1,.33],[direct(lift)],[0,2.2]);
  const rail=r.joint("rail","R",2,[x-.38,y-.45,0],[],[20,20],-1,20);
  const pallet=r.joint("pallet","P",0,zero,[direct(slide)],[0,4.5],rail);
  r.after((b,p)=>{b[0][5]=3.98-p.origins[shutter][2];b[0][2]=3.98-b[0][5]/2});
  r.place(1,pallet,[0,0,.46]);r.place(2,pallet,[0,0,1.18]);
  break;
 }
 case "T15":{
  const d=motor(480),feed=r.input("carriage","m",[-1.4,1.4],t=>1.4*sin(2*Math.PI*(t%480)/480));
  function cart(i:number,f:number,u=0){
   const turn=r.angle(f);
   r.place(i,f,[u,0,.62],turn);r.place(i+1,f,[u,0,1.12],turn);
   for(const s of sides)r.place(i+(s<0?2:3),f,[u,s*.61,.46],turn);
  }
  const a=r.joint("longitudinal","P",0,[x-3.2,y+2.45,0],[direct(feed)],[-1.4,1.4]);
  cart(0,r.joint("cross slide","P",1,zero,[direct(feed,.5)],[-.7,.7],a));
  cart(4,r.joint("turntable","R",2,[x+3.2,y+2.45,0],[direct(d)],[0,360]));
  const crank=r.joint("crank","R",2,[x-3.2,y-2.45,0],[direct(d)],[0,360]);
  cart(8,r.joint("counter rotation","R",2,[1,0,0],[direct(d,-1)],[-360,0],crank));
  for(const s of sides){
   const phase=s*.22/rad;
   cart(s<0?12:16,r.joint("drawbar "+s,"R",2,[x+3.2,y-2.45,0],[direct(d)],[phase,phase+360],-1,phase),s*.68);
  }
  break;
 }
 case "T16":{
  const d=r.input("tide trim","deg",[-7,8],t=>{
   const rise=2.5*stroke(t,900)-1.3;
   return -atan2(rise,Math.sqrt(100-rise*rise))/rad;
  });
  const lift=r.input("lip lift","deg",[0,72],t=>72*Math.max(0,1-1.6*stroke(t+135,450)));
  const span=r.joint("linkspan","R",1,[x-5.4,y,2.7],[direct(d)],[-7,8]);
  const tip=r.joint("level tip","R",1,[10,0,0],[direct(d,-1)],[-8,7],span);
  const lip=r.joint("lip","R",1,[0,0,.05],[direct(lift,-1)],[-72,0],tip);
  const pitch=r.angle(span,"xz");
  r.place(0,span,[5,0,0],undefined,pitch);
  for(const s of sides)r.place(s<0?1:2,span,[5,s,0],undefined,pitch);
  r.place(3,lip,[.375,0,0],undefined,r.angle(lip,"xz"));
  r.after((b,p)=>{b[1][2]+=.13;b[2][2]+=.13;b[4][2]=p.origins[tip][2]-.33});
  break;
 }
 case "T17":{
  const d=r.input("lift","deg",[0,70],t=>70*stroke(t,420));
  const boom=r.joint("boom","R",0,[x,y-.8,1.38],[direct(d)],[0,70]);
  r.place(0,boom,[0,1,0],undefined,r.angle(boom,"yz"));r.place(1,boom,[0,2,0]);break;
 }
 case "T18":{
  for(let i=0;i<3;i++){
   const d=r.input("open "+i,"deg",[0,110],t=>110*stroke(t+60*i,480));
   for(const s of sides){
    const f=r.joint("leaf "+i+"/"+s,"R",1,[x+3*(i-1)+s*.75,y,5],[direct(d,s)],s<0?[-110,0]:[0,110]);
    r.place(2*i+(s<0?0:1),f,[-s*.375,0,0],undefined,r.angle(f,"xz"));
   }
  }
  break;
 }
 case "T21":{
  const d=r.input("louver","deg",[0,90],t=>90*(1-stroke(t,540))),fan=motor(180);
  for(let i=0;i<5;i++){
   const f=r.joint("louver "+i,"R",1,[x-9.6,y,3+(i-2)*.8],[direct(d,-1)],[-90,0]);
   r.place(i,f,zero,undefined,r.angle(f,"xz"));
  }
  for(const s of sides){
   const f=r.joint("fan "+s,"R",2,[x+s*5,y,6.98],[direct(fan)],[0,360]),turn=r.angle(f);
   for(let j=0;j<3;j++)r.place((s<0?5:8)+j,f,zero,p=>turn(p)+j*Math.PI/3);
  }
  break;
 }
 case "T23":{
  const d=r.input("bend","deg",[0,60],t=>60*stroke(t,400));
  const arm=r.joint("draw head","R",2,[x+2,y,0],[direct(d)],[0,60]),turn=r.angle(arm);
  r.place(0,arm,[1.45,-.84,2.05],turn);r.place(1,arm,[1.3,0,1.72],turn);r.place(2,arm,[2.45,-1.21,1.83],turn);
  for(let j=0;j<3;j++){
   const f=r.joint("chord "+j,"R",2,[x+2,y,0],[direct(d,(1+2*j)/6)],[0,10*(1+2*j)]);
   r.place(3+j,f,[0,-.84,2.05],r.angle(f));
  }
  r.after(b=>{for(let i=3;i<6;i++)b[i][3]=.01+2*(b[3][0]-x-2)});
  break;
 }
 default:throw Error("Unbound yard machine "+m.id);
 }
 return r.finish();
}
