// The lower bend carries the quay crossfall into a climbing road. The game
// uses a 2 m grid. Fit its nodes once, then ask Civil for the height inside
// each actual triangle. Dimensions and tie-ins here are authored for XL.
import type {StoredTinPoint,TinFace} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {civilSurface} from "./ditch-grade";

type Grade={height:number;distance:number};
type XY=(x:number,n:number)=>number;
const west=420,east=494,north=-440,south=-516,step=2;
const smooth=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function tieIn(original:(x:number,n:number)=>Grade,terrain:XY,profile:XY){
 const points:StoredTinPoint[]=[],faces:TinFace[]=[],rows=(north-south)/step+1;
 // Smooth the projected road elevations only. Averaging the surrounding
 // bluff or water into this fit would pull the road down at the shoulder.
 const heights=new Map<number,number>();
 function fit(x:number,n:number){
  let sum=0,total=0;
  const sigma=5;
  for(let a=-10;a<=10;a+=step)for(let b=-10;b<=10;b+=step){
   const w=Math.exp(-(a*a+b*b)/(2*sigma*sigma)),key=(x+a)*10000+n+b;
   let h=heights.get(key);
   if(h===undefined){h=profile(x+a,n+b);heights.set(key,h)}
   sum+=h*w;total+=w;
  }
  return sum/total;
 }
 for(let x=west;x<=east;x+=step)for(let n=north;n>=south;n-=step){
  const {height,distance}=original(x,n),i=points.length;
  let elevation=height;
  if(x>west&&x<east&&n<north&&n>south&&distance<11){
   // Preserve the existing profile at both ends. Spread the change in
   // crossfall over 36 m, then feather the outer four metres into the bank.
   const mix=smooth((north-n)/16)*smooth((n-south)/32);
   const bed=terrain(x,n),across=smooth((east-x)/36)*smooth((11-distance)/4);
   elevation=height+mix*(bed-height+across*(fit(x,n)-bed));
   // The inset under Works starts at the 464–466 mesh seam. Carry the
   // fitted road over that 15 mm recess, easing back into the quay.
   elevation+=.015*smooth((x-464)/2)*smooth((486-x)/16)*mix*smooth((11-distance)/4);
   // Seat the apron against the coast shoulder at E 492.5. The bare
   // mesh is recessed 15 mm and the gravel is 9 mm above the datum.
   // That seam is 3/4 of the way from the 494 node to the 492 node.
   const join=smooth((x-484)/8)*smooth((11-distance)/4);
   elevation+=join*(bed+(.015+.009)/.75-elevation);
  }
  points.push({id:String(i),easting:x,northing:n,elevation});
  if(x>west&&n<north){
   // Same SW–NE diagonal as the inlet mesh.
   const a=i-rows-1,b=i-rows,c=i-1;
   faces.push({a,b,c},{a:c,b,c:i});
  }
 }
 return civilSurface("chester-lower-bend",points,faces);
}
export const inBend=(x:number,n:number)=>x>=west&&x<=east&&n>=south&&n<=north;
