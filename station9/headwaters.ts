// The hills north of the streets, where the creek comes from. A real watershed's shape at a sixth of its size and a third of its height,
// turned so it drains south into the creek at the fence. Metres east, north and up. The streets and every race stay as they were.
import data from "./headwaters.json";
import {X,creekEnabled} from "./creek-grade";
import {beyond} from "./hill-road";
export const {x:west,y:south,step,nx,z:cells,stream,trail}=data as unknown as {x:number;y:number;step:number;nx:number;z:number[];stream:number[][];trail:number[][]};
export const ny=cells.length/nx,east=west+(nx-1)*step,north=south+(ny-1)*step;
export const headwaters=creekEnabled;
/** The gate in the north fence, where the trail goes through. */
export const gate={x:trail[0][0],half:2.4},end=trail[trail.length-1];
const smooth=(a:number,b:number,t:number)=>{const q=Math.max(0,Math.min(1,(t-a)/(b-a)));return q*q*(3-2*q)};
/** The land before the stream cut it, in the same triangles the hills are drawn with. */
export function land(x:number,y:number){
 const i=Math.max(0,Math.min(nx-2,Math.floor((x-west)/step))),j=Math.max(0,Math.min(ny-2,Math.floor((y-south)/step)));
 const u=(x-west)/step-i,v=(y-south)/step-j,at=(a:number,b:number)=>cells[(j+b)*nx+i+a]/100+(j+b<15?beyond(west+(i+a)*step,south+(j+b)*step):0);
 return u+v<=1?at(0,0)*(1-u-v)+at(1,0)*u+at(0,1)*v:at(1,1)*(u+v-1)+at(1,0)*(1-v)+at(0,1)*(1-u);
}
/** Distance to a line of points, and the height of the line there. Segments are filed by 24 m squares. */
function finder(line:number[][],reach:number){
 const bins=new Map<string,number[]>(),key=(x:number,y:number)=>Math.floor(x/24)+","+Math.floor(y/24);
 for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],[c,d]=line[i],seen=new Set<string>();
  for(let x=Math.min(a,c)-reach;x<Math.max(a,c)+reach+24;x+=24)for(let y=Math.min(b,d)-reach;y<Math.max(b,d)+reach+24;y+=24)seen.add(key(x,y));
  for(const k of seen)(bins.get(k)??bins.set(k,[]).get(k)!).push(i);
 }
 return (x:number,y:number)=>{
  let d=Infinity,z=0;
  for(const i of bins.get(key(x,y))??[]){
   const [a,b,h]=line[i-1],[c,e,k]=line[i],u=c-a,v=e-b,t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v))),q=Math.hypot(x-a-t*u,y-b-t*v);
   if(q<d){d=q;z=h+t*(k-h)}
  }
  return {d,z};
 };
}
export const cut=18;
export const toStream=finder(stream,cut),toTrail=finder(trail,cut);
export const wet=2;
export function height(x:number,y:number){
 let h=land(x,y);
 const t=toTrail(x,y),s=toStream(x,y);
 if(t.d<8)h=t.z+(h-t.z)*smooth(1.7,8,t.d);
 if(s.d<cut-1){
  // A flat gravel bed, then banks at the slope the creek has at the fence.
  const bank=s.z-.16*(1-Math.min(1,s.d/wet)**2)+Math.max(0,s.d-wet)*.267;
  h=Math.min(h,bank)+(h-Math.min(h,bank))*smooth(5,cut-1,s.d);
  if(s.d<8)h=Math.max(h,Math.min(bank,s.z+1.6));
 }
 return h;
}
/** Where a walker may stand, or nothing. The gate is the only way through the fence, and nobody wades. */
export function trailFoot(x:number,y:number,r:number,trunk:(x:number,y:number,r:number)=>boolean){
 if(!headwaters()||x<west+20||x>east-20||y>north-20)return null;
 if(y<south+1.5+r)return Math.abs(x-gate.x)<=gate.half-r?0:null;
 return toStream(x,y).d<wet+.9||trunk(x,y,r)?null:height(x,y);
}
