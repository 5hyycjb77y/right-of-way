// Heights and hits for wheels, feet and bodies. Metres from the Dome's centre: x east, y north, z up from map ground.
import {columns,type Raw} from "./dome-pack";
type Grid=Map<number,number[]>;const CELL=2,key=(i:number,j:number)=>(i+512)*1024+j+512;
export type Contacts=ReturnType<typeof contacts>;
type Mask={wheel:Uint8Array;foot:Uint8Array;body:Uint8Array};
export function contacts(raw:Raw,mask?:Mask,id=0){
 const surf=(a:Int32Array,rows?:Uint8Array)=>{const C=columns(a,9),n=C[0].length,g:Grid=new Map();for(let t=0;t<n;t++){if(rows&&rows[t]!==id)continue;const x=[C[0][t],C[3][t],C[6][t]],y=[C[1][t],C[4][t],C[7][t]];
   for(let i=Math.floor(Math.min(...x)/1000/CELL);i<=Math.floor(Math.max(...x)/1000/CELL);i++)for(let j=Math.floor(Math.min(...y)/1000/CELL);j<=Math.floor(Math.max(...y)/1000/CELL);j++){const k=key(i,j);(g.get(k)??g.set(k,[]).get(k)!).push(t)}}
  /** Every height at this point, lowest first. */
  return(x:number,y:number):number[]=>{const L=g.get(key(Math.floor(x/CELL),Math.floor(y/CELL)));if(!L)return[];const o:number[]=[],X=x*1000,Y=y*1000;
   for(const t of L){const ax=C[0][t],ay=C[1][t],bx=C[3][t],by=C[4][t],cx=C[6][t],cy=C[7][t],d=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(!d)continue;const u=((bx-X)*(cy-Y)-(by-Y)*(cx-X))/d,v=((cx-X)*(ay-Y)-(cy-Y)*(ax-X))/d,w=1-u-v,e=-5e-4;if(u>=e&&v>=e&&w>=e)o.push((u*C[2][t]+v*C[5][t]+w*C[8][t])/1000)}return o.sort((a,b)=>a-b)}};
 const wheels=surf(raw.arrays.wheel,mask?.wheel),feet=surf(raw.arrays.foot,mask?.foot),B=columns(raw.arrays.body,4),P=columns(raw.arrays.pts,2),grid:Grid=new Map();
 for(let b=0;b<B[0].length;b++){if(mask&&mask.body[b]!==id)continue;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=B[0][b];i<B[0][b]+B[1][b];i++){x0=Math.min(x0,P[0][i]);x1=Math.max(x1,P[0][i]);y0=Math.min(y0,P[1][i]);y1=Math.max(y1,P[1][i])}
  for(let i=Math.floor(x0/1000/CELL);i<=Math.floor(x1/1000/CELL);i++)for(let j=Math.floor(y0/1000/CELL);j<=Math.floor(y1/1000/CELL);j++){const k=key(i,j);(grid.get(k)??grid.set(k,[]).get(k)!).push(b)}}
 const near=(x:number,y:number,r:number)=>{const s=new Set<number>();for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((y-r)/CELL);j<=Math.floor((y+r)/CELL);j++)for(const b of grid.get(key(i,j))??[])s.add(b);return s};
 const away=(b:number,X:number,Y:number)=>{let inside=true,d=Infinity;const s=B[0][b],n=B[1][b];for(let i=0;i<n;i++){const ax=P[0][s+i],ay=P[1][s+i],bx=P[0][s+(i+1)%n],by=P[1][s+(i+1)%n],ex=bx-ax,ey=by-ay;if(ex*(Y-ay)-ey*(X-ax)<0)inside=false;const t=Math.max(0,Math.min(1,((X-ax)*ex+(Y-ay)*ey)/(ex*ex+ey*ey||1)));d=Math.min(d,Math.hypot(X-ax-t*ex,Y-ay-t*ey))}return inside?0:d/1000};
 return{
  /** Ground under a wheel, or null outside the Dome's own ground. `from` is where the wheel is now, so a bridge above isn't picked. */
  wheel(x:number,y:number,from=Infinity):number|null{const h=wheels(x,y).filter(z=>z<=from+.35);return h.length?h.at(-1)!:null},
  /** Floor for a foot standing at height `from`, stepping up no more than `step`. A crack narrower than a shoe (0.2 m) doesn't swallow it. */
  foot(x:number,y:number,from:number,step=.22):number|null{const top=(a:number,b:number)=>{const h=feet(a,b).filter(z=>z<=from+step);return h.length?h.at(-1)!:null},z=top(x,y);if(z!==null&&z>from-.5)return z;
   let best=z;for(let i=0;i<8;i++){const h=top(x+.2*Math.cos(i*Math.PI/4),y+.2*Math.sin(i*Math.PI/4));if(h!==null&&h>from-.5&&(best===null||h>best))best=h}return best},
  floors:feet,
  /** Does an upright post of radius r between low and high touch anything? */
  hit(x:number,y:number,low:number,high:number,r:number):boolean{for(const b of near(x,y,r))if(B[2][b]/1000<high&&B[3][b]/1000>low&&away(b,x*1000,y*1000)<r)return true;return false},
  /** The lowest thing overhead above `above`, within r. */
  overhead(x:number,y:number,above:number,r=.05):number{let z=Infinity;for(const b of near(x,y,r)){const lo=B[2][b]/1000,hi=B[3][b]/1000;if(hi>above&&lo<z&&away(b,x*1000,y*1000)<r)z=lo}return z},
 };
}
