// The hills come over the north fence and roll the loop road up and down. Metres. Only in a solo free drive with the creek on:
// the race, its replays and every other mode keep their flat streets, because driving never reads this. Only what stands on the ground does.
import {creekEnabled} from "./creek-grade";
import type {Box} from "../works-xl/machine";
const on=creekEnabled(),smooth=(a:number,b:number,t:number)=>{const q=Math.max(0,Math.min(1,(t-a)/(b-a)));return q*q*(3-2*q)};
/** Crests and dips along the loop. The big halls stand on the level tops. Every cross street, the creek and the gate meet it at nought. */
const crests:readonly (readonly [number,number])[]=[[-590,0],[-450,4.5],[-382,4.5],[-325,1.5],[-262,3.3],[-195,0],[12,0],[92,3.2],[160,3.2],[232,.8],[290,2.4],[337,0],[355,0],[427,3],[495,3],[590,0]];
export const along=(x:number)=>{
 if(x<=crests[0][0]||x>=590)return 0;
 const i=crests.findIndex(c=>c[0]>x),[a,h]=crests[i-1],[b,k]=crests[i];return h+(k-h)*smooth(a,b,x);
};
/** The bank starts further back in the west, where no street runs behind it. */
export const foot=(x:number)=>x<-150?330:386,shoulder=411,fence=470,low=326;
/** Height of the streets and grass at a place south of the fence. */
export const roll=(x:number,y:number)=>on&&y>330&&y<=fence?along(x)*smooth(foot(x),shoulder,y):0;
/** The same hills carrying on past the fence, fading into the valley's own. */
export const beyond=(x:number,y:number)=>on?along(x)*(1-smooth(482,640,y)):0;
/** Lays boxes on the hills. Long ones are cut into 3 m lengths that follow the ground. */
export function draped(put:Box):Box{
 if(!on)return put;
 return (x,y,z,w,d,h,c,yaw=0,pitch=0,shape)=>{
  const u=Math.cos(yaw),v=Math.sin(yaw),ex=Math.abs(u*w)/2+Math.abs(v*d)/2,ey=Math.abs(v*w)/2+Math.abs(u*d)/2;
  if(y+ey<=330||w>1400||shape||pitch)return put(x,y,z+roll(x,y),w,d,h,c,yaw,pitch,shape);
  // Cut across the longer side, whichever way it was drawn.
  const turned=d>w,L=turned?d:w,A=turned?-v:u,B=turned?u:v,n=L>4?Math.ceil(L/3):1,s=L/n;
  let any=false;for(let i=0;i<=n&&!any;i++)any=roll(x+A*(i/n-.5)*L,y+B*(i/n-.5)*L)!==0;
  if(!any)return put(x,y,z,w,d,h,c,yaw,pitch,shape);
  // Something that stands up stays upright and whole.
  if(h>.3)return put(x,y,z+roll(x,y),w,d,h,c,yaw,pitch,shape);
  for(let i=0;i<n;i++){
   const t=(i+.5)*s-L/2,X=x+A*t,Y=y+B*t,a=roll(X-A*s/2,Y-B*s/2),b=roll(X+A*s/2,Y+B*s/2);
   put(X,Y,z+(a+b)/2,Math.hypot(s,b-a)+.004,turned?w:d,h,c,yaw+(turned?Math.PI/2:0),Math.atan2(b-a,s));
  }
 };
}
/** The grass of the hills, as triangles: corners as east, up, south. It leaves the creek's own banks alone. */
export function turf(gap:readonly [number,number]){
 const xyz:number[]=[],idx:number[]=[],ys=[low,330,340,350,358,366,374,380,386,390,394,398,402,406,411,413,427,429,440,455,fence];
 if(!on)return {xyz,idx};
 for(const [l,r] of [[-800,gap[0]],[gap[1],800]]){
  const n=Math.ceil((r-l)/4),k=xyz.length/3;
  for(const y of ys)for(let i=0;i<=n;i++){const x=l+(r-l)*i/n;xyz.push(x,roll(x,y)-.01-(y>412&&y<428&&Math.abs(x)<600?.05:0),-y)}
  for(let j=0;j<ys.length-1;j++)for(let i=0;i<n;i++){const a=k+j*(n+1)+i,b=a+n+1;idx.push(a,a+1,b,a+1,b+1,b)}
 }
 return {xyz,idx};
}
