import {dome} from "./dome";
export const rack=(i:number)=>9+i*1.7,seat=(i:number)=>-14+i*2.8;
export const pad=(x:number,y:number)=>({x:x-dome.x,y:y-dome.y});
export const yardSteel=[{x:0,y:rack(1),width:6.6,depth:4.4,top:.53},
 ...[0,1,2].flatMap(i=>[-3,3].map(x=>({x,y:seat(i),width:.52,depth:.52,top:5.4})))].map((b,i)=>({...b,id:"Dome steel "+i,x:b.x+dome.x,y:b.y+dome.y,bottom:0,yaw:0}));
const tau=Math.PI*2;
const delta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
type CranePose={x:number;y:number;h:number};
type Stage="road"|"pick"|"lift"|"swing"|"land"|"return"|"pack";
export class Lift {
 stage:Stage="road"; count=0; busy=0; elapsed=0; held=false;
 yaw=0; radius=4; hook=2.92; feet=0; pivot={x:0,y:0}; heading=0;
 private anim=(t:number)=>{};
 get locked(){return this.stage!=="road"||!!this.busy}
 target(y:number){const x=-this.pivot.x,n=y-this.pivot.y;return {yaw:Math.atan2(n,x)-this.heading,radius:Math.hypot(x,n)}}
 get tip(){const a=this.yaw+this.heading;return {x:this.pivot.x+Math.cos(a)*this.radius,y:this.pivot.y+Math.sin(a)*this.radius}}
 get error(){const p=this.tip;return Math.hypot(p.x,p.y-seat(this.count))}
 get aligned(){return this.error<.17}
 private go(duration:number,next:Stage,fn:(t:number)=>void){
  this.elapsed=0;this.busy=duration;
  this.anim=t=>{fn(t);if(t===1)this.stage=next};
 }
 tick(steer=0,extend=0){
  if(this.busy){const t=++this.elapsed/this.busy;this.anim(t*t*(3-2*t));if(t===1)this.busy=0;return}
  if(this.stage==="swing"){
   this.yaw=(this.yaw+steer*.017)%tau;
   this.radius=Math.min(19,Math.max(4,this.radius+extend*.065));
  }
 }
 action(p:CranePose,v:number){
  if(this.busy||v!==0)return;
  const {yaw:a,radius:r,hook:z}=this;
  const f=(s:number)=>{const t=Math.max(0,Math.min(1,s));return t*t*(3-2*t)};
  if(this.stage==="road"){
   if(Math.hypot(p.x,p.y)>4||this.count===3)return;
   this.heading=p.h;this.pivot={x:p.x+.95*Math.cos(p.h),y:p.y+.95*Math.sin(p.h)};
  }
  if(this.stage==="road"||this.stage==="return"){
   const t=this.target(rack(this.count)),start=this.feet;
   this.go(168,"pick",k=>{
    this.feet=start+(1-start)*f(k*6);
    this.yaw=a+delta(t.yaw-a)*f((k-.2)*2);
    this.radius=r+(t.radius-r)*f((k-.2)*2);
    this.hook=z+(9-z)*f(k*3)-7.1*f((k-.7)/.3);
   });
  }else if(this.stage==="pick"){
   this.held=true;this.go(80,"swing",k=>this.hook=z+(9-z)*k);
  }else if(this.stage==="swing"&&!this.aligned){
   const t=this.target(seat(this.count));
   this.go(150,"swing",k=>{this.yaw=a+delta(t.yaw-a)*k;this.radius=r+(t.radius-r)*k});
  }else if(this.stage==="swing"){
   const t=this.target(seat(this.count));
   this.go(100,"return",k=>{
    this.yaw=a+delta(t.yaw-a)*f(k*5);this.radius=r+(t.radius-r)*f(k*5);
    this.hook=z+(6.77-z)*f((k-.2)/.55)+2.23*f((k-.76)/.24);
    if(k>=.76&&this.held){this.held=false;this.count++}
   });
  }
 }
 stow(){
  if(this.busy||!this.locked||this.held)return;
  const {yaw:a,radius:r,hook:z}=this;
  this.go(150,"road",k=>{
   this.hook=z+(9-z)*Math.min(1,k*4)-6.08*Math.max(0,(k-.67)/.33);
   const s=Math.min(1,Math.max(0,(k-.25)/.42));
   this.yaw=a+delta(-a)*s;this.radius=r+(4-r)*s;this.feet=Math.min(1,(1-k)*6);
  });
 }
 label(){
  if(this.busy)return this.held?"Moving steel…":"Moving boom…";
  if(this.stage==="road")return "Deploy & line up";
  if(this.stage==="pick")return "Hook & hoist";
  if(this.stage==="swing")return this.aligned?"Set girder":"Align with seats";
  return this.count===3?"Pack up":"Next girder";
 }
}
