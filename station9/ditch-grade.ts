// SPDX-License-Identifier: Apache-2.0
// North Road. XL supplies a depth per reach. Mutiny Civil supplies the
// triangulated bed and the support under each sample. These are local
// display sections of a lumped store, never additional hydraulic cells.
import {decodeGradingRecord,gradingSurfaceQuery,gradingSurfaceRecord,type StoredTinPoint,type TinFace} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {asElementId} from "../../../moves-answer/packages/bim-kernel/src/types";
import {X,grade} from "./creek-grade";

export type Ditch={west:number;east:number;north:number;half:number;id:string;endOffset?:number};
export const smooth=(a:number,b:number,x:number)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
// Stop short of the 10 m ring road at E -145, including its gravel apron.
// With the optional bank job the sluice's own bed begins at E -96.
export function approaches(jobs:boolean){
 return [2,18].flatMap(north=>[-1,1].map(sign=>({
  west:X+(sign<0?-36:7.4),east:X+(sign<0?-7.4:36),north,half:3,
  endOffset:sign<0?25:jobs&&north===2?17.9:34,id:"swale-"+north+"-"+(sign<0?"W":"E")
 })));
}
export function survey(d:Ditch){
 const {west,east,north,half,endOffset}=d;
 const points:StoredTinPoint[]=[],faces:TinFace[]=[];
 const xs=new Set([west,east]);
 for(let i=1;west+i*.4<east-1e-6;i++)xs.add(west+i*.4);
 if(endOffset)for(const r of [8,endOffset,34])xs.add(X+(east<X?-r:r));
 const columns=[...xs].sort((a,b)=>a-b),rows=24;
 const datum=(x:number)=>endOffset?grade(X+Math.max(8,Math.abs(x-X)),north):.002;
 function section(x:number,n:number){
  const r=Math.abs(x-X),t=n-north,a=Math.abs(t);
  const edge=Math.min(x-west,east-x);
  const delta=.11*Math.sin(x*1.3+north)+.07*Math.cos(x*3.8+n*.7);
  const grit=.004*Math.sin(6*x+4*n)+.002*Math.cos(11*n-2*x);
  if(endOffset){
   // Tie exactly to the existing face along both long edges and at
   // the creek. Only the final metres rise to close the head of the swale.
   const z=grade(x,n);
   if(r<=8)return z;
   if(r>=34)return .0104-.0204*(r-34)/2;
   const margin=smooth(0,.55,half-a)*smooth(8,9,r);
   const bank=Math.max(0,Math.abs(t+delta)-.06)*.035+grit;
   const end=smooth(endOffset-Math.min(6,(endOffset-8)*.48),endOffset,r+.38*Math.sin(n*2.4)+.12*t);
   const relief=Math.max(0,bank)*(1-end)+.105*end;
   return z+margin*(relief-.035*a);
  }
  // Keep the original 2 mm invert, 71 mm crest and clear space at the
  // sluice. The crowned end is part of the bed, not a fading rectangle.
  const u=Math.abs(t+delta*smooth(0,.7,edge));
  const rise=smooth(.46,1.62,u),rim=smooth(1.76,2.7,u);
  const cap=Math.max(1-smooth(.05,1.28,x-west),1-smooth(.22,6,east-x+.25*Math.cos(n*2)));
  const h=.002+.069*(rise+(1-rise)*cap)+grit*rise*.72;
  const turf=.009-.021*smooth(2.7,half,u);
  const apron=Math.abs(x-22)<=1&&t>=3.5;
  return apron?-.02:(h+(turf-h)*rim)*smooth(0,.7,edge)-.011*(1-smooth(0,.7,edge));
 }
 for(const x of columns)for(let j=0;j<=rows;j++){
  const n=north+half*(2*j/rows-1),i=points.length;
  points.push({id:String(i),easting:x,northing:n,elevation:section(x,n)});
  if(x!==west&&j){
   const a=i-rows-2,b=i-1,c=i-rows-1;
   faces.push({a,b,c},{a:c,b,c:i});
  }
 }
 return {...civilSurface(d.id,points,faces),datum};
}
export function civilSurface(id:string,points:StoredTinPoint[],faces:TinFace[]){
 const decoded=decodeGradingRecord({id,name:id,linearUnit:"m",sourceLinearUnit:"meter",role:"proposed",points,faces});
 if(!decoded.ok)throw Error(decoded.reason);
 const record=gradingSurfaceRecord(asElementId(id),decoded.surface),tin=gradingSurfaceQuery(record);
 if(!tin)throw Error("Missing Civil grading surface "+id);
 function sample(x:number,n:number){
  const h=tin!.elevationAt(x*1000,n*1000);
  if(h===null)return null;
  if(!Number.isFinite(h))throw Error("Invalid height on "+id);
  return h/1000;
 }
 function floor(x:number,n:number){
  const h=sample(x,n);
  if(h===null)throw Error("Outside "+id);
  return h;
 }
 return {points,faces,floor,sample};
}
