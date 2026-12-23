import {row,topple,fall,transfer,lane} from "../modes/demo-day/quay";
import {body,rigs} from "../modes/demo-day/physics";
import type {Practice,Site,Unit} from "../machines/free";

export const freight={x:175,y:70};
export const north=(x:number)=>freight.y+x+26;
export const east=(z:number)=>freight.x+z-lane;
const first="Freight 01";
const flatbed=body(2,0,0).mass;
function impactMass(u:Unit){
 const i=rigs.findIndex(r=>r===u.t);
 return i<0?flatbed:body(i,0,0).mass;
}

// Use the existing driving referee for contact, including the 60 mm buffer.
// The crush lane closes during the drop. Once quiet, expose the actual debris.
export class ImpactRow {
 readonly piles=row();
 private tick=0;
 get elapsed(){return this.hits?this.tick-this.piles[0].start:0}
 private readonly boxes=this.piles.map(p=>({
  kind:"box" as const,id:"Freight 0"+(p.id+1),
  x:[freight.x*1000-3029,freight.x*1000+3029] as [number,number],
  y:[Math.round(1000*north(p.x))-1219,Math.round(1000*north(p.x))+1219] as [number,number],
  z:[0,2591*p.tiers.length] as [number,number]
 }));
 constructor(world:Site){world.obstacles.push(...this.boxes)}
 reset(){
  // The renderer holds tier references and the referee holds box references.
  for(const fresh of row()){
   const p=this.piles[fresh.id],tiers=p.tiers;
   fresh.tiers.forEach((t,i)=>Object.assign(tiers[i],t));
   Object.assign(p,fresh,{tiers});
   const b=this.boxes[p.id],y=Math.round(1000*north(p.x));
   b.y=[y-1219,y+1219];b.z[1]=2591*tiers.length;
  }
  this.tick=0;
 }
 /** Standing stacks are the same every time, so only a row that has been hit is written out. */
 save(){return {tick:this.tick,...this.hits?{piles:this.piles,boxes:this.boxes.map(b=>[...b.y,b.z[1]])}:{}}}
 load(a:ReturnType<ImpactRow["save"]>){
  this.reset();this.tick=a.tick;
  // Same references as in reset(): the renderer and the referee hold on to them.
  a.piles?.forEach((p,i)=>{
   const tiers=this.piles[i].tiers;p.tiers.forEach((t,k)=>Object.assign(tiers[k],t));
   Object.assign(this.piles[i],p,{tiers});
   const [y0,y1,top]=a.boxes![i],b=this.boxes[i];b.y=[y0,y1];b.z[1]=top;
  });
 }
 get hits(){return this.piles.filter(p=>p.start>=0).length}
 get falling(){return this.piles.some(p=>p.phase==="tip")}
 blocked(x:number,y:number){
  return this.boxes.some(b=>x*1000>b.x[0]-240&&x*1000<b.x[1]+240&&y*1000>b.y[0]-240&&y*1000<b.y[1]+240);
 }
 step(game:Practice,start:number,speeds:number[]){
  if(!this.hits)for(let i=start;i<game.match.log.length;i++){
   const event=game.match.log[i],id=game.units.findIndex(u=>u.c.id===event.crew);
   const d=event.call?.detail as {id?:string;obstacle?:string}|undefined;
   if(id<0||(d?.id??d?.obstacle)!==first)continue;
   const u=game.units[id],p=u.c.pose,forward=Math.sin(p.h*Math.PI/180);
   if(forward<.8||p.y>=this.boxes[0].y[0]||speeds[id]<=0)continue;
   if(game.units.some(other=>other!==u&&Math.abs(other.c.pose.x/1000-freight.x)<13&&
     Math.abs(other.c.pose.y/1000-freight.y-21)<33)){
    u.notice="Move the other rig out of the drop zone";continue;
   }
   // Use the Demo Day chassis ledger where available, otherwise flatbed tuning.
   // Keep the run-up meaningful even for the 65 t reach stacker.
   if(speeds[id]*forward>=7500&&topple(this.piles[0],this.tick,id,impactMass(u)*speeds[id]*forward/1000,1)){
    this.boxes[0].y[1]=Math.round((freight.y+42.1)*1000);
    u.until=0;
   }else u.notice="Back up for a faster run · Aim for 30 km/h";
  }
  this.advance();
 }
 advance(){
  this.tick++;
  if(!this.falling)return;
  for(const p of this.piles){
   if(p.phase!=="tip"||p.start===this.tick)continue;
   fall(p,[],()=>{});
   const next=this.piles[p.id+1];
   if(next)transfer(p,next,this.tick);
  }
  if(!this.falling)for(const p of this.piles){
   if(p.phase!=="settled")continue;
   const b=this.boxes[p.id];
   b.y=[Math.round(1000*Math.min(...p.tiers.map(t=>north(t.x)-t.l))),
        Math.round(1000*Math.max(...p.tiers.map(t=>north(t.x)+t.l)))];
   b.z[1]=2438;
  }
 }
 prompt(u:Unit){
  const {x,y}=u.c.pose;
  if(Math.abs(x/1000-freight.x)>24||Math.abs(y/1000-freight.y)>57)return;
  if(this.hits)return (this.falling?"Chain ×":"Down · ")+this.hits+" / 5"+(this.falling?"":"   ·   Back out or reset");
  return "Hit the striped stack head-on   ·   30+ km/h";
 }
}
