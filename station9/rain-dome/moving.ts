import {contacts,type Contacts} from "./dome-contacts";
import type {Raw} from "./dome-pack";
import {partition,streams} from "./split";
import type {Conversion} from "./turns";

// Grid cells stay in the original frame. The inverse rigid transform applies
// equally to the contact disc, head clearance and every floor triangle.
export function moving(raw:Raw,prep:Raw,football:Raw,drive:Conversion):Contacts{
 const r=streams.contacts.ranges;
 const mask={wheel:partition(raw.arrays.wheel.length/9,r.wheel),
  foot:partition(raw.arrays.foot.length/9,r.foot),body:partition(raw.arrays.body.length/4,r.body)};
 const [fixed,E,W,base]=[0,1,2,3].map(i=>contacts(raw,mask,i));
 const ready=contacts(prep),end=contacts(football);
 type At=[Contacts,number,number];
 function* query(x:number,y:number):Generator<At>{
  yield [fixed,x,y];
  if(Math.hypot(x,y)>125)return;
  yield [drive.phase==="baseball"?base:ready,x,y];
  if(drive.phase==="football")yield [end,x,y];
  for(const [c,a] of [[E,drive.east],[W,drive.west]] as const){
   const angle=a*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
   yield [c,x*cs+y*sn,y*cs-x*sn];
  }
 }
 return {
  floors(x,y){
   const heights:number[]=[];
   for(const [c,u,v] of query(x,y))heights.push(...c.floors(u,v));
   return heights.sort((a,b)=>a-b);
  },
  wheel(x,y,from=Infinity){
   // The two carriages own no wheel triangles.
   let z=fixed.wheel(x,y,from);
   for(const c of drive.phase==="baseball"?[base]:drive.phase==="football"?[ready,end]:[ready]){
    const h=c.wheel(x,y,from);if(h!==null&&(z===null||h>z))z=h;
   }
   return z;
  },
  foot(x,y,from,step=.22){
   const top=(a:number,b:number)=>this.floors(a,b).filter(z=>z<=from+step).at(-1)??null;
   let best=top(x,y);
   if(best!==null&&best>from-.5)return best;
   for(let i=0;i<8;i++){
    const h=top(x+.2*Math.cos(i*Math.PI/4),y+.2*Math.sin(i*Math.PI/4));
    if(h!==null&&h>from-.5&&(best===null||h>best))best=h;
   }
   return best;
  },
  hit(x,y,lo,hi,r){
   for(const [c,u,v] of query(x,y))if(c.hit(u,v,lo,hi,r))return true;
   return false;
  },
  overhead(x,y,above,r=.05){
   let z=Infinity;for(const [c,u,v] of query(x,y))z=Math.min(z,c.overhead(u,v,above,r));
   return z;
  }
 };
}
