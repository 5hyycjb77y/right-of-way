// SPDX-License-Identifier: Apache-2.0
// Civil supplies the spill vertex and volume. Recover its wet component
// on this exact TIN, then invert its piecewise planar volume for a drawdown.
import {sha256Text} from "./flood-engine/hash.mjs";
import {capacityOf,type Retention} from "./ditch-retention";
import type {Ditch} from "./ditch-grade";
import type {Facet} from "./wet-paths";

// Integral of positive depth on a linear triangle. A cut below the
// middle vertex is a small pyramid. Above it, subtract the dry corner.
export function triangleStorage(area:number,a:number,b:number,c:number,h:number){
 if(h<=a)return 0;
 if(h<b)return area*(h-a)**3/(3*(b-a)*(c-a));
 const signed=area*(h-(a+b+c)/3);
 return h>=c?signed:signed+area*(c-h)**3/(3*(c-a)*(c-b));
}
export function retainedGrade(d:Ditch,bank:Retention["banks"][number],xyz:number[],faces:Facet[]){
 const n=xyz.length/3,z=(i:number)=>xyz[i*3+1],at=(i:number)=>[xyz[3*i],-xyz[3*i+2],z(i)];
 const signature=JSON.stringify([Array.from({length:n},(_,i)=>at(i).map(x=>Math.round(x*1e6))),faces.map(f=>[f.a,f.b,f.c])]);
 if(bank.id!==d.id||sha256Text(signature)!==capacityOf(d).grade)throw Error("Recheck North Road Civil grade");
 const around=Array.from({length:n},()=>[] as number[][]);
 for(const {a,b,c} of faces){
  const tri=[a,b,c];for(const i of tri)around[i].push(tri);
 }
 const mask=new Float64Array(n).fill(-1),damp=new Float32Array(n),index:number[]=[],owner=new Set<number[]>();
 const cells=bank.cells.map(cell=>{
  const {low,spill,capacity}=cell,rim=z(spill),bottom=z(low);
  const inside=new Set([low]),tris=new Set<number[]>();
  for(const v of inside)for(const t of around[v]){
   tris.add(t);for(const j of t)if(z(j)<rim)inside.add(j);
  }
  const start=index.length;
  const patches=Array.from(tris,t=>{
   if(owner.has(t))throw Error("Overlapping storage");
   owner.add(t);index.push(...t);
   const [[x,y],[u,v],[p,q]]=t.map(at),area=Math.abs((u-x)*(q-y)-(v-y)*(p-x))/2;
   const [a,b,c]=t.map(z).sort((x,y)=>x-y);
   return {a,b,c,area};
  });
  const end=index.length;
  const ul=(h:number)=>patches.reduce((s,t)=>s+triangleStorage(t.area,t.a,t.b,t.c,h),0)*1e9;
  if(Math.abs(ul(rim)-capacity)>.501)throw Error("Civil storage mismatch");
  function level(){
   if(!cell.held)return bottom;
   if(cell.held===capacity)return rim;
   let lo=bottom,hi=rim;
   for(let j=0;j<32;j++){
    const mid=(lo+hi)/2;
    if(ul(mid)<cell.held)lo=mid;else hi=mid;
   }
   return (lo+hi)/2;
  }
  return {start,end,inside,cell,level,ul};
 });
 let last="";
 function refresh(write:(j:number,h:number,head:number)=>void){
  const held=bank.save().join();
  if(last===held)return false;
  last=held;mask.fill(-1);damp.fill(0);
  for(const p of cells){
   const h=p.level();
   for(let j=p.start;j<p.end;j++){
    const i=index[j],head=h-z(i);
    write(j,h,head);
    if(p.cell.held){
     mask[i]=Math.max(mask[i],head);
     damp[i]=Math.max(damp[i],Math.min(1,1+head/.012));
    }
   }
  }
  return true;
 }
 return {index,mask,damp,refresh,cells,total:bank.total};
}
