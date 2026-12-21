// Synthetic XL datum, metres. The east approach is a 62 x 132 m graded parcel.
// Sample the very same triangle diagonal as the render mesh, including the shoulders.
import {sampleRamp} from "./roof-run";
const xs=[274,278,284,292,300,306,312,320,328,332,336];
const levels=[0,.09,.38,.92,1.39,1.49,1.36,.88,.31,.08,0];
const ys=[6,16,26,36,42,48,54,66,77,86,91,96,101,106,115,126,138];
const weight=[0,.23,.51,.58,.44,.23,0,.17,.58,.9,1,1,1,.9,.58,.17,0];
export const points=ys.flatMap((y,j)=>xs.map((x,i)=>[x,y,levels[i]*weight[j]]));
export const faces:number[][]=[];
const n=xs.length;
for(let j=1;j<ys.length;j++)for(let i=1;i<n;i++){
 const a=(j-1)*n+i-1;
 faces.push([a,a+1,a+n+1],[a,a+n+1,a+n]);
}
export function eastHeight(x:number,y:number){
 if(x<274||x>336||y<ys[0]||y>138)return sampleRamp(x,y);
 const i=Math.max(1,xs.findIndex(t=>t>=x)),j=Math.max(1,ys.findIndex(t=>t>=y));
 const u=(x-xs[i-1])/(xs[i]-xs[i-1]),v=(y-ys[j-1])/(ys[j]-ys[j-1]);
 const a=(j-1)*n+i-1;
 return (1-Math.max(u,v))*points[a][2]+Math.min(u,v)*points[a+n+1][2]+Math.abs(u-v)*points[a+(u>v?1:n)][2];
}
