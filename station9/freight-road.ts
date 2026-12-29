import design from "./freight-grade.json";
import {civilSurface} from "./ditch-grade";
import type {StoredTinPoint,TinFace} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";

export const rows=design.rows;
export const offsets=[-12,-7.2,-6,-5.8,-5.64,-.085,.085,5.64,5.8,6,7.2,12];
export const stride=offsets.length;
function build(){
 const points:StoredTinPoint[]=[],faces:TinFace[]=[];
 for(const [i,[x,n,z,bank]] of rows.entries()){
  const a=rows[Math.max(i-1,0)],b=rows[Math.min(i+1,rows.length-1)];
  const heading=i===0||i===rows.length-1?0:Math.atan2(b[1]-a[1],b[0]-a[0]);
  for(const [j,v] of offsets.entries()){
   const m=points.length,w=Math.abs(v);
   const height=w===12?0:w>6?Math.max(.002,z+bank*Math.sign(v)*6-.045):z+bank*v;
   // Taper the south fill so the flat escape beside the yard remains continuous.
   // Keep the full paved width and the shoulder. Only the outer grass edge moves.
   const lateral=v===-12?Math.max(v,(-428.25-n)/Math.cos(heading)):v;
   points.push({id:String(m),easting:x-Math.sin(heading)*lateral,northing:n+Math.cos(heading)*lateral,elevation:height});
   if(i&&j){
    const a=m-stride-1,b=m-1,c=a+1;
    faces.push({a,b,c},{a:c,b,c:m});
   }
  }
 }
 return civilSurface("south-freight-01",points,faces);
}
export const freightSurface=build();
export function freightHeight(x:number,n:number){
 if(x<60||x>420||n< -433||n> -398)return null;
 return freightSurface.sample(x,n);
}
