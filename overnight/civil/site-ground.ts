import tiles from "./north-tiles.json";
export const depthAt=(i:number)=>tiles.depth[i]===null?NaN:tiles.depth[i]/1000;
export const supported=(i:number)=>tiles.support[i]===true;
import data from "./civil.json";
export const historic=!!(globalThis as any).ROW_SW1;
const ft=.3048,a=61.8*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
function southern(id:string,x:number,n:number){
 const east=-354.7+((n-6)*s+x*c)/ft,north=-177.9+((n-6)*c-x*s)/ft;
 const faces=terrain.get(id)!;
 for(const {p,q,r,index} of faces){
  if(east<Math.min(p.east,q.east,r.east)||east>Math.max(p.east,q.east,r.east)||north<Math.min(p.north,q.north,r.north)||north>Math.max(p.north,q.north,r.north))continue;
  const dx=q.east-p.east,dy=q.north-p.north,ex=r.east-p.east,ey=r.north-p.north;
  const det=dx*ey-dy*ex,u=((east-p.east)*ey-(north-p.north)*ex)/det,v=((north-p.north)*dx-(east-p.east)*dy)/det;
  if(Math.min(u,v,1-u-v)>=-1e-10)return {el:p.el+u*(q.el-p.el)+v*(r.el-p.el),index,east,north};
 }
 throw Error("Uncovered SW terrain "+[id,x,n,east,north]);
}
const terrain=new Map(data.surfaces.slice(0,2).map(t=>{
 const byId=new Map(t.points.map(p=>[p.id,p]));
 return [t.id,t.triangles.map(([i,j,k],index)=>({p:byId.get(i)!,q:byId.get(j)!,r:byId.get(k)!,index}))] as const;
}));
const zero=southern("existing",0,6).el;
export const southOfSeam=(x:number,n:number)=>177.9*ft-(n-6)*c+x*s;

import extended from "./north.json";
function index(t:typeof extended.surfaces.existing){
 const grid=new Map<number,number[]>();
 t.triangles.forEach((ids,i)=>{
  const v=ids.map(j=>t.points[j]),xs=v.map(p=>p[0]),ns=v.map(p=>p[1]);
  for(let u=Math.floor(Math.min(...xs)/8);u<=Math.floor(Math.max(...xs)/8);u++)
   for(let w=Math.floor(Math.min(...ns)/8);w<=Math.floor(Math.max(...ns)/8);w++){
    const k=u+1024*w;if(!grid.has(k))grid.set(k,[]);grid.get(k)!.push(i);
   }
 });
 return (x:number,n:number)=>{
  for(const i of grid.get(Math.floor(x/8)+1024*Math.floor(n/8))??[]){
   const [p,q,r]=t.triangles[i].map(j=>t.points[j]);
   const a=q[0]-p[0],b=q[1]-p[1],d=r[0]-p[0],e=r[1]-p[1],det=a*e-b*d;
   const u=((x-p[0])*e-(n-p[1])*d)/det,v=((n-p[1])*a-(x-p[0])*b)/det;
   if(Math.min(u,v,1-u-v)>=-1e-9)return {el:(p[2]+u*(q[2]-p[2])+v*(r[2]-p[2]))/ft,index:i,
    east:-354.7+((n-6)*s+x*c)/ft,north:-177.9+((n-6)*c-x*s)/ft};
  }
 };
}
// The 1962 drawings give no height inside the hollow. The game stands one point of its own there so you can drive on it.
// Faces that touch that point are soil to dig, never ground somebody surveyed.
const guess=extended.surfaces.existing.ids.findIndex(id=>id.startsWith("GAME-"));
export const surveyed=(face:number)=>!extended.surfaces.existing.triangles[face]?.includes(guess);
const ground=index(extended.surfaces.existing),cut=index(extended.surfaces.target);
function lookup(id:string,x:number,n:number){
 if(x>=-25&&x<95&&n>=-13&&n<95&&southOfSeam(x,n)>0){
  try{return southern(id,x,n)}catch{/* v16 adds coverage beyond v12 */}
 }
 return (id==="existing"?ground:cut)(x,n);
}
export function sample(id:string,x:number,n:number){
 const hit=lookup(id,x,n);if(!hit)throw Error("Outside civil surface "+[id,x,n]);return hit;
}
export function swGrade(x:number,n:number){
 const t=Math.min(1,(x+180)/5,(140-x)/5,(n+45)/5,(265-n)/5);
 if(t<=0)return 0;
 const p=lookup("existing",x,n);
 // Outside survey coverage keep the XL backdrop. No cut or survey uses this fallback.
 return p?(p.el-zero)*ft*t*t*(3-2*t):0;
}
export const toPlan=(x:number,n:number)=>(sample("existing",x,n).el-sample("excavation",x,n).el)*ft;
