import {pad,radius,type Heap} from "./hollow-fill";
import {ToothJob} from "./tooth-job";
import {Crawler,cells,roaming,tile,inside,centreOf} from "./crawler";
import {dome} from "./dome";
import {excavatorFixture} from "../../../moves-answer/packages/bim-lint/src/geometry/pave-chain-templates";
import {historic,swGrade,toPlan} from "../overnight/civil/site-ground";
export const digCentre=centreOf;
export const depth=historic?0:24*.3048;
export const rig=excavatorFixture().joints;
export const ramp=(x:number,a:number,b:number)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
export function haul(x:number,y:number){
 return {s:(x-6-y-8.5)*Math.SQRT1_2,t:(x-6+y+8.5)*Math.SQRT1_2};
}
export function grade(x:number,n:number){
 if(historic)return swGrade(x,n);
 const radial=ramp(Math.hypot(x,n),54,95);
 const blend=x>0?1-ramp(Math.abs(n),6,14):0;
 const east=depth*(radial*(1-blend)+blend*ramp(x,42,100)-1);
 const {s,t}=haul(x,n),u=Math.min(115,Math.max(0,s));
 const profile=depth*((u<15?u*u/30:u>100?100-(115-u)**2/30:u-7.5)/100-1);
 return east+(profile-east)*(1-ramp(Math.abs(t),8,14))*ramp(s,0,4)*ramp(-n,6,10);
}
export type Truck={x:number;y:number;h:number;v:number};
export function localTruck(c:{pose:{x:number;y:number;h:number};v:number}):Truck{
 return {x:c.pose.x/1000-dome.x,y:c.pose.y/1000-dome.y,h:c.pose.h*Math.PI/180,v:c.v};
}
export const cell=(i:number)=>({x:(i%4-1.5)*.9,y:10.5+Math.floor(i/4)*4/3});
export const steelFree=[
 {id:"Track base",x:0,y:6,width:4.8,depth:3},
 {id:"Dig limits",x:0,y:11.833333,width:3.6,depth:4}
].filter(b=>!roaming||b.id==="Track base").map(b=>({...b,x:b.x+dome.x,y:b.y+dome.y,yaw:0,bottom:0,top:3.1}));
export class Bowl {
 readonly crawler=roaming?new Crawler():undefined;
 readonly tooth=roaming&&(globalThis as any).ROW_TOOTH?new ToothJob():undefined;
 side=false;cast=0;
 destination(t:Truck){return this.crawler&&(!this.crawler.loadable(t)||this.bed>=this.capacity)?"Sidecast":"Load"}
 readonly historic=historic;
 readonly litres=historic?300:600;
 readonly capacity=historic?3000:3600;
 readonly swell=historic?1.15:1;
 readonly passes=historic?2:1;
 layers=Array<number>(roaming?cells:12).fill(0);startLayer=0;
 surface=grade;
 get targetDepth(){if(this.crawler)return this.crawler.depth(this.crawler.aim)-this.layers[this.crawler.aim]*.3;const i=this.next;if(i===undefined)return 0;const c=cell(i);return toPlan(c.x,c.y)-this.layers[i]*.25}
 ground(x:number,n:number){
  if(this.tooth)return this.tooth.dirt.at(x,n)?.h??grade(x,n);
  if(roaming)return grade(x,n)-(inside(x,n)?this.layers[tile(x,n)]*.3:0);
  const col=Math.floor((x+1.8)/.9),row=Math.floor((n-cell(0).y+2/3)*.75);
  return grade(x,n)-(historic&&col>=0&&col<4&&row>=0&&row<3?this.layers[row*4+col]*.25:0);
 }
 excavating=true;cut=0;bucket=0;bed=0;dumped=0;tip=0;time=0;duration=0;
 bite=-1; previousBite=-1; target={x:0,y:0};
 lane=1;removed=new Set<number>();
 get next(){if(this.crawler)return this.crawler.aim;return [this.lane,this.lane+4,this.lane+8].find(i=>!this.removed.has(i))}
 select(dir:number){
  if(!this.excavating||this.busy||this.bucket||!this.remaining)return;
  for(let i=0;i<4;i++){this.lane=(this.lane+dir+4)%4;if(this.next!==undefined)return}
 }
 phase="";piles:Heap[]=[];
 // Bucket pivot in local coordinates, relative to bowl floor.
 arm={x:0,y:11.5,z:2,curl:0};
 private animate=(k:number)=>{};
 get busy(){return !!this.duration}
 get locked(){return this.excavating||this.busy}
 get remaining(){return this.layers.length*this.passes-this.cut}
 centre(t:Truck){return {x:t.x+Math.cos(t.h),y:t.y+Math.sin(t.h)}}
 spotted(t:Truck){if(this.crawler)return this.crawler.distance(t)<=12;const p=this.centre(t);return Math.hypot(p.x,p.y)<=1.65&&Math.abs(Math.sin(t.h))<.34}
 // The undercarriage spans all four flatbed body boxes in plan.
 blueMargin(t:Truck){
  const c=Math.cos(t.h),s=Math.sin(t.h);
  let extent=0;
  for(const f of [-2.2,6.34])for(const l of [-1.2,1.2])
   extent=Math.max(extent,Math.abs(t.x+f*c-l*s),Math.abs(t.y+f*s+l*c));
  return 100-extent;
 }
 localTip(t:Truck){return pad(this,t)}
 spoil(t:Truck){
  if(this.localTip(t))return true;
  const bay=haul(t.x,t.y);
  if(bay.s>=121&&bay.s<=134&&Math.abs(bay.t)<=5&&Math.abs(Math.cos(t.h+Math.PI/4))>.86)return this.blueMargin(t)>=0;
  return t.x>=106&&t.x<=(Math.cos(t.h)>0?119:115)&&Math.abs(t.y)<=5&&Math.abs(Math.cos(t.h))>.86}
 // Both keyboard and button may fire before the next simulation step.
 private swappedThisTick=false;
 swapOnce(t:Truck){
  if(this.swappedThisTick||!this.swap(t))return false;
  this.swappedThisTick=true;
  return true;
 }
 crawl(gas:number,turn:number,t:Truck){
  const m=this.crawler;if(!m||!this.excavating||this.busy||this.bucket)return;
  const l=this.tooth?.loader;
  if(l&&gas){
   const h=m.heading+turn*.019;
   const d=Math.hypot(l.x-m.x,l.y-m.y);
   const next=Math.hypot(l.x-m.x-gas*Math.cos(h)*.053,l.y-m.y-gas*Math.sin(h)*.053);
   if(next<4.6&&next<d){m.message="Loader close · back away";return}
  }
  m.move(gas,turn,t,this.layers);
  const b=steelFree[0];b.x=dome.x+m.x;b.y=dome.y+m.y;b.yaw=m.heading;b.width=4.4;b.depth=2.6;
 }
 swap(t:Truck){
  if(this.busy||t.v||this.bucket||(!this.excavating&&!this.spotted(t)))return false;
  this.excavating=!this.excavating;
  if(this.excavating)this.arm={x:0,y:11.5,z:2,curl:0};
  return true;
 }
 private play(label:string,n:number,run:(k:number)=>void){
  this.phase=label;this.duration=n;this.time=0;this.animate=run;
 }
 onePress=false;
 private loadAfterCut=false;
 request(t:Truck){
  const pair=this.onePress&&this.excavating&&!this.bucket;
  if(!this.action(t))return false;
  this.loadAfterCut=pair;
  return true;
 }
 tick(current?:Truck){
  this.swappedThisTick=false;
  if(!this.busy)return;
  this.animate(++this.time/this.duration);
  if(this.time===this.duration){
   this.duration=0;this.phase="";
   const load=this.loadAfterCut;
   this.loadAfterCut=false;
   if(load&&this.onePress&&this.excavating&&this.bucket&&current&&
      [current.x,current.y,current.h,current.v].every(Number.isFinite))this.action(current);
  }
  if(this.tooth)return this.tooth.check(this);
  if(this.cut!==this.layers.reduce((a,b)=>a+b,0)||this.removed.size!==this.layers.filter(n=>n===this.passes).length||this.cut*this.litres!==this.bed+this.bucket+this.dumped||
     this.bucket>this.litres||this.bed>this.capacity||this.piles.reduce((sum,p)=>sum+p.litres,0)!==this.dumped)
    throw Error("Soil inventory mismatch");
 }
 canAct(t:Truck){
  if(this.busy||t.v)return false;
  if(!this.excavating)return this.bed>0&&this.spoil(t);
  if(this.crawler)return !!this.bucket||!this.crawler.canCut(t,this.layers);
  return this.spotted(t)&&this.bed<this.capacity&&(this.bucket>0||this.next!==undefined);
 }
 action(t:Truck,cast=false){
  if(!this.canAct(t))return false;
  const a=this.arm;
  if(!this.excavating){
   const {x,y,h}=t;
   const local=this.localTip(t);
   this.play("Tipping",144,k=>{
    this.tip=Math.PI/4*(ramp(k,0,.52)-ramp(k,.68,1));
    if(k>=.48&&this.bed){
     if(this.tooth){this.tooth.pile(this,local??{x:x-4*Math.cos(h),y:y-4*Math.sin(h)},Math.round(this.bed*1000),false,!!local);this.bed=0;return}
     this.piles.push({x:x-4*Math.cos(h),y:y-4*Math.sin(h),litres:this.bed});
     this.dumped+=this.bed;this.bed=0;
    }
   });return true;
  }
  if(!this.bucket){
   if(this.tooth){
    const s=this.tooth.start(this,t);if(!s)return false;
    this.play("Cutting",s.ticks,()=>s.step(this.time-1));return true;
   }
   if(!this.remaining)return false;
   const index=this.next;if(index===undefined)return false;
   this.previousBite=this.bite;this.bite=index;this.startLayer=this.layers[index];
   const p=roaming?centreOf(index):cell(index),from={...a};
   this.play("Cutting",108,k=>{
    const u=ramp(k,0,.35),v=ramp(k,.35,.63),w=ramp(k,.63,1);
    a.x=from.x+(p.x-from.x)*u;a.y=from.y+(p.y+.55-from.y)*u-1.1*v;
    a.z=from.z+(.55-from.z)*u-.42*v+3.97*w;
    a.curl=from.curl*(1-u)+1.16*v;
    if(k>=.6&&!this.bucket){if(++this.layers[index]===this.passes)this.removed.add(index);this.cut++;this.bucket=this.litres}
   });return true;
  }
  const end=this.centre(t),start={...a},angle=Math.atan2(start.y-6,start.x),r=Math.hypot(start.x,start.y-6);
  const target=Math.atan2(end.y-6,end.x),reach=Math.hypot(end.x,end.y-6);
  // The parking marker and the actual opening have different offsets from the axle.
  this.target={x:t.x+.6475*Math.cos(t.h),y:t.y+.6475*Math.sin(t.h)};
  this.side=cast||this.destination(t)==="Sidecast";
  if(this.side)this.target=this.crawler!.spoilPoint(t);
  this.play("Loading",188,k=>{
   const u=ramp(k,0,.41)-ramp(k,.59,1),h=angle+(target-angle)*u,b=r+(reach-r)*u;
   a.x=b*Math.cos(h);a.y=6+b*Math.sin(h);
   a.z=4.1+.46*Math.sin(u*Math.PI);
   a.curl=1.16-1.48*ramp(k,.41,.51)+.32*ramp(k,.55,.67);
   if(this.tooth){if(this.time===94)this.tooth.unload(this);return}
   if(k>=.5&&this.bucket){if(this.side){this.cast+=this.bucket;this.dumped+=this.bucket;this.piles.push({...this.target,litres:this.bucket})}
    else this.bed+=this.bucket;this.bucket=0;if(this.next===undefined)this.lane=(this.lane+1)%4}
   if(k===1&&this.remaining&&this.next===undefined)for(let i=0;i<4&&this.next===undefined;i++)this.lane=(this.lane+1)%4;
  });return true;
 }
 hint(t:Truck){
  if(this.busy)return (this.phase==="Loading"&&this.side?"Sidecasting":this.phase)+"…";
  if(this.localTip(t))return t.v?"Stop to tip at the mint ring":"C  Tip here · K  Loader";
  if(this.excavating&&t.v)return "Wait for the truck to stop";
  if(this.crawler&&this.excavating){
   if(this.bucket)return "C  "+this.destination(t);
   return this.crawler.message||this.crawler.canCut(t,this.layers)||"W/S  Tracks · A/D  Turn · C  Dig";
  }
  if(this.crawler&&!this.excavating&&(Math.abs(t.x)>140||t.y< -120||t.y>270))
   return "M  Map · Follow the west route to the Astrodome · "+Math.ceil(this.crawler.distance(t))+" m";
  if(this.crawler&&!this.excavating&&(!this.bed||this.spotted(t))){
   const a=this.crawler;return this.spotted(t)&&t.v?"Stop to board excavator":this.spotted(t)?"V  Excavator · "+(a.loadable(t)?"In reach":"Park tray 4.4–7.5 m from tracks"):"Excavator · "+Math.ceil(a.distance(t))+" m · "+(a.x>t.x?"east":"west")+" / "+(a.y>t.y?"north":"south");
  }
  if(this.excavating&&!this.spotted(t))return this.bucket?"Truck outside loading zone":"V  Bring truck to the mint bay";
  if(this.excavating)return this.bucket?"C  Swing to truck":!this.remaining||this.bed===this.capacity?"V  Take the truck":this.bed?"C  Dig again   ·   V  Haul now":"C  Dig a bucket";
  if(this.bed){
   if(this.spoil(t))return t.v?"Stop inside the tip bay":"C  Tip the bed";
   if(t.y< -7){
    const {s,t:side}=haul(t.x,t.y);
    if(s>=121&&this.blueMargin(t)<0)return "Move back toward the bowl · keep the whole truck on the pad";
    if(s>=121)return "Align with the blue bay";
    return (Math.abs(side)>6?"Find blue markers":"Blue haul road")+"  ·  "+Math.ceil(Math.hypot(127-s,side))+" m";
   }
   if(t.x<10)return historic?"Blue southeast  /  S reverse east to amber":"Blue southeast · gentle   /   Amber east · steep";
   if(t.x>=106)return "Line up east or west in the amber bay";
   return (Math.cos(t.h)<-.86?"S  Reverse along the amber road":"Follow amber east")+"   ·   "+Math.ceil(Math.hypot(112-t.x,t.y))+" m";
  }
  if(!this.remaining)return "Cut complete   ·   "+(this.dumped/1000).toFixed(1)+" m³ delivered";
  if(this.spotted(t))return t.v?"Stop at the loader":"V  Take the excavator";
  if(t.y< -7&&t.x<44)return "Follow mint dots · straighten before the tracks";
  const b=this.centre(t);return "Return to mint bay   ·   "+Math.ceil(Math.hypot(b.x,b.y))+" m   ·   Face east or west";
 }
}
export let work:Bowl|undefined;
export function activateBowl(job?:Bowl){work=job}
export function bowlHeight(e:number,n:number){
 if(!work)return;
 const x=e-dome.x,y=n-dome.y;
 if(roaming?x>=-180&&x<=140&&y>=-100&&y<=265:Math.abs(x)<=100&&Math.abs(y)<=100){
  const base=work.ground(x,y);
  for(const p of work.piles)if(p.pad){
   const lift=(radius(p.litres,work.swell)-Math.hypot(p.x-x,p.y-y))/2;
   if(lift>0)return work.ground(p.x,p.y)+lift;
  }
  return base;
 }
}
