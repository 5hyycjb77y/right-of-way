// Tyres and shoes meet the asphalt as drawn, not the bare datum beneath it.
import {freightHeight} from "./freight-road";
import {civilSurface} from "./ditch-grade";
import type {StoredTinPoint,TinFace} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {road,quay} from "./inlet";
import {edges,segment} from "../works-xl/track";
// Same rectangles as xlGround. The Station 9 grade already carries the north bridge.
const lanes=Object.keys(edges).map(id=>segment(id,edges[id].a)).filter(p=>p.lane!=="lane-north-bridge");
const ease=(k:number)=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
export const offsets=[-7.5,-6,6,7.5] as const;
// Build the two sloping gravel shoulders and the running surface together.
// The bevel follows the chords actually drawn, including the inside of a bend.
function coastSurface(){
 const path=road.slice(4,-2);
 // At -536 the lift vanishes. Leave the rest to the flat quay slab.
 for(let n=-396;n>=-536;n-=2)path.push([500,n]);
 const points:StoredTinPoint[]=[],faces:TinFace[]=[];
 for(const [i,[x,n]] of path.entries()){
  const [a,b]=path[Math.max(0,i-1)],[c,d]=path[Math.min(i+1,path.length-1)];
  const len=Math.hypot(c-a,d-b);
  const thin=(1-.5*ease((-n-505)/15))*(1-ease((-n-526)/10));
  for(const [j,k] of offsets.entries()){
   const m=points.length;
   points.push({id:String(m),easting:x-k*(d-b)/len,northing:n+k*(c-a)/len,
    elevation:quay(n)+(Math.abs(k)>6?.009:.034)*thin});
   if(i&&j){
    const a=m-offsets.length-1,b=m-1,c=a+1;
    faces.push({a,b,c},{a:c,b,c:m});
   }
  }
 }
 return civilSurface("coast-road",points,faces);
}
export const coastRoad=coastSurface();
// East of the hill the view keeps bare ground 15 mm down, under the quay and the Works.
export const bare=(x:number,n:number)=>n<-430&&n>-513?-.015*Math.max(0,Math.min(1,(x-464)/2)):0;
/** Height of the drawn road at a point, or -Infinity off the asphalt. */
export function paved(x:number,n:number){
 if(x>=60&&x<=420&&n>=-433&&n<=-398)return freightHeight(x,n)??-Infinity;
 const coast=x>=337&&x<=508&&n<=-243&&n>=-536?coastRoad.sample(x,n):null;
 for(const p of lanes){
  const u=x-p.x,v=n-p.y,s=u*p.dx+v*p.dy,t=u*p.dy-v*p.dx;
  if(Math.abs(t)<p.width/2-1e-4&&s>-p.width/2+1e-4&&s<p.len+p.width/2-1e-4)return Math.max(.026,coast??-Infinity);
 }
 return coast??-Infinity;
}
