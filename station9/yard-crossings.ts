import {type DrivenFrames,direct,rad,zero} from "./driven-frames";
import {trapDrive} from "../works-xl/traps";

// Retain the existing warning, admission and reopening schedule. The traffic
// lamps are outputs of the schedule, never an independent actuator clock.
export function crossing(r:DrivenFrames){
 const id=r.machine.id,control=trapDrive[id],posts=id==="T20"?4:2;
 r.after((b,_p,t)=>{
  const lamp=control.light(t);
  for(let i=0;i<posts;i++)b[i][6]=lamp;
  if(id==="T24")b[3][6]=b[5][6]=b[8][6]=lamp;
  if(id==="T20")b[24][6]=lamp;
 });
 if(id==="T13"){
  // Two banks of interleaved dock fingers. The two poles share a rack.
  const drive=r.input("lip rack","m",[0,1],control.stroke);
  for(const sign of [-1,1]){
   const frame=r.joint("comb "+sign,"R",0,zero,[{kind:"linear-cam",driver:drive,degPerMetre:sign*1.08/rad}],
    sign>0?[0,1.08/rad]:[-1.08/rad,0]);
   const pitch=r.angle(frame,"yz");
   for(let j=0;j<2;j++)for(let i=-3;i<=3;i++)if((i%2?1:-1)===sign){
    const k=2+j*14+(i+3)*2,x=(j?-182:-205.5)+i;
    for(let h=0;h<2;h++){
     r.place(k+h,frame,[x,sign*(h?2.53:1.35),0],undefined,pitch);
     r.after(b=>{b[k+h][1]-=19.5+sign*1.35;b[k+h][2]+=h?.23:.15});
    }
   }
  }
 }else if(id==="T20"){
  // Rolling bascule. Same negative shaft angle turns the leaf up and
  // translates the trunnion down the 2.42 m pitch circle without slip.
  const drive=r.input("sector","deg",[-1.19/rad,0],t=>-1.19/rad*control.stroke(t));
  const car=r.joint("rack","P",0,[4,-68,.2+2.42],[{kind:"roll",driver:drive,radius:2.42}],[-2.42*1.19,0]);
  const leaf=r.joint("deck","R",1,zero,[direct(drive)],[-1.19/rad,0],car);
  const pitch=r.angle(leaf,"xz");
  r.place(4,leaf,[5,0,-2.42],undefined,pitch);
  for(const s of [-1,1]){
   const i=s<0?5:12,y=s*5.29;
   r.place(i,leaf,[5,y,-2.42],undefined,pitch);
   r.place(i+1,car,[0,y,.53]);
   for(let j=0;j<5;j++)r.place(i+2+j,car,[0,y+s*.25,.53],undefined,p=>pitch(p)+j*Math.PI/5);
  }
  for(let i=0;i<5;i++)r.place(i+19,leaf,[1+i*2,0,-2.34],undefined,pitch);
  r.after((b,p)=>{b[24][8]=pitch(p)});
 }else{
  const drive=r.input("vane linkage","m",[0,1],control.stroke);
  const hinge=r.joint("alarm vane","R",1,[239,195,4.45],[{kind:"linear-cam",driver:drive,degPerMetre:.91/rad}],[0,.91/rad]);
  const rod=r.joint("telescope","P",2,[239,245,8],[direct(drive,-4.98)],[-6.98,-2],-1,-2);
  const gate=r.joint("paddles","P",2,[239,245,7],[direct(drive,-5.3)],[-5.3,0]);
  const pitch=r.angle(hinge,"xz");
  r.place(2,hinge,[0,0,1.65],undefined,p=>Math.PI/2+pitch(p));
  r.place(3,hinge,[0,0,3.3],undefined,pitch);
  for(const sign of [-1,1]){
   const i=sign<0?4:7;
   r.place(i,rod,[0,sign*2.44,0]);
   for(let j=1;j<=2;j++)r.place(i+j,gate,[0,sign*2.44,0]);
   r.after(b=>{b[i][5]=8-b[i][2];b[i][2]=8-b[i][5]/2});
  }
 }
}
