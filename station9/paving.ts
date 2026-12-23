// Tyres and shoes meet the asphalt as drawn, not the bare datum beneath it.
import {road,quay} from "./inlet";
import {edges,segment} from "../works-xl/track";
// Same rectangles as xlGround. The Station 9 grade already carries the north bridge.
const lanes=Object.keys(edges).map(id=>segment(id,edges[id].a)).filter(p=>p.lane!=="lane-north-bridge");
const curve=road.slice(4,-2);
// How far inlet-view draws the coast road's asphalt above the quay line. Keep the two the same.
export const asphalt=.034;
const ease=(k:number)=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
// The coast road thins as it runs out across the flat quay.
export const thin=(n:number)=>1-.5*ease((-n-505)/15);
// East of the hill the view keeps bare ground 15 mm down, under the quay and the Works.
export const bare=(x:number,n:number)=>n<-430&&n>-513?-.015*Math.max(0,Math.min(1,(x-464)/2)):0;
/** Height of the drawn road at a point, or -Infinity off the asphalt. */
export function paved(x:number,n:number){
 for(const p of lanes){
  const u=x-p.x,v=n-p.y,s=u*p.dx+v*p.dy,t=u*p.dy-v*p.dx;
  if(Math.abs(t)<p.width/2-1e-4&&s>-p.width/2+1e-4&&s<p.len+p.width/2-1e-4)return .026;
 }
 if(x<337||x>508||n>-243||n< -544)return -Infinity;
 let d=Math.abs(x-500);
 if(n>-396){
  d=Infinity;
  for(let i=1;i<curve.length;i++){
   const [a,b]=curve[i-1],u=curve[i][0]-a,v=curve[i][1]-b,t=Math.max(0,Math.min(1,((x-a)*u+(n-b)*v)/(u*u+v*v)));
   d=Math.min(d,Math.hypot(x-a-t*u,n-b-t*v));
  }
 }
 // Meet the Klitsa's own quay contact at -4.5 without a step.
 return d>7.5001?-Infinity:quay(n)+(d>6.0001?.009:asphalt)*thin(n)*(1-ease((-n-526)/10));
}
