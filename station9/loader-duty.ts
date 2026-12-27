import type {Bowl,Truck} from './bowl';
import {inTravel,tile} from './crawler';
import {supported} from '../overnight/civil/site-ground';
const ml=(x:number)=>Math.round(x*1000);
const span=(a:number,b:number)=>[Math.round(1000*(a-b)),Math.round(1000*(a+b))];
export class LoaderDuty {
 x=-138.5;y=8;heading=0;travel=0;steer=0;held=0;active=false;
 cycle=0;mode="";revision=0;message="";
 obstacle={kind:"box",id:"Wheel loader",x:[0,0],y:[0,0],rotDeg:0,z:[-1000,4000]};
 sync(){
  const b=this.obstacle;
  b.x=span(this.x-472.5,2.95);b.y=span(this.y-155,1.38);b.rotDeg=this.heading*180/Math.PI;
 }
 record(){const {x,y,heading,travel,held}=this;return {x,y,heading,travel,held}}
 restore(a:any){
  if(!a)return;
  const {x,y,heading,travel,held}=a;
  if(![x,y,heading,travel].every(Number.isFinite)||!inTravel(x,y)||!Number.isSafeInteger(held)||held<0||held>1450000)throw Error("Invalid loader");
  Object.assign(this,{x,y,heading,travel,held});this.sync();
 }
 point(d:number,h=this.heading){return {x:this.x+d*Math.cos(h),y:this.y+d*Math.sin(h)}}
 distance(p:{x:number,y:number},d:number){
  const q=this.point(d);return Math.hypot(q.x-p.x,q.y-p.y)
 }
 pile(j:Bowl){
  return j.piles.filter(p=>this.distance(p,4.01)<=1.12).sort((a,b)=>this.distance(a,4.01)-this.distance(b,4.01))[0]
 }
 tray(j:Bowl,t:Truck){
  const p=this.point(3.63),a=j.crawler!.tray(t),dx=p.x-a.x,dy=p.y-a.y;
  return !t.v&&Math.abs(dx*Math.cos(t.h)+dy*Math.sin(t.h))<=2.05&&Math.abs(dy*Math.cos(t.h)-dx*Math.sin(t.h))<=.86
 }
 ready(j:Bowl,t:Truck){
  return !this.cycle&&!t.v&&(this.held?this.tray(j,t)&&j.bed<j.capacity:!!this.pile(j))
 }
 hint(j:Bowl,t:Truck){
  if(this.cycle)return this.mode;
  if(this.message)return this.message;
  if(this.ready(j,t))return this.held?"Over bed · C to tip":"Pile in reach · C to scoop";
  if(this.held&&j.bed>=j.capacity)return "Truck full · Q to set down";
  const d=this.held?3.63:4.01;
  const target=this.held?j.crawler!.tray(t):j.piles.reduce<any>((a,b)=>!a||this.distance(b,d)<this.distance(a,d)?b:a,null);
  if(!target)return "No piles · K excavator, C dig, Q sidecast";
  const p=this.point(d),x=target.x-p.x,y=target.y-p.y;
  return (this.held?"Bed":"Pile")+" · "+(x*Math.cos(this.heading)+y*Math.sin(this.heading)).toFixed(1)+" m ahead · "+(y*Math.cos(this.heading)-x*Math.sin(this.heading)).toFixed(1)+" m left";
 }
 begin(j:Bowl,t:Truck,drop=false){
  if(!this.active||this.cycle||t.v||j.busy)return;
  if(drop){
   const p=this.point(4.01);
   if(!this.held||j.crawler!.nearTruck(p.x,p.y,t,.5)||Math.hypot(p.x-j.crawler!.x,p.y-j.crawler!.y)<2.9||!inTravel(p.x,p.y)||!supported(tile(p.x,p.y)))return;
  }else if(!this.ready(j,t))return;
  this.mode=drop?"Setting down":this.held?"Tipping":"Scooping";this.cycle=1;this.message="";
 }
 step(j:Bowl,t:Truck,gas:number,turn:number){
  if(!this.active)return;
  if(this.cycle){
   this.steer=0;
   if(++this.cycle===54){
    if(this.mode==="Scooping"){
     let movedFill=false;
     const capacity=Math.floor(1450000/j.swell);
     while(this.held<capacity){
      const p=this.pile(j);if(!p)break;
      const take=Math.min(ml(p.litres),capacity-this.held);
      if(p.pad)movedFill=true;
      this.held+=take;p.litres=(ml(p.litres)-take)/1000;
      if(!p.litres)j.piles.splice(j.piles.indexOf(p),1);
      j.dumped=(ml(j.dumped)-take)/1000;if(p.side)j.cast=(ml(j.cast)-take)/1000;
     }
     if(movedFill)j.tooth!.refreshFill(j);
    }else if(this.mode==="Setting down"){
     j.tooth!.pile(j,this.point(4.01),this.held,true);this.held=0;
    }else if(this.tray(j,t)){
     const take=Math.min(this.held,ml(j.capacity)-ml(j.bed));
     j.bed=(ml(j.bed)+take)/1000;this.held-=take;
     this.message="Loaded · S back clear, then V to drive";
    }
    this.revision++;j.tooth!.check(j);
   }
   if(this.cycle>=108){this.cycle=0;this.mode=""}
   return;
  }
  this.steer=turn*32;
  if(!gas)return;
  const ds=gas*.055,h=this.heading+ds*turn/5,at=this.point(ds,(h+this.heading)/2);
  this.message="";
  const c=Math.cos(h),s=Math.sin(h),m=j.crawler!;
  if(!inTravel(at.x,at.y)){this.message="Mapped limit";return}
  for(const u of [-2,-1,0,1,1.75])for(const v of [-1,0,1]){
   const x=at.x+c*u-s*v,y=at.y+s*u+c*v;
   if(!supported(tile(x,y))||j.layers[tile(x,y)]){this.message="Cut or survey gap · back up";return}
   if(m.nearTruck(x,y,t,.46)||Math.hypot(x-m.x,y-m.y)<2.45){this.message="Machine close · back up";return}
  }
  this.x=at.x;this.y=at.y;this.heading=h;this.travel+=ds;this.sync();
 }
}
