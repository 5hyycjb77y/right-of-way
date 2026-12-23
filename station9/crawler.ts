import {swGrade,depthAt,supported} from "../overnight/civil/site-ground";
export const roaming=!!(globalThis as any).ROW_ROAM;
export const width=310, rows=300, cells=width*rows;
export const inTravel=(x:number,y:number)=>x>=-169&&x<=129&&y>=-34&&y<=254;
export const tile=(x:number,y:number)=>Math.floor(x)+175+width*(Math.floor(y)+40);
export const centreOf=(i:number)=>({x:i%width-174.5,y:Math.floor(i/width)-39.5});
export const inside=(x:number,y:number)=>x>=-175&&x<135&&y>=-40&&y<260;
type Truck={x:number;y:number;h:number;v:number};
export class Crawler{
 x=-129;y=8;heading=-Math.PI/2;range=5.5;message="";travel=0;
 obstacle?:{x:number[];y:number[];rotDeg?:number};
 get z(){return swGrade(this.x,this.y)}
 get aim(){
  // Snap round-off at an exact tile edge after reversing a turn.
  const edge=(x:number)=>Math.abs(x-Math.round(x))<1e-10?Math.round(x):x;
  return tile(edge(this.x+this.range*Math.cos(this.heading)),edge(this.y+this.range*Math.sin(this.heading)));
 }
 distance(t:Truck){return Math.hypot(t.x-this.x,t.y-this.y)}
 tray(t:Truck){return {x:t.x+.6475*Math.cos(t.h),y:t.y+.6475*Math.sin(t.h)}}
 loadable(t:Truck){
  const p=this.tray(t),r=Math.hypot(p.x-this.x,p.y-this.y);
  return !t.v&&r>=4.4&&r<=7.55;
 }
 nearTruck(x:number,y:number,t:Truck,margin:number){
  const dx=x-t.x,dy=y-t.y,c=Math.cos(t.h),s=Math.sin(t.h);
  return Math.abs(dx*c+dy*s-2.07)<4.27+margin&&Math.abs(dy*c-dx*s)<1.2+margin;
 }
 depth(i:number){
  if(!Number.isInteger(i)||i<0||i>=cells)return NaN;
  return depthAt(i);
 }
 canCut(t:Truck,layers:number[]){
  const i=this.aim,p=centreOf(i);
  if(this.nearTruck(p.x,p.y,t,.8))return "Truck in the cut · turn away";
  if((globalThis as any).ROW_TOOTH)return Number.isFinite(this.depth(i))&&this.depth(i)>0?"":"Outside mapped cut";
  if(layers[i]>=2)return "60 cm reached · turn or crawl";
  const d=this.depth(i);
  if(!Number.isFinite(d))return "Outside the mapped cut";
  if(d<(layers[i]+1)*.3)return "At plan grade · turn toward the bowl";
  return "";
 }
 move(gas:number,turn:number,t:Truck,layers:number[],check=false){
  if(!gas&&!turn&&!check)return;
  this.message="";
  const h=this.heading+turn*.019,x=this.x+gas*Math.cos(h)*.053,y=this.y+gas*Math.sin(h)*.053;
  if(!inTravel(x,y)){this.message="Edge of mapped ground · turn back";return}
  if(this.nearTruck(x,y,t,2.65)){this.message="Tracks near truck · back away";return}
  const c=Math.cos(h),s=Math.sin(h);
  for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
   const i=tile(x+dx,y+dy);
   if(!supported(i)){this.message="Survey gap · turn back";return}
   if(!layers[i])continue;
   const p=centreOf(i),u=p.x-x,v=p.y-y;
   const ac=Math.abs(c),as=Math.abs(s),half=.5*(ac+as);
   if(Math.abs(u)<.5+2.2*ac+1.3*as&&Math.abs(v)<.5+2.2*as+1.3*ac&&
      Math.abs(u*c+v*s)<2.2+half&&Math.abs(v*c-u*s)<1.3+half){this.message="Open cut · steer around it";return}
  }
  this.x=x;this.y=y;this.heading=h;this.travel+=gas*.053;
  this.sync();
 }
 sync(){
  const {x,y,heading:h}=this;
  if(this.obstacle){
   const b=this.obstacle;
   for(const [a,k,r] of [[b.x,x-472.5,2.2],[b.y,y-155,1.3]] as const){
    a[0]=Math.floor((k-r)*1000);a[1]=Math.ceil((k+r)*1000);
   }
   b.rotDeg=h*180/Math.PI;
  }
 }
 spoilPoint(t:Truck){
  for(const dh of [-1.57,1.57,Math.PI,0]){
   const x=this.x+5.5*Math.cos(this.heading+dh),y=this.y+5.5*Math.sin(this.heading+dh);
   if(!this.nearTruck(x,y,t,1.2))return {x,y};
  }
  throw Error("No reachable spoil point");
 }
}
